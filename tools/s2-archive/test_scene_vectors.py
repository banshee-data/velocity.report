"""Cover the parts of scene-vectors.py that would be wrong without anyone seeing.

A feature placed by the wrong side of the pose still draws; it just draws
beside the street it belongs to. These tests pin the transform, what a
published feature may carry, and the check that refuses a pose that does not
fit the scene.
"""

from copy import deepcopy
import gzip
import importlib.util
import json
import math
import os
import stat
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))

spec = importlib.util.spec_from_file_location(
    "scene_vectors", os.path.join(HERE, "scene-vectors.py")
)
scene_vectors = importlib.util.module_from_spec(spec)
sys.modules["scene_vectors"] = scene_vectors
spec.loader.exec_module(scene_vectors)


class CrosswalkDisplayTest(unittest.TestCase):
    def test_snapshot_replaces_present_empty_absent_and_deleted_paint(self):
        feature = {
            "id": "crossing",
            "geometry": {
                "type": "Polygon",
                "coordinates": [
                    [[1, 2, 0], [3, 2, 0], [3, 4, 0], [1, 4, 0], [1, 2, 0]]
                ],
            },
            "properties": {
                "layer": "street_use",
                "surface": "crossing",
                "row_id": "row2",
            },
        }
        for tags, expected in [
            (
                {"crosswalk_paint_enu_v1": "[[1.2,3,0,2.8,3,0,0.6]]"},
                [[0.2, 1, 1.8, 1, 0.6]],
            ),
            ({"crosswalk_paint_enu_v1": "[]"}, []),
            ({}, None),
        ]:
            current = {**feature, "properties": {**feature["properties"], **tags}}
            rows = scene_vectors.scene_crosswalks(
                {"features": [current]}, lambda p: [p[0] - 1, p[1] - 2, p[2]]
            )
            self.assertEqual(rows[0]["source_row"], "row2")
            self.assertNotIn("stripe_count", rows[0])
            self.assertEqual(rows[0]["points"], [[0, 0], [2, 0], [2, 2], [0, 2]])
            self.assertEqual(rows[0].get("paint"), expected)
        self.assertEqual(scene_vectors.scene_crosswalks({"features": []}, list), [])

    def test_pattern_is_authoritative_and_rejects_overlap_or_spill(self):
        source = scene_vectors.crosswalk_pattern
        ring = [[0, 0, 0], [4, 0, 0], [4, 5, 0], [0, 5, 0]]
        pattern = {
            "first": [0.5, 1, 0],
            "span": [3, 0, 0],
            "step": [0, 1.5, 0],
            "width_m": 0.6,
            "count": 3,
        }
        feature = {
            "id": "crossing",
            "geometry": {"type": "Polygon", "coordinates": [[*ring, ring[0]]]},
            "properties": {
                "layer": "street_use",
                "surface": "crossing",
                "row_id": "row",
                source.PAINT_TAG: "[]",
            },
        }
        for step, reason in (([0, 0.5, 0], "clear gap"), ([0.5, 1.5, 0], "outside")):
            feature["properties"][source.PATTERN_TAG] = json.dumps(
                {**pattern, "step": step}
            )
            with self.assertRaisesRegex(ValueError, reason):
                scene_vectors.scene_crosswalks({"features": [feature]}, list)
        feature["properties"][source.PATTERN_TAG] = json.dumps(pattern)
        (rendered,) = scene_vectors.scene_crosswalks({"features": [feature]}, list)
        self.assertEqual(
            rendered["paint"],
            [[0.5, 1, 3.5, 1, 0.6], [0.5, 2.5, 3.5, 2.5, 0.6], [0.5, 4, 3.5, 4, 0.6]],
        )

    def test_reviewed_paint_gap_preserves_the_shared_grid(self):
        source = scene_vectors.crosswalk_pattern
        pattern = {
            "first": [0.5, 1, 0],
            "span": [3, 0, 0],
            "step": [0, 1.5, 0],
            "width_m": 0.6,
            "count": 5,
            "omitted_indices": [2],
        }
        strokes = source.pattern_strokes(pattern)
        self.assertEqual([stroke[1] for stroke in strokes], [1, 2.5, 5.5, 7])
        self.assertEqual([stroke[4] for stroke in strokes], [1, 2.5, 5.5, 7])
        self.assertEqual({stroke[6] for stroke in strokes}, {0.6})
        source.check_footprint(strokes, [[0, 0, 0], [4, 0, 0], [4, 8, 0], [0, 8, 0]])
        for omitted in ([0], [4], [3, 1], [1, 1], [True], [1.0], "2"):
            with self.subTest(omitted=omitted):
                with self.assertRaisesRegex(ValueError, "omitted indices"):
                    source.pattern_strokes({**pattern, "omitted_indices": omitted})

    def test_breaks_split_strokes_in_place_including_slope_and_omissions(self):
        source = scene_vectors.crosswalk_pattern
        pattern = {
            "first": [1, 0.5, 21],
            "span": [3, 0, 0.3],
            "step": [0.2, 1, 0.1],
            "width_m": 0.6,
            "count": 4,
            "omitted_indices": [1],
            "stripe_gaps": [[0, 0.25, 0.5], [0, 0.625, 0.75], [3, 0.25, 0.5]],
        }
        bars = source.pattern_strokes(pattern)
        self.assertEqual(len(bars), 6)
        self.assertAlmostEqual(bars[1][2], 21.15)
        self.assertAlmostEqual(bars[-1][2], 21.45)
        ring = [[0, 0, 0], [5, 0, 0], [5, 4, 0], [0, 4, 0]]
        feature = {
            "id": "broken",
            "geometry": {"type": "Polygon", "coordinates": [[*ring, ring[0]]]},
            "properties": {
                "layer": "street_use",
                "surface": "crossing",
                "row_id": "rev",
                source.PATTERN_TAG: json.dumps(pattern),
                source.PAINT_TAG: "[]",
            },
        }
        (rendered,) = scene_vectors.scene_crosswalks({"features": [feature]}, list)
        self.assertEqual(
            rendered["paint"],
            [
                [1, 0.5, 1.75, 0.5, 0.6],
                [2.5, 0.5, 2.875, 0.5, 0.6],
                [3.25, 0.5, 4, 0.5, 0.6],
                [1.4, 2.5, 4.4, 2.5, 0.6],
                [1.6, 3.5, 2.35, 3.5, 0.6],
                [3.1, 3.5, 4.6, 3.5, 0.6],
            ],
        )
        self.assertEqual(rendered["stripe_count"], 3)
        for bad in (
            None,
            {},
            [[]],
            [[1, 0.1, 0.3]],
            [[4, 0.1, 0.3]],
            [[True, 0.1, 0.3]],
            [[0.0, 0.1, 0.3]],
            [[0, 0.1, True]],
            [[0, 0, 0.3]],
            [[0, 0.4, 1]],
            [[0, 0.4, 0.3]],
            [[0, 0.3, 0.3001]],
            [[0, 0.2, 0.6], [0, 0.4, 0.8]],
            [[2, 0.2, 0.6], [0, 0.4, 0.8]],
            [[0, 0.2, 0.6], [0, 0.6, 0.8]],
            [[0, 0.1, math.inf]],
            [[0, 0.1, 0.3]] * 148,
        ):
            with self.subTest(gaps=bad), self.assertRaises(ValueError):
                source.pattern_strokes({**pattern, "stripe_gaps": bad})

    def test_parallel_margin_is_independent_of_site_origin(self):
        source = scene_vectors.crosswalk_pattern
        for y in (0, 10, 100, -100):
            with self.subTest(y=y):
                ring = [[0, y, 0], [5, y, 0], [5, y + 3, 0], [0, y + 3, 0]]
                observed = [[0.1, y + v, 0, 4.9, y + v, 0, 0.6] for v in (0.3, 2.7)]
                pattern = source.fit_pattern(observed, ring)
                bars = source.pattern_strokes(pattern)
                source.check_footprint(bars, ring, tolerance_m=0)
                self.assertEqual(len(bars), 2)
                self.assertAlmostEqual(bars[0][1] - y, 0.32)
                self.assertAlmostEqual(bars[1][1] - y, 2.68)
                # A real conflict at a parallel edge must still reject the fit.
                limit = source._span(
                    source._edges(ring),
                    [1, 0],
                    [0, 1],
                    (y + 0.319, y + 2.68),
                    0.3,
                    0,
                    0.02,
                )
                self.assertGreater(limit[0], limit[1])

    def test_split_paint_fits_one_stripe_and_shares_width_span_and_pitch(self):
        source = scene_vectors.crosswalk_pattern
        ring = [[0, 0, 0], [4, 0, 0], [5, 6, 0], [1, 6, 0]]
        evidence = [
            [0.5, 1, 0, 3.7, 1, 0, 0.6],
            [0.8, 3, 0, 2, 3, 0, 0.7],
            [2.3, 3.04, 0, 4.2, 3.04, 0, 0.65],
            [1.2, 5, 0, 4.6, 5, 0, 0.7],
        ]
        pattern = source.fit_pattern(evidence, ring)
        strokes = source.pattern_strokes(pattern)
        self.assertEqual(len(strokes), 3)
        self.assertEqual({line[-1] for line in strokes}, {0.675})
        for i, line in enumerate(strokes):
            self.assertLess(
                math.dist(source.delta(line[3:6], line[:3]), pattern["span"]), 1e-12
            )
            self.assertEqual(line[1], 1 + 2 * i)

    def test_fit_uses_full_spans_when_every_bar_is_split(self):
        source = scene_vectors.crosswalk_pattern
        outline = [[0, 0, 0], [4, 0, 0], [4, 6, 0], [0, 6, 0]]
        evidence = []
        for y in (1, 3, 5):
            evidence.extend(
                [
                    [0.5, y, 0, 1.95, y, 0, 0.6],
                    [3.5, y + 0.04, 0, 2.05, y + 0.04, 0, 0.6],
                ]
            )
        pattern = source.fit_pattern(evidence[::-1], outline)
        self.assertEqual(pattern["count"], 3)
        strokes = source.pattern_strokes(pattern)
        for stroke, y in zip(
            sorted(strokes, key=lambda line: line[1]), (1.02, 3.02, 5.02)
        ):
            self.assertAlmostEqual(stroke[1], y)
            self.assertAlmostEqual(stroke[4], y)
            self.assertAlmostEqual(abs(stroke[3] - stroke[0]), 3)
        self.assertEqual(pattern["width_m"], 0.6)

    def test_published_marina_golden_round_trip_is_capture_bound(self):
        source = scene_vectors.crosswalk_pattern
        module = Path(HERE).parents[1] / "public_html/src/js/marina-review-geometry.js"
        legacy = json.loads(module.read_text().split(chr(96))[1])
        scan = {
            "captureRef": "capture",
            "scanId": "scan",
            "pose": {"sensorFrameId": "sensor"},
        }
        rotation = {"w": 0.7, "z": 0.7}
        shift = [11, -14, 4]
        matrix = scene_vectors.rotation(rotation)

        def to_site(x, y):
            return [
                source.dot(row, [x, y, x / 20]) + t for row, t in zip(matrix, shift)
            ]

        self.assertEqual([len(c["paint"]) for c in legacy["crosswalks"]], [7, 12])
        for crossing in legacy["crosswalks"]:
            points = [to_site(*point) for point in crossing["points"]]
            saved = source.fit_published_pattern(crossing["paint"], to_site)
            saved["historical_replay"] = {
                "capture_ref": "capture",
                "scan_id": "scan",
                "sensor_frame_id": "sensor",
                "record_id": legacy["placement"],
                "rotation_wxyz": [0.7, 0, 0, 0.7],
                "translation_m": shift,
                "outline_enu": points,
            }
            feature = {
                "id": "arrow-feature",
                "geometry": {"type": "Polygon", "coordinates": [[*points, points[0]]]},
                "properties": {
                    "layer": "street_use",
                    "surface": "crossing",
                    "row_id": "arrow-row",
                    source.PATTERN_TAG: json.dumps(saved),
                },
            }
            collection = {"features": [feature]}
            (same,) = scene_vectors.scene_crosswalks(collection, list, scan)
            self.assertEqual(same["paint"], crossing["paint"])
            self.assertEqual(same["source_row"], "arrow-row")
            for a, b in zip(same["points"], crossing["points"]):
                self.assertLess(math.dist(a, b), 1e-10)
            (other,) = scene_vectors.scene_crosswalks(
                collection, list, {**scan, "captureRef": "another capture"}
            )
            self.assertNotEqual(other["paint"], crossing["paint"])
            self.assertEqual(other["points"], [point[:2] for point in points])

    def test_retired_historical_outline_leaves_the_exact_paint_projection(self):
        source = scene_vectors.crosswalk_pattern
        pattern = {
            "first": [10.5, 1, 0],
            "span": [3, 0, 0],
            "step": [0, 1.5, 0],
            "width_m": 0.6,
            "count": 3,
            "historical_replay": {
                "capture_ref": "capture",
                "scan_id": "scan",
                "sensor_frame_id": "sensor",
                "record_id": "historical",
                "rotation_wxyz": [1, 0, 0, 0],
                "translation_m": [10, 0, 0],
            },
        }
        ring = [[10, 0, 0], [14, 0, 0], [14.5, 5, 0], [10, 5, 0]]
        feature = {
            "id": "crossing",
            "geometry": {"type": "Polygon", "coordinates": [[*ring, ring[0]]]},
            "properties": {
                "layer": "street_use",
                "surface": "crossing",
                "row_id": "amended",
                source.PATTERN_TAG: json.dumps(pattern),
            },
        }
        scan = {
            "captureRef": "capture",
            "scanId": "scan",
            "pose": {"sensorFrameId": "sensor"},
        }
        (reopened,) = scene_vectors.scene_crosswalks(
            {"features": [feature]}, list, scan
        )
        self.assertEqual(reopened["points"], [[0, 0], [4, 0], [4.5, 5], [0, 5]])
        self.assertEqual(reopened["paint"][0], [0.5, 1, 3.5, 1, 0.6])


