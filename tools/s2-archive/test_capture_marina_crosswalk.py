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

    def test_rejects_self_intersection(self):
        with self.assertRaisesRegex(ValueError, "simple polygon"):
            capture.scoring_payload(
                {**self.draft, "scoring": [[0, 0], [2, 2], [0, 2], [2, 0]]}
            )
