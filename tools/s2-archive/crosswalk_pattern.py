"""A crossing's display paint is one parallel array in a common footprint."""

import math
from statistics import median

PATTERN_TAG = "crosswalk_pattern_enu_v1"
PAINT_TAG = "crosswalk_paint_enu_v1"


def vector(value, size=3):
    if (
        not isinstance(value, (list, tuple))
        or len(value) != size
        or not all(type(v) in (int, float) and math.isfinite(v) for v in value)
    ):
        raise ValueError("Invalid crosswalk coordinates")
    return value


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def delta(a, b):
    return [x - y for x, y in zip(a, b)]


def offsets(origin, *vectors):
    return list(map(sum, zip(origin, *vectors)))


def normal(axis):
    length = math.hypot(*axis[:2])
    if length < 0.001:
        raise ValueError("Crosswalk stripe has no horizontal span")
    return [-axis[1] / length, axis[0] / length]


def pattern_strokes(pattern):
    """Expand a validated stripe grid, skipping explicitly reviewed blank positions."""
    if not isinstance(pattern, dict):
        raise ValueError("Crosswalk pattern must be an object")
    first, span, step = (vector(pattern.get(k)) for k in ("first", "span", "step"))
    count, width = pattern.get("count"), pattern.get("width_m")
    if type(count) is not int or not 1 <= count <= 150:
        raise ValueError("Crosswalk stripe count must be from 1 to 150")
    vector([width], 1)
    advance = abs(dot(step, normal(span)))
    if width <= 0 or (count > 1 and advance <= width):
        raise ValueError("Crosswalk stripes need positive width and a clear gap")
    omitted = pattern.get("omitted_indices", [])
    if (
        not isinstance(omitted, list)
        or any(type(index) is not int or not 0 < index < count - 1 for index in omitted)
        or omitted != sorted(set(omitted))
    ):
        raise ValueError(
            "Crosswalk omitted indices must be unique, ordered and interior"
        )
    # A measured interruption leaves the grid and the two outside ends fixed.
    gaps = pattern.get("stripe_gaps", [])
    if not isinstance(gaps, list) or len(gaps) + count - len(omitted) > 150:
        raise ValueError("Invalid crosswalk stripe gaps or too many paint segments")
    cuts = {}
    previous = -1
    length = math.hypot(*span[:2])
    for gap in gaps:
        index, lo, hi = vector(gap)
        if (
            type(index) is not int
            or not 0 <= index < count
            or index in omitted
            or index < previous
            or not 0 < lo < hi < 1
        ):
            raise ValueError("Invalid crosswalk stripe gap")
        ends = cuts.setdefault(index, [0])
        if min(lo - ends[-1], hi - lo, 1 - hi) * length < 0.002:
            raise ValueError(
                "Crosswalk paint and gaps must be distinct at millimetre precision"
            )
        ends.extend([lo, hi])
        previous = index
    strokes = []
    for index in range(count):
        if index in omitted:
            continue
        start = vector(offsets(first, [index * v for v in step]))
        fractions = cuts.get(index, [0]) + [1]
        points = [vector(offsets(start, [f * v for v in span])) for f in fractions]
        for a, b in zip(points[::2], points[1::2]):
            strokes.append([*a, *b, width])
    return strokes


def historical_outline(pattern):
    replay = pattern.get("historical_replay", {})
    if "outline_enu" not in replay:
        return None
    outline = replay["outline_enu"]
    if not isinstance(outline, list) or len(outline) != 4:
        raise ValueError("Historical crossing needs its four original display corners")
    return [vector(point) for point in outline]


def stripe_corners(stroke):
    start, end, width = stroke[:3], stroke[3:6], stroke[-1]
    half = [value * width / 2 for value in normal(delta(end, start))]
    for x, y, _ in (start, end):
        yield [x + half[0], y + half[1]]
        yield [x - half[0], y - half[1]]


