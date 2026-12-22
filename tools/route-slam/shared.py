"""Check proposed shared intersections with blind cross-date sweep retrieval."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from links import compare, raised, surfaces
from junctions import read
from replay import digest, require_digest
from probe import sample_cloud


def scenes(root, raw, name, cfg, settings):
    path = raw / (name + ".npz")
    require_digest(path, read(path.with_suffix(".json"))["poses_sha256"])
    with np.load(path) as z:
        data = dict(z)
    saved, times = data["saved"], data["times"]
    visits = read(root / "located" / (name + ".json"))
    if (
        not visits.get("review_only")
        or visits["config_sha256"] != cfg["visit_config"][name]
    ):
        raise ValueError("Unexpected source visits")
    records = visits["visits"]
    if len({v["node"] for v in records}) != len(records):
        raise ValueError("Use a single visit per node for this comparison")
    cases = {}
    for visit in records:
        for j in np.argsort(abs(times[saved] - visit["t_s"])):
            f = saved[j]
            if abs(times[f] - visit["t_s"]) > cfg["max_time_s"]:
                break
            if not f or times[f] - times[f - 1] >= 0.15:
                continue
            a, b = data["offsets"][j : j + 2]
            pose = data["forward"][f]
            q, _ = sample_cloud(
                data["dense"][a:b], data["periods"][f], data["forward"][f - 1], pose
            )
            cloud = (q - pose[:3, 3]) @ pose[:3, :3]
            result = raised(cloud, settings)
            if not result or len(result[0]) < 2 * settings["min_points"]:
                continue
            pts = np.random.default_rng(settings["seed"]).permutation(result[0])
            cases[visit["node"]] = (
                cloud,
                pts[1::2],
                (surfaces(pts[::2]), cKDTree(pts[1::2])),
                int(f),
            )
            break
    return cases


def retrieve(source, target, settings, cfg):
    for node in sorted(set(source) & set(target)):
        cloud, test, _, index = source[node]
        result = compare(cloud, {k: v[2] for k, v in target.items()}, settings)
        fit = result["fits"][node]
        if "rotation" in fit:
            q = test @ np.array(fit["rotation"]).T + fit["translation"]
            d = target[node][2][1].query(q)[0]
            result["fractions"] = [
                np.mean(d < threshold) for threshold in cfg["distance_m"]
            ]
        result.update(
            node=node,
            source_frame=index,
            target_frame=target[node][3],
            consistent=bool(result["passed"] and result["winner"] == node),
        )
        yield result


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "raw", "root"):
        p.add_argument(key, type=Path)
    a = p.parse_args()
    cfg = read(a.config)
    cfg["visit_config"] = {}
    for filename in ("located.json", "fillmore.json"):
        path = a.config.with_name(filename)
        cfg["visit_config"].update(
            {name: digest(path) for name in read(path)["endpoints"]}
        )
    recipe = a.config.with_name("links.json")
    settings = read(recipe)
    pairs = [scenes(a.root, a.raw, name, cfg, settings) for name in cfg["legs"]]
    rows = []
    for source, target in [pairs, pairs[::-1]]:
        print(len(source), len(target), flush=True)
        cases = list(retrieve(source, target, settings, cfg))
        for row in cases:
            print(
                row["node"],
                row["winner"],
                row["consistent"],
                row.get("fractions"),
                flush=True,
            )
        rows.append(cases)
    with (a.root / "shared.json").open("x") as f:
        json.dump(
            dict(
                review_only=True,
                config_sha256=digest(a.config),
                links_sha256=digest(recipe),
                legs=cfg["legs"],
                eligible=[sorted(v) for v in pairs],
                comparisons=rows,
            ),
            f,
            allow_nan=False,
            indent=2,
        )
