// A vector-only rendering of Ashbury's saved lanes. Coordinates stay in the
// registered scene frame, so the marks orbit and tilt with the street.
import { horizonBasis } from "./scene-horizon.js";

const LANE_AXIS_COLOURS = [
  0xf6db55, // N/S, yellow
  0xf47cbb, // NE/SW, pink
  0xa06f56, // E/W, brown
  0xece1bd, // SE/NW, ivory
];
const CHEVRON_GREY = 0xaeb7c2;
const LANE_WIDTH = 0.23;
const MAX_LANE_SEAM_METRES = 0.75;

export function laneAxisColour(bearing) {
  const axis = ((Math.round(bearing / 45) % 4) + 4) % 4;
  return LANE_AXIS_COLOURS[axis];
}

export function ashburyLaneStyleEnabled(collection) {
  return (
    collection?.site === "ashbury-downey" &&
    Number.isFinite(collection.placement?.heading_deg)
  );
}

export function isSavedTravelLane(feature) {
  const p = feature?.properties;
  return (
    p?.layer === "street_use" &&
    p.kind === "travel_lane" &&
    feature.geometry?.type === "LineString" &&
    Array.isArray(feature.geometry.coordinates) &&
    feature.geometry.coordinates.length > 1
  );
}

function length(a, b) {
  return Math.hypot(b[0] - a[0], b[2] - a[2]);
}

// Draw a stroke in the local level plane. Unlike WebGL line widths, this
// keeps a real width as the camera moves; it adds no textures or raster layer.
function stroke(out, a, b, width) {
  const d = length(a, b);
  if (d <= 1e-6) return;
  const x = ((b[2] - a[2]) / d) * (width / 2);
  const z = ((a[0] - b[0]) / d) * (width / 2);
  const left = (p) => [p[0] + x, p[1], p[2] + z];
  const right = (p) => [p[0] - x, p[1], p[2] - z];
  out.push(left(a), right(a), left(b), left(b), right(a), right(b));
}

function direction(a, b) {
  const d = length(a, b);
  return d > 1e-6 ? [(b[0] - a[0]) / d, (b[2] - a[2]) / d] : [0, 0];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1];
}

function bevel(out, a, joint, b) {
  const incoming = direction(a, joint);
  const outgoing = direction(joint, b);
  const turn = incoming[0] * outgoing[1] - incoming[1] * outgoing[0];
  if (Math.abs(turn) <= 1e-6) return;
  const offset = Math.sign(turn) * (LANE_WIDTH / 2);
  const edge = ([dx, dz]) => [
    joint[0] + dz * offset,
    joint[1],
    joint[2] - dx * offset,
  ];
  out.push(joint, edge(incoming), edge(outgoing));
}

// Join only adjacent ends of the same saved lane. The short, facing-end
// tolerance closes export seams while keeping distinct approaches separate.
function joinLaneEnds(out, ends) {
  const joined = new Set();
  for (const [i, a] of ends.entries()) {
    if (joined.has(i)) continue;
    const outward = direction(a.inside, a.point);
    const j = ends.findIndex((b, index) => {
      if (index <= i || joined.has(index)) return false;
      const gap = Math.hypot(...b.point.map((v, axis) => v - a.point[axis]));
      if (gap > MAX_LANE_SEAM_METRES) return false;
      const inward = direction(b.point, b.inside);
      if (dot(outward, inward) < 0.5) return false;
      if (gap < 1e-6) return true;
      const across = direction(a.point, b.point);
      return dot(outward, across) > 0.5 && dot(across, inward) > 0.5;
    });
    if (j < 0) continue;
    const b = ends[j];
    if (length(a.point, b.point) <= 1e-6) {
      bevel(out, a.inside, a.point, b.inside);
    } else {
      stroke(out, a.point, b.point, LANE_WIDTH);
      bevel(out, a.inside, a.point, b.point);
      bevel(out, a.point, b.point, b.inside);
    }
    joined.add(j);
  }
}