def _edges(outline):
    if len(outline) < 3:
        raise ValueError("Crosswalk needs a footprint")
    area = 0
    edges = []
    for a, b in zip(outline, outline[1:] + outline[:1]):
        vector(a)
        edge = delta(b, a)
        inward = normal(edge)
        area += a[0] * b[1] - a[1] * b[0]
        edges.append((a, inward))
    if abs(area) < 0.01:
        raise ValueError("Crosswalk footprint is degenerate")
    if area < 0:
        edges = [(a, [-x, -y]) for a, (x, y) in edges]
    if any(dot(delta(p, a), n) < -0.001 for p in outline for a, n in edges):
        raise ValueError("Crosswalk display fit needs a convex footprint")
    return edges


def check_footprint(strokes, outline, tolerance_m=0.001):
    edges = _edges(outline)
    if any(
        dot(delta(p, a), n) < -tolerance_m
        for stroke in strokes
        for p in stripe_corners(stroke)
        for a, n in edges
    ):
        raise ValueError("Crosswalk stripe extends outside the common footprint")


def _span(edges, along, across, centres, half_width, shear, margin_m):
    """Find the common span along a stripe for both extremes of its width."""
    low, high = -math.inf, math.inf
    for a, n in edges:
        along_component, cross_component = dot(along, n), dot(across, n)
        advance = cross_component + shear * along_component
        bound = (
            dot(a, n)
            - min(v * advance for v in centres)
            + abs(cross_component) * half_width
            + margin_m
        )
        if along_component > 1e-9:
            low = max(low, bound / along_component)
        elif along_component < -1e-9:
            high = min(high, bound / along_component)
        # At a parallel edge the two site coordinates cancel. An exact
        # inset can leave a positive residual a few ulps from zero.
        elif bound > 1e-9:
            return math.inf, -math.inf
    return low, high


def _ground_plane(outline, along, across):
    # Fit one plane to the reviewed footprint. Display bars never define road height.
    u = [dot(p, along) for p in outline]
    v = [dot(p, across) for p in outline]
    z = [p[2] for p in outline]
    um, vm, zm = (sum(col) / len(col) for col in (u, v, z))
    u, v, z = (delta(col, [m] * len(col)) for col, m in ((u, um), (v, vm), (z, zm)))
    uu, vv, uv = dot(u, u), dot(v, v), dot(u, v)
    uz, vz = dot(u, z), dot(v, z)
    det = uu * vv - uv * uv
    du, dv = (vv * uz - uv * vz) / det, (uu * vz - uv * uz) / det

    def point(major, minor):
        xy = offsets([major * v for v in along], [minor * v for v in across])
        return [*xy, zm + du * (major - um) + dv * (minor - vm)]

    return point


