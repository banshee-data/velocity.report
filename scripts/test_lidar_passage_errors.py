import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

spec = importlib.util.spec_from_file_location(
    "passage", Path(__file__).with_name("lidar-passage-errors.py")
)
passage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(passage)


class PassageErrorsTest(unittest.TestCase):
    def test_paired_identity_and_coverage(self):
        times = list(range(18))
        frame = {
            "a": [5, 14],
            "b": [9, 14],
            "c": [16, 10],
            "miss": [0, 12],
            "outside": [40, 14],
        }
        window = dict(
            times_ns=times,
            frames=[frame] * 18,
            start_ns=2,
            end_ns=16,
            scored=["a", "b", "c", "miss"],
        )
        rows = {
            t: [
                ("first" if t < 7 or t > 11 else "second", 5, 14, 2),
                ("moving", 9 if t < 8 else 16, 14 if t < 8 else 10, 2),
                ("c", 16, 10, 2),
                ("coast", 0, 12, 0),
                ("outside", 40, 14, 4),
                ("unmatched", -3, 11, 8),
            ]
            for t in times
        }
        for t in (2, 3, 4, 5):
            rows[t].append(("short", 5, 14, 1))
        result = passage.score(window, rows)
        cases = result["cases"]
        self.assertTrue(cases["a"]["split"])
        self.assertFalse(cases["a"]["duplicate"])
        self.assertTrue(cases["b"]["shared"])
        self.assertTrue(cases["c"]["shared"])
        self.assertTrue(cases["c"]["duplicate"])
        self.assertTrue(cases["miss"]["missed"])
        self.assertEqual(cases["miss"]["covered"], 0)
        self.assertEqual(result["unmatched"], 1)
        window["scored"].remove("miss")
        window["censored"] = ["miss"]
        self.assertNotIn("miss", passage.score(window, rows)["cases"])
        self.assertIn(
            "miss", passage.score(window, rows, include_censored=True)["cases"]
        )

    def test_alternating_support_and_clean_handoff(self):
        times = list(range(32))
        frame = {"alternating": [5, 14], "handoff": [12, 14]}
        window = dict(
            times_ns=times,
            frames=[frame] * len(times),
            start_ns=0,
            end_ns=32,
            scored=list(frame),
        )
        rows = {
            t: [(str(t % 2), 5, 14, 5), (str(2 + int(t >= 16)), 12, 14, 5)]
            for t in times
        }
        strict = passage.score(window, rows)["cases"]["alternating"]
        self.assertTrue(strict["missed"])
        self.assertEqual(strict["covered"], 32)
        cases = passage.score(window, rows, recurrent_support=True)["cases"]
        self.assertTrue(cases["alternating"]["duplicate"])
        self.assertFalse(cases["alternating"]["missed"])
        self.assertFalse(cases["alternating"]["split"])
        self.assertTrue(cases["handoff"]["split"])
        self.assertFalse(cases["handoff"]["duplicate"])
        self.assertEqual(passage.recurrent([1, 3, 5, 7, 15], 5), set())

    def test_recording_clock_and_incomplete_export(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "rows.csv"
            header = "variant,track,t_ns,x,y,points\n"
            data = "published,start,1,0,0,0\npublished,yes,110000000,2,3,4\n"
            path.write_text(header + data)
            windows = [{"times_ns": [100000000, 200000000]}]
            with self.assertRaisesRegex(ValueError, "does not cover"):
                passage.read_rows(path, windows)
            path.write_text(
                header
                + data
                + "published,far,150000000,1,2,3\n"
                + "hypothesis,off,200000000,0,0,1\npublished,end,300000000,0,0,0\n"
            )
            with self.assertRaisesRegex(ValueError, "does not cover"):
                passage.read_rows(path, windows)
            with path.open("a") as stream:
                stream.write("published,second,200000000,3,4,5\n")
            rows = passage.read_rows(path, windows)
            self.assertEqual(rows[100000000], [("yes", 2.0, 3.0, 4)])
            self.assertEqual(rows[200000000], [("second", 3.0, 4.0, 5)])

    def test_empty_rotations_are_scored_from_replay_clock(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "rows.csv"
            header = "variant,track,t_ns,x,y,points\n"
            path.write_text(header)
            times = [100000000 * i for i in range(1, 9)]
            window = dict(
                times_ns=times,
                frames=[{"a": [5, 14]}] * len(times),
                start_ns=times[0],
                end_ns=times[-1] + 1,
                scored=["a"],
            )
            clock = [{"t_ns": t + 1000, "published_rows": 0} for t in times]
            summary = path.with_suffix(".json")

            def write_clock():
                summary.write_text(
                    json.dumps({"scored_frames": len(times), "row_frames": clock})
                )

            write_clock()
            rows = passage.read_rows(path, [window])
            result = passage.score(window, rows)
            self.assertEqual(result["aligned"], len(times))
            self.assertTrue(result["cases"]["a"]["missed"])
            self.assertEqual(result["cases"]["a"]["covered"], 0)

            clock[3]["published_rows"] = 1
            write_clock()
            with self.assertRaisesRegex(ValueError, "frame counts"):
                passage.read_rows(path, [window], summary)
            path.write_text(header + f"published,only,{clock[3]['t_ns']},5,14,1\n")
            rows = passage.read_rows(path, [window], summary)
            self.assertEqual(passage.score(window, rows)["cases"]["a"]["covered"], 1)

            clock[-1]["t_ns"] += 40000000
            write_clock()
            with self.assertRaisesRegex(ValueError, "does not cover"):
                passage.read_rows(path, [window])
            clock.pop()
            write_clock()
            with self.assertRaisesRegex(ValueError, "incomplete or duplicate"):
                passage.read_rows(path, [window])

    def test_clock_binding_refuses_unusable_exports(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "rows.csv"
            summary = Path(folder) / "different-name.json"
            windows = [{"times_ns": [100_000_000]}]
            with self.assertRaisesRegex(ValueError, "no rotations"):
                passage.read_rows(path, [])
            with self.assertRaisesRegex(ValueError, "no rotations"):
                passage.read_rows(path, [*windows, {"times_ns": []}])
            path.write_text("track,t_ns\n")
            with self.assertRaisesRegex(ValueError, "columns"):
                passage.read_rows(path, windows)
            summary.write_text("{}")
            with self.assertRaisesRegex(ValueError, "no row_frames"):
                passage.read_rows(path, windows, summary)
            path.write_text("variant,track,t_ns,x,y,points\n")
            clock = [
                {"t_ns": 99_000_000, "published_rows": 0},
                {"t_ns": 101_000_000, "published_rows": 0},
            ]
            summary.write_text(json.dumps({"scored_frames": 2, "row_frames": clock}))
            with self.assertRaisesRegex(ValueError, "multiple tracker rotations"):
                passage.read_rows(path, windows, summary)
            with self.assertRaisesRegex(ValueError, "incomplete replay clock"):
                passage.score(dict(times_ns=[5]), {})
            with self.assertRaisesRegex(ValueError, "each reference rotation"):
                passage.score(dict(times_ns=[5], frames=[]), {5: []})

    def test_only_consecutive_support_counts(self):
        self.assertEqual(passage.sustained([0, 2, 4, 5, 8], 3), set())
        self.assertEqual(
            passage.sustained([0, 1, 2, 4, 5, 6, 8], 3), {0, 1, 2, 4, 5, 6}
        )


if __name__ == "__main__":
    unittest.main()
