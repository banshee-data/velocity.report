"""Check the placed route against current stations and unplaced rival scans."""

import argparse
import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from junctions import read, xy
from links import raised
from replay import digest, require_digest
from station_checks import verifier
from station_review import nominations
from station_search import inputs, load, read_block, sweep


def rivals(root, placed, links):
    """No current decision means no geographic vote, even for a strong fit."""
    from gerardus.align.v1alpha1 import align_pb2 as pb

    seen = {m["points"] for m, _ in placed if m["state"]}
    names = {m["site"]: m["label"] for m, _ in placed}
    inventory, extra = [], []
    for path in sorted((root / "cells").glob("*.sqlite")):
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
            for site, key, header, blob, count in db.execute(
                "SELECT l16_token,scan_id,header,points_blob,point_count FROM scans ORDER BY scan_id"
            ):
                model = pb.ScanHeader.FromString(header).sensor_model
                h = blob.removeprefix("sha256:")
                info = dict(site=site, scan=key, points=h, model=model)
                inventory.append(info)
                if h in seen:
                    info["status"] = "covered"
                    continue
                seen.add(h)
                if model in ("canopy-synthetic", "apple-lidar-arkit"):
                    info["status"] = "outside scanner set"
                    continue
                cloud, _ = read_block(root, blob, count, key)
                view = raised(cloud, links)
                if view is None or len(view[0]) < links["min_points"]:
                    info["status"] = "no usable surface"
                    continue
                info["status"] = "rival"
                meta = dict(site=site, label=names.get(site, site), points=h, state=0)
                extra.append((meta, view))
    return inventory, extra


def locations(rows, origin):
    return xy([[p["lon"], p["lat"]] for p in rows], origin)


def coverage(poses, records, origin):
    """Nearest sampled vehicle position for each station, without the withheld picks."""
    path = locations(poses, origin)
    dist, index = cKDTree(path).query(locations(records, origin))
    return sorted(
        [
            dict(
                record=m["record"],
                label=m["label"],
                site=m["site"],
                distance_m=float(d),
                ms=poses[i]["ms"],
            )
            for m, d, i in zip(records, dist, index)
        ],
        key=lambda r: r["distance_m"],
    )


def selection(poses, times, records, origin, cfg):
    stamps = [p["ms"] for p in poses]
    if not stamps or np.any(np.diff(stamps) <= 0):
        raise ValueError("Invalid fitted clock")
    distances = cKDTree(locations(records, origin)).query(locations(poses, origin))[0]
    nearby = {ms for ms, d in zip(stamps, distances) if d <= cfg["radius_m"]}
    areas = {"route": coverage(poses, records, origin)}
    focus = set()
    for label, (start, end) in cfg["windows_s"].items():
        section = [p for p in poses if start * 1000 <= p["ms"] <= end * 1000]
        if not section:
            raise ValueError("No fitted poses for " + label)
        focus.update(p["ms"] for p in section)
        areas[label] = coverage(section, records, origin)
    selected = [j for j, ms in enumerate(times) if ms in nearby or ms in focus]
    if not selected:
        raise ValueError("No saved sweeps on the selected clock")
    return areas, selected


def run(args):
    cfg = read(args.config)
    require_digest(args.fit, cfg["fit_sha256"])
    (leg,) = [item for item in read(args.fit)["legs"] if item["leg"] == cfg["leg"]]
    city = read(args.config.with_name("intersections.json"))
    base = args.config.with_name("stations.json")
    _, links, d, motion, placed = load(base, args.volume, args.cache, args.review)
    samples = [item["samples"] for item in motion["legs"]]
    poses = leg["poses"]
    if [p["ms"] for p in poses] != [p[0] for p in samples[cfg["leg"] - 1]]:
        raise ValueError("Route clock differs from replay")
    times = np.vstack(samples)[d["saved"], 0].astype(int)
    records = [m for m, _ in placed if m["state"]]
    areas, selected = selection(poses, times, records, city["origin"], cfg)
    inventory, extra = rivals(args.volume / city["reference"], placed, links)
    refs = placed + extra
    print(
        len(inventory),
        "scans,",
        len(refs),
        "references,",
        len(selected),
        "sweeps",
        flush=True,
    )
    print({k: v[0] for k, v in areas.items()}, flush=True)
    result = dict(
        recipe=digest(args.config),
        inventory=inventory,
        coverage=areas,
        references=[m for m, _ in refs],
        arms={},
    )
    for (name, fingerprint), receipt in zip(
        cfg["searches"].items(), args.receipts, strict=True
    ):
        recipe = args.config.with_name(name + ".json")
        require_digest(receipt, fingerprint)
        prior = read(receipt)
        prior.pop("results")
        if prior != inputs(recipe, placed):
            raise ValueError("Reference set changed")
        arm = read(recipe)
        test = verifier(refs, links, arm)
        checks = []
        with ThreadPoolExecutor(max_workers=4) as pool:
            for j in selected:
                print(name, j, times[j], flush=True)
                checks.append(dict(test(pool, sweep(d, j)), j=j, ms=int(times[j])))
        repeated = nominations(checks, d, motion, refs, arm)
        result["arms"][name] = dict(checks=checks, repeated=repeated)
        print(name, "repeated", len(repeated), flush=True)
    with args.output.open("x") as f:
        json.dump(result, f, allow_nan=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("config", "volume", "cache", "review", "fit", "output"):
        parser.add_argument(arg, type=Path)
    parser.add_argument("receipts", nargs="+", type=Path)
    run(parser.parse_args())
