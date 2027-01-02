"""The final scene swap must not lose whole pieces of its reference context."""

from copy import deepcopy
import importlib.util
from pathlib import Path
import sys
import tempfile
import unittest

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location(
    "publish_scenes", HERE / "publish-scenes.py"
)
publish = importlib.util.module_from_spec(spec)
sys.modules["publish_scenes"] = publish
spec.loader.exec_module(publish)
sv = publish.scene_vectors


def scene():
    return {
        "site": "test-junction",
        "features": [
            {"id": "wall-a", "properties": {"layer": "wall_surfaces"}},
            {"id": "street-a", "properties": {"layer": "city_streets"}},
        ],
        "ground": {
            "positions": [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
            "indices": [0, 1, 2],
        },
        "crosswalks": [
            {
                "id": "crossing-a",
                "points": [[0, 0], [1, 1]],
                "paint": [[0, 0, 1, 1, 0.6]],
            }
        ],
    }


class ReferenceReplacementTest(unittest.TestCase):
    def test_direct_write_refuses_missing_layers_crossing_and_ground(self):
        for loss in ("wall_surfaces", "city_streets", "crossing-a", "ground"):
            with self.subTest(loss=loss), tempfile.TemporaryDirectory() as root:
                old = scene()
                path = Path(sv.write_collection(old, root))
                before = path.read_bytes()
                candidate = deepcopy(old)
                if loss == "ground":
                    candidate["ground"] = None
                elif loss == "crossing-a":
                    candidate["crosswalks"] = []
                else:
                    candidate["features"] = [
                        x
                        for x in candidate["features"]
                        if x["properties"]["layer"] != loss
                    ]
                    # A layer summary is not proof that the feature survived.
                    candidate["layers"] = {loss: 100}
                with self.assertRaisesRegex(
                    RuntimeError, loss if loss != "ground" else "missing ground"
                ):
                    sv.write_collection(candidate, root)
                self.assertEqual(path.read_bytes(), before)

    def test_staged_swap_checks_even_without_lanes_or_candidate_vectors(self):
        for missing_vectors in (False, True):
            with self.subTest(
                missing_vectors=missing_vectors
            ), tempfile.TemporaryDirectory() as root:
                live, new = Path(root) / "live", Path(root) / "new"
                path = Path(sv.write_collection(scene(), live))
                before = path.read_bytes()
                if missing_vectors:
                    new.mkdir()
                else:
                    candidate = scene()
                    candidate["features"] = candidate["features"][1:]
                    sv.write_collection(candidate, new)
                with self.assertRaisesRegex(RuntimeError, "wall_surfaces"):
                    publish.swap_assets(str(new), str(live))
                self.assertEqual(path.read_bytes(), before)
                self.assertTrue(new.is_dir())
                self.assertFalse(Path(str(live) + ".old").exists())

    def test_unchanged_context_and_new_crossing_are_accepted(self):
        with tempfile.TemporaryDirectory() as root:
            old = scene()
            sv.write_collection(old, root)
            candidate = deepcopy(old)
            candidate["crosswalks"].append({"id": "crossing-b"})
            sv.write_collection(candidate, root)
            self.assertEqual(
                sv.read_background(Path(root) / "vectors" / "vectors.geojson.gz"),
                candidate,
            )

    def test_unknown_layers_and_non_lane_street_use_remain_protected(self):
        for layer, kind in (
            ("retired_context", "wall"),
            ("future_context", "object"),
            ("lane_proposals", "travel_lane"),
            ("street_use", "driveway"),
        ):
            with self.subTest(
                layer=layer, kind=kind
            ), tempfile.TemporaryDirectory() as root:
                old = scene()
                old["features"].append(
                    {"id": "kept", "properties": {"layer": layer, "kind": kind}}
                )
                path = Path(sv.write_collection(old, root))
                before = path.read_bytes()
                candidate = deepcopy(old)
                candidate["features"].pop()
                with self.assertRaisesRegex(RuntimeError, "kept"):
                    sv.write_collection(candidate, root)
                self.assertEqual(path.read_bytes(), before)

    def test_staged_swap_accepts_a_new_crossing_with_unchanged_context(self):
        with tempfile.TemporaryDirectory() as root:
            live, new = Path(root) / "live", Path(root) / "new"
            previous = scene()
            sv.write_collection(previous, live)
            candidate = deepcopy(previous)
            candidate["crosswalks"].append({"id": "crossing-b", "paint": []})
            sv.write_collection(candidate, new)
            publish.swap_assets(str(new), str(live))
            self.assertEqual(
                sv.read_background(live / "vectors" / "vectors.geojson.gz"), candidate
            )
            self.assertFalse(new.exists())
            self.assertFalse(Path(str(live) + ".old").exists())

    def test_malformed_context_and_different_survey_are_refused(self):
        with tempfile.TemporaryDirectory() as root:
            sv.write_collection(scene(), root)
            for update in (
                {"ground": {}},
                {"crosswalks": [{"id": ""}]},
                {"site": "other"},
            ):
                with self.subTest(update=update):
                    with self.assertRaisesRegex(
                        RuntimeError, "cannot check reference context"
                    ):
                        sv.write_collection({**scene(), **update}, root)

    def test_partial_loss_and_changed_content_are_refused(self):
        for kind in ("partial", "crossing", "reference", "ground"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as root:
                old = scene()
                old["features"].append(
                    {"id": "wall-b", "properties": {"layer": "wall_surfaces"}}
                )
                path = Path(sv.write_collection(old, root))
                before = path.read_bytes()
                candidate = deepcopy(old)
                if kind == "partial":
                    candidate["features"].pop()
                elif kind == "crossing":
                    candidate["crosswalks"][0]["paint"] = []
                elif kind == "reference":
                    candidate["features"][0]["geometry"] = {
                        "type": "Point",
                        "coordinates": [1, 2],
                    }
                else:
                    candidate["ground"]["positions"][0][0] = 5
                with self.assertRaisesRegex(
                    RuntimeError, "refusing to replace published vectors"
                ):
                    sv.write_collection(candidate, root)
                self.assertEqual(path.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
