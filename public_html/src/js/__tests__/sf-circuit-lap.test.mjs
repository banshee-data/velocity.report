import { test } from "node:test";
import assert from "node:assert/strict";
import { carStep } from "../sf-drive-core.js";
import { circuitVehicleStep } from "../sf-circuit-vehicles.js";
import { circuitRelease } from "../sf-circuit-release.js";

const points = Array.from("abefa", (id) => circuitRelease.waypoints[id]);
const dt = 1 / 120;
function lap(vehicle, replay) {
  const step =
    vehicle === "h" ? carStep : circuitVehicleStep.bind(null, vehicle);
  const inputs = [];
  let car = {
    ...points[0],
    v: 0,
    heading: Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x),
  };
  let leg = 1;
  for (let tick = 0; tick < 20000 && leg < points.length; tick++) {
    const a = points[leg - 1],
      b = points[leg];
    const heading = Math.atan2(b.y - car.y, b.x - car.x);
    const delta = Math.atan2(
      Math.sin(heading - car.heading),
      Math.cos(heading - car.heading),
    );
    const target = Math.min(12, 4 + Math.hypot(b.x - car.x, b.y - car.y) / 8);
    const input = replay?.[tick] ?? {
      steer: Math.max(-1, Math.min(1, delta * 2.5)),
      throttle: car.v < target ? 0.7 : 0,
      brake: car.v > target + 0.5 ? 0.4 : 0,
    };
    inputs.push(input);
    car = { ...car, ...step(car, input, dt, {}) };
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    assert.ok(Math.abs((car.x - a.x) * dy - (car.y - a.y) * dx) / len <= 14);
    if (Math.hypot(car.x - b.x, car.y - b.y) < 8) leg++;
  }
  assert.equal(leg, points.length);
  return { car, inputs };
}
for (const vehicle of ["h", "e", "f"])
  test(vehicle + " repeats the Richmond circuit on level pavement", () => {
    const first = lap(vehicle),
      second = lap(vehicle, first.inputs);
    assert.deepEqual(second.car, first.car);
    assert.equal(second.inputs.length, first.inputs.length);
    console.log(vehicle, first.inputs.length, "ticks");
  });
