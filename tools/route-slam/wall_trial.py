"""Derive provisional position picks for a separate wall ambiguity sensitivity test."""

import argparse
import json
from pathlib import Path

import numpy as np

from corridor_walls import consensus
from junctions import read
from replay import require_digest


def trial_position(window, anchor, cfg):
    """Keep the split, grid and geometric checks. Reassess only score separation."""
    fits = [
        {
            key: dict(
                row,
                passed=bool(
                    row["separation"] >= cfg["min_separation"]
                    and row["held"] >= cfg["min_test_fraction"]
                    and row["cross"] >= cfg["min_cross_fraction"]
                ),
            )
            for key, row in trial.items()
        }
        for trial in window["trials"]
    ]
    pose = consensus(fits, cfg)
    if pose is None:
        return None
    east, north, _ = pose
    # Same short-offset convention as the Captures map. No yaw observation.
    return dict(
        ms=window["ms"],
        lat=anchor["lat"] + north / 111320,
        lon=anchor["lon"] + east / (111320 * np.cos(np.radians(anchor["lat"]))),
        label=f'Wall trial · {window["road"]} · {window["ms"]/1000:.1f} s',
        kind="position",
        headingDeg=0,
        useHeading=False,
        checkOnly=False,
    )


def picks(config, fit, evidence):
    cfg = read(config)
    require_digest(evidence, cfg["walls_sha256"])
    walls = read(evidence)
    wall_cfg = config.with_name("corridor-walls.json")
    require_digest(wall_cfg, walls["config"])
    base = read(config.with_name("station-corridor.json"))
    require_digest(fit, base["fit_sha256"])
    (leg,) = [r for r in read(fit)["legs"] if r["leg"] == base["leg"]]
    by_time = {p["ms"]: p for p in leg["poses"]}
    settings = {**read(config.with_name("intersections.json")), **read(wall_cfg), **cfg}
    candidates = [
        trial_position(w, by_time[w["ms"]], settings) for w in walls["windows"]
    ]
    return {
        name: [p for p in candidates if p and p["ms"] <= stop * 1000]
        for name, stop in cfg["cutoffs_s"].items()
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "fit", "evidence"):
        parser.add_argument(key, type=Path)
    args = parser.parse_args()
    print(json.dumps(picks(args.config, args.fit, args.evidence), allow_nan=False))
