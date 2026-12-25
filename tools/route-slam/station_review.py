"""Emit an optional Gerardus overlay without overwriting the original odometry."""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

from gaps import basis
from junctions import read
from replay import digest, require_digest
from road_motion import level
from station_fit import retrieve
from station_search import load


def relative(row, view):
    """From the moving sensor at turn end to the stationary sensor, including height."""
    _, b, h = view
    source = basis(row["b"], [0, 0, row["h"]])
    target = basis(b, [0, 0, h])
    return np.linalg.inv(target) @ basis(row["r"], row["t"]) @ source


def consistent(a, b, poses, cfg):
    # Both observations must predict the same relative motion within one leg.
    if a["leg"] != b["leg"] or a["ref"] != b["ref"] or a["index"] == b["index"]:
        return False
    if abs(a["ms"] - b["ms"]) > cfg["confirm_window_s"] * 1000:
        return False
    observed = np.linalg.inv(a["local"]) @ b["local"]
    actual = np.linalg.inv(poses[a["index"]]) @ poses[b["index"]]
    error = np.linalg.inv(actual) @ observed
    return (
        np.linalg.norm(error[:3, 3]) <= cfg["confirm_m"]
        and np.degrees(Rotation.from_matrix(error[:3, :3]).magnitude())
        <= cfg["confirm_deg"]
    )


def position(meta, local, normal):
    if meta["state"] not in (4, 5):
        raise ValueError("Unplaced reference")
    world = Rotation.from_quat(meta["q"]).as_matrix()
    east, north, _ = world @ local[:3, 3]
    forward = world @ local[:3, :3] @ level(normal).T[:, 1]
    # Use the browser's local metre convention over the short sensor lever arm.
    return dict(
        lat=meta["lat"] + north / 111320,
        lon=meta["lon"] + east / (111320 * np.cos(np.radians(meta["lat"]))),
        headingDeg=np.degrees(np.arctan2(forward[0], forward[1])) % 360,
    )


def split(candidates, step):
    """One visit per physical station. Decide roles without looking at map errors."""
    if step < 2:
        raise ValueError("At least one fitting station per check")
    by_site = {}
    for row in sorted(candidates, key=lambda r: (-r["support"], r["ms"])):
        by_site.setdefault(row["site"], row)
    legs = defaultdict(list)
    for row in sorted(by_site.values(), key=lambda r: r["ms"]):
        legs[row["leg"]].append(row)
    picks = []
    for rows in legs.values():
        for i, row in enumerate(rows, 1):
            hold = i % step == 0 and (i < len(rows) or len(rows) == 2)
            picks.append(dict(row, checkOnly=hold, useHeading=not hold))
    return picks


def nominations(checks, d, motion, refs, cfg):
    rows = np.vstack([leg["samples"] for leg in motion["legs"]])
    ends = np.cumsum([len(leg["samples"]) for leg in motion["legs"]])
    passed = []
    for row in checks:
        if not row["passed"]:
            continue
        k = row["ref"]
        meta, view = refs[k]
        if meta["state"] not in (4, 5):
            continue
        i = int(d["saved"][row["j"]])
        passed.append(
            dict(
                ref=k,
                leg=int(np.searchsorted(ends, i, side="right")) + 1,
                ms=int(rows[i, 0]),
                index=i,
                local=relative(row, view),
                support=row["support"],
            )
        )
    result = []
    for a in passed:
        if not any(consistent(a, b, d["forward"], cfg) for b in passed):
            continue
        meta = refs[a["ref"]][0]
        result.append(
            dict(
                site=meta["site"],
                label=meta["label"],
                leg=a["leg"],
                record=meta["record"],
                state=meta["state"],
                support=a["support"],
                ms=a["ms"],
                kind="intersection",
                **position(meta, a["local"], motion["normal"])
            )
        )
    return result


def rejected(rows, checked, refs, ms, cfg):
    """Include times for review. Never give a rejected location to the map."""
    verified = {row["j"]: row for row in checked}
    leads = []
    for row in rows:
        if row["support"] < cfg["min_support"]:
            continue
        j = row["j"]
        check = verified[j]
        if check["passed"]:
            continue
        if row["cross"] < cfg["min_cross"]:
            reason = "Weak second direction"
        elif row["train"] < cfg["min_ratio"] * row["rival"]:
            reason = "Competing poses"
        elif row["cells"] < cfg["min_shared_cells"]:
            reason = "Too little shared area"
        else:
            reason = "Ambiguous station"
        leads.append(
            dict(
                ms=int(ms[j]),
                label=refs[row["ref"]][0]["label"],
                support=row["support"],
                reason=reason,
            )
        )
    return leads


def overlay(config, volume, cache, review, folders, output):
    cfg, _, d, motion, refs = load(config, volume, cache, review)
    ms = np.vstack([leg["samples"] for leg in motion["legs"]])[d["saved"], 0]
    summary = []
    winners = []
    for folder in folders:
        receipt = read(folder / "search.json")
        recipe = next(
            f
            for f in config.parent.glob("stations*.json")
            if digest(f) == receipt["recipe"]
        )
        arm = read(recipe)
        for key in (
            "review_sha256",
            "sweeps_sha256",
            "hold_every",
            "confirm_m",
            "confirm_deg",
            "confirm_window_s",
        ):
            if arm[key] != cfg[key]:
                raise ValueError("Incompatible station search")
        hits = retrieve(folder, recipe, refs)
        report = read(folder / "verification.json")
        require_digest(folder / "search.json", report["search"])
        require_digest(folder / "refined.json", report["refined"])
        checked = report["drive"]
        picks = nominations(checked, d, motion, refs, arm)
        winners.extend(picks)
        summary.append(
            dict(
                recipe=recipe.stem,
                sha256=digest(folder / "verification.json"),
                sweeps=int((hits[:, :, 0, 0].max(axis=1) > 0).sum()),
                checked=len(checked),
                repeated=len(set(p["site"] for p in picks)),
                rejected=rejected(
                    read(folder / "refined.json"), checked, refs, ms, arm
                ),
            )
        )
    # Do not let two competing identities at the same time enter the route.
    picks = split(
        [
            p
            for p in winners
            if not any(
                q["site"] != p["site"]
                and abs(q["ms"] - p["ms"]) <= 1000 * cfg["confirm_window_s"]
                for q in winners
            )
        ],
        cfg["hold_every"],
    )
    motion["station_review"] = dict(
        arms=summary,
        anchors=picks,
        sites=len({m["site"] for m, _ in refs if m["state"]}),
        references=len(refs),
    )
    with output.open("x") as f:
        json.dump(motion, f, separators=(",", ":"), allow_nan=False)
    print(digest(output), summary, len(picks), "stations")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for k in ("config", "volume", "cache", "review", "output"):
        p.add_argument(k, type=Path)
    p.add_argument("folders", type=Path, nargs="+")
    a = p.parse_args()
    overlay(a.config, a.volume, a.cache, a.review, a.folders, a.output)
