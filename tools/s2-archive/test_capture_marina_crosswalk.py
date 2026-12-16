"""Keep scoring edits separate from physical crossing geometry and paint."""

import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "capture_marina_crosswalk", Path(__file__).with_name("capture-marina-crosswalk.py")
)
capture = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(capture)


class ScoringOutlineTest(unittest.TestCase):
    def setUp(self):
        self.placement = {
            "record": {"record_id": "placement"},
            "frames": {"site": {"l16": "site"}},
            "sensor_to_site": {
                "matrix": [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
            },
        }
        self.crossing = {
            "id": "crossing",
            "source_row": "old",
            "label": "Broderick",
            "points": [[0, 0], [1, 0], [1, 1], [0, 1]],
        }
        self.draft = {
            "site": "marina-broderick",
            "placement": "placement",
            "crosswalks": [self.crossing.copy()],
            "scoring": [[-1, -1], [2, -1], [2, 2], [-1, 2]],
            "scoring_source": {
                "feature_id": "crossing",
                "curves": [{"source": "datasf:emxt-b6yg/2072", "edges": 12}],
            },
        }
        self.feature = {
            "featureId": "crossing",
            "rowId": "old",
            "kind": capture.SURFACE,
            "closed": True,
            "xyz": [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
            "tags": {"surface": "crossing", capture.PAINT_TAG: "[]"},
        }

    def test_score_only_advances_the_source_revision_without_moving_paint(self):
        def rpc(argv, *, input, text):
            body = json.loads(input)
            if argv[-1].endswith("/ListStreetUse"):
                return json.dumps({"features": [self.feature]})
            self.assertEqual(len(body["edits"]), 1)
            (edit,) = body["edits"]
            self.assertEqual(edit["expectedRowId"], "old")
            upsert = edit["upsert"]
            self.assertEqual(upsert["xyz"], self.feature["xyz"])
            tags = upsert["tags"].copy()
            self.assertEqual(
                json.loads(tags.pop(capture.SCORING_TAG)),
                capture.scoring_payload(self.draft),
            )
            self.assertEqual(tags, self.feature["tags"])
            return json.dumps({"features": [{**upsert, "rowId": "new"}]})

        with patch.object(capture.subprocess, "check_output", side_effect=rpc):
            saved = capture.apply_review(
                self.draft,
                self.placement,
                "http://127.0.0.1:50061",
                "reviewer",
                scoring_only=True,
            )
        self.assertEqual(saved["scoring"], self.draft["scoring"])
        self.assertEqual(saved["crosswalks"], [{**self.crossing, "source_row": "new"}])

    def test_capturing_source_recovers_the_bound_scoring_outline(self):
        tags = {capture.SCORING_TAG: json.dumps(capture.scoring_payload(self.draft))}
        recovered = capture.capture_scoring(
            {**self.draft, "scoring": []}, tags, self.crossing["id"]
        )
        self.assertEqual(recovered["scoring"], self.draft["scoring"])
        with self.assertRaisesRegex(ValueError, "different frame or placement"):
            capture.capture_scoring(
                {**self.draft, "placement": "other"}, tags, "crossing"
            )

    def test_authoritative_revisions_replace_paint_and_deleted_crossing(self):
        prior = [[0, 0, 1, 1, 0.5]]
        self.draft["crosswalks"][0]["paint"] = prior
        ring = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 0]]
        for tags, expected in [
            ({}, None),
            ({capture.PAINT_TAG: "[]"}, []),
            ({capture.PAINT_TAG: "[[0,0,0,1,0,0,0.4]]"}, [[0, 0, 1, 0, 0.4]]),
        ]:
            feature = {
                "id": "crossing",
                "geometry": {"type": "Polygon", "coordinates": [ring]},
                "properties": {"row_id": "new", "surface": "crossing", **tags},
            }
            current = capture.capture_crosswalk(
                self.draft,
                self.placement,
                {"features": [feature], "frame": "site", "l16_token": "site"},
                "crossing",
                "Broderick",
            )
            self.assertEqual(current["crosswalks"][0].get("paint"), expected)
        deleted = capture.capture_crosswalk(
            self.draft,
            self.placement,
            {"features": [], "frame": "site", "l16_token": "site"},
            "crossing",
            "Broderick",
        )
        self.assertEqual(deleted["crosswalks"], [])

    def test_omitted_draft_paint_preserves_saved_tag(self):
        feature = {
            **self.feature,
            "tags": {"surface": "crossing", capture.PAINT_TAG: "[[0,0,0,1,0,0,0.4]]"},
        }
        upsert = capture.save_paint(
            self.placement["sensor_to_site"]["matrix"], self.crossing, feature
        )
        self.assertEqual(
            upsert["tags"][capture.PAINT_TAG], feature["tags"][capture.PAINT_TAG]
        )

    def test_paint_edits_invalidate_the_pattern_but_no_op_saves_preserve_it(self):
        matrix = self.placement["sensor_to_site"]["matrix"]
        pattern = {
            "first": [0.1, 0.2, 0],
            "span": [0.8, 0, 0],
            "step": [0, 0.3, 0],
            "width_m": 0.1,
            "count": 3,
        }
        tags = {**self.feature["tags"], capture.PATTERN_TAG: json.dumps(pattern)}
        feature = {**self.feature, "tags": tags}
        current = capture.export_paint(matrix, tags)
        self.assertEqual(
            current,
            [[0.1, y, 0.9, y, 0.1] for y in (0.2, 0.5, 0.8)],
        )
        for draft in (self.crossing, {**self.crossing, "paint": current}):
            saved = capture.save_paint(matrix, draft, feature)["tags"]
            self.assertEqual(saved[capture.PATTERN_TAG], tags[capture.PATTERN_TAG])
        for edited in ([], [[0.2, 0.25, 0.8, 0.25, 0.12]]):
            with self.subTest(edited=edited):
                saved = capture.save_paint(
                    matrix, {**self.crossing, "paint": edited}, feature
                )["tags"]
                self.assertNotIn(capture.PATTERN_TAG, saved)
                self.assertEqual(capture.export_paint(matrix, saved), edited)
                self.assertEqual(saved["surface"], "crossing")

    def test_rejects_self_intersection(self):
        with self.assertRaisesRegex(ValueError, "simple polygon"):
            capture.scoring_payload(
                {**self.draft, "scoring": [[0, 0], [2, 2], [0, 2], [2, 0]]}
            )

    def test_millimetre_browser_round_trip_keeps_a_reviewed_gap(self):
        matrix = self.placement["sensor_to_site"]["matrix"]
        pattern = {
            "first": [0.1234999, 0.2123404, 0],
            "span": [0.7, 0, 0],
            "step": [0, 0.14, 0],
            "width_m": 0.1,
            "count": 5,
            "omitted_indices": [2],
        }
        tags = {**self.feature["tags"], capture.PATTERN_TAG: json.dumps(pattern)}
        feature = {**self.feature, "tags": tags}
        browser = [[0.123, y, 0.823, y, 0.1] for y in (0.212, 0.352, 0.632, 0.772)]
        saved = capture.save_paint(
            matrix, {**self.crossing, "paint": browser}, feature
        )["tags"]
        self.assertEqual(json.loads(saved[capture.PATTERN_TAG]), pattern)
        self.assertEqual(saved[capture.PAINT_TAG], tags[capture.PAINT_TAG])

    def test_outline_edit_retires_only_the_historical_outline(self):
        matrix = self.placement["sensor_to_site"]["matrix"]
        old_outline = [[-0.1, 0, 0], [1, 0, 0], [1, 1, 0], [-0.1, 1, 0]]
        pattern = {
            "first": [0.1, 0.2, 0],
            "span": [0.8, 0, 0],
            "step": [0, 0.3, 0],
            "width_m": 0.1,
            "count": 3,
            "historical_replay": {"capture_ref": "capture", "outline_enu": old_outline},
        }
        tags = {**self.feature["tags"], capture.PATTERN_TAG: json.dumps(pattern)}
        feature = {**self.feature, "tags": tags}
        paint = capture.export_paint(matrix, tags)
        unchanged = {
            **self.crossing,
            "paint": paint,
            "points": [p[:2] for p in old_outline],
        }
        kept = capture.save_paint(matrix, unchanged, feature)
        self.assertEqual(kept["xyz"], self.feature["xyz"])
        self.assertEqual(kept["tags"][capture.PATTERN_TAG], tags[capture.PATTERN_TAG])
        revised = [[-0.2, 0], [1.1, 0], [1.1, 1], [-0.2, 1]]
        saved = capture.save_paint(matrix, {**unchanged, "points": revised}, feature)
        updated = json.loads(saved["tags"][capture.PATTERN_TAG])
        self.assertEqual(
            updated, {**pattern, "historical_replay": {"capture_ref": "capture"}}
        )
        saved_ring = [saved["xyz"][i : i + 3] for i in range(0, len(saved["xyz"]), 3)]
        self.assertEqual(
            capture.export_outline(matrix, saved_ring, saved["tags"]), revised
        )
        self.assertEqual(capture.export_paint(matrix, saved["tags"]), paint)
