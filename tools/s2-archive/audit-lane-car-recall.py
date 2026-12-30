#!/usr/bin/env python3
"""Verify a frozen lane-based car-label comparison against both original Web parts."""

import argparse
import gzip
import hashlib
import io
import json
import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Policy:
    samples: int
    min_anchor_points: int
    min_lane_fraction: float
    min_lwh_m: list[float]
    max_lwh_m: list[float]
    max_anchor_seconds: float
    min_progress_m: float
    min_unlabelled_samples: int
    allow_never_car: bool
    max_bridge_gap_seconds: float = 0
    max_bridge_speed_mps: float = 0
    max_bridge_backtrack_m: float = 0

    @classmethod
    def from_tuning(cls, tuning):
        shadow = tuning["l5"]["cv_kf_v1"]["class_footprint_shadow"]
        if not shadow["dynamic_only"]:
            raise ValueError("expected an independent dynamic-only arm")
        return cls(shadow["samples"], **shadow["lane_car_recovery"])


def grey(label):
    return label in ("", "dynamic")


def car_shaped_box(row):
    length, width, height = row["track_lwh"]
    return 3 <= length < 7 and 1.5 <= width <= 2.6 and 0.9 <= height <= 2.2


def anchor(row, policy):
    return (
        row["points"] >= policy.min_anchor_points
        and row["lane_points"] >= row["points"] * policy.min_lane_fraction
        and all(
            low <= span <= high
            for low, span, high in zip(
                policy.min_lwh_m, row["clipped"], policy.max_lwh_m, strict=True
            )
        )
    )


def heavy(row):
    # Use the uncut foreground cluster. The lane crop may remove the part of a
    # large body that reveals its size. Three such measurements veto the ID.
    length, width, height = row["l4"]
    return length > 7 and width > 2.3 and height > 2


def bridge_allowed(previous, row, policy):
    dt = (row["us"] - previous["us"]) / 1e6
    distance = math.hypot(row["x"] - previous["x"], row["y"] - previous["y"])
    return (
        row["lane"] == previous["lane"]
        and 0 < dt <= policy.max_bridge_gap_seconds
        and distance <= dt * policy.max_bridge_speed_mps + policy.max_bridge_backtrack_m
        and row["progress"] >= previous["progress"] - policy.max_bridge_backtrack_m
    )


def visits(measurements, policy):
    if not policy.max_bridge_gap_seconds:
        yield measurements
        return
    current = []
    for row in measurements:
        context = row["context"]
        if context == "slow_or_insufficient":
            # The gap still runs from the last uniquely aligned measurement.
            continue
        if current and (
            context != "aligned" or not bridge_allowed(current[-1], row, policy)
        ):
            yield current
            current = []
        if context == "aligned":
            current.append(row)
    if current:
        yield current


def recover_visit(track, visit, known_car, policy):
    support = defaultdict(list)
    needed = policy.samples if known_car else policy.min_unlabelled_samples
    for row in visit:
        if (
            row["context"] == "aligned"
            and anchor(row, policy)
            and (not known_car or row["current"] == "car")
        ):
            support[row["lane"]].append(row)
    for row in visit:
        if row["context"] != "aligned" or not grey(row["current"]):
            continue
        observations = support[row["lane"]]
        if not policy.max_bridge_gap_seconds:
            observations = [
                cue
                for cue in observations
                if abs(cue["us"] - row["us"]) <= policy.max_anchor_seconds * 1e6
            ]
        if (
            len(observations) >= needed
            and observations[-1]["progress"] - observations[0]["progress"]
            >= policy.min_progress_m
        ):
            yield {
                "id": track,
                "ns": row["ns"],
                "us": row["us"],
                "cluster": row["cluster"],
                "lane": row["lane"],
                "known_car": known_car,
                "anchors": len(observations),
                "first_anchor_us": observations[0]["us"],
                "last_anchor_us": observations[-1]["us"],
                "screened_box": car_shaped_box(row),
            }


def label_changes(rows, web_labels, policy):
    by_id = defaultdict(list)
    for row in rows:
        by_id[row["id"]].append(row)
    for track, measurements in by_id.items():
        classes = web_labels[track]
        if classes.intersection({"truck", "bus"}) or sum(map(heavy, measurements)) >= 3:
            continue
        known_car = "car" in classes
        if not known_car and (
            not policy.allow_never_car or any(not grey(label) for label in classes)
        ):
            continue
        for visit in visits(measurements, policy):
            yield from recover_visit(track, visit, known_car, policy)


def checked_bytes(path, expected):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"digest mismatch for {path.name}")
    return data


def index_measurements(rows):
    indexed = {}
    clusters = set()
    for row in rows:
        key = row["us"], row["id"]
        cluster = row["us"], row["cluster"]
        if key in indexed or cluster in clusters:
            raise ValueError("duplicate track update or cluster in a rotation")
        indexed[key] = row
        clusters.add(cluster)
    return indexed


