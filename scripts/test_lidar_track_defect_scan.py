"""Controls for the native-rotation defect screens."""

from collections import Counter, defaultdict
from types import SimpleNamespace as Field
from unittest import TestCase

from lidar_track_defect_scan import (
    Labels,
    Metrics,
    Sample,
    label_scan,
    measurement_for,
    scan_pair,
    track_metrics,
)


def sample(frame, millis, x, *, anchor=0.0, width=1.0, observed=True):
    return Sample(
        frame,
        millis * 1_000_000,
        (x, 0.0),
        (x + anchor, 0.0),
        (4.0, width),
        (1.0, 0.0),
        observed,
        None if not observed else (x, 0.0),
    )


def score(rows):
    metrics, history = Metrics(), []
    for row in rows:
        track_metrics(metrics, history, row, "track")
    return metrics.summary()


class DefectScanTest(TestCase):
    def test_jitter_weights_elapsed_time_and_separates_measurement_from_box(self):
        result = score(
            [sample(10, 0, 0), sample(11, 100, 0.1, anchor=0.6), sample(12, 300, 0.3)]
        )
        self.assertAlmostEqual(result["state_jitter_m"]["max_abs"], 0)
        self.assertAlmostEqual(result["measurement_jitter_m"]["max_abs"], 0)
        self.assertAlmostEqual(result["box_along_jitter_m"]["max_abs"], 0.6)
        self.assertEqual(result["box_jitter_m"]["flagged"], 1)
        self.assertEqual(result["box_jitter_m"]["worst"][0][1], 11)

    def test_gaps_unknown_support_and_coasts_do_not_supply_observed_triples(self):
        result = score(
            [
                sample(10, 0, 0),
                sample(11, 100, 0.1, observed=None),
                sample(12, 200, 0.2, observed=False),
                sample(13, 300, 1.4),
                sample(15, 500, 1.5),
                sample(16, 601, 1.6),
                sample(17, 1200, 1.7),
            ]
        )
        self.assertNotIn("state_jitter_m", result)
        self.assertEqual(result["coast"]["count"], 6)
        self.assertEqual(result["coast"]["flagged"], 1)
        self.assertEqual(result["reacquisition_step_m"]["flagged"], 1)
        self.assertIsNone(
            measurement_for({"ob": True, "ur": True, "o": {"x": 1, "y": 2}})
        )

    def test_only_extent_growth_passes_the_inflation_screen(self):
        result = score(
            [
                sample(1, 1, 0, width=3),
                sample(2, 101, 0, width=1),
                sample(3, 201, 0, width=3),
            ]
        )
        self.assertEqual(result["extent_growth"]["count"], 2)
        self.assertEqual(result["extent_growth"]["flagged"], 1)
        self.assertEqual(result["extent_growth"]["worst"][0][1], 3)

    def test_return_join_rejects_wrong_firings_and_conflicting_owners(self):
        labels = Labels.__new__(Labels)
        labels.layout = {"model": "model", "blocks": 2, "channels": 4}
        labels.masks = {
            10: [
                ("walker", "proposed", {(92, 1), (17, 1), (17, 3), (17, 5)}),
                ("walker", "reviewed", {(17, 1)}),
                ("other", "proposed", {(17, 3)}),
            ]
        }
        cloud = Field(
            return_model="model",
            return_blocks=2,
            return_channels=4,
            packet_keys=[17, 19],
            return_refs=[1, 3, 5, 9],
            classification=[1, 1, 2, 1],
            x=[1.0, 3.0, 5.0, 9.0],
            y=[0.0] * 4,
            z=[0.0] * 4,
        )
        groups = labels.matched_groups(
            Field(point_cloud=cloud, timestamp_ns=10, frame_id=1)
        )
        self.assertEqual(dict(groups["walker"]), {"reviewed": [(1.0, 0.0, 0.0)]})
        self.assertNotIn("other", groups)

    def test_label_screens_keep_reviewed_masks_and_ambiguous_boxes_separate(self):
        output = {
            "objects": defaultdict(Counter),
            "candidates": Counter(),
            "focus_rows": [],
            "box_coverage": defaultdict(Counter),
            "previous": {},
        }
        overlap = Field(
            x=0.0,
            y=0.0,
            z=0.0,
            bbox_center_valid=False,
            bbox_heading_rad=0.0,
            heading_rad=0.0,
            bbox_length=4.0,
            bbox_width=2.0,
            bbox_height=2.0,
        )
        points = [(0.2, 0.5, height / 10) for height in range(5)]
        groups = {
            "walker": {"reviewed": points},
            "peer": {"reviewed": points},
            "fixed": {"proposed": points},
        }
        labels = Field(
            classes={"walker": "pedestrian", "peer": "pedestrian", "fixed": "noise"}
        )
        for frame_id, tracks in enumerate(
            [{"a": overlap}, {"b": overlap}, {"b": overlap, "c": overlap}, {}], 1
        ):
            label_scan(
                output,
                groups,
                tracks,
                labels,
                None,
                Field(frame_id=frame_id, timestamp_ns=frame_id * 100_000_000),
            )
        walker = output["objects"][("walker", "reviewed")]
        self.assertEqual(walker["eligible_masks"], 4)
        self.assertEqual(walker["sole_box_changes"], 1)
        self.assertEqual(walker["multiple_boxes"], 1)
        self.assertEqual(walker["no_box"], 1)
        self.assertEqual(
            output["box_coverage"]["reviewed"]["boxes_covering_multiple_labels"], 4
        )
        self.assertNotIn("proposed", output["box_coverage"])

    def test_alignment_distinguishes_exact_one_sided_and_unverified(self):
        def frame(frame_id, packet_keys):
            return Field(
                frame_id=frame_id,
                timestamp_ns=frame_id * 100,
                sensor_id="sensor",
                coordinate_frame="ENU",
                HasField=lambda _: True,
                point_cloud=Field(packet_keys=packet_keys),
                tracks=Field(tracks=[]),
            )

        left, right = [frame(1, [9]), frame(2, []), frame(4, [4])], [
            frame(1, [9]),
            frame(2, [9]),
            frame(3, [3]),
        ]
        a = Field(recording=Field(frames=lambda _: iter(left)), consume=lambda _: None)
        b = Field(recording=Field(frames=lambda _: iter(right)), consume=lambda _: None)
        self.assertEqual(
            scan_pair(a, b, None),
            {
                "same_rotation": 2,
                "exact_inputs": 1,
                "changed_output": 0,
                "unverified_inputs": 1,
                "packet_keys_missing": 1,
                "a_only": 1,
                "b_only": 1,
            },
        )
