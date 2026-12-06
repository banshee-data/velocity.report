#!/usr/bin/env python3
"""Add vehicle_speed.track_peaks to published scene timelines.

Scene exports now list each counted car track with its whole-track peak and
histogram bucket, so the survey page can highlight the tracks behind one bar.
Exports made before that change lack the list. This recovers it from the
published frames by the exporter's own rule (internal/scene/timeline.go):

- a track's peak is the largest of its per-frame speed and running maximum,
  in m/s;
- a track counts once it has been labelled car in any frame, and later
  frames under another label still raise its peak;
- tracks at or below 5 mph are left out, and the bucket is the 5 mph interval
  of the unrounded peak.

A timeline is changed only when the recovered list reproduces its histogram
and track_count exactly. Otherwise it is left alone and reported, because a
list that disagrees with the chart would highlight the wrong tracks. Nothing
else in the file changes: the writer matches the exporter's two-space JSON
byte for byte, which is checked before writing.

Usage: backfill-track-peaks.py [--check] SCENE_ASSETS_DIR...
"""

import argparse
import glob
import gzip
import json
import math
import os
import sys

MPH_PER_MPS = 2.2369362920544
BUCKET_MPH = 5
MINIMUM_MPH = 5


def round2(value):
    """Go's math.Round(x*100)/100: halves away from zero."""
    return math.floor(value * 100 + 0.5) / 100


def frames(part_dir):
    for chunk in sorted(
        glob.glob(os.path.join(part_dir, "frames", "chunk_*.ndjson.gz"))
    ):
        with gzip.open(chunk, "rt", encoding="utf-8") as fh:
            for line in fh:
                if line.strip():
                    yield json.loads(line)


def car_track_max(frame_iter):
    """Each car track's peak speed in m/s, by the exporter's rule."""
    peaks = {}
    for frame in frame_iter:
        for track in frame.get("tr") or []:
            track_id = track.get("id")
            if not isinstance(track_id, str):
                continue
            speed = max(track.get("spd") or 0, track.get("mspd") or 0)
            # As in Go, a car frame at zero speed does not enter the map.
            if track.get("c") == "car":
                if speed > peaks.get(track_id, 0):
                    peaks[track_id] = speed
            elif track_id in peaks and speed > peaks[track_id]:
                peaks[track_id] = speed
    return peaks


def replay_vehicle_peaks(frame_iter):
    """Peak of the retained frame speeds for each motor vehicle in one part."""
    peaks = {}
    vehicles = set()
    for frame in frame_iter:
        for track in frame.get("tr") or []:
            track_id = track.get("id")
            speed = track.get("spd")
            if not isinstance(track_id, str) or not track_id:
                continue
            if (
                not isinstance(speed, (float, int))
                or not math.isfinite(speed)
                or speed < 0
            ):
                continue
            peaks[track_id] = max(peaks.get(track_id, 0), speed)
            if track.get("c") in {"car", "bus", "truck"}:
                vehicles.add(track_id)
    return {track_id: peaks[track_id] for track_id in sorted(vehicles)}


def backfill_replay_part(part, check=False):
    path = os.path.join(part, "timeline.json")
    if not os.path.isfile(path):
        return "skipped", "no timeline.json"
    with open(path, encoding="utf-8") as source:
        raw = source.read()
    doc = json.loads(raw)
    if dump(doc) != raw:
        return "refused", "file is not in the exporter's JSON layout"
    peaks = replay_vehicle_peaks(frames(part))
    if "replay_vehicle_peaks_mps" in doc:
        if doc["replay_vehicle_peaks_mps"] == peaks:
            return "present", f"{len(peaks)} replay vehicle peaks"
        return "refused", "existing replay vehicle peaks disagree with the frames"
    if not peaks:
        return "skipped", "no motor vehicle tracks"
    if not check:
        doc["replay_vehicle_peaks_mps"] = peaks
        with open(path, "w", encoding="utf-8") as out:
            out.write(dump(doc))
    return "added", f"{len(peaks)} replay vehicle peaks"


def track_peaks(peaks_mps):
    out = []
    for track_id, mps in peaks_mps.items():
        mph = mps * MPH_PER_MPS
        if mph > MINIMUM_MPH:
            out.append(
                {
                    "id": track_id,
                    "mph": round2(mph),
                    "start_mph": int(math.floor(mph / BUCKET_MPH)) * BUCKET_MPH,
                }
            )
    out.sort(key=lambda p: p["id"])
    return out


def disagreement(summary, peaks):
    """Why peaks cannot stand beside this vehicle_speed summary, or None."""
    if len(peaks) != summary.get("track_count"):
        return f"{len(peaks)} tracks recovered, track_count is {summary.get('track_count')}"
    counts = {}
    for p in peaks:
        counts[p["start_mph"]] = counts.get(p["start_mph"], 0) + 1
    histogram = {b["start_mph"]: b["count"] for b in summary.get("histogram") or []}
    for start in sorted(set(counts) | set(histogram)):
        if counts.get(start, 0) != histogram.get(start, 0):
            return f"bucket {start} mph: {counts.get(start, 0)} recovered, histogram {histogram.get(start, 0)}"
    return None


def dump(doc):
    return json.dumps(doc, indent=2, ensure_ascii=False) + "\n"


def backfill(assets_dir, check=False):
    """Returns (status, detail): added, present, skipped or refused."""
    part = os.path.join(assets_dir, "part-000")
    path = os.path.join(part, "timeline.json")
    if not os.path.isfile(path):
        return "skipped", "no part-000/timeline.json"
    if glob.glob(os.path.join(assets_dir, "part-0[0-9][1-9]")):
        return "refused", "more than one part; the timeline covers part-000 only"
    with open(path, encoding="utf-8") as fh:
        raw = fh.read()
    doc = json.loads(raw)
    summary = doc.get("vehicle_speed")
    if not summary:
        return "skipped", "no vehicle_speed summary"
    peaks = track_peaks(car_track_max(frames(part)))
    why = disagreement(summary, peaks)
    if why:
        return "refused", why
    if "track_peaks" in summary:
        return (
            ("present", "matches")
            if summary["track_peaks"] == peaks
            else ("refused", "existing track_peaks differ")
        )
    if dump(doc) != raw:
        return "refused", "file is not in the exporter's JSON layout"
    summary["track_peaks"] = peaks
    if not check:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(dump(doc))
    return "added", f"{len(peaks)} tracks"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "assets", nargs="+", help="scene assets directories (holding part-000/)"
    )
    parser.add_argument("--check", action="store_true", help="report without writing")
    parser.add_argument(
        "--replay",
        action="store_true",
        help="backfill display peaks from retained frames in every part",
    )
    args = parser.parse_args(argv)
    refused = 0
    for assets_dir in args.assets:
        if args.replay:
            parts = sorted(glob.glob(os.path.join(assets_dir, "part-[0-9][0-9][0-9]")))
            for part in parts:
                status, detail = backfill_replay_part(part, check=args.check)
                refused += status == "refused"
                print(f"{status:8} {part}: {detail}")
        else:
            status, detail = backfill(assets_dir, check=args.check)
            refused += status == "refused"
            print(f"{status:8} {assets_dir}: {detail}")
    return 1 if refused else 0


if __name__ == "__main__":
    sys.exit(main())
