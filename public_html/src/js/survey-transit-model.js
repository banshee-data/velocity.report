export const SURVEY_TRANSIT_MS = 4200;

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const mix = (a, b, t) => a + (b - a) * t;
const radians = (degrees) => (degrees * Math.PI) / 180;

export function smoothstep(progress) {
  const t = clamp01(progress);
  return t * t * (3 - 2 * t);
}

export function shortestTurn(from, to) {
  return ((((to - from + 180) % 360) + 360) % 360) - 180;
}

export function surveyTransitRoute(from, to) {
  if (!from || !to) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!(distance > 0)) return null;
  return {
    x: from.x,
    y: from.y,
    east: dx / distance,
    north: dy / distance,
    bearing: (Math.atan2(dx, dy) * 180) / Math.PI,
    distance,
  };
}

// Geographic horizontal motion is a straight line. The squared sine has a
// flat slope at both ends, so altitude joins the survey orbits smoothly.
export function surveyTransitPose(route, departure, arrival, progress) {
  const p = clamp01(progress);
  const travel = smoothstep(p);
  const arc = Math.sin(Math.PI * p) ** 2;
  const along = mix(-departure.radius, route.distance - arrival.radius, travel);
  const lift = Math.min(3200, Math.max(1700, route.distance * 0.62));
  const height = mix(departure.height, arrival.height, travel) + lift * arc;
  const tilt = mix(mix(departure.tilt, arrival.tilt, travel), 73, arc);
  const lookAhead = height / Math.tan(radians(tilt));
  const opacity = smoothstep(p / 0.22) * smoothstep((1 - p) / 0.22);
  return {
    along,
    height,
    lookAhead,
    opacity,
    x: route.x + along * route.east,
    y: route.y + along * route.north,
  };
}
