import { marinaLanes } from "./marina-stop-lanes.js";
import { roadUserKind } from "./scene-colours.js";

const throughIds = [
  "gms:01M8Q920VF9QNQQ27ZK843P1DB",
  "gms:01M8Q9211R9CPBB4R78X7VRSHR",
  "gms:01M8Q9217AGDSMG1S9K12Q3Y6F",
  "gms:01M8W67Z7FHW27JGY3370HMKCC",
];
const placement = "gms:01M8W5Y49HY92RYPMT2V2EE57R";
// Sensor Y stations bracket the intersection and the adopted lead-in and lead-out.
const crossingStart = -4;
const crossingEnd = 28;
const inCrossing = ([, y]) => y >= crossingStart && y <= crossingEnd;

function corridor(lanes, alongY) {
  const along = alongY ? 1 : 0;
  const cross = 1 - along;
  const slope =
    lanes.reduce((sum, [, , points]) => {
      const a = points[0],
        b = points.at(-1);
      return sum + (b[cross] - a[cross]) / (b[along] - a[along]);
    }, 0) / lanes.length;
  const length = Math.hypot(1, slope);
  const ux = (alongY ? slope : 1) / length;
  const uy = (alongY ? 1 : slope) / length;
  const offsets = lanes.flatMap(([, , points]) =>
    points.map(([x, y]) => x * uy - y * ux),
  );
  return {
    slope,
    ux,
    uy,
    left: Math.min(...offsets) - 2,
    right: Math.max(...offsets) + 2,
  };
}

const through = marinaLanes.slice(0, 4);
const marina = corridor(through, true);
const broderick = corridor(marinaLanes.slice(5), false);

function pointAtY(points, y) {
  const i = points.findIndex(([, nextY]) => nextY >= y);
  const [a, b] = [points[i - 1], points[i]];
  const t = (y - a[1]) / (b[1] - a[1]);
  return a.map((value, axis) => value + t * (b[axis] - value));
}

function straighten(points) {
  const ascending = points[0][1] < points.at(-1)[1];
  const ordered = ascending ? points : points.toReversed();
  // Take the average lateral position of the two original approaches.
  // The shared direction makes separation constant through the crossing.
  const offset =
    [-17, 45].reduce(
      (sum, y) => sum + pointAtY(ordered, y)[0] - marina.slope * y,
      0,
    ) / 2;
  const middle = [
    crossingStart,
    ...ordered.filter(inCrossing).map(([, y]) => y),
    crossingEnd,
  ].map((y) => [offset + marina.slope * y, y, pointAtY(ordered, y)[2]]);
  const fixed = [
    ...ordered.filter(([, y]) => y < crossingStart),
    ...middle,
    ...ordered.filter(([, y]) => y > crossingEnd),
  ];
  return ascending ? fixed : fixed.reverse();
}

/** Display correction for the four legacy operator paths. Yield to revised source geometry. */
export function marinaDisplayLanes(collection) {
  if (collection.placement?.record_id !== placement) return collection;
  const byId = new Map(
    collection.features.map((feature) => [feature.id, feature]),
  );
  const lanes = throughIds.map((id) => byId.get(id));
  const matches = lanes.every((feature, i) => {
    if (
      feature?.properties?.layer !== "street_use" ||
      feature.geometry?.type !== "LineString"
    )
      return false;
    const points = feature.geometry.coordinates;
    if (
      points.length < 2 ||
      Math.min(points[0][1], points.at(-1)[1]) >= -17 ||
      Math.max(points[0][1], points.at(-1)[1]) <= 45
    )
      return false;
    const direction = Math.sign(points.at(-1)[1] - points[0][1]);
    if (
      points.some(
        ([, y], index) => index && direction * (y - points[index - 1][1]) <= 0,
      )
    )
      return false;
    const original = through[i][2].filter(inCrossing);
    const exported = points.filter(inCrossing);
    return (
      exported.length === original.length &&
      exported.every(
        ([x, y], index) => x === original[index][0] && y === original[index][1],
      )
    );
  });
  if (!matches) return collection;
  return {
    ...collection,
    features: collection.features.map((feature) =>
      throughIds.includes(feature.id)
        ? {
            ...feature,
            geometry: {
              ...feature.geometry,
              coordinates: straighten(feature.geometry.coordinates),
            },
          }
        : feature,
    ),
  };
}

/** Whole-track display direction, supported by sustained motion in a reviewed corridor. */
export function marinaStraightBoxYaw(track) {
  if (roadUserKind(track.classification) !== "vehicle") return undefined;
  const samples = track.samples.filter(({ usable }) => usable);
  if (samples.length < 2) return undefined;
  for (const { ux, uy, left, right } of [marina, broderick]) {
    const points = samples.map(({ x, y }) => [
      x * ux + y * uy,
      x * uy - y * ux,
    ]);
    if (!points.every(([, lateral]) => lateral >= left && lateral <= right))
      continue;
    const travel = points.at(-1)[0] - points[0][0];
    if (Math.abs(travel) < 10) continue;
    const direction = Math.sign(travel);
    let previous = points[0];
    let straight = true;
    for (const point of points.slice(1)) {
      const along = (point[0] - previous[0]) * direction;
      const across = Math.abs(point[1] - previous[1]);
      if (along < -4 || (across > 2.5 && across > Math.max(0, along) * 0.65)) {
        straight = false;
        break;
      }
      if (along >= 5) previous = point;
    }
    if (straight) return Math.atan2(direction * uy, direction * ux);
  }
  return undefined;
}
