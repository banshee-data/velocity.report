"""Native-cadence private approach review. See docs/lidar/operations/approach-review-pilot.md."""

from collections import Counter, defaultdict
import hashlib
import json
import math
from statistics import median

MPH = 2.2369362920544


def overlap(a, b, margin=0):
    """Separating axis test for two ordered convex footprints or conflict cells."""
    uncertain = False
    for poly in (a, b):
        for p, q in zip(poly, poly[1:] + poly[:1]):
            dx, dy = q[0] - p[0], q[1] - p[1]
            u = [dx * y - dy * x for x, y in a]
            v = [dx * y - dy * x for x, y in b]
            clearance = min(max(u) - min(v), max(v) - min(u)) / math.hypot(dx, dy)
            if clearance < -margin:
                return False
            uncertain |= clearance < margin
    return None if uncertain else True


def polygon(points):
    pts = [tuple(p[:2]) for p in points]
    if pts and pts[0] == pts[-1]:
        pts.pop()
    if (
        len(set(pts)) != len(pts)
        or len(pts) < 3
        or not all(len(p) == 2 and all(map(math.isfinite, p)) for p in pts)
    ):
        raise ValueError("Expected finite, distinct polygon vertices")
    # Every edge supports the convex polygon; also rejects self-intersections.
    sides = set()
    for a, b in zip(pts, pts[1:] + pts[:1]):
        for x, y in pts:
            s = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
            if s:
                sides.add(s > 0)
    if len(sides) != 1:
        raise ValueError("Expected an ordered convex footprint or reviewed convex cell")
    return pts


def midpoint(foot):
    return tuple((a + b) / 2 for a, b in zip(foot[0], foot[1]))


def valid_track(frames, role, period):
    if not frames:
        return "no_frames"
    ids = set()
    for i, f in enumerate(frames):
        t = f["t"]
        if not math.isfinite(t):
            raise ValueError("Nonfinite timestamp")
        if i:
            dt = t - frames[i - 1]["t"]
            if dt <= 0:
                raise ValueError("Non-increasing timestamps")
            if f["rotation"] != frames[i - 1]["rotation"] + 1 or dt > period * 1.5:
                return "cadence_gap"
        track = f.get(role) or {"status": "unobserved"}
        if track["status"] != "observed":
            status = track["status"]
            if status not in {
                "unobserved",
                "pedestrian_unobserved",
                "quantized_position",
                "occluded",
                "coasting",
                "ambiguous_id",
                "identity_split",
                "inferred",
                "smoothed",
            }:
                raise ValueError("Unsupported observation status")
            return status
        if not track["id"]:
            return "ambiguous_id"
        ids.add(track["id"])
    return "identity_split" if len(ids) != 1 else None


def rest_window(points, policy):
    spread = max(math.dist(a, b) for a in points for b in points)
    error = policy["position_error_m"]
    if spread > 2 * error or spread + 2 * error > policy["rest_envelope_m"]:
        return False
    # A consistent sub-resolution progression cannot establish rest.
    net = [b - a for a, b in zip(points[0], points[-1])]
    if any(net):
        steps = [
            sum((q - p) * u for p, q, u in zip(a, b, net))
            for a, b in zip(points, points[1:])
        ]
        if all(step >= 0 for step in steps) and any(step > 0 for step in steps):
            return False
    return True


def append_creep_speed(run, policy, speeds):
    """Resolve a run of small steps only when sustained, directed displacement is measurable."""
    start, end = run[0][1], run[-1][1]
    displacement = math.dist(start, end)
    duration = run[-1][0] - run[0][0]
    if displacement <= 2 * policy["position_error_m"] or duration < policy["dwell_s"]:
        return False
    direction = [y - x for x, y in zip(start, end)]
    if any(
        sum((y - x) * u for x, y, u in zip(a, b, direction)) <= 0
        for (_, a), (_, b) in zip(run, run[1:])
    ):
        return False
    speeds.append(displacement / duration * MPH)
    return True


