"""Recheck the neighbourhood of every lead at uncached packet times."""

import argparse
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from junctions import read
from probe import sample_cloud
from replay import digest
from station_checks import verifier
from station_fit import retrieve
from station_search import load
from stream import accepted


def detail(config, volume, cache, review, folders, output):
    cfg = read(config)
    configs = [config.with_name(name + ".json") for name in cfg["arms"]]
    _, links, d, motion, refs = load(configs[0], volume, cache, review)
    cases = []
    for recipe, folder in zip(configs, folders, strict=True):
        retrieve(folder, recipe, refs)
        arm = read(recipe)
        for row in read(folder / "refined.json"):
            if row["support"] >= arm["min_support"]:
                cases.append((arm, row["j"], row["ref"]))
    want = {int(d["saved"][j] + k) for _, j, _ in cases for k in cfg["offsets"]}
    grid = config.with_name(cfg["grid"] + ".json")
    if digest(grid) != motion["config_sha256"]:
        raise ValueError("Different sweep recipe")
    folder = volume / "lidar/pcaps/s2/Captures"
    hashes, drops, clouds = {}, Counter(), {}
    for i, (time, period, az, rpm, ranges) in enumerate(
        accepted(folder, read(grid), cfg["session"], hashes, drops)
    ):
        if i not in want or not i or time - d["times"][i - 1] >= cfg["max_step_s"]:
            continue
        if time != d["times"][i] or period != d["periods"][i]:
            raise ValueError("Different sweep clock")
        pose = d["forward"][i]
        cloud, _ = sample_cloud(
            np.column_stack((az, rpm, ranges)), period, d["forward"][i - 1], pose
        )
        clouds[i] = (cloud - pose[:3, 3]) @ pose[:3, :3]
    if hashes != motion["captures"] or drops != motion["dropped"]:
        raise ValueError("Different recording")
    results = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for arm, j, r in cases:
            test = verifier(refs, links, arm)
            centre = int(d["saved"][j])
            for k in cfg["offsets"]:
                i = centre + k
                if (
                    i in clouds
                    and np.max(np.diff(d["times"][min(i, centre) : max(i, centre) + 1]))
                    <= cfg["max_step_s"]
                ):
                    print(j, k, flush=True)
                    results.append(
                        dict(test(pool, clouds[i]), centre=centre, frame=i, proposed=r)
                    )
    with output.open("x") as f:
        json.dump(
            dict(recipe=digest(config), hashes=hashes, results=results),
            f,
            allow_nan=False,
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for k in ("config", "volume", "cache", "review", "output"):
        p.add_argument(k, type=Path)
    p.add_argument("folders", type=Path, nargs="+")
    a = p.parse_args()
    detail(a.config, a.volume, a.cache, a.review, a.folders, a.output)