class ReviewedLaneWindowsTest(unittest.TestCase):
    def test_windows_follow_recorded_capture_and_exact_lane_geometry(self):
        site = "lombard-laguna"
        sha = "ab" * 32
        start = "1788371910258816330"
        feature = {
            "id": "lane-x",
            "geometry": {"type": "LineString", "coordinates": [[2, 4, 0], [5, 4, 0]]},
            "properties": {"layer": "street_use", "kind": "travel_lane", "bound": "E"},
        }
        window = {
            "source_vrlog_sha256": sha,
            "part_start_ns": start,
            "start_ns": "1788371910258816000",
            "end_ns": "1788372210424438000",
        }
        receipt = {
            "site": site,
            "placement": {"record_id": "registered-pose"},
            "reviewed_travel_lanes": {
                "schema": "reviewed_lane_scope_v1",
                "features": [feature],
                "scopes": [
                    {**window, "feature_ids": ["lane-x"]},
                    {
                        **window,
                        "part_start_ns": "1788371910258816331",
                        "feature_ids": ["lane-x"],
                    },
                ],
            },
        }
        proof = scene_vectors.lane_review_features(receipt)
        original = {
            "site": site,
            "placement": receipt["placement"],
            "features": [feature],
        }
        with tempfile.TemporaryDirectory() as root:
            part = Path(root) / "part-000"
            part.mkdir()
            (part / "header.json").write_text(
                json.dumps(
                    {"site": site, "source_vrlog_sha256": sha, "start_ns": start}
                )
            )
            fresh = deepcopy(original)
            self.assertEqual(
                scene_vectors.retain_reviewed_lane_windows(fresh, proof, root), 1
            )
            self.assertEqual(
                fresh["features"][0]["properties"]["reviewed_lane_windows"], [window]
            )
            self.assertEqual(
                scene_vectors.retain_reviewed_lane_windows(
                    deepcopy(original), fresh, root
                ),
                1,
            )

            changed = deepcopy(original)
            changed["features"][0]["geometry"]["coordinates"][0][0] = 2.01
            self.assertEqual(
                scene_vectors.retain_reviewed_lane_windows(changed, proof, root), 0
            )
            changed = deepcopy(original)
            changed["placement"]["record_id"] = "another-pose"
            self.assertEqual(
                scene_vectors.retain_reviewed_lane_windows(changed, proof, root), 0
            )

            invalid = deepcopy(proof)
            invalid["features"][0]["properties"]["reviewed_lane_windows"][0][
                "end_ns"
            ] = window["start_ns"]
            with self.assertRaisesRegex(ValueError, "invalid reviewed lane window"):
                scene_vectors.retain_reviewed_lane_windows(
                    deepcopy(original), invalid, root
                )


def yaw_pose(deg, t=(10.0, -20.0, 23.0)):
    """A pose turning the sensor deg about the vertical, at t in the site frame."""
    half = math.radians(deg) / 2
    return {
        "translationM": {"x": t[0], "y": t[1], "z": t[2]},
        "rotation": {"w": math.cos(half), "x": 0.0, "y": 0.0, "z": math.sin(half)},
        "siteFrameId": "site/808580f47",
        "sensorFrameId": "sensor/hesai-pandar40p",
        "source": "POSE_SOURCE_ICP",
    }


