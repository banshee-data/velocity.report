"""Check that the survey box audit reconciles the timeline with indexed frames."""

import gzip
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location(
    "audit_survey_boxes", Path(__file__).with_name("audit-survey-boxes.py")
)
audit_tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit_tool)


class AuditSurveyBoxesTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.part = Path(directory.name) / "part-000"
        frames = self.part / "frames"
        frames.mkdir(parents=True)
        (self.part / "header.json").write_text(
            json.dumps({"site": "fixture", "frame_count": 3}), encoding="utf-8"
        )
        self.index = {"chunks": [{"c": 0, "n": 3, "t0": 0, "t1": 200000}]}
        self.write_index()
        with gzip.open(frames / "chunk_0000.ndjson.gz", "wt", encoding="utf-8") as out:
            for time, road_class, speed in [
                (0, "dynamic", 2),
                (100000, "car", 3),
                (200000, "car", 6),
            ]:
                track = {"id": "a", "x": 0, "y": 0, "l": 4, "w": 2, "h": 1.5}
                track.update(c=road_class, spd=speed)
                out.write(json.dumps({"t": time, "p": [], "tr": [track]}) + "\n")

    def write_index(self):
        (self.part / "index.json").write_text(json.dumps(self.index), encoding="utf-8")

    def write_timeline(self, peak_mph=13.42):
        vehicle_speed = {
            "track_count": 1,
            "histogram": [{"start_mph": 10, "count": 1}],
            "track_peaks": [{"id": "a", "mph": peak_mph, "start_mph": 10}],
        }
        (self.part / "timeline.json").write_text(
            json.dumps({"vehicle_speed": vehicle_speed}), encoding="utf-8"
        )

    def test_matching_timeline_and_frames(self):
        self.write_timeline()

        summary = audit_tool.audit(self.part, "a")

        self.assertEqual(summary["frames"], 3)
        self.assertEqual(summary["counted_car_ids"], 1)
        self.assertEqual(summary["counted_car_ids_initially_grey"], 1)
        self.assertEqual(summary["first_speed_label_in_lower_band"], 1)
        self.assertEqual(
            summary["example_rows"],
            [[0, "dynamic", 2, None], [0.1, "car", 3, None], [0.2, "car", 6, None]],
        )

    def test_rejects_a_peak_that_disagrees_with_frames(self):
        self.write_timeline(peak_mph=13.41)

        with self.assertRaisesRegex(ValueError, "peak values or bands disagree"):
            audit_tool.audit(self.part, None)

    def test_streams_before_checking_the_chunk_end(self):
        self.index["chunks"][0]["t1"] = 300000
        self.write_index()
        frames = audit_tool.frames(self.part)

        self.assertEqual(next(frames)["t"], 0)
        with self.assertRaisesRegex(ValueError, "does not match its index"):
            list(frames)
