import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";

export const LANE_CLEARANCE_M = 0.18;
export const IMAGERY_HEIGHT_LIMIT_M = 4;
const GROUND_MATCH_M = 0.6;
const PROFILE_PITCH_M = 1;

function profile(points, basis, heightAt) {
  const path = points.map(([x, y, z]) =>
    basis.toLevel([toSceneX(x), toSceneY(z), toSceneZ(y)]),
  );
  const terrain = [];
  const coordinates = [];
  function add(point) {
    const ground = heightAt(point[0], point[2]);
    const supported =
      Number.isFinite(ground) && Math.abs(point[1] - ground) <= GROUND_MATCH_M;
    const scene = basis.fromLevel([
      point[0],
      supported ? ground : point[1],
      point[2],
    ]);
    const [x, y, z] = scene;
    coordinates.push([x, -z, y]);
    terrain.push(supported ? scene : null);
  }
  if (path.length) add(path[0]);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const stations = Math.max(
      1,
      Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / PROFILE_PITCH_M),
    );
    for (let j = 1; j <= stations; j++)
      add(a.map((value, axis) => value + (b[axis] - value) * (j / stations)));
  }
  return { coordinates, terrain };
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

/** Drape display copies and select ground controls without editing the lane source. */
export function fitReviewedRoad(collection, basis, heightAt) {
  const controls = [];
  const used = new Set();
  let stations = 0;
  let unsupported = 0;
  const features = collection.features.map((feature) => {
    const geometry = feature.geometry;
    if (
      !isSavedTravelLane(feature) ||
      !geometry.coordinates.every(
        (point) =>
          Array.isArray(point) &&
          point.length === 3 &&
          point.every(Number.isFinite),
      )
    )
      return feature;
    const { coordinates, terrain } = profile(
      geometry.coordinates,
      basis,
      heightAt,
    );
    stations += terrain.length;
    unsupported += terrain.filter((point) => point === null).length;
    // Use inner stations. Endpoints of overlapping records can represent the
    // same ground, and the outer part of a field often lacks streamed detail.
    const count = Math.min(7, Math.max(1, Math.ceil(terrain.length / 3)));
    for (let i = 0; i < count; i++) {
      const point = terrain[Math.floor(((i + 0.5) * terrain.length) / count)];
      if (!point) continue;
      const [x, , z] = basis.toLevel(point);
      const key = `${Math.round(x)}:${Math.round(z)}`;
      if (used.has(key)) continue;
      used.add(key);
      controls.push(point);
    }
    return { ...feature, geometry: { ...geometry, coordinates } };
  });
  return {
    collection: {
      ...collection,
      surfaceAligned: true,
      features,
    },
    ground: { stations, unsupported },
    imagery: { up: basis.up, controls },
  };
}

/** Keep a low imagery orbit above the independent surface wherever it is known. */
export function imageryEye(eye, basis, heightAt) {
  const [x, y, z] = basis.toLevel(eye);
  const floor = heightAt(x, z);
  const clearance = 1.2;
  return Number.isFinite(floor) && y < floor + clearance
    ? basis.fromLevel([x, floor + clearance, z])
    : null;
}

const median = (values) => {
  const ordered = [...values].sort((a, b) => a - b);
  return (
    (ordered[(ordered.length - 1) >> 1] + ordered[ordered.length >> 1]) / 2
  );
};

/** Fit a display-only translation from the locally visible road mesh. */
export function fitImageryHeight(residuals, controlCount) {
  const valid = residuals.filter(
    (value) =>
      Number.isFinite(value) && Math.abs(value) <= IMAGERY_HEIGHT_LIMIT_M,
  );
  const need = Math.max(5, Math.ceil(controlCount * 0.6));
  if (valid.length < need) return null;
  const centre = median(valid);
  const inliers = valid.filter((value) => Math.abs(value - centre) <= 0.5);
  if (inliers.length < Math.max(need, Math.ceil(valid.length * 0.75)))
    return null;
  const offset = -median(inliers);
  return {
    offset,
    matches: valid.length,
  };
}
