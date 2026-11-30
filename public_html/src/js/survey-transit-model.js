export const SURVEY_TRANSIT_MS = 4200;
export const SURVEY_DEPARTURE_WINDOW_SECONDS = 20;

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const mix = (a, b, t) => a + (b - a) * t;
const radians = (degrees) => (degrees * Math.PI) / 180;
const degrees = (angle) => (angle * 180) / Math.PI;

export function smoothstep(progress) {
  const t = clamp01(progress);
  return t * t * (3 - 2 * t);
}

/** The common tangent travelled by two clockwise orbits. */
export function surveyTransitRoute(from, to, fromRadius, toRadius) {
  if (!from || !to || !(fromRadius > 0 && toRadius > 0)) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const radiusChange = fromRadius - toRadius;
  if (!(distance > Math.abs(radiusChange))) return null;
  // The radial direction projects onto the line between the site centres
  // by their radius difference. This keeps both contact points tangent
  // even when the orbits are framed at different distances.
  const radial = Math.atan2(dx, dy) - Math.acos(radiusChange / distance);
  return {
    x: from.x,
    y: from.y,
    endX: to.x,
    endY: to.y,
    east: Math.cos(radial),
    north: -Math.sin(radial),
    radialEast: Math.sin(radial),
    radialNorth: Math.cos(radial),
    radialBearing: degrees(radial),
    distance: Math.sqrt(distance * distance - radiusChange * radiusChange),
  };
}

/** Forward time to a phase on an orbit, including across the wrap. */
export function orbitTimeToPhase(time, phase, cycle) {
  const offset = (phase - time) % cycle;
  return offset < 0 ? offset + cycle : Math.abs(offset);
}

// Hermite timing matches the speed of the local orbit at either end.
export function surveyTransitPose(route, departure, arrival, progress) {
  const p = clamp01(progress);
  const u = 1 - p;
  const blend = smoothstep(p);
  const duration = SURVEY_TRANSIT_MS / 1000;
  const departureSlope = Math.min(
    1,
    (departure.speed * duration) / route.distance,
  );
  const arrivalSlope = Math.min(1, (arrival.speed * duration) / route.distance);
  const travel = blend + p * u * (u * departureSlope - p * arrivalSlope);
  const along = route.distance * travel;
  // Measure the arc along the ground track so its climbing grade peaks at
  // 15° on level terrain. The slope eases to zero at both orbit contacts.
  const arc = Math.sin(Math.PI * travel) ** 2;
  const lift = (route.distance * Math.tan(radians(15))) / Math.PI;
  const height =
    mix(departure.height, arrival.height, smoothstep(travel)) + lift * arc;
  // Interpolate the survey cameras' elevation angles, independently of
  // height. A view aimed at a fixed point on the ground pitches down as it climbs.
  const pitch = mix(departure.pitch, arrival.pitch, blend);
  return {
    along,
    height,
    pitch,
    x: route.x + departure.radius * route.radialEast + along * route.east,
    y: route.y + departure.radius * route.radialNorth + along * route.north,
  };
}

export function surveyWallTimeRemaining(clock) {
  return Math.max(0, clock.duration - clock.seconds) / clock.rate;
}

export function orbitSpeed(radius, degreesPerSecond) {
  return radius * radians(degreesPerSecond);
}
