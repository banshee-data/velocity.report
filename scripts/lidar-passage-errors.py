#!/usr/bin/env python3
"""Score confirmed tracker rows against independently reviewed Marina passages."""

import argparse
from bisect import bisect_left
from collections import Counter, defaultdict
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


def read_rows(path, windows, summary_path=None):
    """Bind scored rotations to the reference clock, including empty tracker frames."""
    if not windows or any(not w["times_ns"] for w in windows):
        raise ValueError("reference contains no rotations in one or more windows")
    times = sorted({t for w in windows for t in w["times_ns"]})

    summary = {}
    if summary_path is not None or path.with_suffix(".json").is_file():
        summary = json.loads((summary_path or path.with_suffix(".json")).read_text())
    clock = summary.get("row_frames")
    if summary_path is not None and clock is None:
        raise ValueError("specified replay summary has no row_frames clock")

    def reference_time(t):
        i = bisect_left(times, t)
        nearest = min(times[max(0, i - 1) : i + 1], key=lambda ts: abs(ts - t))
        return nearest if abs(nearest - t) <= 25_000_000 else None

    counts = Counter()
    rows = defaultdict(list)
    with path.open(newline="") as stream:
        reader = csv.DictReader(stream)
        required = {"variant", "track", "t_ns", "x", "y", "points"}
        if not required.issubset(reader.fieldnames or ()):
            raise ValueError("tracker CSV lacks published-row columns")
        for row in reader:
            if row["variant"] != "published":
                continue
            t = int(row["t_ns"])
            counts[t] += 1
            nearest = reference_time(t)
            if nearest is not None:
                rows[nearest].append(
                    (row["track"], float(row["x"]), float(row["y"]), int(row["points"]))
                )

    frame_times = counts.keys()
    if clock is not None:
        expected = {f["t_ns"]: f["published_rows"] for f in clock}
        if len(expected) != len(clock) or len(clock) != summary["scored_frames"]:
            raise ValueError("incomplete or duplicate replay frame clock")
        if (
            any(n < 0 for n in expected.values())
            or {t: n for t, n in expected.items() if n} != counts
        ):
            raise ValueError("tracker CSV does not match the replay frame counts")
        frame_times = expected.keys()

    matched = set()
    for t in frame_times:
        nearest = reference_time(t)
        if nearest is not None:
            if nearest in matched:
                raise ValueError(
                    "multiple tracker rotations match one reference rotation"
                )
            matched.add(nearest)
            rows.setdefault(nearest, [])
    if len(matched) != len(times):
        raise ValueError(
            f"tracker export does not cover the complete reference and context "
            f"({len(matched)}/{len(times)} rotations). Sparse CSVs require the "
            "matching lidar-box-eval summary with row_frames."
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
    if aligned != len(times):
        raise ValueError(
            f"incomplete replay clock ({aligned}/{len(times)} reference rotations)"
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
        "--summary",
        type=Path,
        help="matching lidar-box-eval summary (default: CSV basename with .json)",
    )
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
    rows = read_rows(args.rows, windows, args.summary)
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
