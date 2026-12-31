import { horizonBasis } from "../js/scene-horizon.js";
import {
  savedLanePaths,
  savedLaneStyleEnabled,
} from "../js/scene-lane-markings.js";
import { marinaDisplayLanes } from "../js/marina-travel-lanes.js";

// Keep a stretch of every approach visible, even where the recorder
// was well back from the junction. Keep north up and a common scale
// unless the nearest points alone span more than the thumbnail.
function planFrame(lanes) {
  const near = [[0, 0]];
  for (const { path } of lanes) {
    near.push(
      path.reduce((a, b) => (Math.hypot(...a) < Math.hypot(...b) ? a : b)),
    );
  }
  const x = near.map(([east]) => east);
  const y = near.map(([, south]) => south);
  const width = Math.max(
    120,
    Math.max(...x) - Math.min(...x) + 24,
    ((Math.max(...y) - Math.min(...y) + 24) * 5) / 3,
  );
  const shift = (values, half) =>
    Math.max(
      Math.max(...values) + 12 - half,
      Math.min(0, Math.min(...values) - 12 + half),
    );
  return { x: shift(x, width / 2), y: shift(y, width * 0.3), width };
}

// Metres east and south of the sensor. Sensor +Y has bearing heading_deg.
export function lanePlan(collection) {
  if (!savedLaneStyleEnabled(collection)) return null;
  const { heading_deg, up_sensor } = collection.placement;
  const basis = horizonBasis(up_sensor);
  const h = (heading_deg * Math.PI) / 180;
  const c = Math.cos(h),
    s = Math.sin(h);
  const round = (m) => Math.round(m * 100) / 100 || 0;
  const rotate = ([x, , z]) => [round(x * c - z * s), round(x * s + z * c)];
  const project = ([x, y, z = 0]) => rotate(basis.toLevel([x, z, -y]));
  const source =
    collection.site === "marina-broderick"
      ? marinaDisplayLanes(collection)
      : collection;
  const lanes = Array.from(
    savedLanePaths(source),
    ({ points, travel, bearing, street }) => ({
      bearing,
      street,
      arrows: Boolean(travel),
      path: (travel < 0 ? points.toReversed() : points).map(rotate),
    }),
  );
  const frame = planFrame(lanes);
  const buildings = [];
  for (const { properties, geometry } of collection.features) {
    if (properties?.layer !== "footprints" || geometry?.type !== "Polygon")
      continue;
    const ring = geometry.coordinates[0].map(project);
    if (
      ring.some(
        ([x, y]) =>
          Math.abs(x - frame.x) < frame.width * 0.65 &&
          Math.abs(y - frame.y) < frame.width * 0.45,
      )
    )
      buildings.push(ring);
  }
  return { lanes, buildings, frame };
}
