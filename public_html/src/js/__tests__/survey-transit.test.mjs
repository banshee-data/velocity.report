import assert from "node:assert/strict";
import test from "node:test";
import {
  shortestTurn,
  SURVEY_TRANSIT_MS,
  surveyTransitPose,
  surveyTransitRoute,
} from "../survey-transit-model.js";

test("the playlist flight follows a straight city route with a smooth climb and descent", () => {
  const from = { x: -100, y: 300 };
  const to = { x: 2300, y: 2100 };
  const route = surveyTransitRoute(from, to);
  assert.equal(route.distance, 3000);
  assert.ok(SURVEY_TRANSIT_MS >= 3000 && SURVEY_TRANSIT_MS <= 5000);
  const departure = {
    radius: 60,
    height: 22,
    tilt: (Math.atan2(22, 60) * 180) / Math.PI,
  };
  const arrival = {
    radius: 50,
    height: 30,
    tilt: (Math.atan2(30, 50) * 180) / Math.PI,
  };
  const start = surveyTransitPose(route, departure, arrival, 0);
  const apex = surveyTransitPose(route, departure, arrival, 0.5);
  const end = surveyTransitPose(route, departure, arrival, 1);
  assert.deepEqual([start.along, start.height, start.opacity], [-60, 22, 0]);
  assert.deepEqual([end.along, end.height, end.opacity], [2950, 30, 0]);
  assert.ok(Math.abs(start.lookAhead - departure.radius) < 1e-9);
  assert.ok(Math.abs(end.lookAhead - arrival.radius) < 1e-9);
  assert.ok(apex.height >= 1700);
  assert.equal(apex.opacity, 1);
  let previous = start.along;
  for (let i = 1; i <= 100; i++) {
    const pose = surveyTransitPose(route, departure, arrival, i / 100);
    const cross =
      (pose.x - from.x) * route.north - (pose.y - from.y) * route.east;
    assert.ok(
      Math.abs(cross) < 1e-9,
      "the ground projection stays on the direct line",
    );
    assert.ok(
      pose.along > previous,
      "travel always moves towards the destination",
    );
    previous = pose.along;
  }
  const justBeforeLanding = surveyTransitPose(route, departure, arrival, 0.999);
  assert.ok(justBeforeLanding.height - end.height < 0.02);
  assert.ok(end.along - justBeforeLanding.along < 0.02);
});

test("route alignment uses shortest bearings and skips sites without a mapped journey", () => {
  assert.equal(shortestTurn(355, 4), 9);
  assert.equal(shortestTurn(4, 355), -9);
  assert.equal(surveyTransitRoute({ x: 0, y: 0 }, { x: 1, y: 0 }).bearing, 90);
  assert.equal(surveyTransitRoute({ x: 0, y: 0 }, { x: 0, y: 1 }).bearing, 0);
  assert.equal(surveyTransitRoute(null, { x: 0, y: 0 }), null);
  assert.equal(surveyTransitRoute({ x: 0, y: 0 }, { x: 0, y: 0 }), null);
});
