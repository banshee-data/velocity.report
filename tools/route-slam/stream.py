"""Bounded Pandar40P replay for the December Ethernet captures only."""

import argparse
import hashlib
import json
import shutil
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from replay import digest

CAL = (
    Path(__file__).resolve().parents[2]
    / "internal/lidar/l1packets/parse/sensor_configs"
)
ANGLES = CAL / "Pandar40P_Angle Correction File.csv"
FIRE = CAL / "Pandar40P_Firetime Correction File.csv"
EL, AZ = np.radians(np.loadtxt(ANGLES, delimiter=",", skiprows=1)[:, 1:].T)
DT = np.loadtxt(FIRE, delimiter=",", skiprows=1)[:, 1] * 1e-6
PACKET = np.dtype(
    dict(
        names="sec us cap size eth port rpm mode seq tick calendar".split(),
        formats=["<u4"] * 4 + [">u2", ">u2", "<u2", "u1", "<u4", "<u4", "6u1"],
        offsets=[0, 4, 8, 12, 28, 52, 1306, 1312, 1320, 1308, 1314],
        itemsize=1324,
    )
)
# Channel records contain two range bytes and one reflectivity byte.
BLOCK = np.dtype(
    [("mark", "<u2"), ("az", "<u2"), ("channel", [("d", "<u2"), ("i", "u1")], 40)]
)


class SensorClock:
    """Anchor elapsed sensor time once. The sensor calendar need not agree with UTC."""

    def __init__(self):
        self.packets = 0
        self.max_arrival_us = 0
        self.min_sensor_us = 1000000
        self.max_sensor_us = 0

    def read(self, rows):
        # Decode once per distinct whole second. Validate dates at rollover too.
        calendar = rows["calendar"]
        starts = np.r_[
            0, np.flatnonzero(np.any(calendar[1:] != calendar[:-1], axis=1)) + 1
        ]
        seconds = [
            int(
                datetime(
                    2000 + int(y),
                    int(m),
                    int(d),
                    int(h),
                    int(n),
                    int(s),
                    tzinfo=timezone.utc,
                ).timestamp()
            )
            for y, m, d, h, n, s in calendar[starts]
        ]
        if (rows["tick"] >= 1000000).any():
            raise ValueError("Invalid Pandar microseconds")
        sensor = (
            np.repeat(seconds, np.diff(np.r_[starts, len(rows)])) * 1000000
            + rows["tick"]
        )
        arrival = rows["sec"].astype(np.int64) * 1000000 + rows["us"]
        seq = rows["seq"]
        if not self.packets:
            self.first_sensor = sensor[0]
            self.anchor = arrival[0] - self.first_sensor
            self.first_seq = int(seq[0])
        expected = np.arange(self.packets, self.packets + len(seq)) + self.first_seq
        if not np.array_equal(seq, expected % 2**32):
            raise ValueError("Discontinuous Pandar sequence")
        ds = np.diff(np.r_[self.last_sensor, sensor] if self.packets else sensor)
        da = np.diff(np.r_[self.last_arrival, arrival] if self.packets else arrival)
        # December 600 rpm, ten single-return firing blocks per packet, ~556 us.
        if np.any((ds < 500) | (ds > 610)):
            raise ValueError("Discontinuous Pandar clock")
        self.min_sensor_us = int(ds.min(initial=self.min_sensor_us))
        self.max_sensor_us = int(ds.max(initial=self.max_sensor_us))
        self.max_arrival_us = int(da.max(initial=self.max_arrival_us))
        self.last_sensor, self.last_arrival = sensor[-1], arrival[-1]
        self.packets += len(rows)
        return (sensor + self.anchor) * 1e-6, expected

    def summary(self):
        return dict(
            packets=self.packets,
            min_sensor_us=self.min_sensor_us,
            max_sensor_us=self.max_sensor_us,
            max_arrival_us=self.max_arrival_us,
        )


