export const SURVEY_TRANSIT_MS = 4200;
export const SURVEY_DEPARTURE_WINDOW_SECONDS = 20;

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const mix = (a, b, t) => a + (b - a) * t;
const radians = (degrees) => (degrees * Math.PI) / 180;
const degrees = (angle) => (angle * 180) / Math.PI;
const TRANSIT_TURN_RATE = radians(42);
const APPROACH_TURN_RATE = 2 * TRANSIT_TURN_RATE;
const TURN_RAMP = 0.18;
const SPEED_RAMP = 0.36;

export function surveyBearingOffset(actual, desired) {
  return radians(((((actual - desired + 180) % 360) + 360) % 360) - 180);
}

export function smoothstep(progress) {
  const t = clamp01(progress);
  return t * t * (3 - 2 * t);
}

/** Convert a compass bearing to the local orbit's counterclockwise azimuth. */
export function surveyOrbitAzimuth(radialBearing, localNorthAzimuth) {
  return localNorthAzimuth - radialBearing;
}

/** The common tangent travelled by two counterclockwise orbits. */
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
  const radial = Math.atan2(dx, dy) + Math.acos(radiusChange / distance);
  return {
    x: from.x,
    y: from.y,
    endX: to.x,
    endY: to.y,
    east: -Math.cos(radial),
    north: Math.sin(radial),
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

function easedTravel(p, startSpeed, endSpeed) {
  // Integrate two smooth speed ramps and a constant-speed cruise. Normalise
  // the cruise speed so the whole profile covers exactly one leg.
  const cruise =
    (1 - (SPEED_RAMP * (startSpeed + endSpeed)) / 2) / (1 - SPEED_RAMP);
  const rampDistance = (t, endpointSpeed) => {
    const u = t / SPEED_RAMP;
    return (
      endpointSpeed * t +
      (cruise - endpointSpeed) * SPEED_RAMP * (u ** 3 - u ** 4 / 2)
    );
  };
  if (p <= SPEED_RAMP) return rampDistance(p, startSpeed);
  if (p >= 1 - SPEED_RAMP) return 1 - rampDistance(1 - p, endSpeed);
  return rampDistance(SPEED_RAMP, startSpeed) + (p - SPEED_RAMP) * cruise;
}

// Integral of a smooth ramp up, constant yaw rate and smooth ramp down.
function turnFraction(t) {
  if (t > 1 - TURN_RAMP) return 1 - turnFraction(1 - t);
  if (t >= TURN_RAMP) return (t - TURN_RAMP / 2) / (1 - TURN_RAMP);
  const r = t / TURN_RAMP;
  return (TURN_RAMP * (r ** 3 - r ** 4 / 2)) / (1 - TURN_RAMP);
}

export function surveyFlightDuration(departure) {
  if (!departure.immediate) return SURVEY_TRANSIT_MS;
  const available = APPROACH_TURN_RATE - Math.abs(departure.turnRate);
  const turnTime =
    (Math.abs(departure.bearingOffset) / (available * (1 - TURN_RAMP))) * 2000;
  return Math.min(
    SURVEY_TRANSIT_MS * 1.5,
    Math.max(SURVEY_TRANSIT_MS, turnTime),
  );
}

// Match the local orbit velocities at both ends. Go joins the same straight
// tangent at midpoint, carrying the actual departure position and velocity.
export function surveyTransitPose(
  route,
  departure,
  arrival,
  progress,
  durationMs = surveyFlightDuration(departure),
) {
  const p = clamp01(progress);
  const blend = smoothstep(p);
  const duration = durationMs / 1000;
  const departureSlope = Math.min(
    1,
    (departure.speed * duration) / route.distance,
  );
  const arrivalSlope = Math.min(1, (arrival.speed * duration) / route.distance);
  let travel = easedTravel(p, departureSlope, arrivalSlope);
  let alongOffset = 0;
  let crossOffset = 0;
  let yaw = 0;
  if (departure.immediate) {
    const half = duration / 2;
    const phase = Math.min(1, p * 2);
    // Remove midpoint bias while preserving speed and acceleration at both ends.
    travel -=
      16 * SPEED_RAMP * (departureSlope - arrivalSlope) * (p * (1 - p)) ** 3;
    const bearingOffset = departure.bearingOffset;
    const fade = 1 - phase ** 3 * (10 - 15 * phase + 6 * phase ** 2);
    const velocityBlend = half * phase * (1 - phase) ** 3;
    alongOffset =
      departure.radius * Math.sin(bearingOffset) * fade +
      departure.speed * (Math.cos(bearingOffset) - 1) * velocityBlend;
    crossOffset =
      (departure.radius * Math.cos(bearingOffset) - departure.routeRadius) *
        fade -
      departure.speed * Math.sin(bearingOffset) * velocityBlend;
    yaw =
      bearingOffset * (1 - turnFraction(phase)) +
      departure.turnRate * half * phase * (1 - phase) ** 3;
  } else {
    // Ease out of the native counterclockwise orbit's yaw even at a normal tangent.
    const phase = Math.min(1, p * 5);
    yaw =
      (((departure.turnRate ?? 0) * duration) / 5) * phase * (1 - phase) ** 3;
  }
  const final = Math.max(0, p * 5 - 4);
  yaw -= (((arrival.turnRate ?? 0) * duration) / 5) * final ** 3 * (1 - final);
  const along = route.distance * travel + alongOffset;
  const radial = (departure.routeRadius ?? departure.radius) + crossOffset;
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
    cross: crossOffset,
    yaw,
    height,
    pitch,
    x: route.x + radial * route.radialEast + along * route.east,
    y: route.y + radial * route.radialNorth + along * route.north,
  };
}

/** Blend into a native counterclockwise orbit around the leg's common tangent. */
export function surveyOrbitJoin(progress, durationMs, turnRate) {
  const duration = durationMs / 1000;
  const window = Math.min(1.2, duration / 4);
  const remaining = (1 - clamp01(progress)) * duration;
  const phase = clamp01(1 - remaining / window);
  return {
    blend: phase ** 3 * (10 - 15 * phase + 6 * phase ** 2),
    // Follow the native arc just before contact. The tangent minimises the
    // change in travel direction and does not require advancing or braking
    // to reach a preselected phase of that orbit.
    angle: -turnRate * remaining,
  };
}

export function surveyArrivalApproach(route, arrival, pose, { blend, angle }) {
  if (!blend) return pose;
  return {
    along: mix(
      pose.along,
      route.distance + arrival.radius * Math.sin(angle),
      blend,
    ),
    cross: mix(pose.cross, arrival.radius * (Math.cos(angle) - 1), blend),
    yaw: mix(pose.yaw, angle, blend),
    height: mix(pose.height, arrival.height, blend),
    pitch: mix(pose.pitch, arrival.pitch, blend),
  };
}

export function surveyWallTimeRemaining(clock) {
  return Math.max(0, clock.duration - clock.seconds) / clock.rate;
}

export function orbitSpeed(radius, degreesPerSecond) {
  return radius * radians(degreesPerSecond);
}