def stop_pass(zone, frames, policy, contains):
    problem = valid_track(frames, "vehicle", policy["period_s"])
    if problem:
        return "unknown", None, problem, None
    a, b = zone["stop_line"]["geometry"]["coordinates"]
    ux, uy = zone["travel_direction"]
    dx, dy = b[0] - a[0], b[1] - a[1]
    det = dx * uy - dy * ux
    ring = zone["geometry"]["coordinates"][0]
    upstream_edge = min((dx * (v[1] - a[1]) - dy * (v[0] - a[0])) / det for v in ring)
    history = []
    speeds = []
    complete_start = False
    crossed = False
    rest = False
    rest_anchor = None
    departure = None
    slow_run = []
    unresolved = False
    previous = None
    for f in frames:
        p = midpoint(polygon(f["vehicle"]["footprint"]))
        t = f["t"]
        along = (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / det
        if (
            rest_anchor is not None
            and departure is None
            and math.dist(p, rest_anchor) > 2 * policy["position_error_m"]
        ):
            departure = (previous[0], t)
        if along > 0:
            crossed = True
            if not history:
                break
        elif not contains(ring, *p):
            if previous and history:
                return "unknown", None, "left_approach", None
            complete_start |= along < upstream_edge
            previous = (t, p)
            continue
        if previous:
            # The first in-zone observation brackets approach entry with the
            # preceding outside observation. Include this motion just as for
            # line crossing; only in-zone samples may establish dwell.
            dist = math.dist(p, previous[1])
            if dist <= 2 * policy["position_error_m"]:
                if not slow_run:
                    slow_run.append(previous)
                slow_run.append((t, p))
            else:
                if slow_run:
                    unresolved |= not append_creep_speed(slow_run, policy, speeds)
                    slow_run.clear()
                speeds.append(dist / (t - previous[0]) * MPH)
        # The first downstream observation brackets line crossing with the
        # last in-zone observation. Account for its motion (including an
        # unresolved small displacement), but never use it to establish rest.
        if crossed:
            break
        history.append((t, p))
        # Use the shortest full dwell window ending at this rotation, retaining
        # at least three observations even when the chosen dwell is short.
        while len(history) > 3 and t - history[1][0] >= policy["dwell_s"]:
            history.pop(0)
        if t - history[0][0] >= policy["dwell_s"]:
            if len(history) >= 3 and rest_window(
                [point for _, point in history], policy
            ):
                rest = True
                if rest_anchor is None:
                    rest_anchor = p
        previous = (t, p)
    if rest:
        return "stop", None, None, departure
    if slow_run:
        unresolved |= not append_creep_speed(slow_run, policy, speeds)
    if not complete_start or not crossed or not speeds:
        return "unknown", None, "partial_approach", None
    if unresolved:
        return "unknown", None, "unresolved_motion", None
    return "roll", min(speeds), None, None


def footprint_hull(a, b):
    """Conservative envelope of two observed convex footprints, for exclusion only."""
    points = sorted(set(a + b))

    def half(vertices):
        result = []
        for p in vertices:
            while len(result) >= 2:
                u, v = result[-2:]
                cross = (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0])
                if cross > 0:
                    break
                result.pop()
            result.append(p)
        return result

    return half(points)[:-1] + half(reversed(points))[:-1]


def entry_speed(frames, ring, error):
    """First observed footprint contact; speed over the bracketing native interval."""
    prev = None
    for f in frames:
        foot = polygon(f["vehicle"]["footprint"])
        p = midpoint(foot)
        inside = overlap(foot, ring, error)
        if inside is None:
            return None, "entry_boundary_uncertain"
        if inside:
            if prev is None:
                return None, "entry_left_censored"
            return math.dist(p, prev[1]) / (f["t"] - prev[0]) * MPH, None
        # Both endpoints are certainly outside. If their envelope intersects
        # the crossing, traversal may have happened between native rotations.
        # Do not infer that traversal, or credit a later contact as first entry.
        if (
            prev is not None
            and overlap(footprint_hull(prev[2], foot), ring, error) is not False
        ):
            return None, "entry_unobserved_traversal"
        prev = f["t"], p, foot
    return None, "no_observed_traversal"


def occupancy_flags(frames, role, cell, error):
    return [overlap(polygon(f[role]["footprint"]), cell, error) for f in frames]


