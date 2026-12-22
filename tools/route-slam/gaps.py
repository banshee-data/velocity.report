"""Test sweep correspondences across resets, without using an extrapolated pose."""

import argparse
import json
from collections import Counter
from itertools import combinations
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

from junctions import read
from links import compare, raised, surfaces
from probe import sample_cloud
from replay import digest, require_digest
from stream import accepted


def sides(t, gap, cfg):
    """Return disjoint before and after sets with an adjacent sweep for deskew."""
    edges = np.flatnonzero(np.diff(t) > gap)
    pieces = np.split(np.arange(len(t)), edges + 1)
    count = cfg["pairs"]
    for i, edge in enumerate(edges):
        a, b = pieces[i : i + 2]
        before = a[1:][np.diff(t[a]) < cfg["max_spin_s"]][-count:][::-1]
        after = b[1:][np.diff(t[b]) < cfg["max_spin_s"]][:count]
        if len(before) != count or len(after) != count:
            raise ValueError("Insufficient sweeps at reset")
        yield int(edge), before.tolist(), after.tolist()


def basis(r, t):
    m = np.eye(4)
    m[:3, :3], m[:3, 3] = r, t
    return m


def bridge(local, clouds, edge, i, j, fit):
    """Express j to i in the coordinates of the two rotation ends at the gap."""
    to_i = basis(fit["rotation"], fit["translation"])
    return (
        np.linalg.inv(local[edge])
        @ local[i]
        @ np.linalg.inv(clouds[i][1])
        @ to_i
        @ clouds[j][1]
        @ np.linalg.inv(local[j])
        @ local[edge + 1]
    )


def spread(transforms, cfg):
    if len(transforms) != 2 * cfg["pairs"]:
        return dict(passed=False, reason="incomplete reciprocal support")
    delta = np.array([np.linalg.inv(a) @ b for a, b in combinations(transforms, 2)])
    xyz = np.linalg.norm(delta[:, :3, 3], axis=1).max()
    angle = np.degrees(Rotation.from_matrix(delta[:, :3, :3]).magnitude()).max()
    return dict(
        max_spread_m=xyz,
        max_spread_deg=angle,
        passed=bool(xyz <= cfg["max_spread_m"] and angle <= cfg["max_spread_deg"]),
    )


def check(groups, scans, poses, link, cfg):
    for edge, before, after in groups:
        results = []
        transforms = []
        for k, (i, j) in enumerate(zip(before, after, strict=True)):
            for source, target, slot in [(j, i, 1), (i, j, 2)]:
                # A candidate at each other reset is a place-identity control.
                refs = {str(group[0]): scans[group[slot][k]][2] for group in groups}
                result = compare(scans[source][0], refs, link)
                if result["passed"] and result["winner"] == str(edge):
                    fit = result["fits"][str(edge)]
                    if source == i:
                        inv = np.linalg.inv(basis(fit["rotation"], fit["translation"]))
                        fit = dict(rotation=inv[:3, :3], translation=inv[:3, 3])
                    transform = bridge(poses, scans, edge, i, j, fit)
                    transforms.append(transform)
                    result["transform"] = transform.tolist()
                result.update(source=source, target=target)
                results.append(result)
                print(
                    edge,
                    source,
                    target,
                    result.get("winner"),
                    result.get("held"),
                    result.get("ratio"),
                    result.get("mode_ratio"),
                    flush=True,
                )
        summary = spread(transforms, cfg)
        print(edge, summary, flush=True)
        yield dict(summary, edge=edge, tests=results)


def run(recipe, captures, root, alternatives=None):
    cfg = read(recipe)
    links = recipe.with_name("links.json")
    link = read(links)
    grid = recipe.with_name(cfg["grid"] + ".json")
    name = cfg["session"]
    source = root / cfg["grid"] / (name + ".npz")
    receipt = read(source.with_suffix(".json"))
    require_digest(grid, receipt["config_sha256"])
    require_digest(source, receipt["poses_sha256"])
    with np.load(source) as z:
        poses, times = z["forward"], z["times"]
    groups = list(
        sides(times, read(recipe.with_name("road-motion.json"))["gap_s"], cfg)
    )
    if len(groups) < 2:
        raise ValueError("Need other resets as controls")
    needed = {v for _, a, b in groups for v in a + b}
    hashes, clouds = {}, {}
    for i, (t, period, az, rpm, ranges) in enumerate(
        accepted(captures, read(grid), name, hashes, Counter())
    ):
        if i >= len(times) or times[i] != t:
            raise ValueError("Clock changed")
        if i not in needed:
            continue
        dense = np.column_stack([az, rpm, ranges])
        q, _ = sample_cloud(dense, period, poses[i - 1], poses[i])
        cloud = (q - poses[i, :3, 3]) @ poses[i, :3, :3]
        clouds[i] = cloud
    if hashes != receipt["captures"] or clouds.keys() != needed:
        raise ValueError("Capture changed")
    settings = read(alternatives) if alternatives else {"baseline": {}}
    for arm, delta in settings.items():
        if set(delta) - {
            "peaks",
            "coarse_m",
            "smooth_m",
            "yaw_step_deg",
            "voxel_m",
            "train_max",
            "iterations",
            "widths_m",
        }:
            raise ValueError("Changing acceptance rules is not a grid test")
        destination = root / (f"gaps-{arm}.json" if alternatives else "gaps.json")
        results = evaluate(groups, clouds, poses, link | delta, cfg)
        with destination.open("x") as out:
            json.dump(
                dict(
                    review_only=True,
                    arm=arm,
                    config_sha256=digest(recipe),
                    alternative_sha256=digest(alternatives) if alternatives else None,
                    links_sha256=digest(links),
                    source_sha256=digest(source),
                    checks=results,
                ),
                out,
                indent=2,
                allow_nan=False,
            )


def evaluate(groups, clouds, poses, link, cfg):
    scans = {}
    for i, cloud in clouds.items():
        view = raised(cloud, link)
        if not view or len(view[0]) < 2 * link["min_points"]:
            raise ValueError("Insufficient support at reset")
        points, r, h = view
        p = np.random.default_rng(link["seed"]).permutation(points)
        scans[i] = (cloud, basis(r, [0, 0, h]), (surfaces(p[::2]), cKDTree(p[1::2])))
    return list(check(groups, scans, poses, link, cfg))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "captures", "root"):
        parser.add_argument(key, type=Path)
    parser.add_argument("--alternatives", type=Path)
    a = parser.parse_args()
    run(a.config, a.captures, a.root, a.alternatives)
