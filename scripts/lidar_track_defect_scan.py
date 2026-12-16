#!/usr/bin/env python3
"""Screen native VRLOGs for tracker defects and rank frames for point review."""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from contextlib import ExitStack
from dataclasses import dataclass
import gzip
from hashlib import sha256
import json
from math import cos, hypot, isfinite, sin, sqrt
from pathlib import Path
from statistics import median
from struct import Struct
from time import perf_counter

INDEX_ROW = Struct("<QqII")
LENGTH = Struct("<I")
PACKET_KEY = Struct("<Q")
MAX_GAP_NS = 500_000_000
JITTER_M = 0.25
ANCHOR_STEP_M = 0.5
EXTENT_STEP_M = 0.5
EXTENT_STEP_FRACTION = 0.45
SPEED_STEP_MPS = 1.0
MIN_MASK_RETURNS = 5
BOX_PAD_M = 0.10
SCHEMA = 1


def frame_class(descriptor):
    from google.protobuf import descriptor_pb2, descriptor_pool, message_factory

    schema = descriptor_pb2.FileDescriptorSet.FromString(descriptor.read_bytes())
    pool = descriptor_pool.DescriptorPool()
    for file in schema.file:
        pool.Add(file)
    return message_factory.GetMessageClass(
        pool.FindMessageTypeByName("velocity.visualiser.v1.FrameBundle")
    )


class Recording:
    def __init__(self, directory, frame_type):
        self.directory = directory
        self.frame_type = frame_type
        header = (directory / "header.json").read_bytes()
        self.header = json.loads(header)
        index = (directory / "index.bin").read_bytes()
        self.fingerprint = sha256(header + index).hexdigest()
        if (
            self.header["version"] != "0.5"
            or len(index) != INDEX_ROW.size * self.header["total_frames"]
        ):
            raise ValueError(f"{directory}: expected a complete FrameBundle 0.5 index")
        self.index = list(INDEX_ROW.iter_unpack(index))
        self.shared_detection_shadow = None
        execution = directory / "execution_config.json"
        if execution.is_file():
            tracker = json.loads(execution.read_bytes()).get("params", {}).get("l5", {})
            active = tracker.get(tracker.get("engine"))
            if isinstance(active, dict):
                self.shared_detection_shadow = (
                    active.get("shared_detection_shadow") is not None
                )

    def frames(self, bounds):
        chunk = None
        with ExitStack() as stack:
            for frame_id, timestamp, file_id, offset in self.index:
                if bounds and not bounds[0] <= frame_id <= bounds[1]:
                    continue
                if file_id != chunk:
                    stack.close()
                    stream = stack.enter_context(
                        (self.directory / "frames" / f"chunk_{file_id:04d}.pb").open(
                            "rb"
                        )
                    )
                    chunk = file_id
                stream.seek(offset)
                (size,) = LENGTH.unpack(stream.read(LENGTH.size))
                if not 0 < size <= 64 << 20:
                    raise ValueError(
                        f"{self.directory}: invalid record size on {frame_id}"
                    )
                data = stream.read(size)
                if len(data) != size:
                    raise ValueError(
                        f"{self.directory}: truncated record on {frame_id}"
                    )
                frame = self.frame_type.FromString(data)
                if (frame.frame_id, frame.timestamp_ns) != (frame_id, timestamp):
                    raise ValueError(
                        f"{self.directory}: seek index mismatch on {frame_id}"
                    )
                if frame.frame_type != 2:  # FRAME_TYPE_BACKGROUND
                    yield frame

    def filter_frames(self, bounds):
        """Stream the sidecar in capture order without retaining its track rows."""
        path = self.directory / "filter_record.ndjson.gz"
        if not path.is_file():
            return
        selected = [
            t
            for frame_id, t, _, _ in self.index
            if bounds is None or bounds[0] <= frame_id <= bounds[1]
        ]
        if not selected:
            return
        with gzip.open(path, "rt", encoding="utf-8") as stream:
            header = json.loads(stream.readline())
            if (
                header.get("version") != 1
                or header.get("sensor_id") != self.header["sensor_id"]
            ):
                raise ValueError(f"{path}: incompatible filter header")
            prior = 0
            end = max(selected)
            for line in stream:
                row = json.loads(line)
                timestamp = row["t"]
                if timestamp <= prior:
                    raise ValueError(
                        f"{path}: filter timestamps are not strictly increasing"
                    )
                if timestamp > end:
                    break
                yield row
                prior = timestamp


