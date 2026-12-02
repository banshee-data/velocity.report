"""Check that the corpus runner keeps background evidence and export rows distinct."""

import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "survey_trees", Path(__file__).with_name("survey-trees.py")
)
survey = importlib.util.module_from_spec(spec)
spec.loader.exec_module(survey)


class SurveyTreesTest(unittest.TestCase):
    def test_audit_uses_the_background_in_a_level_frame(self):
        pose = {
            "state": "placed",
            "sensor_to_site": {
                "matrix": [
                    [0, 0, 1, 500],
                    [0, 1, 0, 500],
                    [-1, 0, 0, 500],
                    [0, 0, 0, 1],
                ]
            },
        }
        with tempfile.TemporaryDirectory() as folder:

            def run(_, command, flag, path):
                self.assertEqual((command, flag), ("background-trees", "--asc"))
                self.assertEqual(
                    [float(v) for v in Path(path).read_text().split()], [503, 502, 499]
                )
                return json.dumps({"trunk_candidates": 1, "classified_trees": 0})

            with patch.object(survey, "run", side_effect=run):
                report = survey.audit_grid(
                    "gerardus", pose, [[1, 2, 3, 17]], Path(folder)
                )
        self.assertEqual(report["trunk_candidates"], 1)

    def test_legacy_crowns_do_not_count_as_roadside_rows(self):
        collection = {
            "features": [
                {"id": "legacy", "properties": {"layer": "trees", "kind": "tree"}},
                {
                    "id": "roadside",
                    "properties": {
                        "layer": "trees",
                        "kind": "tree",
                        "tree_method": survey.METHOD,
                    },
                },
            ]
        }
        self.assertEqual(len(survey.tree_features(collection)), 2)
        self.assertEqual(
            [f["id"] for f in survey.roadside_features(collection)], ["roadside"]
        )

    def test_published_trunk_comparison_is_one_to_one(self):
        placement = {
            "state": "placed",
            "sensor_to_site": {
                "matrix": [[1, 0, 0, 10], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
            },
        }
        detections = [{"base_m": [10, 0, 0]}, {"base_m": [10.2, 0, 0]}]
        tree = {
            "properties": {"layer": "trees", "kind": "tree"},
            "geometry": {"type": "LineString", "coordinates": [[0, 0, 0], [0, 0, 3]]},
        }
        self.assertEqual(
            survey.nearby_published_trunks(detections, {"features": [tree]}, placement),
            1,
        )

    def test_archive_index_requires_the_record_that_places_this_grid(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "grid.asc").write_text("# snapshot\n1 2 3 0 4 5\n")
            index = {
                "directory": root,
                "survey": {"record_id": "gms:accepted", "asc": "grid.asc"},
            }
            with self.assertRaisesRegex(ValueError, "does not match"):
                list(survey.indexed_points(index, "survey", "gms:other"))
            self.assertEqual(
                list(survey.indexed_points(index, "survey", "gms:accepted")),
                [(1, 2, 3)],
            )


if __name__ == "__main__":
    unittest.main()
