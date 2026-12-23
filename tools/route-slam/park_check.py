"""Compare the angled trajectory with two named roads using only the link for placement."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from corridors import Network, local_roads, road_segments, street_records
from junctions import apply, densify, read, rotate
from replay import digest, require_digest


def distance(p):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]


def interp(x, xp, p):
    return np.column_stack([np.interp(x, xp, c) for c in p.T])


def chain(records, keys):
    parts = []
    for key in keys:
        name, (line,) = records[str(abs(key))]
        piece = line if key > 0 else line[::-1]
        if parts and np.linalg.norm(parts[-1][-1] - piece[0]) > 1:
            raise ValueError(f"Disconnected chain at {name} {key}")
        parts.append(piece)
    return np.vstack(parts)


def rigid(source, target):
    """Least-squares translation and rotation at unit scale."""
    p = source - source.mean(0)
    q = target - target.mean(0)
    dot = (p * q).sum()
    cross = p[:, 0] @ q[:, 1] - p[:, 1] @ q[:, 0]
    if np.hypot(dot, cross) < 1e-6:
        raise ValueError("Insufficient baseline")
    angle = np.degrees(np.arctan2(cross, dot))
    return np.r_[target.mean(0) - source.mean(0) @ rotate(angle), angle]


def connector(track, turns, roads, cfg):
    """Pair equal fractions of each connecting road. Keep metric scale fixed."""
    d = distance(track)
    moving, fixed = [], []
    for lo, hi, line in zip(turns[1:3], turns[2:], roads[1:], strict=True):
        extent = distance(line)
        sample = np.arange(cfg["trim_m"], hi - lo - cfg["trim_m"], cfg["spacing_m"])
        if not len(sample):
            raise ValueError("Short connector")
        moving.append(interp(lo + sample, d, track))
        fixed.append(interp(sample / (hi - lo) * extent[-1], extent, line))
    return rigid(np.vstack(moving), np.vstack(fixed))


def metrics(q, tree, alternative, cfg):
    delta = tree.query(q)[0]
    other = alternative.query(q)[0]
    return dict(
        n=len(q),
        median_m=float(np.median(delta)),
        p90_m=float(np.percentile(delta, 90)),
        within=float(np.mean(delta <= cfg["radius_m"])),
        closer=float(np.mean(delta < other)),
        other_median_m=float(np.median(other)),
    )


def assess(rows, roads, trees, net, cfg):
    t = rows[:, 0] / 1000
    track = rows[:, 1:3]
    d = distance(track)
    seconds = cfg["turn_s"]
    if not t[0] <= seconds[0] < seconds[1] < seconds[2] < seconds[3] <= t[-1]:
        raise ValueError("Turn outside the selected leg")
    turns = np.interp(seconds, t, d)
    pose = connector(track, turns, roads, cfg)
    placed = apply(track, pose)
    starts = np.vstack([p[0] for p in roads] + [roads[-1][-1]])
    turn_error = np.linalg.norm(interp(turns, d, placed) - starts, axis=1)
    stats = {}
    for name, start, stop in zip(
        cfg["roads"], [turns[1], turns[3]], [turns[0], d[-1]], strict=True
    ):
        sep = np.arange(
            cfg["trim_m"], abs(stop - start) - cfg["trim_m"], cfg["spacing_m"]
        )
        if not np.any(sep <= cfg["near_m"]):
            raise ValueError(f"No near samples for {name}")
        samples = interp(start + np.sign(stop - start) * sep, d, placed)
        stats[name] = dict(
            near=metrics(samples[sep <= cfg["near_m"]], *trees[name], cfg),
            full=metrics(samples, *trees[name], cfg),
        )
    lo, hi = cfg["blind_s"]
    blind = net.search(rows[(t >= lo) & (t <= hi), 1:4])
    if "best" in blind:
        blind["turn_error_m"] = np.linalg.norm(
            apply(interp(turns[1:], d, track), blind["best"]["pose"]) - starts[1:],
            axis=1,
        ).tolist()
    return dict(
        pose=pose.tolist(),
        travel_m=np.diff(np.r_[turns, d[-1]]).tolist(),
        turns_m=turn_error.tolist(),
        roads=stats,
        blind=blind,
    )


def run(config, volume, review, folder):
    cfg = read(config)
    base = config.with_name("park-corridors.json")
    params = read(base)
    city = read(config.with_name("intersections.json"))
    require_digest(review, cfg["review_sha256"])
    rows = np.asarray(read(review)["legs"][cfg["leg"] - 1]["samples"])
    data, hashes = street_records(
        volume / city["reference"] / "streets/l13", params["layers"]
    )
    earlier = read(folder / "search/last.json")
    if hashes != earlier["files"] or digest(base) != earlier["config_sha256"]:
        raise ValueError("Street search inputs changed")
    records = local_roads(data, city["origin"])
    roads = [chain(records, cfg[k]) for k in ("jfk", "chain", "mlk")]
    chain(records, cfg["jfk"] + cfg["chain"] + cfg["mlk"])
    segments, labels = road_segments(records)
    if not np.isin(cfg["roads"], labels).all():
        raise ValueError("Missing named road")
    net = Network(segments, params)
    # Densify the full comparison network only near the named roads.
    roi = segments[np.isin(labels, cfg["roads"])].reshape(-1, 2)
    keep = (
        (segments.max(axis=1) >= roi.min(0) - 500)
        & (segments.min(axis=1) <= roi.max(0) + 500)
    ).all(1)
    local, names = segments[keep], labels[keep]
    trees = {
        name: [
            cKDTree(densify(local[mask], 0.5)[0])
            for mask in (names == name, names != name)
        ]
        for name in cfg["roads"]
    }
    result = dict(
        recipe=digest(config),
        network=digest(folder / "search/last.json"),
        lengths_m=[distance(r)[-1] for r in roads],
    )
    for label, side in [("forward", rows[:, :4]), ("reverse", rows[:, 4:])]:
        result[label] = assess(side, roads, trees, net, cfg)
        print(label, json.dumps(result[label]), flush=True)
    print("Reference", result["lengths_m"])
    with (folder / "check.json").open("x") as f:
        json.dump(result, f, allow_nan=False, indent=2)
    # Save only the local linework needed for the offline comparison figure.
    with (folder / "context.npz").open("xb") as f:
        np.savez_compressed(
            f,
            segments=local,
            names=names,
            **dict(zip(("jfk", "chain", "mlk"), roads, strict=True)),
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "volume", "review", "folder"):
        p.add_argument(key, type=Path)
    args = p.parse_args()
    run(args.config, args.volume, args.review, args.folder)