def to_site(pose, p):
    R = scene_vectors.rotation(pose["rotation"])
    t = [pose["translationM"][k] for k in "xyz"]
    return [sum(R[r][c] * p[c] for c in range(3)) + t[r] for r in range(3)]


def feature(layer, geometry, **props):
    return {
        "type": "Feature",
        "id": f"gms:{layer}",
        "geometry": geometry,
        "properties": {"layer": layer, **props},
    }


class TransformTest(unittest.TestCase):
    def test_into_sensor_inverts_the_pose(self):
        pose = {
            "translationM": {"x": -14.1, "y": -41.9, "z": 23.3},
            "rotation": {"w": 0.3128, "x": -0.0071, "y": 0.0223, "z": -0.9495},
        }
        apply = scene_vectors.into_sensor(pose)
        for p in ([0, 0, 0], [5, -3, 2], [-40, 12, -2.5]):
            back = apply(to_site(pose, p))
            for a, b in zip(back, p):
                self.assertAlmostEqual(a, b, places=9)

    def test_heading_is_the_azimuth_of_sensor_y(self):
        # A quarter turn anticlockwise points sensor +Y west.
        self.assertAlmostEqual(scene_vectors.heading_deg(yaw_pose(90)), 270.0)
        self.assertAlmostEqual(scene_vectors.heading_deg(yaw_pose(0)), 0.0)

    def test_a_zero_quaternion_is_refused(self):
        with self.assertRaises(ValueError):
            scene_vectors.rotation({"w": 0, "x": 0, "y": 0, "z": 0})


class LayersTest(unittest.TestCase):
    def test_building_walls_replace_box_walls_and_footprints(self):
        served = [
            "street_use",
            "boxes",
            "box_walls",
            "footprints",
            "wall_surfaces",
            "osm",
            "trees",
        ]
        self.assertEqual(
            scene_vectors.wanted_layers(served),
            ["footprints", "wall_surfaces", "trees", "street_use"],
        )

    def test_footprints_stand_in_when_there_are_no_walls(self):
        served = ["footprints", "observed", "lane_markings", "intersections"]
        self.assertEqual(
            scene_vectors.wanted_layers(served),
            ["footprints", "observed"],
        )

    def test_public_export_requests_saved_lanes_only(self):
        self.assertEqual(
            scene_vectors.wanted_layers(["lane_proposals", "street_use"]),
            ["street_use"],
        )


