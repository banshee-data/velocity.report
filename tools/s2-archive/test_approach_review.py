"""Hand-authored synthetic controls; coordinates are site metres, not a field trace."""

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from approach_review import rest_window, review
from test_directed_stop_zone import zone


def box(x, y=0):
    # First two vertices are the measured front edge.
    return [[x, y - 0.1], [x, y + 0.1], [x - 0.2, y + 0.1], [x - 0.2, y - 0.1]]


def passage(xs, movement="straight", ped=None):
    frames = []
    for i, x in enumerate(xs):
        track = dict(id="v", status="observed", footprint=box(x), speed_mph=0)
        people = (
            {}
            if ped is None
            else {"p": dict(id="p", status="observed", footprint=box(2, ped[i]))}
        )
        frames.append(dict(rotation=i, t=i * 0.25, vehicle=track, pedestrians=people))
    return dict(
        id="pass",
        direction_verified=True,
        movement=movement,
        pedestrian_presence="present" if ped is not None else "clear",
        frames=frames,
        pairs=[dict(id="p", cell="island")] if ped is not None else [],
    )


def packet(z, passes):
    cell = dict(
        revision="synthetic-cell-v1",
        polygon=[[1.5, -0.4], [2.5, -0.4], [2.5, 0.4], [1.5, 0.4]],
    )
    crossings = {
        "near": dict(
            feature_id=z["crosswalk"]["id"],
            revision=z["crosswalk"]["properties"]["row_id"],
            polygon=z["crosswalk"]["geometry"]["coordinates"][0],
        ),
        "far": dict(
            feature_id="far",
            revision="synthetic-far-v1",
            polygon=[[4, -1], [5, -1], [5, 1], [4, 1]],
        ),
    }
    return dict(
        provenance={
            k: "fixture-" + k
            for k in [
                "capture",
                "replay",
                "tracker",
                "calibration",
                "movement_review",
                "geometry_review",
            ]
        },
        evidence="synthetic",
        zone_revision=z["revision"],
        stride=1,
        policy=dict(
            period_s=0.25, dwell_s=0.5, position_error_m=0.005, rest_envelope_m=0.03
        ),
        movements={
            m: dict(
                revision="fixture-" + m,
                crossings=list(crossings),
                shared_cells={"island": cell},
            )
            for m in ["left", "right", "straight"]
        },
        crossings=crossings,
        passes=passes,
    )


def row(p):
    z = zone()
    return review(z, packet(z, [p]))["rows"][0]


