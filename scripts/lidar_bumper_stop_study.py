#!/usr/bin/env python3
"""Trace Marina stops and bumper handoffs from a frozen native VRLOG.

Run with the repository's NumPy and matplotlib and a Python protobuf runtime.
Generate the descriptor with protoc as documented in the companion report.
The working output contains per-frame measurements and belongs on /Volumes/lidar.
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
from struct import Struct

import numpy as np

MPH = 2.236936
INDEX_ROW = Struct("<QqII")
FRAME_LENGTH = Struct("<I")
FINGERPRINT = "e8fad59d1262159ce3880b5efece6b9fe9763eecd1bbbf48820a51fae9e005d7"
PACK_DIGEST = "sha256:dadf8749601f98ebc49bfe9b47667e2579135dbfeff83e9c5957b07a6cc873bb"
LABEL_HEAD = "sha256:1750ea382a16135ca9d314a17604c1659e35945dca241cfd6b7311ab793738dc"
ASPECT = 0.25
END_RUN = 3
POSITION_TOLERANCE = 0.04
RELEASE_DISTANCE = 0.08
STILL_SPEED_LIMIT = 0.06
MAX_DT = 0.15


@dataclass(frozen=True)
class Case:
    name: str
    suffix: str
    calibration: tuple[float, float]
    interval: tuple[float, float]
    score: tuple[float, float]
    trace: tuple[int, ...] = ()
    mask: bool = False


CASES = (
    Case(
        "3p",
        "bfd5be99",
        (92.8, 93.8),
        (93.8, 98.5),
        (95.7, 96.7),
        (12982, 12983, 12984),
    ),
    Case(
        "1cy",
        "1c214ed580",
        (1090.8, 1091.8),
        (1091.8, 1097.2),
        (1093.7, 1095.4),
        (22970, 22971, 22972),
    ),
    Case("distant", "f2320d42", (70, 71.5), (71.5, 89.9), (77.8, 80.1), mask=True),
    Case(
        "southbound pass",
        "a1454642",
        (15.524, 16.324),
        (16.324, 19.53),
        (16.8, 18.3),
        mask=True,
    ),
    Case(
        "northbound pass",
        "2cdf17462",
        (25.924, 26.924),
        (26.924, 31.625),
        (27.2, 30),
        mask=True,
    ),
)


class Recording:
    def __init__(self, source: Path, descriptor: Path):
        from google.protobuf import descriptor_pb2, descriptor_pool, message_factory

        self.source = source
        header = (source / "header.json").read_bytes()
        index = (source / "index.bin").read_bytes()
        self.fingerprint = sha256(header + index).hexdigest()
        if self.fingerprint != FINGERPRINT:
            raise ValueError(
                "the VRLOG header and index do not match the frozen Marina source"
            )
        self.start = json.loads(header)["start_ns"]
        self.index = list(INDEX_ROW.iter_unpack(index))
        schema = descriptor_pb2.FileDescriptorSet.FromString(descriptor.read_bytes())
        pool = descriptor_pool.DescriptorPool()
        for file in schema.file:
            pool.Add(file)
        self.frame = message_factory.GetMessageClass(
            pool.FindMessageTypeByName("velocity.visualiser.v1.FrameBundle")
        )
        self.deleted = (
            pool.FindEnumTypeByName("velocity.visualiser.v1.TrackState")
            .values_by_name["TRACK_STATE_DELETED"]
            .number
        )

    def matching(self, case):
        stream = None
        active_chunk = None
        try:
            for rotation, (frame_id, timestamp, chunk, offset) in enumerate(self.index):
                seconds = (timestamp - self.start) / 1e9
                if seconds < case.calibration[0]:
                    continue
                if seconds > case.interval[1]:
                    continue
                if chunk != active_chunk:
                    if stream is not None:
                        stream.close()
                    stream = (self.source / "frames" / f"chunk_{chunk:04d}.pb").open(
                        "rb"
                    )
                    active_chunk = chunk
                stream.seek(offset)
                (size,) = FRAME_LENGTH.unpack(stream.read(FRAME_LENGTH.size))
                frame = self.frame.FromString(stream.read(size))
                if (frame.frame_id, frame.timestamp_ns) != (frame_id, timestamp):
                    raise ValueError(f"rotation {rotation} differs from the seek index")
                matches = [
                    row
                    for row in frame.tracks.tracks
                    if row.state != self.deleted and row.track_id.endswith(case.suffix)
                ]
                if len(matches) > 1:
                    raise ValueError(f"ambiguous source suffix {case.suffix}")
                yield rotation, seconds, frame, matches[0] if matches else None
        finally:
            if stream is not None:
                stream.close()


def packet_masks(pack: Path):
    manifest = json.loads((pack / "manifest.json").read_bytes())
    if manifest["pack_digest"] != PACK_DIGEST:
        raise ValueError("wrong stop-continuity pack")
    link = json.loads((pack / "label-set-link.json").read_bytes())
    labels = (pack / link["path"]).resolve()
    head = json.loads((labels / "labels.json").read_bytes())["head"]
    if head["revision"] != 96 or head["state"] != LABEL_HEAD:
        raise ValueError("the label set head differs from the frozen study")
    keys = np.fromfile(labels / "packets.bin", dtype="<u8")
    windows = {
        w["window_id"]: w for w in json.loads((labels / "windows.json").read_bytes())
    }
    samples = {
        s["timestamp_ns"]: s["source_frame_id"]
        for s in json.loads((pack / "samples.json").read_bytes())
    }
    masks = {c.suffix: {} for c in CASES if c.mask}
    for file in sorted((labels / "masks").glob("*.ndjson")):
        for line in file.read_text().splitlines():
            mask = json.loads(line)
            suffix = next((s for s in masks if mask["object_id"].endswith(s)), None)
            if suffix is None or mask["status"] not in ("proposed", "reviewed"):
                continue
            window = windows[mask["window_id"]]
            timestamp = window["capture_start_ns"]
            refs = masks[suffix].setdefault(timestamp, set())
            for begin, count in mask["members"]:
                first = window["start"] + begin
                for index in range(first, first + count):
                    packet, channel = divmod(index, 400)
                    refs.add((int(keys[packet]), channel))
    return masks, samples


def geometry(rows):
    usable = [
        v for v in rows if v is not None and v.misses == 0 and v.bbox_center_valid
    ]
    if len(usable) < 5:
        raise ValueError("insufficient observed rotations before the scored interval")
    yaw = (
        np.angle(np.mean(np.exp(2j * np.array([v.bbox_heading_rad for v in usable]))))
        / 2
    )
    along = np.array([np.cos(yaw), np.sin(yaw)])
    velocity = np.median([(v.vx, v.vy) for v in usable], axis=0)
    if velocity @ along < 0:
        along = -along
    across = np.array([-along[1], along[0]])
    extent = np.median([(v.bbox_length, v.bbox_width) for v in usable], axis=0)
    return along, across, extent


def point_end(cloud, along, across, extents, box_uv, side, picked):
    xy = np.column_stack((cloud.x, cloud.y))
    z = np.asarray(cloud.z)
    u, v = xy @ along, xy @ across
    length, width = extents
    gate = (
        (np.abs(v - box_uv[1]) <= width / 3)
        & (np.abs(u - box_uv[0]) <= length / 2 + 0.7)
        & (z >= -2.8)
        & (z <= -1.45)
    )
    if picked is not None:
        packet_keys = cloud.packet_keys
        refs = np.array(
            [
                (int(packet_keys[ref // 400]), ref % 400) in picked
                for ref in cloud.return_refs
            ],
            dtype=bool,
        )
        if len(refs) != len(gate):
            raise ValueError("missing return keys on a mask-scoped rotation")
        gate &= refs
    if np.count_nonzero(gate) < 12:
        return None, int(np.count_nonzero(gate))
    signed = side * u
    edge = np.quantile(signed[gate], 0.95)
    band = gate & (np.abs(signed - edge) <= 0.08)
    count = int(np.count_nonzero(band))
    if count < 6 or np.ptp(v[band]) < 0.35:
        return None, count
    # The strip selects the end plane. Use the box's lateral centre for the
    # projected bumper midpoint, avoiding a lateral shift when only one corner returns.
    return float(np.median(u[band])), count


class EndSelection:
    def __init__(self):
        self.pending = deque(maxlen=END_RUN)
        self.side = None

    def update(self, aspect, has_face):
        candidate = int(np.sign(aspect))
        # Preserve the track identity but require a fresh measurement series
        # after an ambiguous view, coast, or missing return surface.
        if abs(aspect) < ASPECT or not has_face:
            self.pending.clear()
            self.side = None
            return None
        self.pending.append(candidate)
        if len(self.pending) == END_RUN and all(s == candidate for s in self.pending):
            self.side = candidate
        return self.side if self.side == candidate else None


class FaceContinuity:
    def __init__(self):
        self.previous = None

    def update(self, t, position, side, velocity):
        if position is None:
            self.previous = None
            return None
        if self.previous is not None:
            prior_t, prior_position, prior_side, prior_velocity = self.previous
            dt = t - prior_t
            if side == prior_side and dt <= 0.31:
                travel = prior_velocity * dt
                if abs(position - prior_position - travel) > 0.18 + 0.3 * abs(travel):
                    return None
        self.previous = (t, position, side, velocity)
        return position


class StopFilter:
    def __init__(self):
        self.series = deque(maxlen=5)
        self.anchor = None

    def update(self, t, position):
        if position is None or (self.series and t - self.series[-1][0] > MAX_DT):
            self.series.clear()
            self.anchor = None
        if position is None:
            return None, None
        self.series.append((t, position))
        if self.anchor is not None and abs(position - self.anchor) > RELEASE_DISTANCE:
            self.anchor = None
        values = np.array(self.series)
        recent = values[-3:, 1]
        if self.anchor is not None:
            return self.anchor, 0.0
        position = float(np.median(recent))
        if len(values) != 5:
            return position, None
        speed = slope(values[:, 0], values[:, 1])
        if np.ptp(recent) <= POSITION_TOLERANCE and abs(speed) <= STILL_SPEED_LIMIT:
            self.anchor = position
            return self.anchor, 0.0
        return position, speed


def slope(times, positions):
    centered = times - np.mean(times)
    return float(centered @ positions / (centered @ centered))


def trace(recording, case, masks, samples):
    frames = list(recording.matching(case))
    along, across, extent = geometry(
        [v for _, t, _, v in frames if t < case.interval[0]]
    )
    selection = EndSelection()
    stop_filter = StopFilter()
    continuity = FaceContinuity()
    observed = []
    previous_closest = None
    box_series = deque(maxlen=5)
    face_series = deque(maxlen=5)
    previous_time = None
    out = []
    for ordinal, t, frame, track in frames:
        if t < case.interval[0]:
            continue
        row = {"rotation": ordinal, "frame": frame.frame_id, "t": t}
        out.append(row)
        if previous_time is not None and t - previous_time > MAX_DT:
            selection.update(0, False)
        previous_time = t
        if track is None or track.misses or not track.bbox_center_valid:
            selection.update(0, False)
            stop_filter.update(t, None)
            continuity.update(t, None, None, 0.0)
            box_series.clear()
            face_series.clear()
            previous_closest = None
            row["misses"] = track.misses if track is not None else None
            continue
        box = np.array([track.bbox_center_x, track.bbox_center_y])
        state = np.array([track.x, track.y])
        box_u, box_v = float(box @ along), float(box @ across)
        aspect = -box_u / np.linalg.norm(box)
        sign = 1 if aspect >= 0 else -1
        supplied = masks.get(frame.timestamp_ns, set()) if case.mask else None
        if supplied and samples.get(frame.timestamp_ns) != frame.frame_id:
            raise ValueError("mask sample does not match the native frame")
        end, count = point_end(
            frame.point_cloud, along, across, extent, (box_u, box_v), sign, supplied
        )
        selected = selection.update(aspect, end is not None)
        closest = box_u + sign * track.bbox_length * 0.5 * abs(
            np.array([np.cos(track.bbox_heading_rad), np.sin(track.bbox_heading_rad)])
            @ along
        )
        normalized_box = closest - sign * extent[0] / 2
        if box_series and t - box_series[-1][0] > MAX_DT:
            box_series.clear()
        box_series.append((t, box_u))
        fit_box = None
        if len(box_series) == 5:
            series = np.array(box_series)
            fit_box = slope(series[:, 0], series[:, 1])
        if selected is not None:
            observed.append(selected)
        position = end - selected * extent[0] / 2 if selected is not None else None
        gated = continuity.update(
            t, position, selected, np.array([track.vx, track.vy]) @ along
        )
        filtered, speed = stop_filter.update(t, gated)
        if position is None or (face_series and t - face_series[-1][0] > MAX_DT):
            face_series.clear()
        face_speed = None
        if position is not None:
            face_series.append((t, position))
            if len(face_series) == 5:
                series = np.array(face_series)
                face_speed = slope(series[:, 0], series[:, 1])
        row.update(
            track_id=track.track_id,
            speed=track.speed_mps,
            state_u=float(state @ along),
            state_range=float(np.linalg.norm(state)),
            box_u=box_u,
            box_speed=fit_box,
            closest=float(closest),
            closest_speed=(
                float((closest - previous_closest[1]) / (t - previous_closest[0]))
                if previous_closest is not None and t - previous_closest[0] <= MAX_DT
                else None
            ),
            normalized_box_speed=(
                float(
                    (normalized_box - previous_closest[2]) / (t - previous_closest[0])
                )
                if previous_closest is not None and t - previous_closest[0] <= MAX_DT
                else None
            ),
            face_support=count,
            candidate=end,
            aspect=float(aspect),
            end_selected=selected,
            box_side=sign,
            normalized_box_u=float(normalized_box),
            face_speed=face_speed,
            end_range=float(np.hypot(end, box_v)) if selected is not None else None,
            end_u=end if selected is not None else None,
            proxy_u=position,
            gated_u=gated,
            filtered_u=filtered,
            proxy_speed=speed,
            misses=track.misses,
        )
        previous_closest = (t, closest, normalized_box)
    return {
        "angle_degrees": float(np.degrees(np.arctan2(along[1], along[0]))),
        "extent": extent.tolist(),
        "switches": sum(a != b for a, b in zip(observed, observed[1:])),
        "rows": out,
    }


def summarise(case, result):
    rows = [r for r in result["rows"] if case.score[0] <= r["t"] <= case.score[1]]
    result["score_rows"] = len(rows)
    result["trace"] = [r for r in rows if r["frame"] in case.trace]
    for field in (
        "speed",
        "box_speed",
        "closest_speed",
        "normalized_box_speed",
        "face_speed",
        "proxy_speed",
        "state_u",
        "state_range",
        "box_u",
        "closest",
        "end_range",
        "proxy_u",
        "filtered_u",
    ):
        vals = np.array([r[field] for r in rows if r.get(field) is not None])
        summary = {"n": len(vals)}
        if len(vals) and "speed" in field:
            summary.update(
                rms_mph=float(np.sqrt(np.mean(vals**2)) * MPH),
                max_mph=float(np.max(np.abs(vals)) * MPH),
                median_mph=float(np.median(vals) * MPH),
                zeros=int(np.count_nonzero(vals == 0)),
            )
        elif len(vals):
            summary.update(span_m=float(np.ptp(vals)), rms_m=float(np.std(vals)))
        result[field] = summary


def plot(result, destination):
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(2, 2, figsize=(11, 7), layout="constrained")
    for col, name in enumerate(("3p", "1cy")):
        case = next(c for c in CASES if c.name == name)
        rows = result[name]["rows"]
        time = np.array([r["t"] for r in rows]) - case.score[0]
        ax = axes[0, col]
        for field, label in (
            ("speed", "Tracker speed"),
            ("face_speed", "Bumper fit before stop constraint"),
            ("proxy_speed", "Bumper with continuity and stop guards"),
        ):
            ax.plot(
                time,
                [
                    abs(r.get(field) or 0) * MPH if r.get(field) is not None else np.nan
                    for r in rows
                ],
                label=label,
                linewidth=1.7,
            )
        ax.axvspan(0, case.score[1] - case.score[0], color="#ccdfe9", alpha=0.5)
        ax.set(
            title=f"Reviewed stop {name}",
            xlabel="Seconds from scored window",
            ylabel="Speed (mph)",
        )
        ax.legend(fontsize=8)
    for col, name in enumerate(("southbound pass", "northbound pass")):
        case = next(c for c in CASES if c.name == name)
        rows = [
            r for r in result[name]["rows"] if case.score[0] <= r["t"] <= case.score[1]
        ]
        ax = axes[1, col]
        for field, label in (
            ("closest_speed", "Differentiate whichever bumper is nearer"),
            ("normalized_box_speed", "Remove the signed body offset"),
            ("speed", "Tracker speed"),
        ):
            ax.plot(
                [r["t"] for r in rows],
                [r[field] * MPH if r.get(field) is not None else np.nan for r in rows],
                label=label,
                linewidth=1.7,
            )
        for row in rows:
            if row.get("end_selected") is not None:
                ax.plot(row["t"], 0, "|", color="#444444", alpha=0.55)
        ax.axhline(0, linewidth=0.5, color="gray")
        ax.set(
            title=name.capitalize(),
            xlabel="Seconds from capture start",
            ylabel="Along-path speed (mph)",
        )
        ax.legend(fontsize=8, loc="lower right")
    fig.suptitle("Marina–Broderick · native LiDAR rotations", fontweight="bold")
    fig.savefig(destination, dpi=180)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("pack", type=Path)
    parser.add_argument("descriptor", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--plot", type=Path)
    args = parser.parse_args()
    recording = Recording(args.source, args.descriptor)
    masks, samples = packet_masks(args.pack)
    result = {}
    for case in CASES:
        record = trace(recording, case, masks.get(case.suffix, {}), samples)
        summarise(case, record)
        result[case.name] = record
    args.output.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    if args.plot:
        plot(result, args.plot)


if __name__ == "__main__":
    main()