class FeaturesTest(unittest.TestCase):
    def test_saved_lane_keeps_all_its_directed_vertices_outside_the_context_radius(
        self,
    ):
        points = [[128.0, 7.0, 0.0], [100.0, 6.0, 0.0], [94.0, 3.0, 0.0]]
        line = {
            "type": "Feature",
            "id": "lane-1",
            "geometry": {"type": "LineString", "coordinates": points},
            "properties": {
                "layer": "street_use",
                "kind": "travel_lane",
                "width_m": "2.75",
            },
        }
        [exported] = scene_vectors.scene_features(
            {"features": [line]}, lambda xy: xy, radius_m=90
        )
        self.assertEqual(exported["id"], "lane-1")
        self.assertEqual(exported["geometry"]["coordinates"], points)
        self.assertEqual(exported["properties"]["width_m"], "2.75")

    pose = yaw_pose(30)

    def site(self, *p):
        return [round(v, 6) for v in to_site(self.pose, list(p))]

    def features(self, collection, radius=90):
        return scene_vectors.scene_features(
            collection, scene_vectors.into_sensor(self.pose), radius
        )

    def test_roadside_tree_keeps_trunk_and_transformed_canopy(self):
        tree = feature(
            "trees",
            {
                "type": "LineString",
                "coordinates": [[12, -19, 20], [12.3, -19, 23]],
            },
            kind="tree",
            source="registered-scans",
            state="proposed",
            row_id="gms:revision",
            tree_method="roadside-background-v1",
            dbh_m=0.38,
            height_m=7,
            crown_base_m=3,
            crown_radius_m=1.5,
            crown_x_m=13,
            crown_y_m=-18,
            crown_base_source="background-grid",
        )
        (exported,) = self.features({"features": [tree]})
        props = exported["properties"]
        expected = self.features(
            {
                "features": [
                    feature(
                        "trees",
                        {
                            "type": "LineString",
                            "coordinates": [[13, -18, 25], [13, -18, 26]],
                        },
                    )
                ]
            }
        )[0]["geometry"]["coordinates"][0]
        self.assertEqual(props["crown_centre_sensor_m"], expected)
        self.assertEqual(props["source_ids"], ["scans"])
        self.assertEqual(props["dbh_m"], 0.38)
        self.assertEqual(props["tree_method"], "roadside-background-v1")
        self.assertNotIn("row_id", props)
        self.assertNotIn("crown_x_m", props)

    def test_coordinates_come_back_in_the_sensor_frame_rounded(self):
        line = {
            "type": "LineString",
            "coordinates": [self.site(1.234, 2.345, -2.5), self.site(4, 5, -2.5)],
        }
        [f] = self.features({"features": [feature("city_streets", line, kind="road")]})
        self.assertEqual(
            f["geometry"]["coordinates"], [[1.23, 2.35, -2.5], [4.0, 5.0, -2.5]]
        )

    def test_footprint_keeps_a_narrow_corner_and_original_clip(self):
        # The notch closes into a doubled edge on the centimetre grid.
        xy = [
            (0, 0),
            (3, 0),
            (3, 2),
            (1.004, 2),
            (1.004, 1),
            (1.001, 1),
            (1.001, 2),
            (0, 2),
            (0, 0),
        ]
        ring = [self.site(x, y, 0.103) for x, y in xy]
        geometry = {"type": "Polygon", "coordinates": [ring]}
        [f] = self.features({"features": [feature("footprints", geometry)]})
        self.assertEqual(f["properties"]["coordinate_rounding_m"], 0.001)
        self.assertEqual(f["geometry"]["coordinates"], [[[x, y, 0.103] for x, y in xy]])
        # The nearest vertex falls just outside 2 * radius before rounding.
        tiny = [
            self.site(x, y, 0)
            for x, y in [(2.001, 0), (2.004, 0), (2.004, 1), (2.001, 1), (2.001, 0)]
        ]
        geometry["coordinates"] = [tiny]
        [f] = self.features({"features": [feature("footprints", geometry)]}, radius=1)
        self.assertEqual(f["geometry"]["coordinates"][0][0][0], 2.001)

    def test_only_recoverable_single_ring_masks_change_precision(self):
        for xy, layer, kind in [
            ([(0, 0), (2.001, 0), (2, 2), (0, 0)], "footprints", "Polygon"),
            ([(0, 0), (2, 2), (0, 2), (2, 0), (0, 0)], "footprints", "Polygon"),
            ([(0, 0), (0.0001, 0), (0, 1), (0, 0)], "footprints", "Polygon"),
            ([(0, 0), (0.003, 0), (0, 1), (0, 0)], "wall_surfaces", "Polygon"),
            ([(0, 0), (0.003, 0), (0, 1), (0, 0)], "footprints", "MultiPolygon"),
        ]:
            ring = [self.site(x, y, 0.123) for x, y in xy]
            coords = [ring] if kind == "Polygon" else [[ring]]
            geometry = {"type": kind, "coordinates": coords}
            [f] = self.features({"features": [feature(layer, geometry)]})
            self.assertNotIn("coordinate_rounding_m", f["properties"])
            self.assertEqual(
                f["geometry"]["coordinates"],
                scene_vectors.map_coordinates(
                    coords, scene_vectors.into_sensor(self.pose)
                ),
            )

    def test_ring_touch_cross_and_backtrack(self):
        simple = scene_vectors.simple_footprint_ring
        self.assertTrue(simple([(0, 0), (0, 1), (0, 1), (0, 2), (2, 0), (0, 0)]))
        self.assertFalse(simple([(0, 0), (2, 2), (2, 0), (0, 2), (0, 0)]))
        self.assertFalse(simple([(0, 0), (2, 0), (1, 0), (1, 1), (0, 0)]))
        self.assertFalse(simple([(0, 0), (0, 2), (2, 2), (0, 1), (2, 0), (0, 0)]))
        self.assertFalse(simple([(0, 0), (0, 2), (2, 2), (2, 0)]))

    def test_only_geometry_and_its_context_are_kept(self):
        ring = [
            self.site(0, 5, -2.5),
            self.site(4, 5, -2.5),
            self.site(4, 5, 6),
            self.site(0, 5, -2.5),
        ]
        props = {
            "kind": "wall_surface",
            "state": "proposed",
            "name": "Some Building",
            "roof:shape": "gabled",
            "building:part": "yes",
            "party": "true",
            "height_m": "8.25",
            "model_id": "sha256:abc",
        }
        [f] = self.features(
            {
                "features": [
                    feature(
                        "wall_surfaces",
                        {"type": "Polygon", "coordinates": [ring]},
                        **props,
                    )
                ]
            }
        )
        self.assertEqual(
            f["properties"],
            {
                "layer": "wall_surfaces",
                "kind": "wall_surface",
                "evidence_status": "inferred",
                "source_ids": ["datasf-footprints", "3dep"],
                "state": "proposed",
                "height_m": 8.25,
            },
        )

    def test_proposed_lanes_keep_grade_and_field_provenance_without_adoption(self):
        line = {
            "type": "LineString",
            "coordinates": [self.site(1, -2, -2), self.site(30, -2, -2)],
        }
        proposal = feature(
            "lane_proposals",
            line,
            kind="travel_lane",
            confidence="medium",
            field_ids="sha256:field",
            author="private name",
        )
        adopted = feature(
            "lane_proposals", line, kind="travel_lane", adopted_by="saved-lane"
        )
        rejected = feature(
            "lane_proposals", line, kind="travel_lane", review="rejected"
        )
        [out] = self.features({"features": [proposal, adopted, rejected]})
        self.assertEqual(out["properties"]["confidence"], "medium")
        self.assertEqual(out["properties"]["field_ids"], "sha256:field")
        self.assertEqual(out["properties"]["evidence_status"], "inferred")
        self.assertNotIn("author", out["properties"])
        self.assertNotIn("adopted_by", out["properties"])

    def test_travel_lanes_keep_their_direction_and_limit_only(self):
        line = {
            "type": "LineString",
            "coordinates": [self.site(1, -2, -2), self.site(30, -2, -2)],
        }
        lane = feature(
            "street_use",
            line,
            kind="travel_lane",
            lane_type="general",
            width_m="3.2",
            bound="E",
            direction_name="Kirkham St eastbound",
            speed_limit="25",
            speed_limit_unit="mph",
            speed_limit_source="sign",
            speed_limit_effective_from="2026-01-01",
            author="operator name",
            edited_at="2026-11-04T00:00:00Z",
            proposal="gms:p1",
            row_id="row-1",
        )
        space = feature(
            "street_use",
            {
                "type": "Polygon",
                "coordinates": [
                    [
                        self.site(0, 0, -2),
                        self.site(1, 0, -2),
                        self.site(1, 1, -2),
                        self.site(0, 0, -2),
                    ]
                ],
            },
            kind="parking_space",
        )
        [f] = self.features({"features": [lane, space]})
        self.assertEqual(
            f["properties"],
            {
                "layer": "street_use",
                "kind": "travel_lane",
                "evidence_status": "inferred",
                "source_ids": ["operator"],
                "lane_type": "general",
                "width_m": "3.2",
                "bound": "E",
                "direction_name": "Kirkham St eastbound",
                "speed_limit": "25",
                "speed_limit_unit": "mph",
                "speed_limit_source": "sign",
                "speed_limit_effective_from": "2026-01-01",
            },
        )

    def test_experimental_layers_are_not_exported(self):
        line = {
            "type": "LineString",
            "coordinates": [self.site(1, 1, -2), self.site(2, 2, -2)],
        }
        self.assertEqual(
            self.features(
                {
                    "features": [
                        feature(layer, line)
                        for layer in ("lane_markings", "street_furniture")
                    ]
                }
            ),
            [],
        )

    def test_registered_faces_are_check_only_and_tree_dimensions_are_kept(self):
        line = {
            "type": "LineString",
            "coordinates": [self.site(1, 1, -2), self.site(1, 1, 5)],
        }
        collection = {
            "features": [
                feature("wall_planes", line),
                feature("observed", line, kind="facade"),
                feature(
                    "trees", line, crown_radius_m="3.5", crown_base_m=2, height_m=10
                ),
            ]
        }
        [tree] = self.features(collection)
        self.assertEqual(tree["properties"]["layer"], "trees")
        self.assertEqual(tree["properties"]["crown_radius_m"], 3.5)
        checked = scene_vectors.scene_features(
            collection, scene_vectors.into_sensor(self.pose), include_registration=True
        )
        self.assertEqual(len(checked), 3)

    def test_gerardus_source_words_become_source_ids(self):
        ring = [
            self.site(0, 5, -2),
            self.site(3, 5, -2),
            self.site(3, 5, 2),
            self.site(0, 5, -2),
        ]
        [f] = self.features(
            {
                "features": [
                    feature(
                        "wall_surfaces",
                        {"type": "Polygon", "coordinates": [ring]},
                        source="datasf+registered-scans",
                    )
                ]
            }
        )
        self.assertEqual(f["properties"]["source_ids"], ["datasf-footprints", "scans"])

    def test_far_features_osm_and_registration_marks_are_left_out(self):
        near = {
            "type": "LineString",
            "coordinates": [self.site(1, 1, -2), self.site(2, 2, -2)],
        }
        far = {
            "type": "LineString",
            "coordinates": [self.site(200, 0, -2), self.site(210, 0, -2)],
        }
        collection = {
            "features": [
                feature("observed", near, kind="kerb"),
                feature("observed", near, kind="sensor"),
                feature("observed", near, kind="lane_marking"),
                feature("osm", near, kind="road"),
                feature("city_streets", far, kind="road"),
                feature(
                    "city_intersections",
                    {"type": "Point", "coordinates": self.site(0, 0, 0)},
                ),
            ]
        }
        kept = self.features(collection)
        self.assertEqual(
            [(f["properties"]["layer"], f["properties"]["kind"]) for f in kept],
            [("observed", "kerb")],
        )

    def test_features_come_in_drawing_order(self):
        line = {
            "type": "LineString",
            "coordinates": [self.site(1, 1, -2), self.site(2, 2, -2)],
        }
        collection = {
            "features": [
                feature("trees", line, kind="tree"),
                feature("city_streets", line, kind="road"),
                feature("lane_markings", line, kind="lane_marking"),
            ]
        }
        layers = [f["properties"]["layer"] for f in self.features(collection)]
        self.assertEqual(layers, ["city_streets", "trees"])


class PlacementCheckTest(unittest.TestCase):
    def walls(self):
        """Two walls at right angles, 10 m from the sensor."""
        rings = [
            [
                [-10, 10, -2.5],
                [10, 10, -2.5],
                [10, 10, 5],
                [-10, 10, 5],
                [-10, 10, -2.5],
            ],
            [
                [10, -10, -2.5],
                [10, 10, -2.5],
                [10, 10, 5],
                [10, -10, 5],
                [10, -10, -2.5],
            ],
        ]
        return [
            {
                "geometry": {"type": "Polygon", "coordinates": [r]},
                "properties": {"layer": "wall_planes"},
            }
            for r in rings
        ]

    def background(self, dx=0.0):
        points = []
        for z in (-2.0, 0.0, 2.0, 4.0):
            for u in range(-10, 11):
                points.append([u + dx, 10.0, z])
                points.append([10.0 + dx, float(u), z])
        return points

    def test_a_pose_that_fits_passes(self):
        check = scene_vectors.placement_check(self.walls(), self.background())
        self.assertTrue(check["passed"])
        self.assertGreater(check["at_pose"], max(check["moved"].values()))

    def test_a_pose_from_elsewhere_fails(self):
        check = scene_vectors.placement_check(self.walls(), self.background(dx=4.0))
        self.assertFalse(check["passed"])

    def test_nothing_to_check_fails(self):
        self.assertFalse(scene_vectors.placement_check([], self.background())["passed"])


class ModesTest(unittest.TestCase):
    def test_off_asks_nothing(self):
        with mock.patch.object(scene_vectors, "build_collection") as build:
            self.assertIsNone(
                scene_vectors.export_scene_vectors("s", "S", "/nope", "off")
            )
        build.assert_not_called()

    def test_no_pose_is_no_vectors_in_any_mode(self):
        for mode in ("auto", "required"):
            with mock.patch.object(
                scene_vectors,
                "build_collection",
                side_effect=scene_vectors.NoPose("none"),
            ):
                said = []
                self.assertIsNone(
                    scene_vectors.export_scene_vectors(
                        "s", "S", "/nope", mode, say=said.append
                    )
                )
                self.assertIn("vectors: none", said[0])

    def test_an_unreachable_gerardus_fails_only_when_required(self):
        error = scene_vectors.Unreachable("refused")
        with mock.patch.object(scene_vectors, "build_collection", side_effect=error):
            self.assertIsNone(
                scene_vectors.export_scene_vectors(
                    "s", "S", "/nope", "auto", say=lambda m: None
                )
            )
            with self.assertRaises(scene_vectors.Unreachable):
                scene_vectors.export_scene_vectors(
                    "s", "S", "/nope", "required", say=lambda m: None
                )


