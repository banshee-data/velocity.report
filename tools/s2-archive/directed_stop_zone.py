"""Export a directed zone from reviewed site-frame Gerardus features.

The stop line must span only the selected lane. Its end points define the
width of the downstream edge. The pinned lane segment at the line defines travel.
"""

import argparse
import hashlib
import json
import math
from pathlib import Path


def export_zone(collection, zone_id, placement):
    if collection.get("frame") != "site" or not collection.get("l16_token"):
        raise ValueError("Expected Gerardus site-frame metres")

    def feature(key, kind, tag, value=None):
        hits = [f for f in collection["features"] if f["id"] == key]
        if len(hits) != 1:
            raise ValueError(f"Expected exactly one feature for {key}")
        f = hits[0]
        props = f["properties"]
        if (
            not props.get("row_id")
            or not props.get(tag)
            or (value is not None and props[tag] != value)
            or f["geometry"]["type"] != kind
        ):
            raise ValueError(f"Unexpected geometry, tags or missing revision for {key}")
        points = f["geometry"]["coordinates"]
        if kind == "Polygon":
            if len(points) != 1 or len(points[0]) < 4 or points[0][0] != points[0][-1]:
                raise ValueError("Expected a closed crossing outline")
            points = points[0]
        if len(points) < 2 or any(
            len(p) < 2 or not all(math.isfinite(v) for v in p) for p in points
        ):
            raise ValueError(f"Invalid coordinates for {key}")
        return f, points

    saved, _ = feature(zone_id, "Polygon", "analysis", "directed_stop_zone_v1")
    tags = saved["properties"]
    stop_line, crosswalk, lane = (tags[k] for k in ("stop_line", "crosswalk", "lane"))
    length_m = float(tags["length_m"])
    if (
        placement.get("state") != "placed"
        or placement["frames"]["site"]["l16"] != collection["l16_token"]
    ):
        raise ValueError("Expected the accepted placement for this site")
    if (
        not placement["record"].get("record_id")
        or not math.isfinite(length_m)
        or length_m <= 0
    ):
        raise ValueError("A placement revision and positive seed depth are required")
    line, ends = feature(stop_line, "LineString", "marking", "stop_line")
    crossing, _ = feature(crosswalk, "Polygon", "surface", "crossing")
    travel, path = feature(lane, "LineString", "lane_type")
    if len(ends) != 2:
        raise ValueError("Select a straight lane-width stop line")
    segment = int(tags["lane_segment"])
    if not 0 <= segment < len(path) - 1:
        raise ValueError("Invalid directed lane segment")
    u = [path[segment + 1][i] - path[segment][i] for i in range(2)]
    norm = math.hypot(*u)
    if not norm:
        raise ValueError("Lane direction unavailable")
    u = [v / norm for v in u]
    a, b = [p[:2] for p in ends]
    if abs((b[0] - a[0]) * u[1] - (b[1] - a[1]) * u[0]) < 1e-6:
        raise ValueError("Stop line has no transverse width")
    for role, record in (
        ("stop_line", line),
        ("crosswalk", crossing),
        ("lane", travel),
    ):
        if tags[role + "_row"] != record["properties"]["row_id"]:
            raise ValueError(f"Stale {role} revision")
    zone = dict(
        schema_version=1,
        frame="site",
        l16_token=collection["l16_token"],
        placement=placement,
        length_m=length_m,
        travel_direction=u,
        stop_line=line,
        crosswalk=crossing,
        lane=travel,
        zone_feature=saved,
        geometry=saved["geometry"],
    )
    zone["revision"] = hashlib.sha256(
        json.dumps(
            zone, sort_keys=True, separators=(",", ":"), allow_nan=False
        ).encode()
    ).hexdigest()
    return zone


def contains(ring, x, y):
    inside = False
    for start, end in zip(ring, ring[1:]):
        dx, dy = end[0] - start[0], end[1] - start[1]
        px, py = x - start[0], y - start[1]
        if (
            abs(dx * py - dy * px) < 1e-9
            and min(start[0], end[0]) <= x <= max(start[0], end[0])
            and min(start[1], end[1]) <= y <= max(start[1], end[1])
        ):
            return True
        if (start[1] > y) != (end[1] > y) and x < start[0] + py * dx / dy:
            inside = not inside
    return inside


