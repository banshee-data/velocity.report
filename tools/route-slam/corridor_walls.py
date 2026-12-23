"""Separate footprint check on mid-block scans. These are never station matches."""

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np

from junctions import features, lattice, read, register, xy
from replay import digest, require_digest
from road_motion import level
from stream import accepted, points


def walls(root, tiles, origin):
    outlines, hashes = {}, {}
    for name in tiles:
        path = root / (name + ".json")
        hashes[name] = digest(path)
        for row in read(path)["footprints"]:
            outlines[row["id"]] = [p[0] for p in row["polygons"] if p]
    rings = [np.array(r) for group in outlines.values() for r in group if len(r) > 1]
    segments = np.concatenate([np.stack((r[:-1], r[1:]), axis=1) for r in rings])
    lines = xy(segments.reshape(-1, 2), origin).reshape(-1, 2, 2)
    return lines[np.linalg.norm(lines[:, 1] - lines[:, 0], axis=1) > 0.01], hashes


def project(scan, up, position, yaw, minimum, cfg):
    """Interpolate over one complete sweep before projecting vertical surfaces."""
    az, ranges, rpm, period = scan
    cloud, dt = points(
        (az, np.where(ranges >= minimum / 0.004, ranges, 0), rpm, period)
    )
    local = cloud @ up.T
    f = np.clip(dt / period, 0, 1)
    theta = yaw[0] + f * (yaw[1] - yaw[0])
    c, s = np.cos(theta), np.sin(theta)
    x, y = local[:, :2].T
    local[:, :2] = np.column_stack((x * c - y * s, x * s + y * c)) + f[:, None] * (
        position[1] - position[0]
    )
    return features(local, cfg)[0] + position[0]


def consensus(fits, cfg):
    """Require both grids to pass with both assignments of alternating rotations."""
    if len(fits) != 2 or any(set(f) != set(cfg["arm"]) for f in fits):
        return
    rows = [v for f in fits for v in f.values()]
    if not all(r["passed"] for r in rows):
        return
    p = np.array([r["pose"] for r in rows])
    if (
        np.ptp(p[:, 2]) <= cfg["yaw_agreement_deg"]
        and np.linalg.norm(p[None, :, :2] - p[:, None, :2], axis=2).max()
        <= cfg["pose_agreement_m"]
    ):
        return np.median(p, axis=0).tolist()


def match(parts, lines, centre, cfg):
    low = np.empty((0, 2))
    sides = [lattice(np.vstack(parts[i::2]) - centre, cfg["voxel_m"]) for i in range(2)]
    radius = max(np.linalg.norm(side, axis=1).max(initial=0) for side in sides)
    radius += max(a[3] + 4 * a[1] for a in cfg["arm"].values())
    delta = lines - centre
    nearby = delta[
        ((delta.min(axis=1) < radius) & (delta.max(axis=1) > -radius)).all(axis=1)
    ]
    trials = [register(a, b, low, nearby, [], cfg) for a, b in (sides, sides[::-1])]
    return dict(
        cells=list(map(len, sides)), trials=trials, consensus=consensus(trials, cfg)
    )


def check(args):
    parent = args.config.with_name
    cfg = {**read(parent("intersections.json")), **read(args.config)}
    base = read(parent("station-corridor.json"))
    require_digest(args.fit, base["fit_sha256"])
    require_digest(args.review, cfg["review_sha256"])
    motion = read(args.review)
    grid = parent("grid-85.json")
    require_digest(grid, motion["config_sha256"])
    leg = base["leg"]
    rows = np.array(motion["legs"][leg - 1]["samples"])
    (track,) = [r["poses"] for r in read(args.fit)["legs"] if r["leg"] == leg]
    if not np.array_equal(rows[:, 0], [p["ms"] for p in track]):
        raise ValueError("Unexpected pose times")
    positions = xy([[p["lon"], p["lat"]] for p in track], cfg["origin"])
    yaw = np.unwrap(np.radians([-p["headingDeg"] for p in track]))
    windows = [
        (name, a, b) for name, spans in cfg["windows_s"].items() for a, b in spans
    ]
    groups = [[] for _ in windows]
    start = sum(len(part["samples"]) for part in motion["legs"][: leg - 1])
    up = level(np.asarray(motion["normal"]))
    hashes, drops = {}, Counter()
    count = 0
    for i, (_, period, az, rpm, ranges) in enumerate(
        accepted(args.directory, read(grid), "last", hashes, drops)
    ):
        count += 1
        j = i - start
        if (
            i % cfg["stride"]
            or j <= 0
            or j >= len(rows)
            or rows[j, 0] - rows[j - 1, 0] > cfg["max_gap_ms"]
        ):
            continue
        for k, (name, a, b) in enumerate(windows):
            if a * 1000 <= rows[j, 4] and rows[j, 0] <= b * 1000:
                groups[k].append(
                    project(
                        (az, ranges, rpm, period),
                        up,
                        positions[j - 1 : j + 1],
                        yaw[j - 1 : j + 1],
                        cfg["min_range_m"][name],
                        cfg,
                    )
                )
    if hashes != motion["captures"] or count != motion["accepted"]:
        raise ValueError("Capture changed")
    lines, tiles = walls(
        args.volume / cfg["reference"] / "footprints/l13", cfg["tiles"], cfg["origin"]
    )
    results = []
    for (name, a, b), group in zip(windows, groups, strict=True):
        if len(group) < 2:
            raise ValueError("Insufficient rotations")
        mid = np.argmin(np.abs(rows[:, 0] - 500 * (a + b)))
        result = match(group, lines, positions[mid], cfg)
        print(name, a, b, len(group), result["cells"], result["consensus"], flush=True)
        results.append(
            dict(road=name, ms=track[mid]["ms"], sweeps=len(group), **result)
        )
    with args.output.open("x") as f:
        json.dump(
            dict(config=digest(args.config), tiles=tiles, windows=results),
            f,
            allow_nan=False,
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "volume", "directory", "review", "fit", "output"):
        parser.add_argument(key, type=Path)
    check(parser.parse_args())
