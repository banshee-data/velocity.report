"""Select spaced outline observations without using crossing positions or errors."""

import argparse
import json
from collections import Counter
from itertools import combinations
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from corridor_walls import consensus
from junctions import read, xy
from replay import digest, require_digest


def latlon(point, origin):
    """Invert the local, zero-height projection over a small city area."""
    step = np.array([111320 * np.cos(np.radians(origin[0])), 111320])
    ll = np.array(origin[::-1], dtype=float)
    for _ in range(5):
        ll += (point - xy([ll], origin)[0]) / step
    if np.linalg.norm(point - xy([ll], origin)[0]) > 0.001:
        raise ValueError("Outside the local map")
    return np.round(ll[::-1], 9).tolist()


def candidate(window, cfg):
    fits = window.get("trials", [])
    rows = [v for f in fits for v in f.values()]
    if not rows:
        return
    support = min(r["held"] for r in rows)
    margin = min(r["separation"] for r in rows)
    cross = min(r["cross"] for r in rows)
    if (
        support < cfg["min_test_fraction"]
        or margin < cfg["min_separation"]
        or cross < cfg["min_cross_fraction"]
    ):
        return
    # Original pass flags use the strict margin. Re-evaluate the three tests
    # above before checking agreement across both grids and both sweep sets.
    pose = consensus(
        [{k: dict(v, passed=True) for k, v in f.items()} for f in fits], cfg
    )
    if pose is None or abs(pose[2]) > cfg["max_yaw_deg"]:
        return
    lat, lon = latlon(np.add(window["centre"], pose[:2]), cfg["origin"])
    return dict(
        ms=window["ms"],
        leg=window["leg"],
        lat=lat,
        lon=lon,
        support=support,
        separation=margin,
        cross=cross,
        sweeps=window["sweeps"],
        distance=window["distance_m"],
        shift=pose[:2],
    )


def spaced(items, cfg, early):
    """Require coherent offsets on unplaced legs and avoid counting adjacent windows twice."""
    selected = []

    def ranking(p):
        return p["support"] * min(p["separation"], cfg["margin_cap"])

    for item in sorted(items, key=lambda r: (-ranking(r), r["ms"])):
        if any(
            abs(item["distance"] - p["distance"]) < cfg["min_spacing_m"]
            for p in selected
        ):
            continue
        selected.append(item)
    if early:
        # Require a mutually compatible group. Do not use a single match to
        # orient an entire leg, or combine independent, conflicting solutions.
        chains = []
        for i, p in enumerate(selected):
            chain = [p]
            for q in selected[i + 1 :]:
                if all(
                    np.linalg.norm(np.subtract(q["shift"], r["shift"]))
                    <= cfg["early_slip_m"]
                    + cfg["early_slip_fraction"] * abs(q["distance"] - r["distance"])
                    for r in chain
                ):
                    chain.append(q)
            chains.append(chain)
        selected = max(chains, key=lambda q: (len(q), sum(map(ranking, q))), default=[])
        if len(selected) < 2:
            return []
    return sorted(selected, key=lambda r: r["ms"])


def strict_pair(candidates, cfg):
    """Find the highest joint support of two consistent, separated strict fits."""
    pairs = []
    for a, b in combinations(candidates, 2):
        distance = abs(a["distance"] - b["distance"])
        if distance < cfg["strict_pair_spacing_m"]:
            continue
        if (
            np.linalg.norm(np.subtract(a["shift"], b["shift"]))
            <= cfg["early_slip_m"] + cfg["early_slip_fraction"] * distance
        ):
            pairs.append([a, b])
    return max(pairs, key=lambda pair: sum(p["support"] for p in pair), default=[])


def outlines(root, hashes, anchors, cfg):
    if not anchors:
        return []
    tree = cKDTree(xy([[p["lon"], p["lat"]] for p in anchors], cfg["origin"]))
    seen = set()
    rings = []
    for name, sha in hashes.items():
        if len(name) != 8 or any(c not in "0123456789abcdef" for c in name):
            raise ValueError("Invalid footprint tile")
        file = root / (name + ".json")
        require_digest(file, sha)
        for row in read(file)["footprints"]:
            if row["id"] in seen:
                continue
            seen.add(row["id"])
            for polygon in row["polygons"]:
                if not polygon or len(polygon[0]) < 3:
                    continue
                ring = np.asarray(polygon[0])
                if tree.query(xy(ring, cfg["origin"]))[0].min() <= cfg["map_radius_m"]:
                    rings.append(ring[:, ::-1].round(7).tolist())
    return rings


def select(args):
    evidence = read(args.scores)
    for name in (
        "outline-drive",
        "intersections",
        "corridor-walls",
        "station-corridor",
    ):
        require_digest(args.config.with_name(name + ".json"), evidence["recipes"][name])
    cfg = {
        **read(args.config.with_name("intersections.json")),
        **read(args.config.with_name("corridor-walls.json")),
        **read(args.config),
    }
    cfg["margin_cap"] = cfg["min_separation"]
    require_digest(args.review, cfg["review_sha256"])
    review = read(args.review)
    crossings = review["crossing_review"]
    reserved = {p["ms"] for p in crossings["anchors"]}
    windows = evidence["windows"]
    counts = Counter(w["leg"] for w in windows)
    result = dict(
        recipe=digest(args.config),
        search=evidence["recipes"]["outline-drive"],
        scores=digest(args.scores),
        windows=[counts[i + 1] for i in range(len(review["legs"]))],
    )
    all_selected = {}
    for mode in ("strict", "strong", "exploratory"):
        selected = []
        settings = {**cfg, **cfg.get(mode, {})}
        for leg in sorted(counts):
            possible = [
                p
                for w in windows
                if w["leg"] == leg
                and w["ms"] not in reserved
                and (p := candidate(w, settings))
            ]
            keep = spaced(possible, cfg, leg != crossings["leg"])
            if leg != crossings["leg"] and not keep and "strict_pair_spacing_m" in cfg:
                strict = [
                    p
                    for w in windows
                    if w["leg"] == leg
                    and w["ms"] not in reserved
                    and (p := candidate(w, cfg))
                ]
                keep = strict_pair(strict, cfg)
                for p in keep:
                    p["strictPair"] = True
            print(mode, leg, len(possible), len(keep), flush=True)
            for p in keep:
                p["label"] = f'Outline · leg {leg} · {p["ms"]/1000:.1f} s'
                selected.append(p)
                all_selected[p["ms"]] = p
        result[mode] = selected
    root = args.volume / cfg["reference"] / "footprints/l13"
    result["buildings"] = outlines(
        root, evidence["tiles"], list(all_selected.values()), cfg
    )
    crossings["outlines"] = result
    data = json.dumps(review, allow_nan=False, separators=(",", ":"))
    if len(data) > 16 * 1024**2 or sum(map(len, result["buildings"])) > 200000:
        raise ValueError("Review exceeds browser limits")
    print(len(result["buildings"]), "outlines", len(data), "bytes")
    with args.output.open("x") as f:
        f.write(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("config", "volume", "review", "scores", "output"):
        parser.add_argument(name, type=Path)
    select(parser.parse_args())