def occupancy_bracket(frames, flags):
    indexes = [i for i, flag in enumerate(flags) if flag]
    if not indexes:
        return None
    i, j = indexes[0], indexes[-1]
    before = [k for k in range(i) if flags[k] is False]
    after = [k for k in range(j + 1, len(flags)) if flags[k] is False]
    if not before or not after or not all(flags[i : j + 1]):
        return None
    return (
        frames[before[-1]]["t"],
        frames[i]["t"],
        frames[j]["t"],
        frames[after[0]]["t"],
    )


def encounter(frames, cell, period, error):
    for role in ("vehicle", "pedestrian"):
        reason = valid_track(frames, role, period)
        if reason:
            return reason
    # A simultaneous observation establishes overlap even if occupancy began
    # before the packet or ends after it. Brackets are required only for PET.
    v_flags = occupancy_flags(frames, "vehicle", cell, error)
    p_flags = occupancy_flags(frames, "pedestrian", cell, error)
    if any(v is True and p is True for v, p in zip(v_flags, p_flags)):
        return "overlap"
    v = occupancy_bracket(frames, v_flags)
    p = occupancy_bracket(frames, p_flags)
    if v is None or p is None:
        return "unbracketed_occupancy"
    first, second = sorted((v, p), key=lambda a: a[1])
    if second[1] <= first[2]:
        return "overlap"
    lo, hi = second[0] - first[3], second[1] - first[2]
    if lo < 0:
        return "order_uncertain"
    if hi < 2:
        return "short"
    if lo >= 2:
        return "long"
    return "threshold_uncertain"


def speeds(values):
    if not values:
        return dict(n=0, median_mph=None, p85_mph=None)
    vals = sorted(values)
    return dict(
        n=len(vals),
        median_mph=median(vals),
        p85_mph=vals[math.ceil(0.85 * len(vals)) - 1],
    )


