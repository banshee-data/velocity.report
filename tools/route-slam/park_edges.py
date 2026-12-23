"""Sensitivity to paired road edges inferred from street lines through the park."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from corridor_walls import match
from corridors import local_roads, road_segments
from edge_extract import inputs
from junctions import apply, densify, lattice, read, rotate
from outline_anchors import candidate, spaced
from outline_drive import windows
from replay import digest, require_digest


def parallel(lines, width):
    vector = lines[:, 1] - lines[:, 0]
    shift = width * (vector @ rotate(90)) / np.linalg.norm(vector, axis=1)[:, None]
    return np.concatenate((lines + shift[:, None, :], lines - shift[:, None, :]))


def side_support(points, lines, pose, cfg):
    dense, _ = densify(lines)
    d, idx = cKDTree(dense).query(apply(lattice(points, cfg["voxel_m"]), pose))
    ids = idx[d <= cfg["wall_distance_m"]]
    fraction = np.sum(ids < len(dense) // 2) / max(1, len(ids))
    return min(fraction, 1 - fraction), len(ids)


def evaluate(window, path, samples, clouds, lines, reserved, cfg):
    j, ids, travel = window
    ms = int(samples[j, 0])
    if len(ids) < cfg["min_sweeps"] or ms in reserved:
        return []
    centre = path[j]
    parts = [clouds[i] for i in ids]
    points = np.vstack(parts) - centre
    if not len(points):
        return []
    radius = (
        np.linalg.norm(points, axis=1).max()
        + max(cfg["half_widths_m"])
        + max(a[3] + 4 * a[1] for a in cfg["arm"].values())
    )
    local = lines[
        (
            (lines.min(axis=1) < centre + radius)
            & (lines.max(axis=1) > centre - radius)
        ).all(axis=1)
    ]
    if not len(local):
        return []
    results = []
    for width in cfg["half_widths_m"]:
        edge = parallel(local, width)
        row = dict(
            ms=ms,
            leg=3,
            distance_m=travel,
            sweeps=len(parts),
            centre=centre.tolist(),
            width=width,
        )
        row.update(match(parts, edge, centre, cfg))
        if row["consensus"] is not None:
            row["side"], row["hits"] = side_support(
                points, edge - centre, row["consensus"], cfg
            )
        results.append(row)
    return results


def select(rows, cfg):
    possible = []
    for trials in rows:
        for row in trials:
            if row.get("side", 0) < cfg["min_side_fraction"]:
                continue
            pin = candidate(row, cfg)
            if pin and np.linalg.norm(pin["shift"]) <= cfg["max_shift_m"]:
                pin.update(
                    halfWidth=row["width"],
                    counts={"MODEL": row["hits"]},
                    label=f'Inferred edge · {row["ms"]/1000:.1f} s',
                )
                possible.append(pin)
    return spaced(possible, cfg, False)


def run(args):
    parent = args.config.with_name
    _, paths, cfg = inputs(parent("edge-extraction.json"), args.base)
    cfg.update(read(parent("edge-fit.json")))
    cfg.update(read(args.config))
    require_digest(args.evidence / "angled.edges.motion.json", cfg["combined_sha256"])
    review = read(args.evidence / "angled.edges.motion.json")
    cross = review["crossing_review"]
    outline = cross["outlines"]
    edge = outline["edges"]
    require_digest(parent("edge-fit.json"), edge["recipe"])
    require_digest(parent("edge-extraction.json"), edge["extraction"])
    require_digest(args.evidence / "scores.json", edge["scores"])
    require_digest(
        args.evidence / "steps.npz", read(args.evidence / "scores.json")["steps"]
    )
    require_digest(args.base / "outline-scores.json", outline["scores"])
    hashes, records = {}, {}
    for token in read(args.base / "outline-scores.json")["tiles"]:
        file = args.volume / cfg["reference"] / "streets/l13" / (token + ".json")
        if file.exists():
            hashes[token] = digest(file)
            for s in read(file)["segments"]:
                if s["active"] and s.get("streetname") in cfg["roads"]:
                    records[s["cnn"]] = s
    lines, _ = road_segments(local_roads(records, cfg["origin"]))
    path = paths[2][0]
    samples = np.array(review["legs"][2]["samples"])
    reserved = {
        p["ms"] for p in cross["anchors"] + outline["strong"] + edge["combined"]
    }
    with np.load(args.evidence / "steps.npz") as data:
        rows = data["rows"]
        points = data["points"].astype(float)
    offsets = np.cumsum(np.r_[0, rows[:, 2].astype(int)])
    lo, hi = cfg["interval_s"]
    clouds = {
        int(rows[i, 1]): points[offsets[i] : offsets[i + 1]]
        for i in np.flatnonzero(rows[:, 0] == 2)
        if lo <= samples[int(rows[i, 1]), 0] / 1000 <= hi
    }
    jobs = [w for w in windows(path, clouds, cfg) if w[1]]
    print(
        len(records), "streets", len(jobs), "windows", len(clouds), "sweeps", flush=True
    )
    with ThreadPoolExecutor(max_workers=3) as pool:
        tested = list(
            pool.map(
                lambda w: evaluate(w, path, samples, clouds, lines, reserved, cfg), jobs
            )
        )
    with args.scores.open("x") as f:
        json.dump(
            dict(recipe=digest(args.config), tiles=hashes, windows=tested),
            f,
            allow_nan=False,
        )
    pins = select(tested, cfg)
    print(
        "accepted",
        [(p["ms"], p["halfWidth"], round(p["support"], 3)) for p in pins],
        flush=True,
    )
    edge["model"] = dict(
        recipe=digest(args.config),
        scores=digest(args.scores),
        windows=len(jobs),
        pins=pins,
    )
    with args.output.open("x") as f:
        json.dump(review, f, allow_nan=False, separators=(",", ":"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "volume", "base", "evidence", "scores", "output"):
        parser.add_argument(key, type=Path)
    run(parser.parse_args())
