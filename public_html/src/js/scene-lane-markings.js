// A vector-only rendering of Ashbury's saved lanes. Coordinates stay in the
// registered scene frame, so the marks orbit and tilt with the street.
import { horizonBasis } from "./scene-horizon.js";

const ASHBURY_COLOURS = new Map([
  ["NE", 0x5ee2cf],
  ["SW", 0xffb879],
  ["S", 0xb8a8ff],
]);
const CHEVRON_GREY = 0xaeb7c2;

export function ashburyLaneStyleEnabled(collection) {
  return (
    collection?.site === "ashbury-downey" &&
    Number.isFinite(collection.placement?.heading_deg)
  );
}

export function isAshburyLane(feature) {
  const p = feature.properties;
  return (
    p?.layer === "street_use" &&
    p.kind === "travel_lane" &&
    feature.geometry?.type === "LineString" &&
    feature.geometry.coordinates.length > 1
  );
}

function length(a, b) {
  return Math.hypot(b[0] - a[0], b[2] - a[2]);
}

// Extrude a stroke in the local level plane. Unlike WebGL line widths, this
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

function chevrons(out, points) {
  let distance = 0;
  let next = 4;
  const lengths = points.slice(1).map((b, i) => length(points[i], b));
  const total = lengths.reduce((sum, d) => sum + d, 0);
  for (const [i, d] of lengths.entries()) {
    if (d <= 1e-6) continue;
    const a = points[i];
    const b = points[i + 1];
    const x = (b[0] - a[0]) / d;
    const y = (b[1] - a[1]) / d;
    const z = (b[2] - a[2]) / d;
    while (next <= distance + d && next < total - 0.9) {
      const t = next - distance;
      const point = (forward, side) => [
        a[0] + (t + forward) * x + side * z,
        a[1] + (t + forward) * y + 0.035,
        a[2] + (t + forward) * z - side * x,
      ];
      const tip = point(0.38, 0);
      stroke(out, point(-0.58, -0.45), tip, 0.18);
      stroke(out, tip, point(-0.58, 0.45), 0.18);
      next += 7;
    }
    distance += d;
  }
}

export function ashburyLaneStrokes(collection) {
  if (!ashburyLaneStyleEnabled(collection)) return [];
  const { up_sensor: up, heading_deg: heading } = collection.placement;
  const basis = horizonBasis(up);
  const seen = new Set();
  const marks = new Map();
  const arrows = [];
  for (const feature of collection.features ?? []) {
    if (!isAshburyLane(feature)) continue;
    const { bound, street, bearing_deg: bearing } = feature.properties;
    const coordinates = feature.geometry.coordinates;
    // Remove only exact render duplicates, not other lane records or variants.
    const key = JSON.stringify([coordinates, street, bound, bearing]);
    if (seen.has(key)) continue;
    seen.add(key);

    const colour = ASHBURY_COLOURS.get(bound) ?? 0x4ce4ea;
    if (!marks.has(colour)) marks.set(colour, []);
    const points = coordinates.map(([x, y, z = 0]) => {
      const p = basis.toLevel([x, z, -y]);
      p[1] += 0.1;
      return p;
    });
    for (let i = 1; i < points.length; i++) {
      stroke(marks.get(colour), points[i - 1], points[i], 0.23);
    }

    if (
      (typeof bearing !== "number" && typeof bearing !== "string") ||
      String(bearing).trim() === ""
    )
      continue;
    const azimuth = Number(bearing);
    if (!Number.isFinite(azimuth) || azimuth < 0 || azimuth > 360) continue;
    // Exported coordinates may run opposite to travel. Heading is the
    // clockwise bearing of sensor +Y; the level frame retains that heading.
    const [a, b] = [points[0], points.at(-1)];
    const angle = ((azimuth - heading) * Math.PI) / 180;
    const alignment =
      (b[0] - a[0]) * Math.sin(angle) - (b[2] - a[2]) * Math.cos(angle);
    if (Math.abs(alignment) < length(a, b) * 0.5 || length(a, b) <= 1e-6)
      continue;
    chevrons(arrows, alignment < 0 ? points.toReversed() : points);
  }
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