def batches(files, hashes, sensor=None):
    for path in files:
        sha = hashlib.sha256()
        with path.open("rb") as stream:
            header = stream.read(24)
            if header[:4] != bytes.fromhex("d4c3b2a1") or header[20:] != b"\1\0\0\0":
                raise ValueError(f"Expected little-endian Ethernet PCAP in {path}")
            sha.update(header)
            while raw := stream.read(PACKET.itemsize * 4096):
                sha.update(raw)
                rows = np.frombuffer(raw, PACKET)
                if not np.all(
                    (rows["cap"] == 1308)
                    & (rows["size"] == 1308)
                    & (rows["port"] == 2369)
                    & (rows["eth"] == 0x800)
                    & (rows["mode"] == 0x38)
                    & (rows["us"] < 1000000)
                    & (abs(rows["rpm"].astype(int) - 600) < 30)
                ):
                    raise ValueError(
                        f"Unexpected packet layout, port, rpm or mode in {path}"
                    )
                blocks = np.ndarray((len(rows), 10), BLOCK, raw, 58, (1324, 124))
                if not np.all((blocks["mark"] == 0xEEFF) & (blocks["az"] < 36000)):
                    raise ValueError("Bad block")
                if sensor is None:
                    times = rows["sec"] + rows["us"] * 1e-6
                    order = rows["seq"].astype(np.int64)
                else:
                    times, order = sensor.read(rows)
                yield (
                    blocks["az"].reshape(-1).astype(int),
                    blocks["channel"]["d"].reshape(-1, 40),
                    np.repeat(times, 10),
                    np.repeat(order * 10, 10) + np.tile(np.arange(10), len(rows)),
                    np.repeat(rows["rpm"], 10),
                )
        hashes[path.name] = sha.hexdigest()


def rotations(chunks):
    # A rotation can cross both a read boundary and a file boundary.
    tail = None
    last_az = None
    for chunk in chunks:
        if tail is not None:
            chunk = tuple(
                np.concatenate(pair) for pair in zip(tail, chunk, strict=True)
            )
        cuts = np.flatnonzero(np.diff(chunk[0]) < -18000) + 1
        # A very short first part can end immediately before the first wrap.
        if tail is not None or (last_az is not None and last_az - chunk[0][0] > 18000):
            cuts = np.r_[0, cuts]
        last_az = int(chunk[0][-1])
        for a, b in zip(cuts, cuts[1:]):
            yield tuple(v[a:b] for v in chunk)
        if len(cuts):
            tail = tuple(v[cuts[-1] :].copy() for v in chunk)
            if len(tail[0]) > 4000:
                raise ValueError("Missing revolution boundary")


def clock(az, times):
    # Fit recorded packet times to unwrapped firing angle, using all blocks.
    x, y = az / 36000.0, times - times[0]
    keep = np.ones(len(x), bool)
    for _ in range(9):
        if keep.sum() < 0.75 * len(x):
            return None
        u, v = x[keep], y[keep]
        dx = u - u.mean()
        period = (dx @ v) / (dx @ dx)
        start = v.mean() - period * u.mean()
        errors = abs(y - (start + period * x))
        new = errors <= max(4 * 1.4826 * np.median(errors[keep]), 50e-6)
        if np.array_equal(new, keep):
            if np.mean(errors[keep] ** 2) <= (500e-6) ** 2 and 0.098 <= period <= 0.102:
                return times[0] + start, period
            return None
        keep = new
    return None


def points(scan):
    az, ranges, rpm, period = scan
    row, channel = np.nonzero(ranges)
    r = ranges[row, channel] * 0.004
    a = np.radians(az[row] * 0.01 + rpm[row] * 6.0 * DT[channel]) + AZ[channel]
    h = r * np.cos(EL[channel])
    xyz = np.column_stack([h * np.sin(a), h * np.cos(a), r * np.sin(EL[channel])])
    return xyz, az[row] / 36000.0 * period + DT[channel]


def predict_skips(pose, delta, dt):
    """Advance the initial guess by missed revolutions, retaining one spin of deskew."""
    if dt > 0.35:
        raise ValueError("Cannot extrapolate across a reset")
    skipped = max(0, round(dt * 10) - 1)
    return pose @ np.linalg.matrix_power(delta, skipped)


def solve(scans, times, params, reverse=False, compensate=False):
    from kiss_icp.config import KISSConfig
    from kiss_icp.kiss_icp import KissICP

    poses = np.empty((len(scans), 4, 4))
    last = None
    for i in (reversed(range(len(scans))) if reverse else range(len(scans))):
        if last is None or abs(times[i] - last) > 0.35:
            engine = KissICP(KISSConfig(**params))
        elif compensate and abs(times[i] - last) > 0.15:
            engine.last_pose = predict_skips(
                engine.last_pose, engine.last_delta, abs(times[i] - last)
            )
        xyz, dt = points(scans[i])
        engine.register_frame(xyz, -dt if reverse else dt)
        poses[i] = engine.last_pose
        last = times[i]
        if not np.isfinite(poses[i]).all():
            raise ValueError("Non-finite pose")
        if i % 2000 == 0:
            print("reverse" if reverse else "forward", i, flush=True)
    return poses