class NativeApproachReview(unittest.TestCase):
    def test_stop_departure_and_each_crossing(self):
        r = row(passage([-5, -3, -2, -2, -2, -1, 0, 2, 3, 4.1, 6]))
        self.assertEqual(r["stop_count"], 1)
        self.assertAlmostEqual(
            r["crossing_entries"]["near"]["median_mph"], 8 * 2.2369362920544
        )
        self.assertAlmostEqual(
            r["crossing_entries"]["far"]["median_mph"], 4.4 * 2.2369362920544
        )

    def test_short_dwell_still_requires_three_observations(self):
        z = zone()
        for dwell in (0.125, 0.25):
            with self.subTest(dwell=dwell):
                p = packet(z, [passage([-5, -3, -2, -2, -2, -2, 0, 2])])
                p["policy"]["dwell_s"] = dwell
                self.assertEqual(review(z, p)["rows"][0]["stop_count"], 1)
                p["passes"] = [passage([-5, -3, -2, -2, 0, 2])]
                self.assertEqual(review(z, p)["rows"][0]["stop_count"], 0)

    def test_reentry_after_entirely_unobserved_crossing_stays_unknown(self):
        result = row(passage([-5, -4, -3, -2, -1, 0, 4, 4, 2]))
        near = result["crossing_entries"]["near"]
        self.assertEqual(near["n"], 0)
        self.assertEqual(near["unknown_reasons"], {"entry_unobserved_traversal": 1})

    def test_move_past_crossing_without_contact_does_not_hide_later_entry(self):
        p = passage([-5, -4, -3, -2, -1, 0, 4, 4, 2])
        for i in range(5, 8):
            p["frames"][i]["vehicle"]["footprint"] = box(0 if i == 5 else 4, 3)
        # Both endpoints of the 0→4 interval are beside the crossing; the
        # conservative footprint envelope does not intersect it.
        result = row(p)
        self.assertEqual(result["crossing_entries"]["near"]["n"], 1)

    def test_resolved_creep_rounded_zero_and_upstream_queue(self):
        r = row(passage([-5, -5, -5, -4, -3.97, -3.94, -3.91, -3, -2, -1, 0, 2]))
        self.assertEqual(r["roll_count"], 1)
        self.assertAlmostEqual(r["roll_minimum"]["median_mph"], 0.12 * 2.2369362920544)

    def test_cumulative_creep(self):
        r = row(passage([-5, -3, -2.994, -2.988, -2.982, -2, -1, 0, 2]))
        self.assertEqual(r["roll_count"], 1)
        self.assertAlmostEqual(r["roll_minimum"]["median_mph"], 0.024 * 2.2369362920544)

    def test_subresolution_approach_entry_remains_unknown(self):
        result = row(passage([-5, -4.001, -3.999, -3, -2, 0, 2]))
        self.assertEqual(result["roll_count"], 0)
        self.assertEqual(result["unknown_reasons"], {"unresolved_motion": 1})

    def test_resolved_approach_entry_speed_contributes_to_minimum(self):
        result = row(passage([-5, -4.03, -3.97, -3, -2, 0, 2]))
        self.assertEqual(result["roll_count"], 1)
        self.assertAlmostEqual(
            result["roll_minimum"]["median_mph"], 0.24 * 2.2369362920544
        )

    def test_subresolution_stop_line_crossing_remains_unknown(self):
        result = row(passage([-5, -4, -2, -0.005, 0.001, 2]))
        self.assertEqual(result["roll_count"], 0)
        self.assertEqual(result["unknown_reasons"], {"unresolved_motion": 1})

    def test_resolved_stop_line_crossing_speed_contributes_to_minimum(self):
        result = row(passage([-5, -4, -2, -0.03, 0.03, 2]))
        self.assertEqual(result["roll_count"], 1)
        self.assertAlmostEqual(
            result["roll_minimum"]["median_mph"], 0.24 * 2.2369362920544
        )

    def test_direction_and_quantized_position(self):
        p = passage([-5, -4, -3, -3, -3, -2, 0, 2])
        p["direction_verified"] = False
        self.assertEqual(row(p)["unknown_reasons"], {"unverified_direction": 1})
        p["direction_verified"] = True
        p["frames"][3]["vehicle"]["status"] = "quantized_position"
        self.assertEqual(row(p)["unknown_reasons"], {"quantized_position": 1})

    def test_missing_pedestrian_frame(self):
        p = passage([-5, -4, -3, -2, -1, 0, 2], ped=[2] * 7)
        p["frames"][1]["pedestrians"].clear()
        self.assertEqual(row(p)["encounter_counts"], {"pedestrian_unobserved": 1})

    def test_unresolved_creep(self):
        r = row(passage([-5, -4, -3.995, -3.98, -3, -2, -1, 0, 2]))
        self.assertEqual(r["unknown_reasons"], {"unresolved_motion": 1})

    def test_monotone_subresolution_creep_stays_unknown(self):
        r = row(passage([-5, -3, -2, -1.999, -1.998, -1.997, 0, 2]))
        self.assertEqual(r["unknown_reasons"], {"unresolved_motion": 1})

    def test_unknown_support_and_identity(self):
        for issue in [
            "occluded",
            "coasting",
            "ambiguous_id",
            "cadence_gap",
            "identity_split",
        ]:
            with self.subTest(issue=issue):
                p = passage([-5, -4, -3, -2, -1, 0, 2])
                f = p["frames"][3]
                if issue == "identity_split":
                    f["vehicle"]["id"] = "other"
                elif issue == "cadence_gap":
                    p["frames"].pop(3)
                else:
                    f["vehicle"]["status"] = issue
                self.assertEqual(row(p)["unknown_reasons"], {issue: 1})

    def test_pet_and_overlapping_occupancy(self):
        for index, expected in [
            (4, "overlap"),
            (6, "short"),
            (12, "threshold_uncertain"),
            (16, "long"),
        ]:
            with self.subTest(expected=expected):
                xs = [-5, -4, -2, 0, 2] + [4] * 17
                py = [2] * len(xs)
                py[index] = 0
                r = row(passage(xs, ped=py))
                self.assertEqual(r["encounter_counts"], {expected: 1})
                self.assertEqual(r["observable_encounters"], 1)
                self.assertEqual(
                    r["overlap_per_100"], 100 if expected == "overlap" else 0
                )

    def test_overlap_with_censored_occupancy(self):
        xs = [-5, -3, -2, -2, -2, 0, 2, 4, 6]
        for py in ([0] * 9, [2] * 5 + [0] * 4, [0] * 7 + [2] * 2):
            with self.subTest(pedestrian=py):
                result = row(passage(xs, ped=py))
                self.assertEqual(result["encounter_counts"], {"overlap": 1})
                self.assertEqual(result["observable_encounters"], 1)
                self.assertEqual(result["overlap_per_100"], 100)

    def test_censored_occupancy_without_overlap_stays_unknown(self):
        xs = [-5, -3, -2, -2, -2, 0, 2, 4, 6]
        result = row(passage(xs, ped=[0] * 3 + [2] * 6))
        self.assertEqual(result["encounter_counts"], {"unbracketed_occupancy": 1})
        self.assertEqual(result["observable_encounters"], 0)

    def test_accelerates_before_vs_after_pedestrian_clears(self):
        for end, expected in [(6, "overlap"), (3, "short")]:
            xs = [-5, -3, -2, -2, -2, 0, 2, 4, 6]
            py = [0 if 1 <= i <= end else 2 for i in range(len(xs))]
            result = row(passage(xs, "right", py))
            self.assertEqual(result["encounter_counts"], {expected: 1})
            timing = "after_clearance" if end == 3 else "pedestrian_still_in_path"
            self.assertEqual(result["departure_after_stop"], {timing: 1})

    def test_departure_during_censored_pedestrian_occupancy(self):
        xs = [-5, -3, -2, -2, -2, 0, 2, 4, 6]
        for py in ([0] * 9, [2] * 3 + [0] * 6, [0] * 7 + [2] * 2):
            with self.subTest(pedestrian=py):
                result = row(passage(xs, ped=py))
                self.assertEqual(
                    result["departure_after_stop"], {"pedestrian_still_in_path": 1}
                )
        # A single inside sample at departure does not establish occupancy
        # throughout the bracket, even when a later overlap is observed.
        result = row(passage(xs, ped=[2] * 5 + [0] * 4))
        self.assertEqual(result["departure_after_stop"], {"unknown": 1})

    def test_departure_after_clearance_requires_current_observed_absence(self):
        xs = [-5, -3, -2, -2, -2, 0, 2, 4, 6]
        # A pedestrian cleared the cell earlier but is at its uncertain
        # boundary again during departure; the earlier clearance is stale.
        result = row(passage(xs, ped=[2, 0, 0, 2, 0.5, 0.5, 2, 2, 2]))
        self.assertEqual(result["departure_after_stop"], {"unknown": 1})

    def test_field_packets_rejected(self):
        z = zone()
        data = packet(z, [])
        data["evidence"] = "field_verified"
        with self.assertRaisesRegex(ValueError, "synthetic review packets only"):
            review(z, data)

    def test_saved_crossing_requires_one_binding(self):
        z = zone()
        for matching in (0, 2):
            with self.subTest(matching=matching):
                data = packet(z, [])
                if matching == 0:
                    data["crossings"]["near"]["feature_id"] = "unrelated"
                else:
                    data["crossings"]["duplicate"] = data["crossings"]["near"].copy()
                with self.assertRaisesRegex(ValueError, "exactly one crossing"):
                    review(z, data)

    def test_missing_geometry_rejected(self):
        z = zone()
        data = packet(z, [])
        data["provenance"]["geometry_review"] = ""
        with self.assertRaises(ValueError):
            review(z, data)

    @unittest.skipUnless(
        os.environ.get("MARINA_BUMPER_TRACE"), "source-bound field trace required"
    )
    def test_held_out_longitudinal_stop(self):
        raw = Path(os.environ["MARINA_BUMPER_TRACE"]).read_bytes()
        self.assertEqual(
            hashlib.sha256(raw).hexdigest(),
            "6a995b8cf7ab0ecb4fd9d55526a0be192b26025ff38a4e0df6020c40325eee9a",
        )
        trace = json.loads(raw)
        for name, start, end, expected in [
            ("3p", 95.7, 96.7, 10),
            ("1cy", 1093.7, 1095.4, 17),
            ("distant", 77.8, 80.1, 0),
        ]:
            with self.subTest(name=name):
                points = [
                    (r["end_u"], 0)
                    for r in trace[name]["rows"]
                    if start <= r["t"] <= end
                    and r["misses"] == 0
                    and r["end_u"] is not None
                ]
                self.assertEqual(len(points), expected)
                if points:
                    self.assertTrue(
                        rest_window(
                            points,
                            {"position_error_m": 0.019, "rest_envelope_m": 0.076},
                        )
                    )

    def test_native_producer_entry_point(self):
        z = zone()
        p = packet(z, [passage([-5, -4, -3, -2, -1, 0, 2, 4])])
        with tempfile.TemporaryDirectory() as root:
            d = Path(root)
            collection = dict(
                frame="site",
                l16_token=z["l16_token"],
                features=[
                    z[k] for k in ["lane", "stop_line", "crosswalk", "zone_feature"]
                ],
            )
            for name, data in [
                ("features", collection),
                ("placement", z["placement"]),
                ("packet", p),
            ]:
                (d / name).write_text(json.dumps(data))
            cmd = [
                sys.executable,
                str(Path(__file__).with_name("directed_stop_zone.py")),
                str(d / "features"),
                "zone",
                str(d / "placement"),
                "--review",
                str(d / "packet"),
            ]
            table = json.loads(subprocess.check_output(cmd))
            self.assertEqual(table["rows"][0]["roll_count"], 1)


