"""Extract low kerb and road-edge steps from the original moving sweeps."""

import argparse
from collections import Counter
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from junctions import lattice, read, xy
from outline_drive import eligible
from probe import fit_plane
from replay import digest, require_digest
from road_motion import level
from stream import accepted, points


def steps(cloud, height, cfg):
    """A short rise from nearby lower road returns, measured in the local plane."""
    band = cfg["floor_band_m"]
    # Height above the plane is only a broad gate. A cambered road can put
    # both sides of the same kerb above or below that plane.
    low = np.flatnonzero((height >= -band) & (height <= band))
    upper = np.flatnonzero((height >= -band) & (height <= band + cfg["step_m"][1]))
    if len(low) < 3 or not len(upper):
        return np.empty((0, 3))
    # Retain potential high points with two lower neighbours. Quantise only
    # the search for neighbours to avoid oversampling the nearest rings.
    xy_cells = np.floor(cloud[low, :2] / 0.08).astype(int)
    order = np.argsort(height[low])
    _, first = np.unique(xy_cells[order], axis=0, return_index=True)
    low = low[order[first]]
    tree = cKDTree(cloud[low, :2])
    dist, near = tree.query(
        cloud[upper, :2], k=10, distance_upper_bound=cfg["max_width_m"]
    )
    idx = low[np.minimum(near, len(low) - 1)]
    rise = height[upper, None] - height[idx]
    a, b = cfg["step_m"]
    valid = np.isfinite(dist) & (rise >= a) & (rise <= b)
    mask = valid.sum(axis=1) >= 2
    high = upper[mask]
    if not len(high):
        return np.empty((0, 3))
    bottom = idx[mask, valid[mask].argmax(axis=1)]
    return np.column_stack(((cloud[high, :2] + cloud[bottom, :2]) / 2, high))


def detect(scan, up, poses, angles, cfg, rng):
    az, ranges, rpm, period = scan
    valid = (ranges >= cfg["near_m"] / 0.004) & (ranges <= cfg["far_m"] / 0.004)
    xyz, dt = points((az, np.where(valid, ranges, 0), rpm, period))
    xyz = xyz @ up.T
    road = xyz[np.linalg.norm(xyz, axis=1) < cfg["floor_range_m"]]
    plane = fit_plane(road, rng)
    if plane is None or plane[0][2] < cfg["min_up"]:
        return np.empty((0, 2)), np.nan
    n, h, _ = plane
    edge = steps(xyz, xyz @ n + h, cfg)
    if not len(edge):
        return np.empty((0, 2)), h
    frac = np.clip(dt[edge[:, 2].astype(int)] / period, 0, 1)
    yaw = angles[0] + (angles[1] - angles[0]) * frac
    c, s = np.cos(yaw), np.sin(yaw)
    x, y = edge[:, :2].T
    world = (
        np.column_stack([x * c - y * s, x * s + y * c])
        + poses[0]
        + frac[:, None] * (poses[1] - poses[0])
    )
    return lattice(world, cfg["voxel_m"]), h


def load_paths(review, fit, origin):
    paths = []
    if len(review["legs"]) != len(fit["legs"]):
        raise ValueError("Incomplete outline fit")
    for i, (leg, row) in enumerate(zip(review["legs"], fit["legs"], strict=True)):
        poses = row["poses"]
        if row["leg"] != i + 1 or not np.array_equal(
            [p["ms"] for p in poses], np.asarray(leg["samples"])[:, 0]
        ):
            raise ValueError("Unexpected pose times")
        paths.append(
            (
                xy([[p["lon"], p["lat"]] for p in poses], origin),
                np.unwrap(np.radians([-p["headingDeg"] for p in poses])),
            )
        )
    return paths


def inputs(path, base):
    cfg = read(path)
    require_digest(base / "angled.outlines.motion.json", cfg["review_sha256"])
    require_digest(base / "strong.json", cfg["fit_sha256"])
    review = read(base / "angled.outlines.motion.json")
    parent = read(path.with_name("intersections.json"))
    return (
        review,
        load_paths(review, read(base / "strong.json"), parent["origin"]),
        {**parent, **cfg},
    )


def extract(args):
    review, paths, cfg = inputs(args.config, args.base)
    grid = args.config.with_name("grid-85.json")
    require_digest(grid, review["config_sha256"])
    checks = [r["ms"] for r in review["crossing_review"]["anchors"] if r["checkOnly"]]
    up = level(np.asarray(review["normal"]))
    legs = [np.asarray(leg["samples"]) for leg in review["legs"]]
    keep = [eligible(rows, checks, cfg) for rows in legs]
    offsets = np.cumsum([0] + list(map(len, legs)))
    hashes = {}
    rng = np.random.default_rng(cfg["seed"])
    rows, clouds = [], []
    count = 0
    for i, (_, period, az, rpm, ranges) in enumerate(
        accepted(args.directory, read(grid), "last", hashes, Counter())
    ):
        count += 1
        if not i % 1000:
            print(i, len(rows), sum(map(len, clouds)), flush=True)
        if i % cfg["stride"]:
            continue
        k = int(np.searchsorted(offsets, i, side="right") - 1)
        j = int(i - offsets[k])
        if not keep[k][j]:
            continue
        path, yaw = paths[k]
        edge, height = detect(
            (az, ranges, rpm, period),
            up,
            path[j - 1 : j + 1],
            yaw[j - 1 : j + 1],
            cfg,
            rng,
        )
        rows.append([k, j, len(edge), height])
        clouds.append(edge)
    if hashes != review["captures"] or count != review["accepted"]:
        raise ValueError("Capture changed")
    with args.output.open("xb") as f:
        np.savez_compressed(
            f,
            rows=rows,
            points=np.vstack(clouds).astype("f4"),
            recipe=digest(args.config),
            matcher=digest(args.config.with_name("intersections.json")),
        )
    print(
        "sweeps",
        len(rows),
        "height",
        np.nanpercentile(np.array(rows)[:, 3], [10, 50, 90]),
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "base", "directory", "output"):
        p.add_argument(key, type=Path)
    extract(p.parse_args())
