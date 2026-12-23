"""Read-only bidirectional review of a continuous sequence, retaining no point archive."""

import argparse
import hashlib
import json
from collections import Counter
from contextlib import ExitStack
from functools import lru_cache
from pathlib import Path

import numpy as np

from probe import aligned_legs
from replay import digest
from stream import ANGLES, FIRE, BLOCK, PACKET, accepted, solve


def fingerprint(az, ranges, rpm):
    return hashlib.sha256(
        np.column_stack((az, rpm, ranges)).astype("<u2").tobytes()
    ).digest()


class IndexedScans:
    """Keep one index entry per scan and read original packets in either direction."""

    def __init__(self, files, index, stride):
        self.files = files
        self.index = index
        self.stride = stride
        self.ends = np.cumsum([(f.seek(0, 2) - 24) // PACKET.itemsize for f in files])

    def __len__(self):
        return len(self.index)

    @lru_cache(maxsize=2)
    def chunk(self, part, chunk):
        f = self.files[part]
        f.seek(24 + chunk * 4096 * PACKET.itemsize)
        return f.read(4096 * PACKET.itemsize)

    def __getitem__(self, i):
        start, n, period, expected = self.index[i]
        packet, offset = divmod(start, 10)
        count = (offset + n + 9) // 10
        raw = bytearray()
        while count:
            part = int(np.searchsorted(self.ends, packet, side="right"))
            local = packet - (int(self.ends[part - 1]) if part else 0)
            chunk, pos = divmod(local, 4096)
            data = self.chunk(part, chunk)
            take = min(count, len(data) // PACKET.itemsize - pos)
            if take <= 0:
                raise ValueError("Truncated read")
            raw.extend(data[pos * PACKET.itemsize : (pos + take) * PACKET.itemsize])
            count -= take
            packet += take
        rows = np.frombuffer(raw, PACKET)
        blocks = np.ndarray((len(rows), 10), BLOCK, raw, 58, (1324, 124))
        sel = slice(offset, offset + n, self.stride)
        az = blocks["az"].reshape(-1)[sel]
        ranges = blocks["channel"]["d"].reshape(-1, 40)[sel]
        rpm = np.repeat(rows["rpm"], 10)[sel]
        if fingerprint(az, ranges, rpm) != expected:
            raise ValueError("Scan changed between reads")
        return az, ranges, rpm, period


def review(directory, config, name):
    hashes, drops, timing, index, times = {}, Counter(), {}, [], []
    step = config["stride"]
    for t, period, az, rpm, ranges, offset in accepted(
        directory, config, name, hashes, drops, timing=timing, indexed=True
    ):
        times.append(t)
        index.append(
            (
                offset,
                len(az),
                period,
                fingerprint(az[::step], ranges[::step], rpm[::step]),
            )
        )
    if len(times) < 2:
        raise ValueError("Insufficient scans")
    times = np.array(times)
    print(name, len(times), drops, timing, flush=True)
    with ExitStack() as stack:
        files = [stack.enter_context((directory / f).open("rb")) for f in hashes]
        scans = IndexedScans(files, index, step)
        compensate = config.get("advance_skipped_spins", False)
        fwd = solve(scans, times, config["kiss_icp"], False, compensate)
        rev = solve(scans, times, config["kiss_icp"], True, compensate)
    return dict(
        review_only=True,
        captures=hashes,
        angles=digest(ANGLES),
        firetime=digest(FIRE),
        dropped=drops,
        accepted=len(times),
        pandar_timing=timing,
        max_interval_s=np.diff(times).max(),
        legs=aligned_legs(times, fwd, rev),
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("directory", type=Path)
    args = p.parse_args()
    cfg = json.loads(args.config.read_text())
    for session in cfg["sessions"]:
        result = review(args.directory, cfg, session)
        result["config_sha256"] = digest(args.config)
        print(json.dumps(result, indent=2, allow_nan=False))