class SourcesTest(unittest.TestCase):
    def test_osm_and_local_paths_are_left_out(self):
        site = {
            "site": {
                "sources": [
                    {
                        "layer": "REFERENCE_LAYER_AERIAL_POINTS",
                        "name": "USGS 3DEP",
                        "uri": "/Volumes/banshee-results/sf-gis/ept.json",
                        "licence": "public-domain",
                        "attribution": "U.S. Geological Survey",
                    },
                    {
                        "layer": "REFERENCE_LAYER_OSM",
                        "name": "OpenStreetMap",
                        "licence": "ODbL-1.0",
                    },
                ]
            }
        }
        with mock.patch.object(scene_vectors, "grpc", return_value=site):
            _, sources = scene_vectors.site_sources("808580f47")
        self.assertEqual(sorted(sources), ["3dep", "operator", "scans"])
        self.assertNotIn("uri", sources["3dep"])
        self.assertNotIn(
            "retrieved_at", sources["3dep"], "an absent member stays absent"
        )
        self.assertNotIn("/Volumes", json.dumps(sources))


class WriteTest(unittest.TestCase):
    def test_the_file_is_gzipped_and_readable_by_others(self):
        with tempfile.TemporaryDirectory() as assets:
            path = scene_vectors.write_collection(
                {"type": "FeatureCollection", "features": []}, assets
            )
            self.assertEqual(
                path, os.path.join(assets, "vectors", "vectors.geojson.gz")
            )
            self.assertEqual(stat.S_IMODE(os.stat(path).st_mode), 0o644)
            with gzip.open(path) as fh:
                self.assertEqual(json.load(fh)["type"], "FeatureCollection")
            self.assertEqual(
                os.listdir(os.path.join(assets, "vectors")), ["vectors.geojson.gz"]
            )


class ContextTest(unittest.TestCase):
    def test_building_context_extends_to_twice_the_other_feature_radius(self):
        geometry = {"type": "LineString", "coordinates": [[150, 0, 0], [155, 0, 0]]}
        features = scene_vectors.scene_features(
            {
                "features": [
                    feature("city_streets", geometry),
                    feature("wall_surfaces", geometry),
                    feature("trees", geometry),
                ]
            },
            lambda p: p,
        )
        self.assertEqual(
            [f["properties"]["layer"] for f in features], ["wall_surfaces"]
        )
        self.assertEqual(
            scene_vectors.scene_features(
                {"features": [feature("wall_surfaces", geometry)]},
                lambda p: p,
                include_registration=True,
            ),
            [],
        )
        geometry["coordinates"] = [[190, 0, 0], [195, 0, 0]]
        self.assertEqual(
            scene_vectors.scene_features(
                {"features": [feature("wall_surfaces", geometry)]}, lambda p: p
            ),
            [],
        )

    def test_collection_records_true_vertical_and_separate_building_coverage(self):
        from contextlib import ExitStack

        pose = yaw_pose(0)
        pose["rotation"] = {
            "w": math.cos(math.pi / 12),
            "x": math.sin(math.pi / 12),
            "y": 0,
            "z": 0,
        }
        with ExitStack() as stack:
            for name, value in dict(
                scene_cell=("cell", "Title"),
                served_layers=[],
                accepted_scan=({}, {"pose": pose}, {}),
                site_sources=({}, {}),
                site_geometry={"features": []},
                read_background={"points": []},
                placement_check={"passed": True},
                http_json=dict(nx=2, ny=2, x0=130, y0=-20, cell_m=1, heights=[20] * 4),
            ).items():
                stack.enter_context(
                    mock.patch.object(scene_vectors, name, return_value=value)
                )
            collection = scene_vectors.build_collection("site", "Title", "/unused")
        up = collection["placement"]["up_sensor"]
        R = scene_vectors.rotation(pose["rotation"])
        for r, expected in enumerate([0, 0, 1]):
            self.assertAlmostEqual(
                sum(R[r][c] * up[c] for c in range(3)), expected, places=8
            )
        self.assertEqual(collection["building_clip_radius_m"], 180)
        self.assertEqual(collection["clip_radius_m"], 90)
        self.assertEqual(collection["ground_clip_radius_m"], 180)
        self.assertTrue(collection["ground"]["indices"])
        self.assertGreater(
            max(math.hypot(*p[:2]) for p in collection["ground"]["positions"]), 90
        )


class GroundTest(unittest.TestCase):
    def test_slope_and_pose_are_preserved(self):
        grid = dict(x0=10, y0=-20, cell_m=1, nx=2, ny=2, heights=[20, 21, 22, 23])
        mesh = scene_vectors.ground_mesh(grid, scene_vectors.into_sensor(yaw_pose(0)))
        self.assertEqual(
            mesh["positions"],
            [[0.0, 0.0, -3.0], [1.0, 0.0, -2.0], [1.0, 1.0, 0.0], [0.0, 1.0, -1.0]],
        )
        self.assertEqual(mesh["indices"], [0, 1, 2, 0, 2, 3])

    def test_holes_and_radius_are_not_bridged(self):
        grid = dict(x0=0, y0=0, cell_m=1, nx=2, ny=2, heights=[0, None, 0, 0])
        mesh = scene_vectors.ground_mesh(grid, lambda p: p)
        self.assertEqual(len(mesh["indices"]), 3)
        grid["heights"] = [0, None, None, 0]
        self.assertEqual(scene_vectors.ground_mesh(grid, lambda p: p)["indices"], [])
        grid["heights"] = [0, 0, 0, 0]
        self.assertEqual(
            scene_vectors.ground_mesh(grid, lambda p: p, radius_m=0.1)["indices"], []
        )


# =============================================================================
# THE PLACEMENT SIDECAR
# =============================================================================

SCENES_DIR = os.path.join(
    os.path.dirname(os.path.dirname(HERE)), "public_html", "src", "scenes"
)

# The export privacy case for the sidecar (D-34, Gerardus ADR-0011): placement
# and provenance only. Every key a sidecar may hold, at any depth; a new key
# is a decision to review here, not something a refactor adds quietly.
PLACEMENT_KEYS = {
    # top level
    "version",
    "export",
    "site",
    "state",
    "purpose",
    "reason",
    "record",
    "frames",
    "matrix_layout",
    "sensor_to_site",
    "site_to_city",
    "sensor_to_city",
    "heading_deg",
    "up_sensor",
    "marker",
    "generated_by",
    # record and its check
    "record_id",
    "registration_state",
    "pose_source",
    "model_id",
    "bundle_id",
    "reviewed_at",
    "sigma_horizontal_m",
    "sigma_heading_deg",
    "check",
    "method",
    "samples",
    "at_pose",
    "moved",
    "passed",
    # frames
    "sensor",
    "city",
    "frame_id",
    "axes",
    "l16",
    "origin",
    "lat_deg",
    "lon_deg",
    "navd88_m",
    "horizontal_datum",
    "vertical_datum",
    "format",
    "navd88_zero_ellipsoidal_m",
    # transforms and marker
    "rotation_wxyz",
    "translation_m",
    "matrix",
    "source",
    "note",
    "city_enu_m",
}
# Words that would mean a track, a person or a place's address got in.
FORBIDDEN = ("track", "trail", "speed", "address", "label", "street", "name", "owner")


def placement_keys(value, where="", out=None):
    out = [] if out is None else out
    if isinstance(value, dict):
        for k, v in value.items():
            # The check's perturbation names are data, not schema.
            if where.endswith(".moved"):
                continue
            out.append((f"{where}.{k}", k))
            placement_keys(v, f"{where}.{k}", out)
    elif isinstance(value, list):
        for v in value:
            placement_keys(v, where, out)
    return out


def assert_placement_only(test, placement):
    for path, key in placement_keys(placement):
        test.assertIn(key, PLACEMENT_KEYS, f"placement carries {path}")
        for word in FORBIDDEN:
            test.assertNotIn(word, key.lower(), f"placement carries {path}")


