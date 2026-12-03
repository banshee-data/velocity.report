#!/usr/bin/env python3
"""Score confirmed tracker rows against independently reviewed Marina passages."""

import argparse
from bisect import bisect_left
from collections import defaultdict
import csv
import itertools
import json
import math
from pathlib import Path


def sustained(frames, minimum):
    """Keep rotations in uninterrupted runs of at least minimum observations."""
    kept = set()
    for _, group in itertools.groupby(
        enumerate(sorted(frames)), lambda pair: pair[1] - pair[0]
    ):
        run = [frame for _, frame in group]
        if len(run) >= minimum:
            kept.update(run)
    return kept


def recurrent(frames, minimum):
    """Bridge observations only between five actual hits in ten rotations."""
    ordered = sorted(frames)
    active = set()
    for i in range(minimum - 1, len(ordered)):
        start, end = ordered[i - minimum + 1], ordered[i]
        if end - start < 2 * minimum:
            active.update(range(start, end + 1))
    return active


def read_rows(path, windows):
    """Match rotations by recording clock. Never interpolate a tracker observation."""
    times = sorted(t for w in windows for t in w["times_ns"])
    rows = defaultdict(list)
    first, last = None, None
    with path.open(newline="") as stream:
        for row in csv.DictReader(stream):
            if row["variant"] != "published":
                continue
            t = int(row["t_ns"])
            first = min(t, first) if first is not None else t
            last = max(t, last) if last is not None else t
            i = bisect_left(times, t)
            nearest = min(times[max(0, i - 1) : i + 1], key=lambda ts: abs(ts - t))
            if abs(nearest - t) <= 25_000_000:
                rows[nearest].append(
                    (row["track"], float(row["x"]), float(row["y"]), int(row["points"]))
                )
    if first is None or first > times[0] or last < times[-1]:
        raise ValueError(
            "tracker export does not cover the complete reference and context"
        )
    return rows


def score(
    window, rows, gate=2.5, minimum=5, include_censored=False, recurrent_support=False
):
    centre = (6.16, 14.08)
    times = window["times_ns"]
    observed = defaultdict(lambda: defaultdict(set))
    covered = defaultdict(set)
    visible = defaultdict(set)
    unmatched = defaultdict(set)
    aligned = sum(t in rows for t in times)
    if aligned < 0.8 * len(times):
        raise ValueError(
            f"too few corresponding tracker frames ({aligned}/{len(times)}), check clocks"
        )
    if len(times) != len(window["frames"]):
        raise ValueError("each reference rotation must have its own frame")
    for i, (t, frame) in enumerate(zip(times, window["frames"])):
        inside = {obj for obj, xy in frame.items() if math.dist(xy, centre) <= 18}
        for obj in inside:
            visible[obj].add(i)
        for track, x, y, points in rows.get(t, []):
            if points <= 0:
                continue
            p = (x, y)
            distances = sorted((math.dist(xy, p), obj) for obj, xy in frame.items())
            if distances and distances[0][0] <= gate:
                obj = distances[0][1]
                if obj in inside:
                    observed[obj][track].add(i)
                    covered[obj].add(i)
            elif (
                window["start_ns"] <= t < window["end_ns"]
                and math.dist(p, centre) <= 18
            ):
                unmatched[track].add(i)

    owners = defaultdict(set)
    stable = {}
    for obj, tracks in observed.items():
        stable[obj] = {}
        for track, seen in tracks.items():
            if recurrent_support:
                kept = recurrent(seen, minimum) & visible[obj]
            else:
                kept = sustained(seen, minimum)
            if kept:
                stable[obj][track] = kept
                owners[track].add(obj)

    cases = {}
    cohort = list(window["scored"])
    if include_censored:
        cohort.extend(window.get("censored", []))
    for obj in cohort:
        tracks = stable.get(obj, {})
        if not visible[obj]:
            raise ValueError(f"reference {obj} lacks in-area support")
        duplicate, split = False, False
        for a, b in itertools.combinations(tracks.values(), 2):
            # Concurrent duplicates and an ID replacement can affect the same passage.
            if sustained(a & b, minimum):
                duplicate = True
            if sustained(a - b, minimum) and sustained(b - a, minimum):
                split = True
        cases[obj] = dict(
            missed=not tracks,
            split=split,
            duplicate=duplicate,
            shared=any(len(owners[k]) > 1 for k in tracks),
            visible=len(visible[obj]),
            covered=len(covered[obj]),
        )
    return dict(
        cases=cases,
        aligned=aligned,
        frames=len(times),
        unmatched=sum(bool(sustained(v, minimum)) for v in unmatched.values()),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("rows", type=Path)
    parser.add_argument(
        "--gate", type=float, default=2.5, help="maximum horizontal distance in metres"
    )
    parser.add_argument(
        "--include-censored",
        action="store_true",
        help="also score available in-area support on incomplete passages",
    )
    parser.add_argument(
        "--recurrent-support",
        action="store_true",
        help="also admit repeated updates to one ID on five of ten rotations",
    )
    args = parser.parse_args()
    if not math.isfinite(args.gate) or args.gate <= 0:
        parser.error("gate must be a positive finite distance")
    windows = json.loads(args.reference.read_text())["windows"]
    rows = read_rows(args.rows, windows)
    print(
        json.dumps(
            [
                score(
                    w,
                    rows,
                    args.gate,
                    include_censored=args.include_censored,
                    recurrent_support=args.recurrent_support,
                )
                for w in windows
            ],
            sort_keys=True,
        )
    )


if __name__ == "__main__":
    main()