function chevrons(out, points) {
  let total = 0;
  const segments = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const span = length(a, b);
    if (span <= 1e-6) continue;
    segments.push({ a, b, start: total, span });
    total += span;
  }
  let index = 0;
  // Both the tail midpoint and tip lie on the saved centreline, even when an
  // arrow spans a bend or a join between densely sampled road segments.
  const pointAt = (distance) => {
    while (distance > segments[index].start + segments[index].span) index++;
    const { a, b, start, span } = segments[index];
    return a.map((v, axis) => v + ((distance - start) / span) * (b[axis] - v));
  };
  for (let distance = 4; distance < total - 0.9; distance += 7) {
    const tail = pointAt(distance - 0.58);
    const tip = pointAt(distance + 0.38);
    const [dx, dz] = direction(tail, tip);
    tip[1] += 0.035;
    const end = (side) => [
      tail[0] + side * dz,
      tail[1] + 0.035,
      tail[2] - side * dx,
    ];
    stroke(out, end(-0.45), tip, 0.18);
    stroke(out, tip, end(0.45), 0.18);
  }
}

export function ashburyLaneStrokes(collection) {
  if (!ashburyLaneStyleEnabled(collection)) return [];
  const { up_sensor: up, heading_deg: heading } = collection.placement;
  const basis = horizonBasis(up);
  const seen = new Set();
  const marks = new Map();
  const laneEnds = new Map();
  const arrows = [];
  for (const feature of collection.features ?? []) {
    if (!isSavedTravelLane(feature)) continue;
    const {
      bound,
      street,
      lane_type: type,
      bearing_deg: bearing,
    } = feature.properties;
    const coordinates = feature.geometry.coordinates;
    // Remove only exact render duplicates, not other lane records or variants.
    const key = JSON.stringify([coordinates, street, bound, bearing]);
    if (seen.has(key)) continue;
    seen.add(key);

    const points = coordinates.map(([x, y, z = 0]) => {
      const p = basis.toLevel([x, z, -y]);
      p[1] += 0.1;
      return p;
    });
    const [a, b] = [points[0], points.at(-1)];
    const azimuth =
      (typeof bearing === "number" || typeof bearing === "string") &&
      String(bearing).trim() !== ""
        ? Number(bearing)
        : NaN;
    const hasBearing =
      Number.isFinite(azimuth) && azimuth >= 0 && azimuth <= 360;
    const chordBearing =
      heading + (Math.atan2(b[0] - a[0], a[2] - b[2]) * 180) / Math.PI;
    const colour = laneAxisColour(hasBearing ? azimuth : chordBearing);
    if (!marks.has(colour)) marks.set(colour, []);
    const vertices = marks.get(colour);
    for (let i = 1; i < points.length; i++) {
      stroke(vertices, points[i - 1], points[i], LANE_WIDTH);
      if (i + 1 < points.length)
        bevel(vertices, points[i - 1], points[i], points[i + 1]);
    }
    if (street && bound) {
      const laneKey = JSON.stringify([street, bound, type]);
      if (!laneEnds.has(laneKey)) laneEnds.set(laneKey, { vertices, ends: [] });
      laneEnds
        .get(laneKey)
        .ends.push(
          { point: points[0], inside: points[1] },
          { point: points.at(-1), inside: points.at(-2) },
        );
    }

    if (!hasBearing) continue;
    // Exported coordinates may run opposite to travel. Heading is the
    // clockwise bearing of sensor +Y; the level frame retains that heading.
    const angle = ((azimuth - heading) * Math.PI) / 180;
    const alignment =
      (b[0] - a[0]) * Math.sin(angle) - (b[2] - a[2]) * Math.cos(angle);
    if (Math.abs(alignment) < length(a, b) * 0.5 || length(a, b) <= 1e-6)
      continue;
    chevrons(arrows, alignment < 0 ? points.toReversed() : points);
  }
  for (const { vertices, ends } of laneEnds.values())
    joinLaneEnds(vertices, ends);
  return [
    ...Array.from(marks, ([colour, vertices]) => ({
      kind: "lines",
      colour,
      vertices,
    })),
    { kind: "chevrons", colour: CHEVRON_GREY, vertices: arrows },
  ]
    .filter(({ vertices }) => vertices.length)
    .map(({ kind, colour, vertices }) => ({
      kind,
      colour,
      positions: Float32Array.from(vertices.flatMap(basis.fromLevel)),
    }));
}
