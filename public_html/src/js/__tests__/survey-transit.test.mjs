import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createSceneCamera } from "../scene-camera.js";
import {
  orbitSpeed,
  orbitTimeToPhase,
  surveyBearingOffset,
  surveyArrivalApproach,
  surveyFlightDuration,
  surveyOrbitAzimuth,
  surveyOrbitJoin,
  SURVEY_TRANSIT_MS,
  surveyTransitPose,
  surveyTransitRoute,
  surveyWallTimeRemaining,
} from "../survey-transit-model.js";

const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`);

test("the transfer is tangent to both counterclockwise orbits and looks inward at the site centreline", () => {
  const from = { x: -100, y: 300 };
  const to = { x: 2300, y: 2100 };
  const departure = {
    radius: 90,
    height: 22,
    speed: orbitSpeed(90, 9),
    pitch: Math.atan2(22, 90),
  };
  const arrival = {
    radius: 50,
    height: 30,
    speed: orbitSpeed(50, 9),
    pitch: Math.atan2(30, 50),
  };
  const route = surveyTransitRoute(from, to, departure.radius, arrival.radius);
  assert.ok(SURVEY_TRANSIT_MS >= 3000 && SURVEY_TRANSIT_MS <= 5000);
  const start = surveyTransitPose(route, departure, arrival, 0);
  const apex = surveyTransitPose(route, departure, arrival, 0.5);
  const end = surveyTransitPose(route, departure, arrival, 1);
  near(start.x, from.x + departure.radius * route.radialEast);
  near(start.y, from.y + departure.radius * route.radialNorth);
  near(end.x, to.x + arrival.radius * route.radialEast);
  near(end.y, to.y + arrival.radius * route.radialNorth);
  near(route.east * route.radialEast + route.north * route.radialNorth, 0);
  assert.deepEqual(
    [start.along, start.height, start.pitch],
    [0, 22, departure.pitch],
  );
  assert.deepEqual(
    [end.along, end.height, end.pitch],
    [route.distance, 30, arrival.pitch],
  );
  assert.ok(apex.height > 250 && apex.height < 300);
  near(apex.pitch, (departure.pitch + arrival.pitch) / 2);
  let previous = start.along;
  for (let i = 1; i <= 100; i++) {
    const pose = surveyTransitPose(route, departure, arrival, i / 100);
    near((pose.x - start.x) * route.north - (pose.y - start.y) * route.east, 0);
    assert.ok(
      pose.pitch >= departure.pitch && pose.pitch <= arrival.pitch,
      "height does not pitch the camera down",
    );
    const radius =
      departure.radius +
      (arrival.radius - departure.radius) * (pose.along / route.distance);
    const aimX = pose.x - radius * route.radialEast;
    const aimY = pose.y - radius * route.radialNorth;
    near(
      (aimX - from.x) * (to.y - from.y) - (aimY - from.y) * (to.x - from.x),
      0,
      1e-6,
    );
    assert.ok(pose.along > previous);
    previous = pose.along;
  }
  const step = 1e-6;
  const leaving = surveyTransitPose(route, departure, arrival, step);
  const landing = surveyTransitPose(route, departure, arrival, 1 - step);
  const dt = (step * SURVEY_TRANSIT_MS) / 1000;
  near(leaving.along / dt, departure.speed, 0.003);
  near((end.along - landing.along) / dt, arrival.speed, 0.003);
  near(leaving.height, start.height, 1e-7);
  near(landing.height, end.height, 1e-7);
});

test("the survey origin and city marker move together on an eastbound transfer", () => {
  const route = surveyTransitRoute({ x: 0, y: 0 }, { x: 300, y: 0 }, 50, 50);
  const localNorth = 132;
  const local = new THREE.PerspectiveCamera(52, 1, 0.1, 1000);
  const orbit = createSceneCamera({
    camera: local,
    element: { style: {}, addEventListener() {}, removeEventListener() {} },
    THREE,
  });
  orbit.frame({ centerX: 0, centerZ: 0, groundY: 0, span: 100 });
  orbit.applyVantage({
    azimuth_deg: surveyOrbitAzimuth(route.radialBearing, localNorth),
    polar_deg: 55,
    zoom: 50 / orbit.orbitRadius({ polar_deg: 55, zoom: 1 }),
  });
  const northCorrection = THREE.MathUtils.degToRad(180 - localNorth);
  const city = local.clone();
  city.position.set(
    50 * route.radialEast,
    local.position.y,
    -50 * route.radialNorth,
  );
  city.lookAt(0, 0, 0);
  const forward = local.getWorldDirection(new THREE.Vector3());
  const tangent = new THREE.Vector3()
    .crossVectors(forward, local.up)
    .normalize();
  const cityTangent = new THREE.Vector3(route.east, 0, -route.north);
  assert.ok(
    tangent
      .clone()
      .applyAxisAngle(local.up, northCorrection)
      .distanceTo(cityTangent) < 1e-8,
  );
  local.position.addScaledVector(tangent, 10);
  city.position.addScaledVector(cityTangent, 10);
  local.updateMatrixWorld();
  city.updateMatrixWorld();
  const markerX = new THREE.Vector3().project(city).x;
  assert.ok(markerX < 0);
  near(new THREE.Vector3().project(local).x, markerX);
});

test("Go joins the tangent by halfway within the turn budget", () => {
  const route = surveyTransitRoute({ x: 0, y: 0 }, { x: 400, y: 0 }, 60, 50);
  const turnRate = orbitSpeed(1, 9);
  const arrival = {
    radius: 50,
    height: 22,
    speed: 50 * turnRate,
    pitch: 0.4,
    turnRate,
  };
  for (const angle of [0, 90, -90, 179.9, -179.9, 350]) {
    const bearingOffset = surveyBearingOffset(
      route.radialBearing + angle,
      route.radialBearing,
    );
    const departure = {
      radius: 60,
      routeRadius: 60,
      height: 20,
      speed: 60 * turnRate,
      pitch: 0.3,
      turnRate,
      bearingOffset,
      immediate: true,
    };
    const duration = surveyFlightDuration(departure);
    assert.ok(
      duration >= SURVEY_TRANSIT_MS && duration <= SURVEY_TRANSIT_MS * 1.5,
    );
    if (Math.abs(angle) > 170 && Math.abs(angle) < 180)
      assert.ok(duration > SURVEY_TRANSIT_MS);
    const sample = (t) =>
      surveyTransitPose(route, departure, arrival, t, duration);
    const start = sample(0);
    const mid = sample(0.5);
    const end = sample(1);
    near(start.yaw, bearingOffset);
    near(start.along, 60 * Math.sin(bearingOffset));
    near(start.cross, 60 * (Math.cos(bearingOffset) - 1));
    near(mid.along, route.distance / 2);
    near(mid.cross, 0);
    near(mid.yaw, 0);
    near(end.along, route.distance);
    near(end.yaw, 0);
    const after = sample(1e-7);
    const before = sample(1 - 1e-7);
    const dt = (duration / 1000) * 1e-7;
    near(
      (after.along - start.along) / dt,
      departure.speed * Math.cos(bearingOffset),
      0.01,
    );
    near(
      (after.cross - start.cross) / dt,
      -departure.speed * Math.sin(bearingOffset),
      0.01,
    );
    near((after.yaw - start.yaw) / dt, turnRate, 0.001);
    near((end.yaw - before.yaw) / dt, turnRate, 0.001);
    for (let i = 1; i <= 1000; i++) {
      const rate =
        Math.abs(sample(i / 1000).yaw - sample((i - 1) / 1000).yaw) /
        (duration / 1e6);
      assert.ok(
        rate <= (84 * Math.PI) / 180,
        `yaw exceeded the limit at ${angle}°`,
      );
    }
  }
});

test("cruise has a steady speed and the destination takes over with orbit velocity and curvature", () => {
  const route = surveyTransitRoute({ x: 0, y: 0 }, { x: 800, y: 300 }, 60, 50);
  const turnRate = orbitSpeed(1, 9);
  const departure = {
    radius: 60,
    height: 20,
    speed: 60 * turnRate,
    pitch: 0.3,
    turnRate,
  };
  const arrival = {
    radius: 50,
    height: 25,
    speed: 50 * turnRate,
    pitch: 0.4,
    turnRate,
  };
  const duration = SURVEY_TRANSIT_MS / 1000;
  const sample = (t) =>
    surveyArrivalApproach(
      route,
      arrival,
      surveyTransitPose(route, departure, arrival, t),
      surveyOrbitJoin(t, SURVEY_TRANSIT_MS, turnRate),
    );
  near(
    sample(0.48).along - sample(0.4).along,
    sample(0.59).along - sample(0.51).along,
  );
  const step = 0.00001;
  const dt = step * duration;
  const start = sample(0);
  const nearStart = sample(step);
  const nextStart = sample(2 * step);
  near((nearStart.along - start.along) / dt, departure.speed, 0.01);
  near(
    (nextStart.along - 2 * nearStart.along + start.along) / dt ** 2,
    0,
    0.11,
  );
  const end = sample(1);
  const before = sample(1 - step);
  const earlier = sample(1 - 2 * step);
  near(end.along, route.distance);
  near((end.along - before.along) / dt, arrival.speed, 0.01);
  near((end.along - 2 * before.along + earlier.along) / dt ** 2, 0, 0.01);
  near(
    (end.cross - 2 * before.cross + earlier.cross) / dt ** 2,
    -arrival.radius * turnRate ** 2,
    0.01,
  );
  near((end.yaw - before.yaw) / dt, turnRate, 0.001);
});

test("the climbing grade stays gentle and the apex scales with distance", () => {
  const endpoint = { radius: 50, height: 30, speed: 8, pitch: 0.5 };
  for (const distance of [100, 2000]) {
    const route = surveyTransitRoute(
      { x: 0, y: 0 },
      { x: distance, y: 0 },
      50,
      50,
    );
    const sample = (t) => surveyTransitPose(route, endpoint, endpoint, t);
    const apex = sample(0.5);
    near(
      (apex.height - endpoint.height) / distance,
      Math.tan(Math.PI / 12) / Math.PI,
    );
    let steepest = 0;
    for (let i = 1; i <= 50; i++) {
      const before = sample((i - 1) / 100);
      const after = sample(i / 100);
      const angle = Math.atan2(
        after.height - before.height,
        after.along - before.along,
      );
      steepest = Math.max(steepest, (angle * 180) / Math.PI);
    }
    assert.ok(steepest > 14 && steepest <= 15);
  }
});

test("the departure window uses wall time at each replay speed", () => {
  assert.equal(
    surveyWallTimeRemaining({ seconds: 920, duration: 1000, rate: 4 }),
    20,
  );
  assert.equal(
    surveyWallTimeRemaining({ seconds: 920, duration: 1000, rate: 8 }),
    10,
  );
  assert.equal(
    surveyWallTimeRemaining({ seconds: 1001, duration: 1000, rate: 4 }),
    0,
  );
});

test("the clock waits for the next native tangent phase without turning back", () => {
  assert.equal(orbitTimeToPhase(39, 2, 40), 3);
  assert.equal(orbitTimeToPhase(5, 3, 40), 38);
  assert.equal(orbitTimeToPhase(83, 3, 40), 0);
  const point = { x: 0, y: 0 };
  assert.equal(
    surveyTransitRoute(point, { x: 300, y: 0 }, 50, 50).radialBearing,
    180,
  );
  assert.equal(surveyTransitRoute(null, point, 50, 50), null);
  assert.equal(surveyTransitRoute(point, { x: 5, y: 0 }, 50, 60), null);
});