def vectors_block(record_id="gms:01TEST", heading=90.0, passed=True):
    return {
        "record_id": record_id,
        "registration_state": "manually_placed",
        "pose_source": "icp",
        "model_id": "sha256:model",
        "bundle_id": "sha256:bundle",
        "reviewed_at": "2026-10-22T01:33:50Z",
        "heading_deg": heading,
        "sigma_horizontal_m": 0.01,
        "check": {
            "samples": 900,
            "at_pose": 0.05,
            "moved": {"+2m_e+0m_n+0deg": 0.01},
            "passed": passed,
        },
    }


ENTRY = {
    "id": "columbus-broadway",
    "title": "Columbus at Broadway",
    "position": {"lat": 37.7978, "lon": -122.4065, "source": "operator"},
    "cells": {"site": {"token": "808580f47", "level": 16}},
}


class PlacementTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.assets = self.tmp.name
        self.addCleanup(self.tmp.cleanup)

    def write_vectors(self, block):
        scene_vectors.write_collection(
            {"placement": block, "features": []}, self.assets
        )

    def build(self, scan_pose=None, entry=ENTRY, record_id="gms:01TEST"):
        pose = scan_pose or yaw_pose(0.0)
        scan = {"recordId": record_id, "pose": pose}
        with mock.patch.object(
            scene_vectors, "site_entry", return_value=entry
        ), mock.patch.object(
            scene_vectors, "accepted_scan", return_value=({}, scan, {})
        ) as asked:
            placement = scene_vectors.build_placement("columbus-broadway", self.assets)
        return placement, asked

    def test_a_checked_pose_is_placed_through_the_site_into_the_city(self):
        # yaw 0 puts sensor +Y at true north: heading 0.
        self.write_vectors(vectors_block(heading=0.0))
        placement, asked = self.build()
        self.assertEqual(asked.call_args.kwargs["record_id"], "gms:01TEST")
        self.assertEqual(placement["state"], "placed")
        self.assertEqual(
            placement["sensor_to_site"]["translation_m"], [10.0, -20.0, 23.0]
        )
        s2c = scene_vectors.city_frame.site_to_city("808580f47")
        want = scene_vectors.city_frame.apply(s2c, [10.0, -20.0, 23.0])
        got = [row[3] for row in placement["sensor_to_city"]["matrix"][:3]]
        for g, w in zip(got, want):
            self.assertAlmostEqual(g, w, places=4)
        self.assertEqual(placement["marker"]["city_enu_m"], [round(v, 3) for v in got])
        self.assertEqual(placement["record"]["check"]["passed"], True)
        assert_placement_only(self, placement)

    def test_the_matrices_compose(self):
        self.write_vectors(
            vectors_block(heading=round(scene_vectors.heading_deg(yaw_pose(37.0)), 2))
        )
        placement, _ = self.build(yaw_pose(37.0))
        a = placement["site_to_city"]["matrix"]
        b = placement["sensor_to_site"]["matrix"]
        c = placement["sensor_to_city"]["matrix"]
        product = scene_vectors.city_frame.compose(a, b)
        for i in range(4):
            for j in range(4):
                self.assertAlmostEqual(product[i][j], c[i][j], places=3)

    def test_a_heading_that_disagrees_with_the_vectors_is_refused(self):
        self.write_vectors(vectors_block(heading=45.0))
        with self.assertRaises(RuntimeError):
            self.build()

    def test_a_zero_or_missing_pose_is_refused_not_raised_raw(self):
        self.write_vectors(vectors_block(heading=None))
        zero = dict(yaw_pose(0.0), rotation={"w": 0.0, "x": 0.0, "y": 0.0, "z": 0.0})
        no_translation = {k: v for k, v in yaw_pose(0.0).items() if k != "translationM"}
        for pose in (zero, no_translation):
            with self.assertRaises(RuntimeError):
                self.build(pose)

    def test_no_vectors_is_not_placed_with_an_eye_read_marker(self):
        placement, asked = self.build()
        asked.assert_not_called()
        self.assertEqual(placement["state"], "not_placed")
        self.assertEqual(placement["marker"]["source"], "eye_read")
        self.assertNotIn("sensor_to_city", placement)
        assert_placement_only(self, placement)

    def test_a_failed_check_is_not_placed(self):
        self.write_vectors(vectors_block(passed=False))
        placement, asked = self.build()
        asked.assert_not_called()
        self.assertEqual(placement["state"], "not_placed")

    def test_an_unlocated_scene_has_no_marker(self):
        placement, _ = self.build(
            entry={"id": "soma1", "position": None, "cells": None}
        )
        self.assertEqual(placement["state"], "not_placed")
        self.assertIsNone(placement["marker"])

    def test_unreachable_gerardus_fails_only_when_required(self):
        self.write_vectors(vectors_block())
        error = scene_vectors.Unreachable("refused")
        with mock.patch.object(
            scene_vectors, "site_entry", return_value=ENTRY
        ), mock.patch.object(scene_vectors, "accepted_scan", side_effect=error):
            state = scene_vectors.export_scene_placement(
                "columbus-broadway", self.assets, "auto", say=lambda m: None
            )
            self.assertEqual(state, "not_placed")
            with self.assertRaises(scene_vectors.Unreachable):
                scene_vectors.export_scene_placement(
                    "columbus-broadway", self.assets, "required", say=lambda m: None
                )
        with open(os.path.join(self.assets, "placement.json")) as fh:
            self.assertNotIn("refused", fh.read())


class LaneSourceCheckTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.TemporaryDirectory()
        self.addCleanup(self.root.cleanup)
        self.base = Path(self.root.name)
        self.lane = {
            "id": "north",
            "properties": {"layer": "street_use", "kind": "travel_lane"},
        }
        self.snapshot = {"features": [self.lane], "frame": "site", "l16_token": "cell"}
        self.path = self.base / "placed" / "assets" / "vectors" / "vectors.geojson.gz"
        self.path.parent.mkdir(parents=True)
        self.export = {
            "site": "placed",
            "placement": {"site_frame_id": "site/cell"},
            "features": [self.lane],
        }
        self.save()

    def save(self):
        self.path.write_bytes(gzip.compress(json.dumps(self.export).encode()))

    def check(self, *args, sites=None, response=None):
        from contextlib import ExitStack
        from io import StringIO

        before = self.path.read_bytes()
        catalogue = self.base / "scenes.json"
        entries = [
            {"id": site, "cells": {} if site == "demo" else {"site": {"token": "cell"}}}
            for site in sites or ["placed"]
        ]
        catalogue.write_text(json.dumps({"sites": entries}))
        for entry in entries:
            (self.base / entry["id"] / "assets").mkdir(parents=True, exist_ok=True)
        argv = [
            "scene-vectors.py",
            "--check-lane-sources",
            "--gerardus",
            "https://example.test",
            *args,
        ]
        out = StringIO()
        with ExitStack() as stack:
            enter = stack.enter_context
            enter(mock.patch.object(scene_vectors, "SCENES", str(self.base)))
            enter(mock.patch.object(scene_vectors, "SCENES_DATA", str(catalogue)))
            fetch = enter(
                mock.patch.object(
                    scene_vectors,
                    "http_json",
                    return_value=self.snapshot,
                    side_effect=response,
                )
            )
            enter(
                mock.patch.object(
                    scene_vectors, "write_collection", side_effect=AssertionError
                )
            )
            enter(
                mock.patch.object(
                    scene_vectors, "write_placement", side_effect=AssertionError
                )
            )
            enter(mock.patch.object(sys, "argv", argv))
            enter(mock.patch.object(sys, "stdout", out))
            status = scene_vectors.main()
        self.assertEqual(self.path.read_bytes(), before)
        return status, out.getvalue(), fetch

    def test_refresh_cannot_replace_a_lane_with_another_id_or_proposal(self):
        before = self.path.read_bytes()
        for replacement in (
            [],
            [{**self.lane, "id": "south"}],
            [
                {
                    "id": "north",
                    "properties": {"layer": "proposed", "kind": "travel_lane"},
                }
            ],
        ):
            candidate = {**self.export, "features": replacement}
            with self.subTest(replacement=replacement), self.assertRaisesRegex(
                RuntimeError, "north"
            ):
                scene_vectors.write_collection(candidate, self.path.parents[1])
            self.assertEqual(self.path.read_bytes(), before)

    def test_refresh_cannot_turn_a_scoped_lane_into_an_unrestricted_lane(self):
        for windows in ([], [{"start_ns": "1"}]):
            self.lane["properties"]["reviewed_lane_windows"] = windows
            self.save()
            before = self.path.read_bytes()
            for invalid in (None, "missing"):
                candidate = deepcopy(self.export)
                props = candidate["features"][0]["properties"]
                if invalid is None:
                    props["reviewed_lane_windows"] = None
                else:
                    del props["reviewed_lane_windows"]
                with self.assertRaisesRegex(RuntimeError, "north"):
                    scene_vectors.write_collection(candidate, self.path.parents[1])
                self.assertEqual(self.path.read_bytes(), before)

    def test_same_id_cannot_hide_a_changed_lane_or_pose(self):
        self.lane["geometry"] = {
            "type": "LineString",
            "coordinates": [[1, 2], [3, 4], [5, 6]],
        }
        self.save()
        before = self.path.read_bytes()
        for field, value in (
            ("geometry", {"coordinates": [[5, 6], [3, 4], [1, 2]]}),
            ("geometry", {"coordinates": [[1, 2], [5, 6]]}),
            ("properties", {"width_m": "3.10"}),
            ("properties", {"bound": "SW"}),
            ("properties", {"speed_limit_mph": 30}),
            ("placement", {"record_id": "different"}),
            ("placement", {"heading_deg": 90}),
        ):
            candidate = deepcopy(self.export)
            target = candidate if field == "placement" else candidate["features"][0]
            target[field].update(value)
            with self.subTest(value=value), self.assertRaisesRegex(
                RuntimeError, "north"
            ):
                scene_vectors.write_collection(
                    candidate, self.path.parents[1], lane_review=True
                )
            self.assertEqual(self.path.read_bytes(), before)

    def test_lane_review_cli_adds_only_new_matching_intervals_and_is_repeatable(self):
        a = dict(
            source_vrlog_sha256="a" * 64,
            part_start_ns="100",
            start_ns="101",
            end_ns="120",
        )
        b = dict(a, start_ns="121", end_ns="140")
        self.export["placement"]["record_id"] = "pose"
        self.lane["geometry"] = {"type": "LineString", "coordinates": [[0, 1], [2, 3]]}
        feature = deepcopy(self.lane)
        self.lane["properties"]["reviewed_lane_windows"] = [a]
        self.save()
        part = self.path.parents[1] / "part-000"
        part.mkdir()
        (part / "header.json").write_text(
            json.dumps(
                dict(site="placed", source_vrlog_sha256="a" * 64, start_ns="100")
            )
        )
        receipt = self.base / "review.json"
        receipt.write_text(
            json.dumps(
                {
                    "site": "placed",
                    "placement": self.export["placement"],
                    "reviewed_travel_lanes": {
                        "schema": "reviewed_lane_scope_v1",
                        "features": [feature],
                        "scopes": [
                            dict(window, feature_ids=["north"])
                            for window in (b, b, dict(b, part_start_ns="99"))
                        ],
                    },
                }
            )
        )
        with mock.patch.object(
            scene_vectors, "SCENES", str(self.base)
        ), mock.patch.object(
            scene_vectors, "published_sites", return_value=[("placed", "Placed")]
        ), mock.patch.object(
            sys, "argv", ["scene-vectors.py", "placed", "--lane-review", str(receipt)]
        ):
            for _ in range(2):
                self.assertEqual(scene_vectors.main(), 0)
                actual = scene_vectors.read_background(self.path)["features"][0][
                    "properties"
                ]
                self.assertEqual(actual["reviewed_lane_windows"], [a, b])

    def test_review_scope_is_a_set_and_only_a_receipt_can_extend_it(self):
        a = dict(
            source_vrlog_sha256="a" * 64,
            part_start_ns="100",
            start_ns="101",
            end_ns="120",
        )
        b = dict(a, start_ns="121", end_ns="140")
        key = "reviewed_lane_windows"

        def candidate(windows):
            result = deepcopy(self.export)
            result["features"][0]["properties"][key] = windows
            return result

        assets = self.path.parents[1]
        for windows in ([], [a]):
            with self.assertRaisesRegex(RuntimeError, "north"):
                scene_vectors.write_collection(candidate(windows), assets)
        scene_vectors.write_collection(candidate([a]), assets, lane_review=True)
        with self.assertRaisesRegex(RuntimeError, "north"):
            scene_vectors.write_collection(candidate([a, b]), assets)
        scene_vectors.write_collection(candidate([a, b]), assets, lane_review=True)
        scene_vectors.check_lane_replacement(assets, candidate([b, a, a]))
        before = self.path.read_bytes()
        for windows in (
            [a],
            [a, dict(b, end_ns="141")],
            [a, dict(b, source_vrlog_sha256="b" * 64)],
            [a, dict(b, part_start_ns="99")],
            [a, dict(b, start_ns="140")],
            [a, None],
        ):
            with self.subTest(windows=windows), self.assertRaisesRegex(
                RuntimeError, "north"
            ):
                scene_vectors.write_collection(
                    candidate(windows), assets, lane_review=True
                )
            self.assertEqual(self.path.read_bytes(), before)

    def test_refresh_accepts_additions_and_explicit_empty_scope(self):
        self.lane["properties"]["reviewed_lane_windows"] = []
        self.save()
        candidate = deepcopy(self.export)
        candidate["features"].append({**self.lane, "id": "south"})
        scene_vectors.write_collection(candidate, self.path.parents[1])
        self.assertEqual(scene_vectors.read_background(self.path), candidate)

    def test_a_corrupt_baseline_is_never_treated_as_an_empty_layer(self):
        self.path.write_bytes(b"bad vectors")
        with self.assertRaisesRegex(RuntimeError, "cannot check saved lanes"):
            scene_vectors.write_collection(self.export, self.path.parents[1])
        self.assertEqual(self.path.read_bytes(), b"bad vectors")

    def test_staging_reads_old_windows_but_checks_the_new_recording(self):
        window = {
            "source_vrlog_sha256": "a" * 64,
            "part_start_ns": "100",
            "start_ns": "110",
            "end_ns": "120",
        }
        self.export["placement"]["record_id"] = "pose"
        self.lane["geometry"] = {
            "type": "LineString",
            "coordinates": [[1, 2, 3], [3, 4, 5]],
        }
        fresh = deepcopy(self.export)
        fresh["layers"] = {"street_use": 1}
        fresh["placement"]["check"] = {"at_pose": 0.3, "moved": {"east": 0.2}}
        self.lane["properties"]["reviewed_lane_windows"] = [window]
        self.save()
        before = self.path.read_bytes()
        for digest, start, expected in (
            ("a" * 64, "100", [window]),
            ("b" * 64, "100", []),
            ("a" * 64, "101", []),
        ):
            with self.subTest(
                digest=digest, start=start
            ), tempfile.TemporaryDirectory() as new:
                part = Path(new, "part-000")
                part.mkdir()
                (part / "header.json").write_text(
                    json.dumps(
                        {
                            "site": "placed",
                            "source_vrlog_sha256": digest,
                            "start_ns": start,
                        }
                    )
                )
                with mock.patch.object(
                    scene_vectors, "build_collection", return_value=deepcopy(fresh)
                ):
                    scene_vectors.export_scene_vectors(
                        "placed",
                        "Placed",
                        new,
                        live_assets=self.path.parents[1],
                        say=lambda msg: None,
                    )
                result = scene_vectors.read_background(
                    Path(new, "vectors", "vectors.geojson.gz")
                )
                self.assertEqual(
                    result["features"][0]["properties"]["reviewed_lane_windows"],
                    expected,
                )
                if expected:
                    scene_vectors.check_lane_replacement(self.path.parents[1], result)
                else:
                    with self.assertRaisesRegex(
                        RuntimeError, "lost review scope: north"
                    ):
                        scene_vectors.check_lane_replacement(
                            self.path.parents[1], result
                        )
                self.assertEqual(self.path.read_bytes(), before)

    def test_no_published_lanes_does_not_prevent_a_first_lane(self):
        self.path.write_text(json.dumps({**self.export, "features": []}))
        scene_vectors.write_collection(self.export, self.path.parents[1])
        self.assertEqual(scene_vectors.read_background(self.path), self.export)

    def test_refresh_refuses_malformed_or_cross_site_replacement(self):
        before = self.path.read_bytes()
        for candidate in (
            [],
            {**self.export, "site": "elsewhere"},
            {**self.export, "features": [self.lane, self.lane]},
        ):
            with self.assertRaises(RuntimeError):
                scene_vectors.write_collection(candidate, self.path.parents[1])
            self.assertEqual(self.path.read_bytes(), before)

    def test_cli_reports_the_loss_and_leaves_the_published_vectors_alone(self):
        before = self.path.read_bytes()
        with mock.patch.object(
            scene_vectors, "SCENES", str(self.base)
        ), mock.patch.object(
            scene_vectors, "published_sites", return_value=[("placed", "Placed")]
        ), mock.patch.object(
            scene_vectors,
            "build_collection",
            return_value={**self.export, "features": []},
        ), mock.patch.object(
            sys, "argv", ["scene-vectors.py", "placed"]
        ), mock.patch.object(
            scene_vectors, "log"
        ) as log:
            self.assertEqual(scene_vectors.main(), 1)
        self.assertIn("north", str(log.call_args_list))
        self.assertEqual(self.path.read_bytes(), before)

    def test_id_present_among_other_rows_does_not_require_a_new_pose(self):
        self.snapshot["features"].append(
            {"id": "other", "properties": {"kind": "surface", "layer": "street_use"}}
        )
        status, output, fetch = self.check("placed", "placed")
        self.assertEqual(status, 0)
        self.assertIn("Missing 0/1", output)
        fetch.assert_called_once_with(
            "/api/v1/sites/cell/geojson?layers=street_use&frame=site",
            "https://example.test",
        )

    def test_proposal_cannot_replace_a_lane_and_only_nonempty_windows_count(self):
        for key, windows in (("west", [{"start_ns": "10"}]), ("east", [])):
            self.export["features"].append(
                {
                    "id": key,
                    "properties": {
                        **self.lane["properties"],
                        "reviewed_lane_windows": windows,
                    },
                }
            )
        self.save()
        self.snapshot["features"] = [
            {
                "id": "west",
                "properties": {"kind": "travel_lane", "layer": "lane_proposals"},
            }
        ]
        status, output, _ = self.check()
        self.assertEqual(status, 1)
        self.assertIn("3/3 lane IDs missing (1 with windows)", output)
        self.assertIn("    east\n    north\n    west\n", output)
        self.assertIn("affected 1", output)

    def test_incomplete_response_is_not_an_empty_layer(self):
        for doc in (
            None,
            {},
            {"frame": "sensor"},
            {**self.snapshot, "l16_token": "other"},
            {**self.snapshot, "features": None},
            {**self.snapshot, "features": [self.lane] * 2},
            {**self.snapshot, "features": [{}]},
        ):
            with self.subTest(doc=doc):
                status, output, _ = self.check(response=[doc])
                self.assertEqual(status, 1)
                self.assertIn("unchecked 1", output)
        self.snapshot["features"] = []
        status, output, _ = self.check()
        self.assertEqual(status, 1)
        self.assertIn("1/1 lane IDs missing", output)

    def test_bad_scene_does_not_stop_the_inventory(self):
        status, output, fetch = self.check(sites=["demo", "missing", "placed"])
        self.assertEqual(status, 1)
        self.assertIn("unlocated", output)
        self.assertIn("Sites checked 1, unchecked 1", output)
        self.assertEqual(fetch.call_count, 1)
        self.assertEqual(self.check(sites=["demo"])[0], 1)
        self.assertEqual(
            self.check(response=scene_vectors.Unreachable("offline"))[0], 1
        )
        self.export["placement"]["site_frame_id"] = "site/wrong"
        self.save()
        self.assertEqual(self.check()[2].call_count, 0)
        self.path.write_bytes(b"\x1f\x8b")
        self.assertIn("unchecked", self.check()[1])

    def test_incompatible_operations_are_rejected(self):
        for args in (
            ("--status",),
            ("--placement",),
            ("--lane-review", "receipt"),
            ("--crosswalks-only",),
            ("--crosswalk-preview",),
            ("--scan", "id"),
            ("not-published",),
        ):
            with self.subTest(args=args), mock.patch("sys.stderr"):
                with self.assertRaises(SystemExit) as exit_code:
                    self.check(*args)
                self.assertEqual(exit_code.exception.code, 2)


class CrosswalkPreviewTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.assets = Path(self.tmp.name) / "test" / "assets"
        (self.assets / "part-000").mkdir(parents=True)
        (self.assets / "vectors").mkdir()
        self.scan = {
            "recordId": "new",
            "scanId": "scan",
            "pose": {
                "translationM": {"z": 2},
                "rotation": {"w": 1},
                "siteFrameId": "site/123",
                "sensorFrameId": "sensor",
            },
        }
        self.source = {
            "site": "test",
            "placement": {
                "record_id": "old",
                "site_frame_id": "site/123",
                "sensor_frame_id": "sensor",
                "check": {"passed": True},
            },
            "features": [{"id": "kept"}],
        }
        self.header = {
            "site": "test",
            "export": "tracks",
            "source_vrlog_sha256": "a" * 64,
            "start_ns": "1700000000000000001",
        }
        self.manifest = {"site": {"id": "test"}, "parts": [{"url": "./part-000/"}]}
        self.placement = {
            "site": "test",
            "state": "placed",
            "record": {"record_id": "old"},
            "frames": {
                "site": {"frame_id": "site/123"},
                "sensor": {"frame_id": "sensor"},
            },
            "sensor_to_site": {
                "matrix": [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 2], [0, 0, 0, 1]]
            },
        }
        self.crossings = [{"id": "one", "paint": [[0, 0, 1, 1, 0.5]]}]

    def preview(self):
        for name, value in [
            ("manifest.json", self.manifest),
            ("part-000/header.json", self.header),
            ("placement.json", self.placement),
        ]:
            (self.assets / name).write_text(json.dumps(value))
        vectors = self.assets / "vectors" / "vectors.geojson.gz"
        original = gzip.compress(json.dumps(self.source).encode())
        vectors.write_bytes(original)
        with mock.patch.object(scene_vectors, "SCENES", self.tmp.name):
            result = scene_vectors.crosswalk_preview(
                "test", "123", self.scan, self.crossings
            )
        self.assertEqual(vectors.read_bytes(), original)
        return result

    def test_identical_matrix_keeps_both_record_ids_and_binds_source(self):
        import hashlib

        result = self.preview()
        self.assertEqual(result["published_record"], "old")
        self.assertEqual(result["accepted_record"], "new")
        self.assertEqual(result["parts"][0]["start_ns"], self.header["start_ns"])
        self.assertEqual(
            result["vectors_sha256"],
            hashlib.sha256(json.dumps(self.source).encode()).hexdigest(),
        )
        self.assertEqual(result["crossings"], self.crossings)

    def test_no_missing_identity_or_approximate_placement(self):
        for obj, field, bad in [
            (self.source, "crosswalks", self.crossings),
            (self.placement["record"], "record_id", "other"),
            (self.scan["pose"], "translationM", {"z": 2.0002}),
            (self.scan["pose"], "rotation", {"w": 1, "x": 0.00001}),
            (self.scan["pose"], "siteFrameId", "site/456"),
            (self.header, "start_ns", 1700000000000000001),
            (self.header, "source_vrlog_sha256", None),
            (self.header, "site", "other"),
            (self.manifest, "parts", []),
            (self.manifest, "parts", [{"url": "../"}]),
        ]:
            with self.subTest(field=field), mock.patch.dict(obj, {field: bad}):
                with self.assertRaises(ValueError):
                    self.preview()

    def test_preview_cannot_run_a_write_or_choose_an_implicit_scan(self):
        for extra in [
            [],
            ["--scan", "scan", "--placement"],
            ["--crosswalks-only"],
            ["--status"],
        ]:
            args = ["scene-vectors.py", "test", "--crosswalk-preview", *extra]
            with mock.patch.object(sys, "argv", args), mock.patch("sys.stderr"):
                with self.assertRaises(SystemExit) as error:
                    scene_vectors.main()
                self.assertEqual(error.exception.code, 2)


class PublishedPlacementTest(unittest.TestCase):
    """Every committed sidecar: placement and provenance, and agreeing with its vectors."""

    def test_every_scene_has_a_sidecar_that_holds_only_placement(self):
        found = 0
        for site in sorted(os.listdir(SCENES_DIR)):
            assets = os.path.join(SCENES_DIR, site, "assets")
            if not os.path.exists(os.path.join(assets, "manifest.json")):
                continue
            found += 1
            path = os.path.join(assets, "placement.json")
            self.assertTrue(os.path.exists(path), f"{site} has no placement.json")
            with open(path) as fh:
                placement = json.load(fh)
            self.assertEqual(placement["site"], site)
            assert_placement_only(self, placement)
            vectors = scene_vectors.vectors_placement(assets)
            if placement["state"] == "placed":
                self.assertEqual(
                    placement["record"]["record_id"], vectors["record_id"], site
                )
                self.assertEqual(placement["record"]["check"], vectors["check"], site)
            else:
                self.assertIsNone(vectors, f"{site} has vectors but is not placed")
        self.assertGreater(found, 0)


if __name__ == "__main__":
    unittest.main()
