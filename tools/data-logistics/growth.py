#!/usr/bin/env python3
"""growth: which folders are growing, and how fast.

Records folder sizes in a local SQLite file and reports growth over the last hour, day and
week. Old samples are thinned so the file stays small:

    younger than 2 days      one sample per hour
    younger than 14 days     one per day
    younger than 13 weeks    one per week
    younger than 8 quarters  one per quarter (about two years)
    older                    dropped

    growth.py watch [--every 900]   live table, rescans on a timer (r rescans now, q quits)
    growth.py record                one scan, for launchd or cron
    growth.py report [--json]       growth from recorded samples, no scan

The database is ~/.local/state/data-logistics/sizes.sqlite3 (DATA_LOGISTICS_DB overrides it).
Roots default to data_logistics.DEFAULT_ROOTS (DATA_LOGISTICS_ROOTS or --root override them);
--depth 2 also records each child's children, from the same single walk.
Standard library only; runs with the system python3.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import shutil
import sqlite3
import sys
import threading
import time
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

_spec = importlib.util.spec_from_file_location(
    "data_logistics", Path(__file__).with_name("data_logistics.py")
)
dl = sys.modules.get("data_logistics")
if dl is None:
    dl = importlib.util.module_from_spec(_spec)
    sys.modules["data_logistics"] = dl
    _spec.loader.exec_module(dl)

HOUR, DAY, WEEK = 3600, 86400, 7 * 86400
QUARTER = 91 * DAY
# (keep samples younger than this, one per bucket of this width)
TIERS = [(2 * DAY, HOUR), (14 * DAY, DAY), (13 * WEEK, WEEK), (8 * QUARTER, QUARTER)]
WINDOWS = (("1h", HOUR), ("24h", DAY), ("7d", WEEK))
FS_PREFIX = "fs:"  # pseudo-paths that record a volume's used bytes
DEFAULT_DB = Path(
    os.environ.get("DATA_LOGISTICS_DB", str(dl.STATE_DIR / "sizes.sqlite3"))
).expanduser()


def connect(path: Path = DEFAULT_DB) -> sqlite3.Connection:
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=30)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS samples ("
        " path TEXT NOT NULL, ts INTEGER NOT NULL, size INTEGER NOT NULL, files INTEGER NOT NULL,"
        " PRIMARY KEY (path, ts)) WITHOUT ROWID"
    )
    conn.execute("CREATE INDEX IF NOT EXISTS samples_ts ON samples (ts)")
    return conn


# --------------------------------------------------------------------------- measuring


def measure(root: str, depth: int = 1) -> Dict[str, Tuple[int, int]]:
    """path -> (allocated bytes, files) for each folder under root down to depth, one walk."""
    out: Dict[str, Tuple[int, int]] = {}

    def walk(d: str, level: int) -> Tuple[int, int]:
        size = files = 0
        try:
            it = os.scandir(d)
        except OSError:
            return 0, 0
        with it:
            for e in it:
                try:
                    st = e.stat(follow_symlinks=False)
                except OSError:
                    continue
                if e.is_dir(follow_symlinks=False):
                    s, f = walk(e.path, level + 1)
                    size += s + getattr(st, "st_blocks", 0) * 512
                    files += f
                else:
                    size += getattr(st, "st_blocks", 0) * 512 or st.st_size
                    files += 1
        if 1 <= level <= depth:
            out[d] = (size, files)
        return size, files

    walk(root, 0)
    return out


def volume_samples(paths: Iterable[str]) -> Dict[str, Tuple[int, int]]:
    """Used bytes of each distinct volume holding one of paths, as fs:<mount> pseudo-paths."""
    out = {}
    for p in paths:
        m = os.path.realpath(p)
        while not os.path.ismount(m):
            m = os.path.dirname(m)
        if os.path.exists(m):
            u = shutil.disk_usage(m)
            out[FS_PREFIX + m] = (u.used, 0)
    return out


def record(
    conn: sqlite3.Connection,
    roots: Iterable[str],
    depth: int = 1,
    now: Optional[float] = None,
    progress=lambda p: None,
) -> int:
    """Scan roots, store one sample per folder, thin old samples. Returns folders recorded."""
    roots = list(roots)
    sizes: Dict[str, Tuple[int, int]] = {}
    for r in roots:
        progress(r)
        sizes.update(measure(r, depth))
    sizes.update(volume_samples(r for r in roots if os.path.exists(r)))
    ts = int(now or time.time())
    with conn:
        conn.executemany(
            "INSERT OR REPLACE INTO samples VALUES (?, ?, ?, ?)",
            [(p, ts, s, f) for p, (s, f) in sizes.items()],
        )
    thin(conn, ts)
    return len(sizes)


def thin(conn: sqlite3.Connection, now: Optional[float] = None) -> int:
    """Keep the newest sample per path in each tier's bucket; drop the rest. Returns deleted."""
    now = int(now or time.time())
    rows = conn.execute(
        "SELECT path, ts FROM samples ORDER BY path, ts DESC"
    ).fetchall()
    keep, seen = set(), set()
    for path, ts in rows:  # newest first, so the first sample in each bucket is kept
        for limit, width in TIERS:
            if now - ts < limit:
                key = (path, limit, ts // width)
                if key not in seen:
                    seen.add(key)
                    keep.add((path, ts))
                break
    drop = [r for r in rows if r not in keep]
    with conn:
        conn.executemany("DELETE FROM samples WHERE path = ? AND ts = ?", drop)
    return len(drop)


# --------------------------------------------------------------------------- reporting


def growth(
    conn: sqlite3.Connection, now: Optional[float] = None, prefix: str = ""
) -> List[dict]:
    """Per path: latest size and its change over each window (None when no older sample).

    The baseline for a window is the newest sample at least that old; a path last seen
    before the newest scan is reported with gone=True.
    """
    now = int(now or time.time())
    # One SELECT is one consistent snapshot: the scanner's thin() on another connection
    # cannot delete a sample between this read and the lookups that use it.
    samples = conn.execute(
        "SELECT path, ts, size, files FROM samples WHERE path LIKE ? ORDER BY path, ts",
        (prefix + "%",),
    ).fetchall()
    latest_ts = max((r[1] for r in samples), default=None)
    by_path: Dict[str, List[Tuple[int, int, int]]] = {}
    for path, ts, size, files in samples:
        by_path.setdefault(path, []).append((ts, size, files))
    out = []
    for path, rows in by_path.items():
        ts, size, files = rows[-1]
        row = {
            "path": path,
            "size": size,
            "files": files,
            "ts": ts,
            "gone": ts != latest_ts,
        }
        for name, w in WINDOWS:
            base = next((r for r in reversed(rows) if r[0] <= ts - w), None)
            row["d" + name] = None if base is None else size - base[1]
            row["since" + name] = None if base is None else ts - base[0]
        row["first_seen"] = rows[0][0]
        out.append(row)
    return out


def sort_key(row: dict, by: str):
    v = row.get("d" + by) if by in ("1h", "24h", "7d") else row["size"]
    # Folders with no baseline yet sort after real growth but before shrinking ones.
    return -(v if v is not None else 0)


def signed(n: Optional[int]) -> str:
    if n is None:
        return "new"
    return ("+" if n > 0 else "-" if n < 0 else "") + (dl.human(abs(n)) if n else "0")


def table(rows: List[dict], by: str = "1h", limit: int = 40) -> List[str]:
    rows = sorted(rows, key=lambda r: sort_key(r, by))[:limit]
    lines = [f"{'size':>7} {'1h':>8} {'24h':>8} {'7d':>8}  path"]
    for r in rows:
        mark = "  (gone)" if r["gone"] else ""
        lines.append(
            f"{dl.human(r['size']):>7} {signed(r['d1h']):>8} {signed(r['d24h']):>8} "
            f"{signed(r['d7d']):>8}  {r['path']}{mark}"
        )
    return lines


# --------------------------------------------------------------------------- watch


def watch(stdscr, db: Path, roots: List[str], depth: int, every: int) -> None:
    import curses

    curses.curs_set(0)
    stdscr.timeout(1000)
    state = {"scanning": "", "next": 0.0, "by": "1h", "err": ""}
    sorts = ["1h", "24h", "7d", "size"]

    def scan_once():
        try:
            conn = connect(db)
            record(
                conn, roots, depth, progress=lambda p: state.__setitem__("scanning", p)
            )
            conn.close()
        except Exception as e:  # shown in the footer; the next timer tries again
            state["err"] = str(e)
        state["scanning"] = ""
        state["next"] = time.time() + every

    def start():
        if not state["scanning"]:
            state["scanning"] = "starting"
            threading.Thread(target=scan_once, daemon=True).start()

    start()
    while True:
        if not state["scanning"] and time.time() >= state["next"]:
            start()
        conn = connect(db)
        rows = growth(conn)
        conn.close()
        stdscr.erase()
        h, w = stdscr.getmaxyx()
        free = dl.human(shutil.disk_usage("/").free)
        status = (
            f"scanning {state['scanning'][-50:]}"
            if state["scanning"]
            else f"next scan in {int(state['next'] - time.time())}s"
        )
        head = f"growth  internal free {free}  sorted by {state['by']}  {status}"
        stdscr.addnstr(0, 0, head, w - 1, curses.A_BOLD)
        for i, line in enumerate(table(rows, state["by"], h - 3)):
            stdscr.addnstr(1 + i, 0, line, w - 1, curses.A_UNDERLINE if i == 0 else 0)
        foot = state["err"] or "s sort  r rescan now  q quit"
        stdscr.addnstr(h - 1, 0, foot, w - 1, curses.A_DIM)
        k = stdscr.getch()
        if k in (ord("q"), 27):
            return
        if k == ord("s"):
            state["by"] = sorts[(sorts.index(state["by"]) + 1) % len(sorts)]
        if k == ord("r"):
            start()


# --------------------------------------------------------------------------- CLI


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    ap.add_argument(
        "command", nargs="?", default="watch", choices=["watch", "record", "report"]
    )
    ap.add_argument(
        "--root", action="append", help="folder whose children are measured"
    )
    ap.add_argument("--depth", type=int, default=1, help="1 = children of each root")
    ap.add_argument(
        "--every", type=int, default=900, help="watch: seconds between scans"
    )
    ap.add_argument("--sort", default="1h", choices=["1h", "24h", "7d", "size"])
    ap.add_argument("--limit", type=int, default=40)
    ap.add_argument("--db", type=Path, default=DEFAULT_DB)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    env_roots = [r for r in os.environ.get("DATA_LOGISTICS_ROOTS", "").split(":") if r]
    roots = a.root or env_roots or dl.DEFAULT_ROOTS

    if a.command == "watch":
        import curses

        curses.wrapper(watch, a.db, roots, a.depth, a.every)
        return 0
    conn = connect(a.db)
    if a.command == "record":
        n = record(conn, roots, a.depth)
        print(f"recorded {n} folders in {a.db}")
        return 0
    rows = growth(conn)
    if a.json:
        print(json.dumps(sorted(rows, key=lambda r: sort_key(r, a.sort)), indent=1))
    else:
        print("\n".join(table(rows, a.sort, a.limit)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