def review(zone, packet):
    from directed_stop_zone import contains

    pins = packet["provenance"]
    required = (
        "capture",
        "replay",
        "tracker",
        "movement_review",
        "calibration",
        "geometry_review",
    )
    if (
        any(not pins.get(k) for k in required)
        or packet["zone_revision"] != zone["revision"]
    ):
        raise ValueError("Missing or mismatched review provenance")
    if packet["evidence"] != "synthetic":
        raise ValueError("This pilot accepts synthetic review packets only")
    if packet["stride"] != 1:
        raise ValueError("Review requires native cadence")
    policy = packet["policy"]
    for k in ("period_s", "dwell_s", "position_error_m", "rest_envelope_m"):
        if not math.isfinite(policy[k]) or policy[k] <= 0:
            raise ValueError("Invalid " + k)
    saved_crossing = zone["crosswalk"]
    bindings = [
        cross
        for cross in packet["crossings"].values()
        if cross["feature_id"] == saved_crossing["id"]
    ]
    if len(bindings) != 1:
        raise ValueError("Expected exactly one crossing bound to the saved zone source")
    binding = bindings[0]
    if binding["revision"] != saved_crossing["properties"]["row_id"] or polygon(
        binding["polygon"]
    ) != polygon(saved_crossing["geometry"]["coordinates"][0]):
        raise ValueError("Crosswalk disagrees with saved zone source")
    groups = defaultdict(list)
    ids = set()
    for passage in packet["passes"]:
        key = passage["id"]
        if not key or key in ids:
            raise ValueError("Duplicate or missing pass ID")
        ids.add(key)
        movement = passage["movement"]
        if movement not in ("left", "right", "straight"):
            raise ValueError("Unreviewed movement")
        route = packet["movements"][movement]
        if not route["revision"]:
            raise ValueError("Unversioned movement")
        presence = passage["pedestrian_presence"]
        if presence not in ("present", "clear", "unknown"):
            raise ValueError("Unknown presence label")
        frames = passage["frames"]
        state, minimum, reason, departure = stop_pass(zone, frames, policy, contains)
        issue = valid_track(frames, "vehicle", policy["period_s"])
        if passage.get("direction_verified") is not True:
            state, minimum, reason = "unknown", None, "unverified_direction"
            issue = "unverified_direction"
        crossings = {}
        encounters = {}
        for crossing in route["crossings"]:
            geom = packet["crossings"][crossing]
            if not geom["revision"]:
                raise ValueError("Unversioned crossing")
            crossings[crossing] = (
                (None, issue)
                if issue
                else entry_speed(
                    frames, polygon(geom["polygon"]), policy["position_error_m"]
                )
            )
        # Pairs are enumerated by review of co-presence and intersecting intended
        # paths during the decision episode, before looking at occupancy times.
        departures = {}
        for pair in passage["pairs"]:
            if pair["id"] in encounters or presence != "present":
                raise ValueError("Invalid encounter roster")
            cell = route["shared_cells"][pair["cell"]]
            if not cell["revision"]:
                raise ValueError("Unversioned shared path")
            paired = [
                dict(
                    f,
                    pedestrian=f["pedestrians"].get(
                        pair["id"], {"status": "pedestrian_unobserved"}
                    ),
                )
                for f in frames
            ]
            cell_ring = polygon(cell["polygon"])
            error = policy["position_error_m"]
            encounters[pair["id"]] = issue or encounter(
                paired, cell_ring, policy["period_s"], error
            )
            if state == "stop":
                timing = "unknown"
                if departure and not valid_track(
                    paired, "pedestrian", policy["period_s"]
                ):
                    flags = occupancy_flags(paired, "pedestrian", cell_ring, error)
                    during = [
                        flag
                        for f, flag in zip(paired, flags)
                        if departure[0] <= f["t"] <= departure[1]
                    ]
                    if len(during) >= 2 and all(flag is True for flag in during):
                        timing = "pedestrian_still_in_path"
                    else:
                        period = occupancy_bracket(paired, flags)
                        if (
                            period
                            and departure[0] >= period[3]
                            and len(during) >= 2
                            and all(flag is False for flag in during)
                        ):
                            timing = "after_clearance"
                departures[pair["id"]] = timing
        groups[movement, presence].append(
            (state, minimum, reason, crossings, encounters, departures)
        )
    rows = []
    for (movement, presence), passes in sorted(groups.items()):
        counts = Counter(p[0] for p in passes)
        known = counts["stop"] + counts["roll"]
        pairs = Counter(v for p in passes for v in p[4].values())
        observable = sum(
            pairs[k] for k in ("short", "long", "overlap", "threshold_uncertain")
        )
        rows.append(
            dict(
                approach=zone["zone_feature"]["id"],
                movement=movement,
                pedestrians=presence,
                passes=len(passes),
                classified=known,
                stop_count=counts["stop"],
                roll_count=counts["roll"],
                confirmed_stop_share=counts["stop"] / known if known else None,
                unknown_reasons=dict(Counter(p[2] for p in passes if p[2])),
                roll_minimum=speeds([p[1] for p in passes if p[0] == "roll"]),
                crossing_entries={
                    c: {
                        **speeds(
                            [p[3][c][0] for p in passes if p[3][c][0] is not None]
                        ),
                        "unknown_reasons": dict(
                            Counter(p[3][c][1] for p in passes if p[3][c][1])
                        ),
                    }
                    for c in passes[0][3]
                },
                departure_after_stop=dict(
                    Counter(v for p in passes for v in p[5].values())
                ),
                eligible_encounters=sum(pairs.values()),
                observable_encounters=observable,
                encounter_counts=dict(pairs),
                short_per_100=100 * pairs["short"] / observable if observable else None,
                possible_short_per_100=(
                    100 * (pairs["short"] + pairs["threshold_uncertain"]) / observable
                    if observable
                    else None
                ),
                overlap_per_100=(
                    100 * pairs["overlap"] / observable if observable else None
                ),
            )
        )
    return dict(
        schema_version=1,
        evidence=packet["evidence"],
        zone_revision=zone["revision"],
        site=zone["l16_token"],
        zone_id=zone["zone_feature"]["id"],
        zone_row=zone["zone_feature"]["properties"]["row_id"],
        provenance=pins,
        packet_sha256=hashlib.sha256(
            json.dumps(packet, sort_keys=True, allow_nan=False).encode()
        ).hexdigest(),
        rows=rows,
    )
