"""Test interpolated horizontal corrections at omitted crossings before using them."""

import argparse
import json
from pathlib import Path

import numpy as np

from audit import screened
from junctions import read
from replay import digest


def trial(rows, settings, cfg):
    if len(rows) < 3:
        return []
    centres = np.asarray([r["centre"] for r in rows])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(centres, axis=0), axis=1))]
    nodes = np.asarray([r["node"] for r in rows])
    eligible = np.asarray([screened(r["arms"], settings)[0] for r in rows])
    delta = np.asarray(
        [
            r["arms"]["fine"]["pose"][:2] if ok else [np.nan, np.nan]
            for ok, r in zip(eligible, rows, strict=True)
        ]
    )
    out = []
    for i in np.flatnonzero(eligible):
        # Keep the target and all visits to that same node out of the fit.
        # Exclude nearby views too. The widest half-window is 36 m.
        usable = (
            eligible
            & (nodes != nodes[i])
            & (np.abs(along - along[i]) > cfg["exclude_m"])
        )
        left = np.flatnonzero(usable & (along < along[i]))
        right = np.flatnonzero(usable & (along > along[i]))
        if not len(left) or not len(right):
            continue
        a, b = left[-1], right[0]
        if nodes[a] == nodes[b]:
            continue
        width = along[b] - along[a]
        if width > max(cfg["max_span_m"]):
            continue
        u = (along[i] - along[a]) / width
        correction = (1 - u) * delta[a] + u * delta[b]
        out.append(
            dict(
                node=str(nodes[i]),
                t_s=rows[i]["t_s"],
                span_m=width,
                bracket=[str(nodes[a]), str(nodes[b])],
                prediction_m=correction.tolist(),
                before_m=np.linalg.norm(delta[i]),
                after_m=np.linalg.norm(correction - delta[i]),
            )
        )
    return out


def stats(rows, cfg):
    for span in cfg["max_span_m"]:
        kept = [r for r in rows if r["span_m"] <= span]
        if kept:
            a = np.array([r["before_m"] for r in kept])
            b = np.array([r["after_m"] for r in kept])
            print(
                span,
                len(kept),
                np.round(
                    [
                        np.median(a),
                        np.median(b),
                        np.percentile(a, 90),
                        np.percentile(b, 90),
                    ],
                    3,
                ),
                int((a - b > cfg["minimum_improvement_m"]).sum()),
                int((b - a > cfg["minimum_improvement_m"]).sum()),
            )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("root", type=Path)
    a = p.parse_args()
    settings = read(a.config.with_name("intersections.json"))
    cfg = read(a.config)
    data = {}
    for directory, recipe, key in [
        ("crossings", "intersections", "routes"),
        ("located", "located", "endpoints"),
        ("located", "fillmore", "endpoints"),
    ]:
        path = a.config.with_name(recipe + ".json")
        for name in read(path)[key]:
            file = a.root / directory / (name + ".json")
            visits = read(file)
            if not visits.get("review_only") or visits["config_sha256"] != digest(path):
                raise ValueError("Unexpected visit file")
            results = trial(visits["visits"], settings, cfg)
            data[name] = dict(source=digest(file), checks=results)
            print(name)
            stats(results, cfg)
    print("All")
    stats([row for v in data.values() for row in v["checks"]], cfg)
    with (a.root / "interpolation.json").open("x") as f:
        json.dump(
            dict(review_only=True, config_sha256=digest(a.config), cases=data),
            f,
            allow_nan=False,
            indent=2,
        )