def fit_pattern(evidence, outline):
    """Fit a common rectangle to the observed stripe direction, centres and widths."""
    edges = _edges(outline)
    for stroke in evidence:
        vector(stroke, 7)
        if stroke[-1] <= 0:
            raise ValueError("Crosswalk evidence needs a positive width")
    if not evidence:
        raise ValueError("Crosswalk has no stripe evidence")
    axes = [delta(stroke[3:6], stroke[:3])[:2] for stroke in evidence]
    reference = max(axes, key=lambda axis: math.hypot(*axis))
    mean = [0, 0]
    for axis in axes:
        weight = 1 if dot(axis, reference) >= 0 else -1
        mean = offsets(mean, [weight * v for v in axis])
    sides = [delta(b, a) for a, b in zip(outline, outline[1:] + outline[:1])]
    # Use the two footprint ends closest to the observed stripe direction.
    ends = sorted(sides, key=lambda side: abs(dot(side, mean)) / math.hypot(*side[:2]))[
        -2:
    ]
    axis = [0, 0]
    for end in ends:
        sign = 1 if dot(end, mean) >= 0 else -1
        axis = offsets(axis, [sign * v for v in end[:2]])
    across = normal(axis)
    along = [across[1], -across[0]]
    measured_centres = [
        dot(line[:3], across) / 2 + dot(line[3:6], across) / 2 for line in evidence
    ]
    width = median(line[-1] for line in evidence)
    # Fragment centres can disagree within the width of one stripe. Measure
    # from each group's first centre so a chain of fragments cannot join bars.
    merge_m = width / 2
    groups = []
    for index in sorted(range(len(evidence)), key=measured_centres.__getitem__):
        if (
            not groups
            or measured_centres[index] - measured_centres[groups[-1][0]] > merge_m
        ):
            groups.append([])
        groups[-1].append(index)
    centres = [median(measured_centres[index] for index in group) for group in groups]
    margin_m = 0.02
    bounds = sorted(dot(p, across) for p in outline)
    bounds = bounds[1:-1] if len(bounds) == 4 else bounds
    lo = max(centres[0], bounds[0] + width / 2 + margin_m)
    hi = min(centres[-1], bounds[-1] - width / 2 - margin_m)

    # The box may be skewed. Its long sides give the constant advance along
    # each stripe from one centre to the next.
    slopes = [
        dot(side, along) / dot(side, across)
        for side in sides
        if abs(dot(side, across)) > (max(bounds) - min(bounds)) / 2
    ]
    shear = median(slopes) if slopes else 0
    fragment_ends = [
        sorted(
            dot(endpoint, along) - shear * centre for endpoint in (line[:3], line[3:6])
        )
        for line, centre in zip(evidence, measured_centres)
    ]
    major = [
        (
            min(fragment_ends[index][0] for index in group),
            max(fragment_ends[index][1] for index in group),
        )
        for group in groups
    ]
    start = median(pair[0] for pair in major)
    end = median(pair[1] for pair in major)
    low, high = _span(edges, along, across, (lo, hi), width / 2, shear, margin_m)
    start, end = max(start, low), min(end, high)
    if lo > hi or end - start < 0.6 * median(b - a for a, b in major):
        raise ValueError("The observed stripes do not fit a common crossing footprint")
    count = len(centres)
    pitch = (hi - lo) / (count - 1) if count > 1 else 0
    point = _ground_plane(outline, along, across)
    first = point(start + shear * lo, lo)
    result = {
        "first": first,
        "span": delta(point(end + shear * lo, lo), first),
        "step": delta(point(start + shear * (lo + pitch), lo + pitch), first),
        "width_m": width,
        "count": count,
    }
    check_footprint(pattern_strokes(result), outline)
    return result


def fit_rounded_axis(values, resolution=0.001):
    """Recover one evenly spaced axis from coordinates rounded by an earlier export."""
    differences = [
        ((b - a - resolution) / (j - i), (b - a + resolution) / (j - i))
        for i, a in enumerate(values)
        for j, b in enumerate(values)
        if j > i
    ]
    low, high = max(a for a, _ in differences), min(b for _, b in differences)
    if low >= high:
        raise ValueError("Published stripes do not have constant pitch")
    pitch = (low + high) / 2
    origin = [v - i * pitch for i, v in enumerate(values)]
    first = (max(origin) + min(origin)) / 2
    if any(abs(first + i * pitch - v) >= resolution / 2 for i, v in enumerate(values)):
        raise ValueError("Pattern cannot reproduce published stripe coordinates")
    return first, pitch


def fit_published_pattern(paint, to_site):
    """Recover the original array from millimetre-rounded sensor XY."""
    first, step = zip(*(fit_rounded_axis([line[i] for line in paint]) for i in (0, 1)))
    x, y = first
    dx, dy = step
    span = delta(paint[0][2:4], paint[0][:2])
    width = paint[0][4]
    expected = [
        [
            *[round(v + index * d, 3) for v, d in zip(first, step)],
            *[round(v + index * d + s, 3) for v, d, s in zip(first, step, span)],
            width,
        ]
        for index in range(len(paint))
    ]
    if expected != paint:
        raise ValueError("Pattern does not reproduce the published stripe array")
    start = to_site(x, y)
    return {
        "first": start,
        "span": delta(to_site(x + span[0], y + span[1]), start),
        "step": delta(to_site(x + dx, y + dy), start),
        "width_m": width,
        "count": len(paint),
    }
