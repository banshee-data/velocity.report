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
        "coordinate_frame": {"frame_id": "sensor/a", "reference_frame": "ENU"},
        "crs": "sensor frame",
        "units": {"length": "m"},
        "vertical_reference": "sensor_origin",
        "placement": {
            "record_id": "pose-a",
            "site_frame_id": "site/a",
            "sensor_frame_id": "sensor/a",
            "heading_deg": 10,
            "up_sensor": [0, 0, 1],
            "model_id": "model-a",
            "bundle_id": "bundle-a",
            "check": {"passed": True, "samples": 50},
        },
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


def placed():
    matrix = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
    return {
        "version": 1,
        "export": "placement",
        "site": "test-junction",
        "state": "placed",
        "record": {
            "record_id": "pose-a",
            "registration_state": "accepted",
            "pose_source": "icp",
            "model_id": "model-a",
            "bundle_id": "bundle-a",
            "reviewed_at": "2026-01-01T00:00:00Z",
            "sigma_horizontal_m": 0.1,
            "check": {"passed": True, "samples": 50},
        },
        "frames": {"sensor": {"frame_id": "sensor/a"}, "site": {"frame_id": "site/a"}},
        "matrix_layout": "row-major",
        "sensor_to_site": {"matrix": deepcopy(matrix)},
        "site_to_city": {"matrix": deepcopy(matrix)},
        "sensor_to_city": {"matrix": deepcopy(matrix)},
        "heading_deg": 10,
        "up_sensor": [0, 0, 1],
        "marker": {"city_enu_m": [0, 0, 0]},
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

    def test_frame_and_placement_identity_cannot_change_without_lanes(self):
        for key in (
            "coordinate_frame",
            "record_id",
            "site_frame_id",
            "sensor_frame_id",
            "heading_deg",
            "up_sensor",
            "model_id",
            "bundle_id",
            "check",
            "units",
            "crs",
            "vertical_reference",
        ):
            with self.subTest(key=key), tempfile.TemporaryDirectory() as root:
                old = scene()
                path = Path(sv.write_collection(old, root))
                before = path.read_bytes()
                candidate = deepcopy(old)
                if key in candidate["placement"]:
                    candidate["placement"][key] = "changed"
                else:
                    candidate[key] = "changed"
                with self.assertRaisesRegex(RuntimeError, "changed frame or placement"):
                    sv.write_collection(candidate, root)
                self.assertEqual(path.read_bytes(), before)

    def test_metadata_only_vectors_keep_their_frame_and_placement(self):
        for change in ("frame", "placement", "remove_file"):
            with self.subTest(change=change), tempfile.TemporaryDirectory() as root:
                live, new = Path(root) / "live", Path(root) / "new"
                old = scene()
                old["features"] = []
                old["ground"] = None
                old["crosswalks"] = []
                path = Path(sv.write_collection(old, live))
                before = path.read_bytes()
                new.mkdir()
                if change != "remove_file":
                    candidate = deepcopy(old)
                    if change == "frame":
                        candidate["coordinate_frame"]["frame_id"] = "sensor/other"
                    else:
                        candidate["placement"]["record_id"] = "pose-b"
                    sv.write_collection(candidate, new)
                with self.assertRaisesRegex(RuntimeError, "changed frame or placement"):
                    publish.swap_assets(str(new), str(live))
                self.assertEqual(path.read_bytes(), before)
                self.assertTrue(new.is_dir())
                self.assertFalse(Path(str(live) + ".old").exists())

    def test_frame_identity_also_protects_a_lane_only_scene(self):
        with tempfile.TemporaryDirectory() as root:
            old = scene()
            old["ground"] = None
            old["crosswalks"] = []
            old["features"] = [
                {
                    "id": "lane",
                    "properties": {"layer": "street_use", "kind": "travel_lane"},
                }
            ]
            sv.write_collection(old, root)
            candidate = deepcopy(old)
            candidate["coordinate_frame"]["frame_id"] = "sensor/other"
            with self.assertRaisesRegex(RuntimeError, "changed frame or placement"):
                sv.write_collection(candidate, root)

    def test_direct_placement_write_refuses_a_changed_or_missing_transform(self):
        with tempfile.TemporaryDirectory() as root:
            sv.write_collection(scene(), root)
            path = Path(sv.write_placement(placed(), root))
            before = path.read_bytes()
            for key in ("sensor_to_site", "site_to_city", "sensor_to_city"):
                candidate = deepcopy(placed())
                candidate[key]["matrix"][0][3] = 1
                with self.subTest(key=key), self.assertRaisesRegex(
                    RuntimeError, "refusing to replace published placement"
                ):
                    sv.write_placement(candidate, root)
                self.assertEqual(path.read_bytes(), before)
            missing = deepcopy(placed())
            del missing["sensor_to_site"]
            with self.assertRaisesRegex(RuntimeError, "cannot check placement"):
                sv.write_placement(missing, root)
            self.assertEqual(path.read_bytes(), before)

    def test_sidecar_provenance_cannot_change_under_the_same_record_id(self):
        for key in (
            "registration_state",
            "pose_source",
            "model_id",
            "bundle_id",
            "reviewed_at",
            "sigma_horizontal_m",
            "check",
        ):
            with self.subTest(key=key), tempfile.TemporaryDirectory() as root:
                path = Path(sv.write_placement(placed(), root))
                before = path.read_bytes()
                changed = deepcopy(placed())
                changed["record"][key] = "changed"
                with self.assertRaisesRegex(
                    RuntimeError, "refusing to replace published placement"
                ):
                    sv.write_placement(changed, root)
                self.assertEqual(path.read_bytes(), before)

    def test_placement_is_protected_even_without_a_vectors_file(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(sv.write_placement(placed(), root))
            before = path.read_bytes()
            changed = deepcopy(placed())
            changed["sensor_to_city"]["matrix"][0][3] = 1
            with self.assertRaisesRegex(
                RuntimeError, "refusing to replace published placement"
            ):
                sv.write_placement(changed, root)
            self.assertEqual(path.read_bytes(), before)

    def test_staged_swap_refuses_changed_or_absent_placement(self):
        for mode in ("changed", "provenance", "absent"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as root:
                live, new = Path(root) / "live", Path(root) / "new"
                path = Path(sv.write_collection(scene(), live))
                placement_path = Path(sv.write_placement(placed(), live))
                before, before_placement = (
                    path.read_bytes(),
                    placement_path.read_bytes(),
                )
                sv.write_collection(scene(), new)
                if mode in ("changed", "provenance"):
                    changed = deepcopy(placed())
                    if mode == "changed":
                        changed["sensor_to_site"]["matrix"][0][3] = 1
                    else:
                        changed["record"]["bundle_id"] = "bundle-b"
                    sv.write_placement(changed, new)
                with self.assertRaisesRegex(
                    RuntimeError, "refusing to replace published placement"
                ):
                    publish.swap_assets(str(new), str(live))
                self.assertEqual(path.read_bytes(), before)
                self.assertEqual(placement_path.read_bytes(), before_placement)
                self.assertTrue(new.is_dir())
                self.assertFalse(Path(str(live) + ".old").exists())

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
