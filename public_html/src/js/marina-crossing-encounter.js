import geometry from "./marina-review-geometry.js";
import { pointSegmentDistance } from "./survey-approaches.js";
import { hasSampledTrackSpeed } from "./survey-track-speed.js";

const crossing = geometry.crosswalks[1].points.map(([x, y]) => ({ x, y }));

function footprint({ bx, by, l, w, bh, support }) {
  if (
    ![bx, by, l, w, bh].every(Number.isFinite) ||
    l <= 0 ||
    w <= 0 ||
    (support != null && support !== "observed")
  )
    return null;
  const cos = Math.cos(bh);
  const sin = Math.sin(bh);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([along, across]) => ({
    x: bx + (along * l * cos - across * w * sin) / 2,
    y: by + (along * l * sin + across * w * cos) / 2,
  }));
}

function edges(ring) {
  return ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
}

function overlaps(a, b) {
  return [...edges(a), ...edges(b)].every(([p, q]) => {
    const project = ({ x, y }) => (q.y - p.y) * x - (q.x - p.x) * y;
    const lhs = a.map(project);
    const rhs = b.map(project);
    return (
      Math.max(...lhs) >= Math.min(...rhs) &&
      Math.max(...rhs) >= Math.min(...lhs)
    );
  });
}

function boxDistance(a, b) {
  if (overlaps(a, b)) return 0;
  let gap = Infinity;
  for (const [vertices, ring] of [
    [a, b],
    [b, a],
  ])
    for (const [p, q] of edges(ring))
      for (const { x, y } of vertices)
        gap = Math.min(gap, pointSegmentDistance(x, y, p, q));
  return gap;
}

/** Describe the reviewed pair at matched recorded frames in the local sensor plane. */
export function marinaCrossingEncounter(frames, vehicle, pedestrian) {
  const minimum = vehicle.trackMinimum;
  if (!minimum) return null;
  let closest = null;
  let lastCrossing = null;
  let entry = null;
  let previous = null;
  for (const { t, tr } of frames) {
    const time = t / 1e6;
    const car = tr?.find(({ id }) => id === vehicle.id);
    const person = tr?.find(({ id }) => id === pedestrian.id);
    const carBox = car && footprint(car);
    const personBox = person && footprint(person);
    if (!carBox || !personBox) {
      previous = null;
      continue;
    }
    const distance = boxDistance(carBox, personBox);
    if (!closest || distance < closest.distance) closest = { time, distance };
    const pedestrianInCrossing = overlaps(personBox, crossing);
    const carInCrossing = overlaps(carBox, crossing);
    if (
      time >= minimum.time &&
      !entry &&
      pedestrianInCrossing &&
      hasSampledTrackSpeed(car)
    )
      lastCrossing = { time, speed: car.spd };
    if (time >= minimum.time && carInCrossing && previous === false && !entry)
      entry = { time, pedestrianInCrossing };
    previous = carInCrossing;
  }
  if (
    !closest ||
    !lastCrossing ||
    !entry ||
    lastCrossing.speed <= minimum.speed
  )
    return null;
  return {
    closest,
    approach: {
      start: { time: minimum.time, speed: minimum.speed },
      end: lastCrossing,
    },
    entry,
  };
}
