"""Search the whole angled recording for local outline matches, one leg at a time."""

import argparse
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from corridor_walls import match, project, walls
from junctions import read, rotate, xy
from park_check import distance
from replay import digest, require_digest
from road_motion import level
from stream import accepted


def seed_tracks(legs, poses, cfg):
    """Back-project the last fit for retrieval only. Never add a graph edge across a gap."""
    if not np.array_equal(legs[-1][:, 0], [p["ms"] for p in poses]):
        raise ValueError("Unexpected pose times")
    path = xy([[p["lon"], p["lat"]] for p in poses], cfg["origin"])
    yaw = np.unwrap(np.radians([-p["headingDeg"] for p in poses]))
    seeds = [(path, yaw)]
    for i in reversed(range(len(legs) - 1)):
        prev = legs[i]
        dt = legs[i + 1][0, 0] - prev[-1, 0]
        if not 0 < dt <= cfg["max_seed_gap_ms"]:
            raise ValueError("No defensible starting region across this gap")
        # Constant heading over the missing fraction of a second. Estimate
        # translation from the first observed velocity in the following leg.
        velocity = (path[1] - path[0]) / (legs[i + 1][1, 0] - legs[i + 1][0, 0])
        angle = yaw[0] - prev[-1, 3]
        path = (
            (prev[:, 1:3] - prev[-1, 1:3]) @ rotate(np.degrees(angle))
            + path[0]
            - velocity * dt
        )
        yaw = prev[:, 3] + angle
        seeds.insert(0, (path, yaw))
    return seeds


def nearby_tiles(directory, paths, cfg):
    route = np.concatenate(paths)
    names = []
    for file in sorted(directory.glob("*.json")):
        # Use the tile bounds before loading the often very large exterior rings.
        with file.open("rb") as f:
            header = f.read(512).split(b'"bbox":', 1)
        if len(header) != 2:
            raise ValueError("Missing tile bounds: " + file.name)
        a, b, c, d = json.loads(header[1].split(b"]", 1)[0] + b"]")
        corners = xy([[b, a], [d, c], [d, a], [b, c]], cfg["origin"])
        within = (route >= corners.min(axis=0) - cfg["tile_margin_m"]) & (
            route <= corners.max(axis=0) + cfg["tile_margin_m"]
        )
        if np.any(within.all(axis=1)):
            names.append(file.stem)
    if not names:
        raise ValueError("No footprint tiles")
    return names


def eligible(rows, checks, cfg):
    """Both ends of a sweep must be outside each reserved time interval."""
    ok = np.r_[False, np.diff(rows[:, 0]) <= cfg["max_gap_ms"]]
    for ms in checks:
        ok &= (rows[:, 0] < ms - cfg["exclude_ms"]) | (
            rows[:, 4] > ms + cfg["exclude_ms"]
        )
    return ok


def extract(args, motion, legs, seeds, cfg):
    grid = args.config.with_name("grid-85.json")
    require_digest(grid, motion["config_sha256"])
    hashes, drops = {}, Counter()
    checks = [r["ms"] for r in motion["crossing_review"]["anchors"] if r["checkOnly"]]
    up = level(np.asarray(motion["normal"]))
    keep = [eligible(rows, checks, cfg) for rows in legs]
    offsets = np.cumsum([0] + list(map(len, legs)))
    batches = [{} for _ in legs]
    count = 0
    for i, (_, period, az, rpm, ranges) in enumerate(
        accepted(args.directory, read(grid), "last", hashes, drops)
    ):
        count += 1
        if i % 1000 == 0:
            print("Rotation", i, flush=True)
        if i % cfg["stride"]:
            continue
        k = int(np.searchsorted(offsets, i, side="right") - 1)
        j = int(i - offsets[k])
        if not keep[k][j]:
            continue
        end = legs[k][j, 0]
        minimum = next(v for s, v in reversed(cfg["minimum_ranges"]) if end >= s * 1000)
        path, yaw = seeds[k]
        batches[k][j] = project(
            (az, ranges, rpm, period),
            up,
            path[j - 1 : j + 1],
            yaw[j - 1 : j + 1],
            minimum,
            cfg,
        )
    if hashes != motion["captures"] or count != motion["accepted"]:
        raise ValueError("Capture changed")
    return batches


def windows(path, indices, cfg):
    """Cover each metre once or twice. Retain even an unsupported window in the counts."""
    travel = distance(path)
    half = cfg["window_m"] / 2
    centres = np.arange(half, travel[-1], cfg["step_m"])
    if not len(centres):
        centres = [travel[-1] / 2]
    for mid in centres:
        ids = [j for j in indices if abs(travel[j] - mid) <= half]
        j = (
            min(ids, key=lambda t: abs(travel[t] - mid))
            if ids
            else int(np.argmin(abs(travel - mid)))
        )
        yield j, ids, float(travel[j])


def search(args):
    cfg = {
        **read(args.config.with_name("intersections.json")),
        **read(args.config.with_name("corridor-walls.json")),
        **read(args.config),
    }
    base = read(args.config.with_name("station-corridor.json"))
    require_digest(args.fit, base["fit_sha256"])
    require_digest(args.review, cfg["review_sha256"])
    motion = read(args.review)
    legs = [np.array(r["samples"]) for r in motion["legs"]]
    (fit,) = read(args.fit)["legs"]
    if fit["leg"] != len(legs) or motion["crossing_review"]["leg"] != len(legs):
        raise ValueError("Unexpected seed leg")
    seeds = seed_tracks(legs, fit["poses"], cfg)
    batches = extract(args, motion, legs, seeds, cfg)
    directory = args.volume / cfg["reference"] / "footprints/l13"
    tiles = nearby_tiles(directory, [p for p, _ in seeds], cfg)
    print("Tiles", len(tiles), "sweeps", list(map(len, batches)), flush=True)
    lines, hashes = walls(directory, tiles, cfg["origin"])
    runs = []
    for k, (samples, (path, _), clouds) in enumerate(
        zip(legs, seeds, batches, strict=True)
    ):
        settings = cfg if k == len(legs) - 1 else {**cfg, **cfg["early"]}

        def evaluate(item):
            j, ids, travel = item
            data = dict(
                leg=k + 1,
                ms=int(samples[j, 0]),
                distance_m=travel,
                centre=path[j].tolist(),
                sweeps=len(ids),
            )
            if len(ids) >= cfg["min_sweeps"]:
                data.update(match([clouds[i] for i in ids], lines, path[j], settings))
            return data

        with ThreadPoolExecutor(max_workers=3) as pool:
            for n, result in enumerate(
                pool.map(evaluate, windows(path, clouds, settings))
            ):
                runs.append(result)
                if n % 10 == 0:
                    print("leg", k + 1, "window", n, result["ms"], flush=True)
    products = dict(
        recipes={
            name: digest(args.config.with_name(name + ".json"))
            for name in [
                "outline-drive",
                "intersections",
                "station-corridor",
                "corridor-walls",
            ]
        },
        tiles=hashes,
        sweeps=list(map(len, batches)),
        windows=runs,
    )
    with args.output.open("x") as f:
        json.dump(products, f, allow_nan=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("config", "volume", "directory", "review", "fit", "output"):
        parser.add_argument(name, type=Path)
    search(parser.parse_args())