def accepted(directory, config, name, hashes, drops, *, timing=None, indexed=False):
    stamp, first, last, start, end = config["sessions"][name]
    epoch = (
        datetime.strptime(stamp, "%Y-%m-%dT%H%M%SZ")
        .replace(tzinfo=timezone.utc)
        .timestamp()
    )
    files = []
    for part in range(first, last + 1):
        (path,) = directory.glob(f"hesai-{stamp}-*-part-{part:06d}.pcap")
        files.append(path)
    if len({p.name.split("-part-")[0] for p in files}) != 1:
        raise ValueError("Mixed capture sessions")
    stride = config["stride"]
    previous = -np.inf
    source = config.get("motion_clock", "pcap")
    if source not in ("pcap", "pandar") or (indexed and source != "pandar"):
        raise ValueError("Invalid motion clock for this replay")
    sensor = SensorClock() if source == "pandar" else None
    for az, ranges, ts, order, rpm in rotations(batches(files, hashes, sensor)):
        if not start <= ts[0] - epoch < end:
            continue
        if (
            az[-1] - az[0] < 35800
            or np.any(np.diff(order) != 1)
            or np.any(np.diff(az) < 0)
            or np.any(np.diff(az) > 60)
        ):
            drops["continuity"] += 1
            continue
        fit = clock(az, ts)
        if fit is None:
            drops["clock"] += 1
            continue
        t, period = fit
        if t - epoch <= previous:
            raise ValueError("Clock reversal")
        mask = (ranges[::stride] >= 625) & (ranges[::stride] <= 15000)
        if mask.sum() < 500:
            drops["sparse"] += 1
            continue
        previous = t - epoch
        if indexed:
            yield previous, period, az, rpm, ranges, int(
                order[0]
            ) - sensor.first_seq * 10
        else:
            yield previous, period, az, rpm, ranges
    if sensor and timing is not None:
        timing.update(
            sensor.summary(),
            elapsed_ns=str(int(sensor.last_sensor - sensor.first_sensor) * 1000),
        )


def track(directory, config, name, recipe):
    """Solve in memory so compact review exports need no intermediate archive."""
    stride = config["stride"]
    hashes, drops, scans, times, saved, dense = {}, Counter(), [], [], [], []
    timing = {}
    for t, period, az, rpm, ranges in accepted(
        directory, config, name, hashes, drops, timing=timing
    ):
        if len(scans) % config["save_every"] == 0:
            saved.append(len(scans))
            dense.append(np.column_stack([az, rpm, ranges]).astype("<u2"))
        times.append(t)
        scans.append(
            (
                az[::stride].astype("<u2"),
                ranges[::stride].copy(),
                rpm[::stride].copy(),
                period,
            )
        )
    if len(scans) < 2:
        raise ValueError(f"Insufficient scans {drops}")
    times = np.array(times)
    print(name, len(scans), drops, flush=True)
    compensate = config.get("advance_skipped_spins", False)
    fwd = solve(scans, times, config["kiss_icp"], False, compensate)
    rev = solve(scans, times, config["kiss_icp"], True, compensate)
    report = dict(
        review_only=True,
        config_sha256=recipe,
        captures=hashes,
        angles=digest(ANGLES),
        firetime=digest(FIRE),
        dropped=drops,
        accepted=len(times),
    )
    if timing:
        report["pandar_timing"] = timing
    return report, dict(
        times=times,
        forward=fwd,
        reverse=rev,
        periods=np.array([s[3] for s in scans]),
        saved=np.array(saved),
        dense=np.concatenate(dense),
        offsets=np.cumsum([0] + list(map(len, dense))),
    )


def process(directory, config, name, out, recipe):
    if any((out / f"{name}.{ext}").exists() for ext in ("npz", "json")):
        raise FileExistsError(name)
    report, data = track(directory, config, name, recipe)
    with (out / f"{name}.npz").open("xb") as f:
        np.savez_compressed(f, **data)
    report["poses_sha256"] = digest(out / f"{name}.npz")
    with (out / f"{name}.json").open("x") as f:
        json.dump(report, f, indent=2, allow_nan=False)
    print(name, "done", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("directory", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("sessions", nargs="*")
    args = p.parse_args()
    params = json.loads(args.config.read_text())
    args.output.mkdir(exist_ok=True)
    for session in args.sessions or params["sessions"]:
        if shutil.disk_usage(args.output).free < 1200 * 1024**2:
            raise OSError("Insufficient space for next session")
        print(session, flush=True)
        process(args.directory, params, session, args.output, digest(args.config))