def observed_pass(zone, samples, max_gap_s):
    """Score one directed pass of timestamped observed front-bumper samples.

    Missing observations break dwell. The caller supplies the observation-gap
    limit appropriate to its sensor. Speed is an unsigned observed mph value.
    """
    if not math.isfinite(max_gap_s) or max_gap_s <= 0:
        raise ValueError("Supply a positive observation-gap limit")
    a, b = zone["stop_line"]["geometry"]["coordinates"]
    dx, dy = b[0] - a[0], b[1] - a[1]
    ux, uy = zone["travel_direction"]
    det = dx * uy - dy * ux
    crossing = zone["crosswalk"]["geometry"]["coordinates"][0]

    def station(x, y):
        return (dx * (y - a[1]) - dy * (x - a[0])) / det

    far_edge = max(station(p[0], p[1]) for p in crossing)
    minimum = entry = previous_zero = previous_t = None
    minimum_time = entry_time = dwell_interval = zero_start = None
    longest = 0.0
    frozen = False
    reached_crosswalk = False
    previous_inside = None
    for sample in samples:
        t = sample["time_s"]
        if not math.isfinite(t) or previous_t is not None and t <= previous_t:
            raise ValueError("Observation timestamps must increase")
        if previous_t is not None and t - previous_t > max_gap_s:
            previous_zero = previous_inside = None
        previous_t = t
        if not isinstance(sample["observed"], bool) or not isinstance(
            sample["same_direction"], bool
        ):
            raise ValueError("Observation support and direction flags must be boolean")
        if not sample["observed"] or not sample["same_direction"]:
            previous_zero = previous_inside = None
            continue
        x, y = sample["front_xy"]
        speed = sample["speed_mph"]
        if not all(math.isfinite(v) for v in (x, y, speed)) or speed < 0:
            raise ValueError("Invalid bumper observation")
        along = station(x, y)
        if (
            not frozen
            and along <= 0
            and contains(zone["geometry"]["coordinates"][0], x, y)
        ):
            if minimum is None or speed < minimum:
                minimum, minimum_time = speed, t
            if speed == 0:
                if previous_zero is None:
                    zero_start = t
                if t - zero_start > longest:
                    longest, dwell_interval = t - zero_start, [zero_start, t]
                previous_zero = t
            else:
                previous_zero = None
        else:
            previous_zero = None
        if along > 0:
            frozen = True
        inside = contains(crossing, x, y)
        if along >= 0 and inside and not reached_crosswalk:
            reached_crosswalk = True
            if previous_inside is False:
                entry, entry_time = speed, t
        elif along >= far_edge and not inside:
            # A directed pass already beyond the crossing may have crossed it
            # without any inside observation. Never substitute a later re-entry.
            reached_crosswalk = True
        previous_inside = inside
    return dict(
        minimum_mph=minimum,
        minimum_time_s=minimum_time,
        observed_zero_interval_s=dwell_interval,
        first_observed_crosswalk_entry_time_s=entry_time,
        observed_zero_dwell_s=longest,
        first_observed_crosswalk_entry_mph=entry,
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("collection", type=Path)
    cli.add_argument("zone_id")
    cli.add_argument("placement", type=Path)
    inputs = cli.add_mutually_exclusive_group()
    inputs.add_argument(
        "--review", type=Path, help="Native-cadence approach review packet"
    )
    inputs.add_argument(
        "--observations",
        type=Path,
        help="One directed pass of timestamped site-frame front-bumper observations (JSON array)",
    )
    cli.add_argument(
        "--max-gap-s",
        type=float,
        help="Largest observed interval counted towards dwell",
    )
    args = cli.parse_args()
    if (args.observations is None) != (args.max_gap_s is None):
        cli.error("--observations and --max-gap-s must be supplied together")
    zone = export_zone(
        json.loads(args.collection.read_text()),
        args.zone_id,
        json.loads(args.placement.read_text()),
    )
    if args.review:
        from approach_review import review

        print(
            json.dumps(
                review(zone, json.loads(args.review.read_text())),
                indent=2,
                allow_nan=False,
            )
        )
    elif args.observations:
        evidence = observed_pass(
            zone, json.loads(args.observations.read_text()), args.max_gap_s
        )
        print(json.dumps({"zone_revision": zone["revision"], **evidence}, indent=2))
    else:
        print(json.dumps(zone, indent=2))
