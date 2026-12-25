"""Register observed road steps to city kerbs, alternative boundaries and islands."""

import argparse
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from corridor_walls import match
from edge_extract import inputs
from junctions import apply, densify, lattice, read, xy
from outline_anchors import candidate, spaced
from outline_drive import windows
from replay import digest, require_digest


def references(root, names, paths, cfg):
    """Keep the source layer so that median and island evidence remains visible."""
    route = cKDTree(np.vstack([p for p, _ in paths]))
    hashes, seen, lines, indices = {}, set(), [], []
    draw = {k: [] for k in cfg["layers"]}
    for name in names:
        if len(name) != 8 or any(c not in "0123456789abcdef" for c in name):
            raise ValueError("Unexpected tile name")
        path = root / (name + ".json")
        if not path.exists():
            continue
        hashes[name] = digest(path)
        for row in read(path)["kerbs"]:
            layer = row["layer"]
            if row["id"] in seen or layer not in draw:
                continue
            seen.add(row["id"])
            for coords in row["lines"]:
                if len(coords) < 2:
                    continue
                p = xy(coords, cfg["origin"])
                segments = np.stack([p[:-1], p[1:]], axis=1)
                length = np.linalg.norm(np.diff(p, axis=0), axis=1)
                keep = length > 0.01
                lines.append(segments[keep])
                indices.extend([cfg["layers"].index(layer)] * int(keep.sum()))
                if np.any(
                    route.query(segments.mean(axis=1))[0]
                    <= cfg["map_radius_m"] + length / 2
                ):
                    draw[layer].append(np.asarray(coords)[:, ::-1].round(7).tolist())
    if not lines:
        raise ValueError("No local road references")
    return np.vstack(lines), np.array(indices), hashes, draw


def support_by_layer(cloud, centre, shift, lines, groups, cfg):
    target, labels = [], []
    for i, name in enumerate(cfg["layers"]):
        dense, _ = densify(lines[groups == i] - centre)
        if len(dense):
            target.append(dense)
            labels.extend([name] * len(dense))
    observed = apply(lattice(cloud - centre, cfg["voxel_m"]), shift)
    d, ids = cKDTree(np.vstack(target)).query(observed)
    return dict(Counter(labels[k] for k in ids[d <= cfg["wall_distance_m"]]))


def score_leg(k, samples, path, clouds, lines, groups, reserved, cfg):
    def score(window):
        j, ids, travel = window
        centre = path[j]
        entry = dict(
            leg=k + 1,
            ms=int(samples[j, 0]),
            sweeps=len(ids),
            centre=centre.tolist(),
            distance_m=travel,
        )
        if len(ids) < cfg["min_sweeps"] or entry["ms"] in reserved:
            return entry
        parts = [clouds[i] for i in ids]
        if not sum(map(len, parts)):
            return entry
        points = np.vstack(parts)
        radius = np.linalg.norm(points - centre, axis=1).max() + max(
            v[3] + 4 * v[1] for v in cfg["arm"].values()
        )
        use = (
            (lines.min(axis=1) < centre + radius)
            & (lines.max(axis=1) > centre - radius)
        ).all(axis=1)
        entry["segments"] = int(use.sum())
        if not use.any():
            return entry
        entry.update(match(parts, lines[use], centre, cfg))
        if entry["consensus"] is not None:
            entry["counts"] = support_by_layer(
                points, centre, entry["consensus"], lines[use], groups[use], cfg
            )
        return entry

    with ThreadPoolExecutor(max_workers=3) as pool:
        return list(pool.map(score, windows(path, clouds, cfg)))


def choose(entries, cfg):
    possible = []
    for row in entries:
        pin = candidate(row, cfg)
        if pin is None or np.linalg.norm(pin["shift"]) > cfg["max_shift_m"]:
            continue
        pin["counts"] = row["counts"]
        pin["label"] = f'Road edge · leg {pin["leg"]} · {pin["ms"]/1000:.1f} s'
        possible.append(pin)
    return spaced(possible, cfg, False)


def search(args):
    extract = args.config.with_name("edge-extraction.json")
    review, paths, parent = inputs(extract, args.base)
    cfg = {**parent, **read(args.config)}
    with np.load(args.steps) as data:
        if str(data["recipe"]) != digest(extract) or str(data["matcher"]) != digest(
            args.config.with_name("intersections.json")
        ):
            raise ValueError("Step settings changed")
        rows = data["rows"]
        points = data["points"].astype(float)
    offsets = np.cumsum(np.r_[0, rows[:, 2].astype(int)])
    if offsets[-1] != len(points):
        raise ValueError("Step count changed")
    crossing = review["crossing_review"]
    outline = crossing["outlines"]
    reserved = {p["ms"] for p in crossing["anchors"] + outline["strong"]}
    scores = args.base / "outline-scores.json"
    require_digest(scores, outline["scores"])
    names = read(scores)["tiles"]
    lines, groups, hashes, draw = references(
        args.volume / cfg["reference"] / "kerbs/l13", names, paths, cfg
    )
    print(
        "tiles",
        len(hashes),
        "segments",
        len(lines),
        "lines",
        {k: len(v) for k, v in draw.items()},
        flush=True,
    )
    result = dict(
        recipe=digest(args.config),
        extraction=digest(extract),
        steps=digest(args.steps),
        tiles=hashes,
        missing=sorted(set(names) - set(hashes)),
        windows=[],
    )
    edge = dict(
        recipe=result["recipe"],
        extraction=result["extraction"],
        lines=draw,
        windows=[],
        combined=[],
        conservative=[],
    )
    for k, (path, _) in enumerate(paths):
        samples = np.array(review["legs"][k]["samples"])
        clouds = {
            int(rows[i, 1]): points[offsets[i] : offsets[i + 1]]
            for i in np.flatnonzero(rows[:, 0] == k)
        }
        entries = score_leg(k, samples, path, clouds, lines, groups, reserved, cfg)
        result["windows"].extend(entries)
        edge["windows"].append(len(entries))
        for key, settings in [
            ("combined", cfg),
            ("conservative", {**cfg, **cfg["strict"]}),
        ]:
            keep = choose(entries, settings)
            edge[key].extend(keep)
            print(
                k + 1,
                key,
                len(entries),
                len(keep),
                [round(p["ms"] / 1000, 1) for p in keep],
                flush=True,
            )
    with args.scores.open("x") as f:
        json.dump(result, f, allow_nan=False)
    edge["scores"] = digest(args.scores)
    outline["edges"] = edge
    payload = json.dumps(review, allow_nan=False, separators=(",", ":"))
    if (
        len(payload) > 16 * 1024**2
        or sum(len(line) for paths in draw.values() for line in paths) > 200000
    ):
        raise ValueError("Large overlay")
    print("bytes", len(payload))
    with args.output.open("x") as f:
        f.write(payload)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("config", "volume", "base", "steps", "scores", "output"):
        parser.add_argument(name, type=Path)
    search(parser.parse_args())
