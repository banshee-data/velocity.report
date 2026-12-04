"""Pin backfill-track-peaks.py to the exporter's rule and its refusals.

A recovered list that disagrees with the histogram would highlight the wrong
tracks on the survey page, so these tests cover the rule's corners and the
cases where the tool must leave a timeline alone.
"""

import gzip
import importlib.util
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location(
    "backfill_track_peaks", os.path.join(HERE, "backfill-track-peaks.py")
)
backfill = importlib.util.module_from_spec(spec)
sys.modules["backfill_track_peaks"] = backfill
spec.loader.exec_module(backfill)

MPS = 1 / backfill.MPH_PER_MPS


def write_scene(root, frames, histogram, track_count):
    part = os.path.join(root, "part-000")
    os.makedirs(os.path.join(part, "frames"))
    with gzip.open(os.path.join(part, "frames", "chunk_0000.ndjson.gz"), "wt") as fh:
        for frame in frames:
            fh.write(json.dumps(frame) + "\n")
    timeline = {
        "version": 1,
        "vehicle_speed": {
            "track_count": track_count,
            "histogram": [{"start_mph": s, "count": c} for s, c in histogram],
            "directions": [],
        },
        "max_speed": 1.5,
    }
    path = os.path.join(part, "timeline.json")
    with open(path, "w") as fh:
        fh.write(backfill.dump(timeline))
    return path


class RuleTest(unittest.TestCase):
    def test_label_settling_and_running_maximum(self):
        frames = [
            # Seen first as "dynamic": not yet a car, so not counted yet.
            {"tr": [{"id": "a", "c": "dynamic", "spd": 30 * MPS}]},
            # Labelled car later; mspd carries the earlier maximum.
            {"tr": [{"id": "a", "c": "car", "spd": 10 * MPS, "mspd": 30 * MPS}]},
            # A car that is later relabelled still raises its peak.
            {"tr": [{"id": "b", "c": "car", "spd": 12 * MPS}]},
            {"tr": [{"id": "b", "c": "dynamic", "spd": 21 * MPS}]},
            # Never a car.
            {"tr": [{"id": "p", "c": "pedestrian", "spd": 40 * MPS}]},
            # At or below 5 mph: left out.
            {"tr": [{"id": "s", "c": "car", "spd": 5 * MPS}]},
            # A zero-speed car frame does not enter the map, as in Go.
            {
                "tr": [
                    {"id": "z", "c": "car", "spd": 0},
                    {"id": "z", "c": "dynamic", "spd": 9 * MPS},
                ]
            },
        ]
        peaks = backfill.track_peaks(backfill.car_track_max(frames))
        self.assertEqual([p["id"] for p in peaks], ["a", "b"])
        self.assertEqual(peaks[0]["start_mph"], 30)
        self.assertEqual(peaks[1]["mph"], 21.0)
        self.assertEqual(peaks[1]["start_mph"], 20)

    def test_bucket_uses_the_unrounded_peak(self):
        peaks = backfill.track_peaks({"a": 9.999 * MPS})
        self.assertEqual(peaks[0]["mph"], 10.0)
        self.assertEqual(peaks[0]["start_mph"], 5)


class BackfillTest(unittest.TestCase):
    frames = [
        {"tr": [{"id": "a", "c": "car", "spd": 12 * MPS}]},
        {"tr": [{"id": "b", "c": "car", "spd": 22 * MPS}]},
    ]

    def test_adds_only_track_peaks(self):
        with tempfile.TemporaryDirectory() as root:
            path = write_scene(root, self.frames, [(10, 1), (15, 0), (20, 1)], 2)
            before = json.load(open(path))
            self.assertEqual(backfill.backfill(root), ("added", "2 tracks"))
            after = json.load(open(path))
            peaks = after["vehicle_speed"].pop("track_peaks")
            self.assertEqual(after, before)
            self.assertEqual([p["id"] for p in peaks], ["a", "b"])
            self.assertEqual(backfill.backfill(root), ("present", "matches"))

    def test_check_writes_nothing(self):
        with tempfile.TemporaryDirectory() as root:
            path = write_scene(root, self.frames, [(10, 1), (15, 0), (20, 1)], 2)
            raw = open(path).read()
            self.assertEqual(backfill.backfill(root, check=True)[0], "added")
            self.assertEqual(open(path).read(), raw)

    def test_refuses_a_histogram_it_cannot_reproduce(self):
        with tempfile.TemporaryDirectory() as root:
            path = write_scene(root, self.frames, [(10, 2)], 2)
            raw = open(path).read()
            status, why = backfill.backfill(root)
            self.assertEqual(status, "refused")
            self.assertIn("bucket", why)
            self.assertEqual(open(path).read(), raw)

    def test_refuses_a_file_it_would_reformat(self):
        with tempfile.TemporaryDirectory() as root:
            path = write_scene(root, self.frames, [(10, 1), (15, 0), (20, 1)], 2)
            compact = json.dumps(json.load(open(path)))
            open(path, "w").write(compact)
            self.assertEqual(backfill.backfill(root)[0], "refused")
            self.assertEqual(open(path).read(), compact)


class ReplayPeaksTest(unittest.TestCase):
    def test_backfill_uses_in_view_speeds_and_preserves_the_histogram(self):
        frames = [
            {"tr": [{"id": "a", "c": "dynamic", "spd": 12, "mspd": 35}]},
            {
                "tr": [
                    {"id": "a", "c": "car", "spd": 4, "mspd": 35},
                    {"id": "truck", "c": "truck", "spd": 1.5},
                    {"id": "bicycle", "c": "cyclist", "spd": 8},
                ]
            },
        ]
        with tempfile.TemporaryDirectory() as root:
            path = write_scene(root, frames, [(75, 1)], 1)
            part = os.path.dirname(path)
            with open(path, encoding="utf-8") as source:
                before = json.load(source)
            self.assertEqual(backfill.backfill_replay_part(part)[0], "added")
            with open(path, encoding="utf-8") as source:
                after = json.load(source)
            self.assertEqual(
                after.pop("replay_vehicle_peaks_mps"), {"a": 12, "truck": 1.5}
            )
            self.assertEqual(after, before)
            self.assertEqual(
                backfill.backfill_replay_part(part, check=True)[0], "present"
            )


if __name__ == "__main__":
    unittest.main()
