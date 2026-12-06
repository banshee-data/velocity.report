import unittest
from directed_stop_zone import export_zone, observed_pass


def feature(key, shape, coords, **tags):
    return dict(
        id=key,
        properties=dict(row_id=key + "-1", **tags),
        geometry=dict(type=shape, coordinates=coords),
    )


def zone(depth=4):
    features = [
        feature("line", "LineString", [[0, -1], [0, 1]], marking="stop_line"),
        feature(
            "cross",
            "Polygon",
            [[[1, -2], [3, -2], [3, 2], [1, 2], [1, -2]]],
            surface="crossing",
        ),
        feature("lane", "LineString", [[-10, 0], [0, 0]], lane_type="general"),
        feature(
            "zone",
            "Polygon",
            [[[-depth, -1], [-depth, 1], [0, 1], [0, -1], [-depth, -1]]],
            analysis="directed_stop_zone_v1",
            length_m="4",
            lane_segment="0",
            stop_line="line",
            stop_line_row="line-1",
            lane="lane",
            lane_row="lane-1",
            crosswalk="cross",
            crosswalk_row="cross-1",
        ),
    ]
    return export_zone(
        dict(features=features, frame="site", l16_token="fixture"),
        "zone",
        dict(
            state="placed",
            frames={"site": {"l16": "fixture"}},
            record={"record_id": "fixture-pose"},
        ),
    )


def run_pass(rows, direction=True):
    samples = [
        dict(
            time_s=t,
            observed=x is not None,
            same_direction=direction,
            front_xy=[x, 0],
            speed_mph=v,
        )
        for t, x, v in rows
    ]
    return observed_pass(zone(), samples, 0.6)


class DirectedPass(unittest.TestCase):
    def test_stop_then_four(self):
        result = run_pass([(0, -2, 0), (0.5, -2, 0), (1, 0, 2), (1.5, 2, 4)])
        self.assertEqual(
            result,
            dict(
                minimum_mph=0,
                minimum_time_s=0,
                observed_zero_interval_s=[0, 0.5],
                first_observed_crosswalk_entry_time_s=1.5,
                observed_zero_dwell_s=0.5,
                first_observed_crosswalk_entry_mph=4,
            ),
        )

    def test_dwell_on_line_before_crossing(self):
        result = run_pass([(0, -2, 3), (0.5, 0, 0), (1, 0, 0), (1.5, 2, 4)])
        self.assertEqual(result["minimum_mph"], 0)
        self.assertEqual(result["observed_zero_interval_s"], [0.5, 1])
        self.assertEqual(result["observed_zero_dwell_s"], 0.5)
        self.assertEqual(result["first_observed_crosswalk_entry_mph"], 4)

    def test_entry_with_no_approach_sample(self):
        result = run_pass([(0, 0.5, 3), (0.5, 2, 4)])
        self.assertIsNone(result["minimum_mph"])
        self.assertEqual(result["first_observed_crosswalk_entry_mph"], 4)
        self.assertEqual(result["first_observed_crosswalk_entry_time_s"], 0.5)

    def test_crosswalk_starts_on_line(self):
        record = zone()
        for point in record["crosswalk"]["geometry"]["coordinates"][0]:
            point[0] -= 1
        samples = [
            dict(
                time_s=t,
                observed=True,
                same_direction=True,
                front_xy=[x, 0],
                speed_mph=v,
            )
            for t, x, v in [(0, -1, 3), (0.5, 0, 2), (1, 1, 4), (1.5, 0, 0)]
        ]
        result = observed_pass(record, samples, 0.6)
        self.assertEqual(result["first_observed_crosswalk_entry_mph"], 2)
        self.assertEqual(result["minimum_mph"], 2)

    def test_entry_requires_continuous_directed_observations(self):
        for observed, direction, end in [
            (False, True, 0.5),
            (True, False, 0.5),
            (True, True, 1),
        ]:
            with self.subTest(observed=observed, direction=direction, end=end):
                samples = [
                    dict(
                        time_s=0,
                        observed=observed,
                        same_direction=direction,
                        front_xy=[0.5, 0],
                        speed_mph=3,
                    ),
                    dict(
                        time_s=end,
                        observed=True,
                        same_direction=True,
                        front_xy=[2, 0],
                        speed_mph=4,
                    ),
                ]
                self.assertIsNone(
                    observed_pass(zone(), samples, 0.6)[
                        "first_observed_crosswalk_entry_mph"
                    ]
                )

    def test_roll_and_upstream_queue(self):
        result = run_pass(
            [(0, -5, 0), (0.5, -2, 3), (1, 0, 3), (1.5, 2, 3), (2, -1, 0)]
        )
        self.assertEqual(result["minimum_mph"], 3)
        self.assertEqual(result["first_observed_crosswalk_entry_mph"], 3)

    def test_opposite_direction(self):
        self.assertIsNone(run_pass([(0, -2, 0)], False)["minimum_mph"])

    def test_occlusion_and_single_zero(self):
        result = run_pass([(0, -3, 0), (0.25, None, 0), (0.5, -1, 0), (1.5, 2, 4)])
        self.assertEqual(result["observed_zero_dwell_s"], 0)
        self.assertIsNone(result["first_observed_crosswalk_entry_mph"])

    def test_reentry_after_hidden_entry_remains_unknown(self):
        result = run_pass(
            [(0, -2, 3), (0.5, None, 0), (1, 2, 3), (1.5, 4, 4), (2, 2, 4)]
        )
        self.assertIsNone(result["first_observed_crosswalk_entry_mph"])

    def test_reentry_after_entirely_hidden_crossing_remains_unknown(self):
        for rows in [
            [(0, -2, 3), (0.5, None, 0), (1, 4, 3), (1.5, 2, 4)],
            [(0, -2, 3), (1, 4, 3), (1.5, 2, 4)],
        ]:
            with self.subTest(rows=rows):
                record = zone()
                for point in record["crosswalk"]["geometry"]["coordinates"][0]:
                    point.append(0.25)
                samples = [
                    dict(
                        time_s=t,
                        observed=x is not None,
                        same_direction=True,
                        front_xy=[x, 0],
                        speed_mph=v,
                    )
                    for t, x, v in rows
                ]
                result = observed_pass(record, samples, 0.6)
                self.assertEqual(result["minimum_mph"], 3)
                self.assertIsNone(result["first_observed_crosswalk_entry_mph"])
                self.assertIsNone(result["first_observed_crosswalk_entry_time_s"])

    def test_isolated_zero_has_no_dwell(self):
        result = run_pass([(0, -2, 3), (0.25, -1, 0), (0.5, 0, 3), (0.75, 2, 4)])
        self.assertEqual(result["minimum_mph"], 0)
        self.assertIsNone(result["observed_zero_interval_s"])

    def test_adjusted_depth_changes_membership(self):
        sample = dict(
            time_s=0, observed=True, same_direction=True, front_xy=[-5, 0], speed_mph=2
        )
        self.assertIsNone(observed_pass(zone(), [sample], 0.5)["minimum_mph"])
        self.assertEqual(observed_pass(zone(6), [sample], 0.5)["minimum_mph"], 2)

    def test_export(self):
        record = zone()
        self.assertEqual(record["geometry"]["coordinates"][0][0], [-4, -1])
        self.assertEqual(record["stop_line"]["properties"]["row_id"], "line-1")
        self.assertEqual(record["revision"], zone()["revision"])