def read_web_classes(part, meta, indexed, field, expected_digest):
    """Validate both exports by frame before using class history anywhere."""
    header_bytes = (part / "header.json").read_bytes()
    header = json.loads(header_bytes)
    if (header["site"], header["frame_count"], header["frame_stride"]) != (
        meta["site"],
        meta["rotations"],
        1,
    ):
        raise ValueError("wrong site or replay interval")
    start = int(header["start_ns"])
    key = hashlib.sha256(header_bytes)
    key.update((part / "index.json").read_bytes())
    remaining = dict(indexed)
    history = defaultdict(set)
    count, last = 0, -1
    for path in sorted((part / "frames").glob("chunk_*.ndjson.gz")):
        compressed = path.read_bytes()
        key.update(compressed)
        for line in gzip.decompress(compressed).splitlines():
            frame = json.loads(line)
            us = frame["t"]
            if us <= last:
                raise ValueError("duplicate or reversed Web time")
            last = us
            count += 1
            ids = set()
            for track in frame.get("tr", []):
                ident = track["id"]
                if ident in ids:
                    raise ValueError("duplicate Web track in one frame")
                ids.add(ident)
                label = track.get("c", "")
                history[ident].add(label)
                row = remaining.pop((us, ident), None)
                if row is None:
                    continue
                if (int(row["ns"]) - start) // 1000 != us:
                    raise ValueError("capture and Web times disagree")
                if label != row[field] or row["track_lwh"] != [
                    track[k] for k in ("l", "w", "h")
                ]:
                    raise ValueError(
                        "applied class or box differs at the recorded time"
                    )
    if "sha256:" + key.hexdigest() != expected_digest:
        raise ValueError(f"different Web export at {part.name}")
    if count != meta["rotations"] or remaining:
        raise ValueError("missing Web frames or measured tracks")
    return history


def analyse(data, previous, policy):
    with gzip.GzipFile(fileobj=io.BytesIO(data)) as stream:
        meta = json.loads(next(stream))
        rows = sorted(map(json.loads, stream), key=lambda row: (row["us"], row["id"]))
    site = meta["site"]
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", site):
        raise ValueError("invalid survey slug")
    indexed = index_measurements(rows)
    control, candidate = meta["web_parts"]
    read_web_classes(previous / site / "control-web", meta, indexed, "base", control)
    web = read_web_classes(
        previous / site / "candidate-web", meta, indexed, "current", candidate
    )
    aligned = [row for row in rows if row["context"] == "aligned"]
    screened = [row for row in aligned if car_shaped_box(row)]
    remaining = [row for row in screened if grey(row["current"])]
    changes = list(label_changes(rows, web, policy))
    screen_changes = sum(change["screened_box"] for change in changes)
    return {
        **meta,
        "applied_updates": len(rows),
        "aligned_applied": len(aligned),
        "screened_aligned": len(screened),
        "screened_original_grey": sum(grey(row["base"]) for row in screened),
        "screened_current_grey": len(remaining),
        "screened_current_grey_with_car_history": sum(
            "car" in web[row["id"]] for row in remaining
        ),
        "screened_grey_after": len(remaining) - screen_changes,
        "screened_classes_current": dict(Counter(row["current"] for row in screened)),
        "promotions_with_car_history": sum(change["known_car"] for change in changes),
        "promotions_without_car_history": sum(
            not change["known_car"] for change in changes
        ),
        "tracks_promoted": len({change["id"] for change in changes}),
        "changes": changes,
    }


def verify(args):
    receipt = json.loads(checked_bytes(args.receipt, args.receipt_sha256))
    tuning = checked_bytes(args.tuning, receipt["tuning_sha256"])
    policy = Policy.from_tuning(json.loads(tuning))
    expected = {s["site"]: s for s in receipt["surveys"]}
    if not expected or len(expected) != len(receipt["surveys"]):
        raise ValueError("empty or duplicate survey in receipt")
    results = []
    for digest, path in args.measurements:
        actual = analyse(checked_bytes(Path(path), digest), args.previous, policy)
        site = actual["site"]
        if expected.pop(site, None) != actual:
            raise ValueError(f"{site}: unexpected survey or score differs from receipt")
        results.append(
            {
                k: actual[k]
                for k in (
                    "site",
                    "applied_updates",
                    "screened_aligned",
                    "screened_current_grey",
                    "screened_grey_after",
                )
            }
        )
    if expected:
        raise ValueError("missing surveys from receipt")
    return results


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--receipt", type=Path, required=True)
    parser.add_argument("--receipt-sha256", required=True)
    parser.add_argument("--tuning", type=Path, required=True)
    parser.add_argument("--previous", type=Path, required=True)
    parser.add_argument(
        "--measurements",
        nargs=2,
        action="append",
        required=True,
        metavar=("SHA256", "PATH"),
    )
    args = parser.parse_args(argv)
    try:
        result = verify(args)
    except (OSError, ValueError, KeyError, TypeError, EOFError, StopIteration) as error:
        parser.error(f"could not verify comparison: {error}")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