@dataclass(frozen=True)
class Sample:
    frame: int
    time: int
    state: tuple
    box: tuple
    size: tuple
    velocity: tuple
    observed: bool | None
    measurement: tuple | None

    @property
    def anchor(self):
        return self.box[0] - self.state[0], self.box[1] - self.state[1]


def adjacent(a, b):
    return b.frame == a.frame + 1 and 0 < b.time - a.time <= MAX_GAP_NS


def difference(a, b):
    return hypot(*(v - u for u, v in zip(a, b)))


def residual(a, b, c, fraction):
    return tuple(y - (x + (z - x) * fraction) for x, y, z in zip(a, b, c))


def components(vector, a, c):
    x, y = c[0] - a[0], c[1] - a[1]
    distance = hypot(x, y)
    if distance < 0.1:
        return None
    u, v = vector
    return (u * x + v * y) / distance, (v * x - u * y) / distance


def numbers(values):
    if not values:
        return None
    magnitudes = sorted(map(abs, values))
    return {
        "count": len(values),
        "rms": sqrt(sum(value * value for value in values) / len(values)),
        "p95_abs": magnitudes[(len(values) - 1) * 95 // 100],
        "max_abs": magnitudes[-1],
    }


class Metrics:
    """Keep each screen's eligible population and its flagged subset."""

    def __init__(self):
        self.values = defaultdict(list)
        self.events = defaultdict(list)

    def measure(self, kind, value, sample, limit=None, track_id=None):
        self.values[kind].append(value)
        if limit is not None and abs(value) > limit:
            self.events[kind].append((value, sample.frame, track_id))

    def summary(self):
        return {
            kind: {
                **numbers(values),
                "flagged": len(self.events[kind]),
                "flagged_ids": len(
                    {record[2] for record in self.events[kind] if record[2]}
                ),
                "worst": sorted(
                    self.events[kind], key=lambda row: (-abs(row[0]), row[1], row[2])
                )[:5],
            }
            for kind, values in sorted(self.values.items())
        }


def track_metrics(metric, history, sample, track_id):
    if not history or not adjacent(history[-1], sample):
        history.clear()
    if sample.observed is not None:
        metric.measure("coast", float(not sample.observed), sample, 0.5, track_id)
    if sample.observed and history:
        a = history[-1]
        if a.observed:
            metric.measure(
                "anchor_step_m",
                difference(a.anchor, sample.anchor),
                sample,
                ANCHOR_STEP_M,
                track_id,
            )
            metric.measure(
                "speed_step_mps",
                hypot(*sample.velocity) - hypot(*a.velocity),
                sample,
                SPEED_STEP_MPS,
                track_id,
            )
            if min(*a.size, *sample.size) > 0:
                metric.measure(
                    "extent_growth",
                    max(
                        0.0,
                        *(
                            (after - before)
                            / max(EXTENT_STEP_M, EXTENT_STEP_FRACTION * before)
                            for before, after in zip(a.size, sample.size)
                        ),
                    ),
                    sample,
                    1.0,
                    track_id,
                )
        elif a.observed is False:
            predicted = tuple(
                point + velocity * ((sample.time - a.time) / 1e9)
                for point, velocity in zip(a.state, a.velocity)
            )
            metric.measure(
                "reacquisition_step_m",
                difference(predicted, sample.state),
                sample,
                ANCHOR_STEP_M,
                track_id,
            )
    if len(history) == 2 and all(row.observed is True for row in (*history, sample)):
        a, b = history
        fraction = (b.time - a.time) / (sample.time - a.time)
        for kind in ("state", "box", "measurement"):
            columns = [getattr(row, kind) for row in (a, b, sample)]
            if any(point is None for point in columns):
                continue
            v = residual(*columns, fraction)
            metric.measure(f"{kind}_jitter_m", hypot(*v), b, JITTER_M, track_id)
            direction = components(v, a.state, sample.state)
            if direction is not None:
                for axis, value in zip(("along", "cross"), direction):
                    metric.measure(f"{kind}_{axis}_jitter_m", value, b)
    history.append(sample)
    del history[:-2]


def box(track):
    return (
        (track.bbox_center_x, track.bbox_center_y)
        if track.bbox_center_valid
        else (track.x, track.y)
    )


def finite_point(point):
    return all(isfinite(value) for value in point)


def measurement_for(step):
    observation = step.get("o")
    if step.get("ob") is True and observation and not step.get("ur"):
        value = observation["x"], observation["y"]
        if finite_point(value):
            return value
    return None


def native_signature(frame):
    """Compare recorded output multisets without equating recording-local IDs."""
    return sorted(
        (
            track.x,
            track.y,
            track.z,
            track.vx,
            track.vy,
            track.speed_mps,
            *box(track),
            track.bbox_length,
            track.bbox_width,
            track.bbox_height,
            track.bbox_heading_rad,
            track.state,
            track.misses,
            track.object_class,
        )
        for track in frame.tracks.tracks
        if track.state != 3  # TRACK_STATE_DELETED
    )


def input_mismatch(a, b):
    if (
        a.sensor_id != b.sensor_id
        or not a.HasField("coordinate_frame")
        or not b.HasField("coordinate_frame")
        or a.coordinate_frame != b.coordinate_frame
    ):
        return "coordinate_mismatch"
    if not a.point_cloud.packet_keys or not b.point_cloud.packet_keys:
        return "packet_keys_missing"
    if a.point_cloud.packet_keys != b.point_cloud.packet_keys:
        return "packet_keys_differ"
    return None


class Labels:
    """Join saved masks to emitted foreground by packet key and firing ordinal."""

    def __init__(self, directory, bounds, samples):
        meta = json.loads((directory / "labels.json").read_bytes())
        self.head = meta["head"]
        self.captures = {entry["name"]: entry["sha256"] for entry in meta["applies_to"]}
        self.layout = meta["layout"]
        self.classes = {
            row["object_id"]: row["class"]
            for row in json.loads((directory / "objects.json").read_bytes())["objects"]
        }
        keys = [
            key
            for (key,) in PACKET_KEY.iter_unpack(
                (directory / "packets.bin").read_bytes()
            )
        ]
        windows = {
            row["window_id"]: row
            for row in json.loads((directory / "windows.json").read_bytes())
        }
        self.masks = defaultdict(list)
        self.frames = {
            row["timestamp_ns"]: row["source_frame_id"]
            for row in json.loads(samples.read_bytes())
            if not bounds or bounds[0] <= row["source_frame_id"] <= bounds[1]
        }
        returns_per_packet = self.layout["blocks"] * self.layout["channels"]
        for path in sorted((directory / "masks").glob("*.ndjson")):
            with path.open(encoding="utf-8") as stream:
                for line in stream:
                    row = json.loads(line)
                    if (
                        row["status"] not in {"reviewed", "proposed"}
                        or not row["members"]
                    ):
                        continue
                    window = windows[row["window_id"]]
                    timestamp = window["capture_start_ns"]
                    if timestamp not in self.frames:
                        continue
                    refs = set()
                    for begin, count in row["members"]:
                        start = window["start"] + begin
                        if start < window["start"] or start + count > window["end"]:
                            raise ValueError(
                                f"{path}: mask references outside its window"
                            )
                        for offset in range(start, start + count):
                            packet, firing = divmod(offset, returns_per_packet)
                            refs.add((keys[packet], firing))
                    self.masks[timestamp].append(
                        (row["object_id"], row["status"], refs)
                    )

    def matched_groups(self, frame):
        cloud = frame.point_cloud
        blocks, channels = self.layout["blocks"], self.layout["channels"]
        if (cloud.return_model, cloud.return_blocks, cloud.return_channels) != (
            self.layout["model"],
            blocks,
            channels,
        ):
            return {}
        if not (
            len(cloud.return_refs)
            == len(cloud.x)
            == len(cloud.y)
            == len(cloud.z)
            == len(cloud.classification)
        ):
            return {}
        points = {}
        for ref, x, y, z, category in zip(
            cloud.return_refs, cloud.x, cloud.y, cloud.z, cloud.classification
        ):
            if category == 1 and finite_point((x, y, z)):
                packet, firing = divmod(ref, blocks * channels)
                if packet >= len(cloud.packet_keys):
                    raise ValueError(
                        f"invalid return reference on rotation {frame.frame_id}"
                    )
                key = cloud.packet_keys[packet], firing
                points[key] = (x, y, z) if key not in points else None
        # Several domains may nominate the same firing. A conflicting owner
        # remains unknown. Prefer reviewed evidence when the owner agrees.
        claims = {}
        for owner, status, refs in self.masks.get(frame.timestamp_ns, []):
            for ref in refs & points.keys():
                prior = claims.get(ref)
                if prior is None:
                    claims[ref] = owner, status
                elif prior[0] != owner:
                    claims[ref] = "", ""
                elif status == "reviewed":
                    claims[ref] = owner, status
        groups = defaultdict(lambda: defaultdict(list))
        for ref, (owner, status) in claims.items():
            if owner and points[ref] is not None:
                groups[owner][status].append(points[ref])
        return groups


def inside(point, track):
    x, y = box(track)
    x, y, z = point[0] - x, point[1] - y, point[2] - track.z
    yaw = track.bbox_heading_rad or track.heading_rad
    c, s = cos(yaw), sin(yaw)
    return (
        abs(c * x + s * y) <= track.bbox_length / 2 + BOX_PAD_M
        and abs(-s * x + c * y) <= track.bbox_width / 2 + BOX_PAD_M
        and -BOX_PAD_M <= z <= track.bbox_height + BOX_PAD_M
    )


def label_scan(output, groups, observed, labels, focus, frame):
    owners_by_box = defaultdict(set)
    previous = output["previous"]
    current = {}
    for owner, statuses in groups.items():
        for status, points in statuses.items():
            key = owner, status
            result = output["objects"][key]
            result["matched_returns"] += len(points)
            if len(points) < MIN_MASK_RETURNS:
                continue
            result["eligible_masks"] += 1
            hits = Counter()
            for track_id, track in observed.items():
                if min(track.bbox_length, track.bbox_width, track.bbox_height) <= 0:
                    continue
                count = sum(inside(point, track) for point in points)
                if count >= MIN_MASK_RETURNS:
                    hits[track_id] = count
                    if labels.classes.get(owner) != "noise":
                        owners_by_box[(status, track_id)].add(owner)
            result["no_box"] += not hits
            result["multiple_boxes"] += len(hits) > 1
            result["one_box"] += len(hits) == 1
            if len(hits) == 1:
                track_id, _ = hits.most_common(1)[0]
                output["candidates"][(owner, status, track_id)] += 1
                current[key] = (frame.frame_id, frame.timestamp_ns, track_id)
                if key in previous:
                    prior_frame, prior_time, prior_track = previous[key]
                    if (
                        frame.frame_id == prior_frame + 1
                        and 0 < frame.timestamp_ns - prior_time <= MAX_GAP_NS
                    ):
                        result["sole_box_pairs"] += 1
                        result["sole_box_changes"] += track_id != prior_track
            if focus and owner == focus["object"]:
                output["focus_rows"].append(
                    {
                        "frame": frame.frame_id,
                        "status": status,
                        "points": len(points),
                        "centroid": [median(values) for values in zip(*points)],
                        "boxes": dict(hits),
                    }
                )
    output["previous"] = current
    for (status, _), owners in owners_by_box.items():
        output["box_coverage"][status]["boxes_with_label_support"] += 1
        output["box_coverage"][status]["boxes_covering_multiple_labels"] += (
            len(owners) > 1
        )


class Scan:
    def __init__(self, recording, bounds, labels=None, focus=None):
        self.recording = recording
        self.filter_rows = recording.filter_frames(bounds)
        self.next_filter = next(self.filter_rows, None)
        self.last_timestamp = 0
        self.labels = labels
        self.focus = focus
        self.coverage = Counter()
        self.metrics = Metrics()
        self.focus_metrics = Metrics()
        self.histories = {}
        self.tracks_seen = set()
        self.label_stats = {
            "objects": defaultdict(Counter),
            "candidates": Counter(),
            "focus_rows": [],
            "previous": {},
            "box_coverage": defaultdict(Counter),
        }
        self.focus_rows = []

    def consume(self, frame):
        self.coverage["rotations"] += 1
        if frame.timestamp_ns <= self.last_timestamp:
            raise ValueError(
                f"out-of-order capture timestamp at rotation {frame.frame_id}"
            )
        self.last_timestamp = frame.timestamp_ns
        while (
            self.next_filter is not None and self.next_filter["t"] < frame.timestamp_ns
        ):
            self.next_filter = next(self.filter_rows, None)
        row = None
        if self.next_filter is not None and self.next_filter["t"] == frame.timestamp_ns:
            row = self.next_filter
            self.next_filter = next(self.filter_rows, None)
        steps = {}
        if row is not None:
            self.coverage["filter_rotations"] += 1
            steps = {step["id"]: step for step in row.get("s", [])}
            flags = row.get("shared_detections", [])
            self.coverage["shared_reports"] += len(flags)
            self.coverage["shared_flagged_rotations"] += bool(flags)
            self.coverage["shared_clusters"] += len(
                {flag["cluster_id"] for flag in flags}
            )
        observed = {}
        unknown_support = False
        active = set()
        for track in frame.tracks.tracks:
            if track.state == 3 or not track.track_id:
                continue
            track_id = track.track_id
            if track_id in active:
                raise ValueError(f"duplicate track {track_id} on {frame.frame_id}")
            active.add(track_id)
            self.tracks_seen.add(track_id)
            state, centre = (track.x, track.y), box(track)
            velocity = (track.vx, track.vy)
            size = track.bbox_length, track.bbox_width
            if not all(
                finite_point(values) for values in (state, centre, velocity, size)
            ) or not all(
                isfinite(value)
                for value in (
                    track.bbox_height,
                    track.z,
                    track.bbox_heading_rad,
                    track.heading_rad,
                )
            ):
                self.coverage["nonfinite_track_rows"] += 1
                self.histories.pop(track_id, None)
                unknown_support = True
                continue
            step = steps.get(track_id)
            accepted = (
                None
                if step is None
                else step.get("ob", False) and not step.get("ur", False)
            )
            measurement = measurement_for(step) if step else None
            sample = Sample(
                frame.frame_id,
                frame.timestamp_ns,
                state,
                centre,
                size,
                velocity,
                accepted,
                measurement,
            )
            self.coverage["track_rows"] += 1
            self.coverage["track_rows_with_support"] += accepted is not None
            unknown_support |= accepted is None
            if accepted:
                observed[track_id] = track
            history = self.histories.setdefault(track_id, [])
            if self.focus and track_id == self.focus["track"]:
                track_metrics(self.focus_metrics, history.copy(), sample, track_id)
                self.focus_rows.append(
                    {
                        "frame": sample.frame,
                        "time_ns": sample.time,
                        "observed": sample.observed,
                        "state": sample.state,
                        "box": sample.box,
                        "measurement": sample.measurement,
                        "size": sample.size,
                        "speed_mps": hypot(*sample.velocity),
                        "cluster_id": (
                            step["o"]["c"] if measurement is not None else None
                        ),
                    }
                )
            track_metrics(self.metrics, history, sample, track_id)
        self.histories = {
            key: self.histories[key] for key in self.histories if key in active
        }
        if self.labels and self.labels.frames.get(frame.timestamp_ns) == frame.frame_id:
            if self.labels.masks.get(frame.timestamp_ns):
                self.coverage["annotation_rotations"] += 1
                groups = self.labels.matched_groups(frame)
                self.coverage["foreground_mask_rotations"] += bool(groups)
                if row is not None and not unknown_support:
                    self.coverage["scored_mask_rotations"] += bool(groups)
                    label_scan(
                        self.label_stats,
                        groups,
                        observed,
                        self.labels,
                        self.focus,
                        frame,
                    )

    def focus_mask_offsets(self):
        tracks = {row["frame"]: row for row in self.focus_rows}
        distances = defaultdict(lambda: defaultdict(list))
        for mask in self.label_stats["focus_rows"]:
            row = tracks.get(mask["frame"])
            if row is None or not row["observed"] or row["measurement"] is None:
                continue
            for name in ("state", "measurement", "box"):
                distance = difference(mask["centroid"][:2], row[name])
                distances[mask["status"]][name].append(distance)
        return {
            status: {
                name: {**numbers(values), "median": median(values)}
                for name, values in signals.items()
            }
            for status, signals in distances.items()
        }

    def summary(self):
        return {
            "recording": self.recording.directory.name,
            "source_sha256": self.recording.fingerprint,
            "producer": self.recording.header.get("build_git_sha"),
            "params_hash": self.recording.header.get("params_hash"),
            "shared_detection_shadow": self.recording.shared_detection_shadow,
            "capture": self.recording.header.get("pcap_path"),
            "tracks": len(self.tracks_seen),
            "coverage": dict(self.coverage),
            "screens": self.metrics.summary(),
            "focus": self.focus,
            "focus_screens": self.focus_metrics.summary(),
            "focus_mask_xy_offsets_m": self.focus_mask_offsets(),
            "annotation_box_coverage": dict(self.label_stats["box_coverage"]),
            "annotation": [
                {
                    "object": key[0],
                    "status": key[1],
                    "class": self.labels.classes.get(key[0]),
                    **counts,
                    "box_candidates": sorted(
                        (
                            (track, n)
                            for (owner, status, track), n in self.label_stats[
                                "candidates"
                            ].items()
                            if (owner, status) == key
                        ),
                        key=lambda row: (-row[1], row[0]),
                    ),
                }
                for key, counts in sorted(self.label_stats["objects"].items())
            ],
        }


def scan_pair(a, b, bounds):
    """Merge exact rotation keys and retain per-arm metrics and alignment coverage."""
    files = [a.recording.frames(bounds), b.recording.frames(bounds)]
    pending = [next(file, None) for file in files]
    alignment = Counter()
    while any(frame is not None for frame in pending):
        keys = [
            (frame.frame_id, frame.timestamp_ns) if frame is not None else None
            for frame in pending
        ]
        if keys[0] is not None and keys[0] == keys[1]:
            alignment["same_rotation"] += 1
            mismatch = input_mismatch(*pending)
            if mismatch is None:
                alignment["exact_inputs"] += 1
                alignment["changed_output"] += native_signature(
                    pending[0]
                ) != native_signature(pending[1])
            else:
                alignment["unverified_inputs"] += 1
                alignment[mismatch] += 1
            consume = (0, 1)
        else:
            first = min(
                (key, index) for index, key in enumerate(keys) if key is not None
            )[1]
            alignment[("a_only", "b_only")[first]] += 1
            consume = (first,)
        for index in consume:
            (a, b)[index].consume(pending[index])
            frame = next(files[index], None)
            if frame is not None and frame.frame_id <= keys[index][0]:
                raise ValueError(
                    f"duplicate or out-of-order native rotation: {frame.frame_id}"
                )
            pending[index] = frame
    return dict(alignment)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("--descriptor", type=Path, required=True)
    parser.add_argument("--rotations", type=int, nargs=2, metavar=("FIRST", "LAST"))
    parser.add_argument("--labels", type=Path, help="Label set directory")
    parser.add_argument(
        "--samples", type=Path, help="Matching annotation pack samples.json"
    )
    parser.add_argument(
        "--capture-sha", help="Verified capture SHA-256 for the label binding"
    )
    parser.add_argument("--focus", nargs=3, metavar=("OBJECT", "A_TRACK", "B_TRACK"))
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--focus-output", type=Path)
    args = parser.parse_args()
    if args.rotations and (
        args.rotations[0] < 0 or args.rotations[1] < args.rotations[0]
    ):
        parser.error("invalid inclusive native rotation range")
    if any((args.labels, args.samples, args.capture_sha)) and not all(
        (args.labels, args.samples, args.capture_sha)
    ):
        parser.error("--labels, --samples and --capture-sha must be supplied together")
    start = perf_counter()
    frame_type = frame_class(args.descriptor)
    recordings = [
        Recording(directory, frame_type)
        for directory in (args.baseline, args.candidate)
    ]
    labels = Labels(args.labels, args.rotations, args.samples) if args.labels else None
    if labels:
        digest = "sha256:" + args.capture_sha.removeprefix("sha256:")
        for recording in recordings:
            if labels.captures.get(recording.header["pcap_path"]) != digest:
                parser.error(
                    "the requested capture is outside the label set's verified binding"
                )
    a, b = [
        Scan(
            recording,
            args.rotations,
            labels,
            (
                {"object": args.focus[0], "track": args.focus[index + 1]}
                if args.focus
                else None
            ),
        )
        for index, recording in enumerate(recordings)
    ]
    summary = {
        "schema": SCHEMA,
        "rotations": args.rotations,
        "label_head": labels.head if labels else None,
        "label_capture_sha256": digest if labels else None,
        "thresholds": {
            "max_gap_ns": MAX_GAP_NS,
            "jitter_m": JITTER_M,
            "anchor_step_m": ANCHOR_STEP_M,
            "extent_step_m": EXTENT_STEP_M,
            "extent_step_fraction": EXTENT_STEP_FRACTION,
            "speed_step_mps": SPEED_STEP_MPS,
            "minimum_mask_returns": MIN_MASK_RETURNS,
            "box_padding_m": BOX_PAD_M,
        },
        "alignment": scan_pair(a, b, args.rotations),
        "a": a.summary(),
        "b": b.summary(),
        "elapsed_seconds": round(perf_counter() - start, 3),
    }
    with args.output.open("x", encoding="utf-8") as destination:
        json.dump(summary, destination, indent=2, allow_nan=False)
        destination.write("\n")
    if args.focus_output:
        with args.focus_output.open("x", encoding="utf-8") as destination:
            json.dump(
                [
                    {"tracks": scan.focus_rows, "masks": scan.label_stats["focus_rows"]}
                    for scan in (a, b)
                ],
                destination,
                allow_nan=False,
            )
            destination.write("\n")


if __name__ == "__main__":
    main()
