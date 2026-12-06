#!/usr/bin/env python3
"""Check box class and speed behaviour against published survey recordings."""

import argparse
import gzip
import json
import math
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

MPH_PER_MPS = 2.2369362920544
MOTOR_CLASSES = {"car", "bus", "truck"}
GREY_CLASSES = {"", "dynamic"}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def frames(part):
    for chunk in read_json(part / "index.json")["chunks"]:
        path = part / "frames" / f"chunk_{chunk['c']:04d}.ndjson.gz"
        count = 0
        last_time = None
        with gzip.open(path, "rt", encoding="utf-8") as stream:
            for count, line in enumerate(stream, start=1):
                frame = json.loads(line)
                last_time = frame["t"]
                if count > chunk["n"] or (count == 1 and last_time != chunk["t0"]):
                    raise ValueError(f"{path} does not match its index")
                yield frame
        if count == 0 or count != chunk["n"] or last_time != chunk["t1"]:
            raise ValueError(f"{path} does not match its index")


@dataclass
class Track:
    first_class: str
    first_x: float
    first_y: float
    peak_mps: float = 0
    first_label_mps: float | None = None
    grey_rows: int = 0
    car_rows: int = 0
    other_rows: int = 0
    car_size_rows: int = 0
    excursion_m: float = 0

    def observe(self, row, road_class):
        speed = row["spd"]
        running_peak = row.get("mspd", speed)
        self.peak_mps = max(self.peak_mps, speed, running_peak)
        if (
            self.first_label_mps is None
            and road_class in MOTOR_CLASSES
            and running_peak * MPH_PER_MPS >= 1
        ):
            self.first_label_mps = running_peak
        self.grey_rows += road_class in GREY_CLASSES
        self.car_rows += road_class == "car"
        self.other_rows += road_class not in GREY_CLASSES and road_class != "car"
        self.excursion_m = max(
            self.excursion_m,
            math.hypot(row["x"] - self.first_x, row["y"] - self.first_y),
        )
        self.car_size_rows += row["l"] >= 2.7 and row["w"] >= 1.25 and row["h"] >= 0.95


def audit(part, example_id):
    header = read_json(part / "header.json")
    tracks = {}
    frame_count = 0
    row_count = 0
    examples = []
    for frame in frames(part):
        frame_count += 1
        for row in frame.get("tr", []):
            row_count += 1
            key = row["id"]
            road_class = row.get("c", "")
            if key not in tracks:
                tracks[key] = Track(road_class, row["x"], row["y"])
            tracks[key].observe(row, road_class)
            if key == example_id:
                examples.append(
                    [frame["t"] / 1e6, road_class, row["spd"], row.get("mspd")]
                )
    if frame_count != header["frame_count"]:
        raise ValueError(f"{part} does not match its header frame count")

    vehicle_speed = read_json(part / "timeline.json").get("vehicle_speed") or {}
    peaks = vehicle_speed.get("track_peaks")
    if peaks is None:
        raise ValueError(f"{part} has no vehicle_speed.track_peaks")
    by_id = {entry["id"]: entry for entry in peaks}
    recovered = {
        key: track.peak_mps * MPH_PER_MPS
        for key, track in tracks.items()
        if track.car_rows and track.peak_mps * MPH_PER_MPS > 5
    }
    if len(by_id) != len(peaks) or by_id.keys() != recovered.keys():
        raise ValueError(f"{part} peak IDs disagree with the retained frame histories")
    if any(
        by_id[key]["mph"] != math.floor(mph * 100 + 0.5) / 100
        or by_id[key]["start_mph"] != int(mph // 5) * 5
        for key, mph in recovered.items()
    ):
        raise ValueError(
            f"{part} peak values or bands disagree with the frame histories"
        )
    buckets = Counter(entry["start_mph"] for entry in peaks)
    histogram = {row["start_mph"]: row["count"] for row in vehicle_speed["histogram"]}
    if len(peaks) != vehicle_speed["track_count"] or buckets != Counter(histogram):
        raise ValueError(f"{part} peak counts disagree with the histogram")

    counted = {key: tracks[key] for key in by_id}
    first_labels = {
        key: track.first_label_mps * MPH_PER_MPS
        for key, track in counted.items()
        if track.first_label_mps is not None
    }
    candidates = [
        track
        for track in tracks.values()
        if track.car_size_rows >= 5
        and track.excursion_m >= 8
        and track.peak_mps * MPH_PER_MPS > 5
    ]
    return {
        "site": header["site"],
        "part": part.name,
        "source_vrlog_sha256": header.get("source_vrlog_sha256"),
        "frames": frame_count,
        "rows": row_count,
        "track_ids": len(tracks),
        "counted_car_ids": len(counted),
        "counted_car_ids_initially_grey": sum(
            track.first_class in GREY_CLASSES for track in counted.values()
        ),
        "counted_car_ids_with_any_grey": sum(
            track.grey_rows > 0 for track in counted.values()
        ),
        "counted_car_ids_with_conflicting_class": sum(
            track.other_rows > 0 for track in counted.values()
        ),
        "first_speed_label_below_replay_peak": sum(
            math.floor(mph + 0.5) < math.floor(by_id[key]["mph"] + 0.5)
            for key, mph in first_labels.items()
        ),
        "first_speed_label_in_lower_band": sum(
            int(mph // 5) * 5 < by_id[key]["start_mph"]
            for key, mph in first_labels.items()
        ),
        "size_motion_screen_ids": len(candidates),
        "screened_ever_car": sum(track.car_rows > 0 for track in candidates),
        "screened_other_label_only": sum(
            not track.car_rows and track.other_rows > 0 for track in candidates
        ),
        "screened_always_grey": sum(
            not track.car_rows and not track.other_rows for track in candidates
        ),
        "example_rows": examples,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parts", nargs="+", type=Path, help="exported part directories")
    parser.add_argument("--track", help="include one export-local track's rows")
    args = parser.parse_args()
    for part in args.parts:
        print(json.dumps(audit(part, args.track)))


if __name__ == "__main__":
    main()
