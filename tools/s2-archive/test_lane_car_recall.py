"""Exercise the measured lane-visit boundaries of the offline class audit."""

import gzip
import hashlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from dataclasses import asdict, replace
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location(
    "audit_lane_car_recall", HERE / "audit-lane-car-recall.py"
)
audit = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = audit
spec.loader.exec_module(audit)


def tuning(name):
    # Hand-authored rows exercise visit boundaries without the private archive.
    return audit.Policy(
        samples=3,
        min_anchor_points=24,
        min_lane_fraction=0.7,
        min_lwh_m=[2.4, 1.1, 0.65],
        max_lwh_m=[6.0, 2.25, 1.95],
        max_anchor_seconds=2,
        min_progress_m=1.5,
        min_unlabelled_samples=5,
        allow_never_car=name == "recovery",
        max_bridge_gap_seconds=0.45 if name == "visit" else 0,
        max_bridge_speed_mps=26,
        max_bridge_backtrack_m=0.75,
    )


def measured(index, label="dynamic", context="aligned"):
    return {
        "id": "car-cue",
        "ns": str(index * 400_000_000),
        "us": index * 400_000,
        "cluster": 12,
        "lane": "green" if context == "aligned" else "",
        "context": context,
        "x": index,
        "y": 0,
        "progress": index,
        "current": label,
        "points": 60,
        "lane_points": 58,
        "clipped": [3.4, 1.55, 1.2],
        "l4": [3.8, 1.6, 1.4],
        "track_lwh": [3.9, 1.7, 1.4],
    }


class LaneCarRecallTest(unittest.TestCase):
    def test_visit_uses_distant_anchors_only_with_a_continuous_measured_path(self):
        rows = [measured(i, "car" if i >= 7 else "dynamic") for i in range(10)]
        web = {"car-cue": {"dynamic", "car"}}
        nearby = list(audit.label_changes(rows, web, tuning("continuity")))
        visit = list(audit.label_changes(rows, web, tuning("visit")))
        self.assertNotIn(0, [row["us"] for row in nearby])
        self.assertEqual([row["us"] for row in visit], [row["us"] for row in rows[:7]])

        for change in (
            {"context": "crossing"},
            {"lane": "different"},
            {"x": 42, "progress": 42},
        ):
            with self.subTest(change=change):
                trial = [dict(row) for row in rows]
                trial[4].update(change)
                output = list(audit.label_changes(trial, web, tuning("visit")))
                self.assertNotIn(0, [row["us"] for row in output])

    def test_unaligned_sample_does_not_reset_the_visit_clock(self):
        rows = [measured(0), measured(1, context="slow_or_insufficient"), measured(2)]
        self.assertEqual(
            list(audit.visits(rows, tuning("visit"))), [[rows[0]], [rows[2]]]
        )
        rows[2]["us"] = 450000
        self.assertEqual(
            list(audit.visits(rows, tuning("visit"))), [[rows[0], rows[2]]]
        )

    def test_large_cluster_veto_is_based_on_uncropped_dimensions(self):
        rows = [measured(i, "car" if i >= 3 else "dynamic") for i in range(7)]
        web = {"car-cue": {"dynamic", "car"}}
        self.assertTrue(list(audit.label_changes(rows, web, tuning("visit"))))
        for row in rows[:3]:
            row["l4"] = [8.0, 2.5, 2.3]
        self.assertFalse(list(audit.label_changes(rows, web, tuning("visit"))))

    def test_car_free_arm_keeps_known_non_car_labels(self):
        rows = [measured(i) for i in range(7)]
        policy = tuning("recovery")
        web = {"car-cue": {"dynamic"}}
        self.assertTrue(list(audit.label_changes(rows, web, policy)))
        self.assertFalse(
            list(audit.label_changes(rows, web, replace(policy, allow_never_car=False)))
        )
        self.assertFalse(
            list(audit.label_changes(rows, {"car-cue": {"dynamic", "cyclist"}}, policy))
        )


class ReceiptTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.meta = {"site": "site-a", "rotations": 5}
        self.rows = [measured(i, "dynamic" if i < 2 else "car") for i in range(5)]
        for row in self.rows:
            row["base"] = "dynamic"
            row["ns"] = str(int(row["ns"]) + 1001)
        self.meta["web_parts"] = [self.web("base"), self.web("current")]
        self.policy = tuning("visit")
        self.tuning = self.root / "policy.json"
        shadow = asdict(self.policy)
        samples = shadow.pop("samples")
        self.tuning.write_text(
            json.dumps(
                {
                    "l5": {
                        "cv_kf_v1": {
                            "class_footprint_shadow": {
                                "dynamic_only": True,
                                "samples": samples,
                                "lane_car_recovery": shadow,
                            }
                        }
                    }
                }
            )
        )
        self.stream = self.root / "measurements.gz"
        self.receipt = self.root / "score.json"

    def web(self, field, extra=None):
        name = "control-web" if field == "base" else "candidate-web"
        part = self.root / self.meta["site"] / name
        (part / "frames").mkdir(parents=True, exist_ok=True)
        header = dict(site="site-a", start_ns="1000", frame_count=5, frame_stride=1)
        data = json.dumps(header).encode()
        (part / "header.json").write_bytes(data)
        (part / "index.json").write_bytes(b"{}")
        frames = []
        for row in self.rows:
            tr = dict(id=row["id"], c=row[field], l=3.9, w=1.7, h=1.4)
            frames.append({"t": row["us"], "tr": [tr]})
        if extra:
            extra(frames)
        chunk = gzip.compress(b"\n".join(json.dumps(f).encode() for f in frames))
        (part / "frames" / "chunk_0000.ndjson.gz").write_bytes(chunk)
        return "sha256:" + hashlib.sha256(data + b"{}" + chunk).hexdigest()

    def data(self):
        return gzip.compress(
            b"\n".join(json.dumps(x).encode() for x in [self.meta, *self.rows])
        )

    def test_matches_both_pinned_exports_and_summarises_only_after_verification(self):
        data = self.data()
        self.stream.write_bytes(data)
        result = audit.analyse(data, self.root, self.policy)
        self.assertEqual([x["us"] for x in result["changes"]], [0, 400000])

        def args(surveys):
            self.receipt.write_text(
                json.dumps(
                    {
                        "surveys": surveys,
                        "tuning_sha256": hashlib.sha256(
                            self.tuning.read_bytes()
                        ).hexdigest(),
                    }
                )
            )
            return [
                "--tuning",
                str(self.tuning),
                "--receipt",
                str(self.receipt),
                "--receipt-sha256",
                hashlib.sha256(self.receipt.read_bytes()).hexdigest(),
                "--previous",
                str(self.root),
                "--measurements",
                hashlib.sha256(data).hexdigest(),
                str(self.stream),
            ]

        output = io.StringIO()
        with redirect_stdout(output):
            audit.main(args([result]))
        self.assertEqual(
            json.loads(output.getvalue()),
            [
                dict(
                    site="site-a",
                    applied_updates=5,
                    screened_aligned=5,
                    screened_current_grey=2,
                    screened_grey_after=0,
                )
            ],
        )
        for surveys in (
            [],
            [result, result],
            [dict(result, changes=[])],
            [result, dict(result, site="b")],
        ):
            with self.subTest(size=len(surveys)), redirect_stderr(
                io.StringIO()
            ), self.assertRaises(SystemExit):
                audit.main(args(surveys))
        for path in (self.tuning, self.stream, self.receipt):
            argv = args([result])
            original = path.read_bytes()
            path.write_bytes(original + b" ")
            with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                audit.main(argv)
            path.write_bytes(original)

    def test_unmeasured_web_box_cannot_support_a_visit(self):
        self.rows.pop()
        self.assertEqual(
            audit.analyse(self.data(), self.root, self.policy)["changes"], []
        )
        policy = json.loads(self.tuning.read_bytes())
        policy["l5"]["cv_kf_v1"]["class_footprint_shadow"]["dynamic_only"] = False
        with self.assertRaisesRegex(ValueError, "dynamic-only"):
            audit.Policy.from_tuning(policy)

    def test_same_id_elsewhere_does_not_validate_another_frame(self):
        for field in ("base", "current"):
            with self.subTest(field=field):
                self.rows[0][field] = "car"
                with self.assertRaisesRegex(ValueError, "class or box"):
                    audit.analyse(self.data(), self.root, self.policy)
                self.rows[0][field] = "dynamic"
        self.rows[0]["ns"] = "2000"
        with self.assertRaisesRegex(ValueError, "times"):
            audit.analyse(self.data(), self.root, self.policy)

    def test_rejects_duplicate_measurements_and_cluster_claims(self):
        for change in ({}, {"id": "another"}):
            with self.assertRaisesRegex(ValueError, "duplicate"):
                audit.index_measurements([self.rows[0], dict(self.rows[0], **change)])

    def test_rejects_another_part_or_incomplete_web_rows(self):
        def missing(frames):
            frames[0]["tr"] = []

        def duplicate(frames):
            frames[0]["tr"] *= 2

        def reversed_time(frames):
            frames[1]["t"] = 0

        for error, edit in [
            ("missing", missing),
            ("duplicate Web track", duplicate),
            ("reversed", reversed_time),
        ]:
            self.meta["web_parts"][1] = self.web("current", edit)
            with self.subTest(error=error), self.assertRaisesRegex(ValueError, error):
                audit.analyse(self.data(), self.root, self.policy)
        self.meta["web_parts"][1] = self.web("current")
        self.meta["web_parts"][0] = "wrong"
        with self.assertRaisesRegex(ValueError, "different Web export"):
            audit.analyse(self.data(), self.root, self.policy)
        self.meta["rotations"] = 4
        with self.assertRaisesRegex(ValueError, "wrong site"):
            audit.analyse(self.data(), self.root, self.policy)
        self.meta["site"] = "../escape"
        with self.assertRaisesRegex(ValueError, "invalid survey"):
            audit.analyse(self.data(), self.root, self.policy)


if __name__ == "__main__":
    unittest.main()
