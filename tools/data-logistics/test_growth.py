"""Tests for growth.py: one-walk measuring, tiered thinning and growth windows."""

import importlib.util
import os
from pathlib import Path
import sys
import tempfile
import unittest

spec = importlib.util.spec_from_file_location(
    "growth", Path(__file__).with_name("growth.py")
)
gr = importlib.util.module_from_spec(spec)
sys.modules["growth"] = gr
spec.loader.exec_module(gr)

H, D, W = gr.HOUR, gr.DAY, gr.WEEK
NOW = 1_800_000_000


class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.conn = gr.connect(self.tmp / "db/sizes.sqlite3")

    def tearDown(self):
        self.conn.close()
        self._tmp.cleanup()

    def put(self, path, ts, size, files=1):
        with self.conn:
            self.conn.execute(
                "INSERT INTO samples VALUES (?, ?, ?, ?)", (path, ts, size, files)
            )

    def times(self, path="/p"):
        q = "SELECT ts FROM samples WHERE path = ? ORDER BY ts"
        return [r[0] for r in self.conn.execute(q, (path,))]


class MeasureTests(Base):
    def test_depth_two_from_one_walk(self):
        root = self.tmp / "root"
        (root / "a/x").mkdir(parents=True)
        (root / "a/x/f").write_bytes(b"1" * 100_000)
        (root / "a/g").write_bytes(b"2" * 10)
        (root / "b").mkdir()
        os.symlink("/", root / "b/up")  # counted as an entry, never followed
        one = gr.measure(str(root), depth=1)
        two = gr.measure(str(root), depth=2)
        self.assertEqual(sorted(one), [str(root / "a"), str(root / "b")])
        self.assertEqual(
            sorted(two), [str(root / "a"), str(root / "a/x"), str(root / "b")]
        )
        self.assertEqual(one[str(root / "a")][1], 2)
        self.assertEqual(one[str(root / "a")], two[str(root / "a")])
        self.assertGreaterEqual(two[str(root / "a/x")][0], 100_000)
        self.assertGreater(two[str(root / "a")][0], two[str(root / "a/x")][0])

    def test_record_stores_folders_and_volume(self):
        (self.tmp / "root/a").mkdir(parents=True)
        n = gr.record(self.conn, [str(self.tmp / "root")], now=NOW)
        paths = [r[0] for r in self.conn.execute("SELECT path FROM samples")]
        self.assertEqual(n, len(paths))
        self.assertIn(str(self.tmp / "root/a"), paths)
        self.assertTrue(any(p.startswith(gr.FS_PREFIX) for p in paths))


class ThinTests(Base):
    def test_tiers(self):
        # Every 15 minutes for 3 days, then every 6 hours back to three years.
        ts = list(range(NOW, NOW - 3 * D, -900)) + list(
            range(NOW - 3 * D, NOW - 3 * 365 * D, -6 * H)
        )
        for t in ts:
            self.put("/p", t, 1)
        gr.thin(self.conn, NOW)
        kept = self.times()
        ages = [NOW - t for t in kept]
        hourly = [a for a in ages if a < 2 * D]
        daily = [a for a in ages if 2 * D <= a < 14 * D]
        weekly = [a for a in ages if 14 * D <= a < 13 * W]
        quarterly = [a for a in ages if 13 * W <= a]
        self.assertTrue(48 <= len(hourly) <= 49)
        self.assertTrue(12 <= len(daily) <= 13)
        self.assertTrue(11 <= len(weekly) <= 12)
        self.assertTrue(6 <= len(quarterly) <= 8)
        self.assertLess(max(ages), 8 * gr.QUARTER)
        self.assertIn(NOW, kept)  # the newest sample always survives

    def test_thin_is_idempotent_and_per_path(self):
        for t in range(NOW, NOW - 4 * H, -600):
            self.put("/a", t, 1)
            self.put("/b", t, 2)
        gr.thin(self.conn, NOW)
        first = (self.times("/a"), self.times("/b"))
        self.assertEqual(gr.thin(self.conn, NOW), 0)
        self.assertEqual(first[0], first[1])
        self.assertEqual(
            len(first[0]), 5
        )  # clock-aligned hours: NOW opens a fifth bucket


class GrowthTests(Base):
    def test_windows_new_and_gone(self):
        for ago, size in ((W, 100), (D, 500), (H, 900), (0, 1000)):
            self.put("/grow", NOW - ago, size)
        self.put("/fresh", NOW, 50)
        self.put("/old", NOW - H, 70)
        rows = {r["path"]: r for r in gr.growth(self.conn, NOW)}
        g = rows["/grow"]
        self.assertEqual((g["d1h"], g["d24h"], g["d7d"]), (100, 500, 900))
        self.assertIsNone(rows["/fresh"]["d1h"])
        self.assertFalse(rows["/fresh"]["gone"])
        self.assertTrue(rows["/old"]["gone"])
        order = [
            r["path"]
            for r in sorted(rows.values(), key=lambda r: gr.sort_key(r, "24h"))
        ]
        self.assertEqual(order[0], "/grow")
        lines = gr.table(list(rows.values()), "1h")
        self.assertIn("+100B", lines[1])
        self.assertTrue(any("(gone)" in line for line in lines))

    def test_concurrent_thinning_cannot_break_a_report(self):
        # The scanner thins on its own connection while the dashboard reads. Simulate a
        # thin that deletes every sample right after growth() issues its first query.
        for ago, size in ((W, 100), (D, 500), (H, 900), (0, 1000)):
            self.put("/grow", NOW - ago, size)
        real = self.conn

        class Racing:
            def __init__(self):
                self.calls = 0

            def execute(self, *args):
                cur = real.execute(*args)
                rows = cur.fetchall()
                self.calls += 1
                if self.calls == 1:
                    with real:
                        real.execute("DELETE FROM samples")
                return iter_cursor(rows)

        class iter_cursor(list):
            def fetchall(self):
                return list(self)

            def fetchone(self):
                return self[0] if self else None

        rows = gr.growth(Racing(), NOW)
        self.assertEqual(rows[0]["d24h"], 500)

    def test_signed(self):
        self.assertEqual(gr.signed(None), "new")
        self.assertEqual(gr.signed(0), "0")
        self.assertEqual(gr.signed(-(2 << 30)), "-2.0G")


if __name__ == "__main__":
    unittest.main()
