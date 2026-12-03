import importlib.util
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
            rows = passage.read_rows(path, windows)
            self.assertEqual(dict(rows), {100000000: [("yes", 2.0, 3.0, 4)]})

    def test_only_consecutive_support_counts(self):
        self.assertEqual(passage.sustained([0, 2, 4, 5, 8], 3), set())
        self.assertEqual(
            passage.sustained([0, 1, 2, 4, 5, 6, 8], 3), {0, 1, 2, 4, 5, 6}
        )


if __name__ == "__main__":
    unittest.main()
