"""Replay a complete December session into a compact, unplaced motion review."""

import argparse
import json
import struct
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from junctions import read
from replay import digest
from road_motion import floor_axis
from stream import PACKET, track
from vertical import evaluate, samples


def packet_clock(path, last=False):
    # stream.batches has already checked the classic capture layout.
    with path.open("rb") as f:
        if last:
            f.seek(-PACKET.itemsize, 2)
        else:
            f.seek(24)
        sec, us = struct.unpack("<II", f.read(8))
    return sec * 10**9 + us * 1000


def legs(data, rows, traces, offset_s, setting):
    result = []
    for row in rows:
        key = f"{row['first']}_{setting}_"
        if key + "forward" not in traces:
            raise ValueError("Too few reference sweeps for a levelled leg")
        part = slice(row["first"], row["last"] + 1)
        start = data["times"][part] - offset_s
        end = start + data["periods"][part]
        # The deskewed forward pose belongs to the end of a turn. In
        # reverse it belongs to the start. Retain both times for alignment.
        poses = np.column_stack(
            (
                np.rint(1000 * end),
                traces[key + "forward"][:, [0, 1, 3]],
                np.rint(1000 * start),
                traces[key + "reverse"][:, [0, 1, 3]],
            )
        )
        if np.any(np.diff(poses[:, [0, 4]], axis=0) <= 0):
            raise ValueError("Non-monotonic pose clock")
        result.append(
            dict(samples=poses.round(6).tolist(), checks=row["settings"][setting])
        )
    return result


def replay(config_dir, directory, output, clock=None):
    # Keep the original call byte-stable for the frozen PCAP crossing study.
    grid = config_dir / ("sensor-85.json" if clock == "pandar" else "grid-85.json")
    road = config_dir / "road-motion.json"
    vertical = config_dir / "vertical.json"
    params = read(grid)
    if params.get("motion_clock", "pcap") != (clock or "pcap"):
        raise ValueError("Wrong motion clock in review recipe")
    name, setting = "last", "walls-30"
    cfg = read(vertical)
    cfg["settings"] = {setting: cfg["settings"][setting]}
    if output.exists():
        raise FileExistsError(output)
    report, data = track(directory, params, name, digest(grid))
    files = [directory / p for p in report["captures"]]
    start = packet_clock(files[0])
    finish = packet_clock(files[-1], True)
    epoch = datetime.strptime(params["sessions"][name][0], "%Y-%m-%dT%H%M%SZ")
    offset = start / 1e9 - epoch.replace(tzinfo=timezone.utc).timestamp()
    axis, count = floor_axis(data, read(road))
    if axis is None:
        raise ValueError("No mount estimate")
    up = samples(data, axis, cfg)
    rows, traces = evaluate(data, axis, up, cfg)
    report.update(
        format="motion-odometry-v1",
        start_ns=str(start),
        end_ns=str(finish),
        size_bytes=sum(p.stat().st_size for p in files),
        vertical_sha256=digest(vertical),
        road_sha256=digest(road),
        setting=setting,
        voxel_m=params["kiss_icp"]["mapping"]["voxel_size"],
        normal=axis.tolist(),
        floor_count=count,
        legs=legs(data, rows, traces, offset, setting),
    )
    if clock:
        elapsed = (
            report["pandar_timing"].pop("elapsed_ns")
            if clock == "pandar"
            else str(finish - start)
        )
        report.update(
            format="motion-odometry-v2",
            motion_clock=clock,
            elapsed_ns=elapsed,
            parts=list(report["captures"]),
        )
    text = json.dumps(report, allow_nan=False, separators=(",", ":"))
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x") as f:
        f.write(text)
    print(output.name, digest(output), [v["checks"] for v in report["legs"]])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("config_dir", "directory", "output"):
        parser.add_argument(key, type=Path)
    parser.add_argument(
        "--clock",
        choices=("pcap", "pandar"),
        help="Export v2 with an explicit time axis. Omit for the frozen grid-85 PCAP study.",
    )
    args = parser.parse_args()
    replay(args.config_dir, args.directory, args.output, args.clock)