def write_pilot(directory):
    """Write reproducible synthetic inputs for the private CLI and native reader check."""
    directory.mkdir(exist_ok=True, parents=True)
    z = zone()
    xs = [-5, -3, -2, -2, -2, 0, 2, 4.1, 6]
    vehicles = [
        passage(xs, "right", [2, 0, 0, 0, 0, 0, 0, 2, 2]),
        passage(xs, "right", [2, 0, 0, 0, 2, 2, 2, 2, 2]),
        passage(
            [-5, -5, -5, -4, -3.97, -3.94, -3.91, -3, -2, -1, 0, 2, 4.1], "straight"
        ),
        passage([-5, -4, -3, -2, -1, 0, 2, 4.1], "left"),
        passage([-5, -4, -3, -2, -1, 0, 2, 4.1], "left"),
    ]
    vehicles[-1]["frames"][2]["vehicle"]["status"] = "coasting"
    for i, p in enumerate(vehicles):
        p["id"] = f"fixture-{i+1}"
    files = {
        "collection": dict(
            frame="site",
            l16_token=z["l16_token"],
            features=[z[k] for k in ["lane", "stop_line", "crosswalk", "zone_feature"]],
        ),
        "placement": z["placement"],
        "packet": packet(z, vehicles),
    }
    for name, data in files.items():
        (directory / (name + ".json")).write_text(json.dumps(data))


if __name__ == "__main__":
    import argparse

    cli = argparse.ArgumentParser(
        description="Generate the synthetic native approach review pilot"
    )
    cli.add_argument("directory", type=Path)
    write_pilot(cli.parse_args().directory)
