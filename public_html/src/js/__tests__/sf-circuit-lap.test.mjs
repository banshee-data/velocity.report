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

test("rolling acceleration and Formula energy remain reproducible at high speed", () => {
  for (const [id, expectedTicks] of [
    ["h", 466],
    ["e", 250],
    ["f", 153],
  ]) {
    const step = id === "h" ? carStep : circuitVehicleStep.bind(null, id);
    let car = { x: 0, y: 0, v: 20, heading: 0 },
      crossing = null;
    for (let tick = 1; tick <= 10800; tick++) {
      car = { ...car, ...step(car, { throttle: 1 }, dt, {}) };
      if (crossing === null && car.v >= 40) crossing = tick;
    }
    assert.equal(crossing, expectedTicks);
    if (id === "f") {
      assert.equal(car.energy, 0);
      for (let tick = 0; tick < 120; tick++)
        car = { ...car, ...step(car, { brake: 1 }, dt, {}) };
      assert.equal(car.energy, 90000);
    }
  }
});

test("Electric and Formula hold a fractional brake on an incline and restart uphill", () => {
  const uphill = { slope: 0.05 };
  for (const vehicle of ["e", "f"]) {
    let car = { x: 0, y: 0, v: 0, heading: 0 };
    for (let tick = 0; tick < 120; tick++)
      car = circuitVehicleStep(vehicle, car, { brake: 0.76 }, dt, uphill);
    assert.equal(car.v, 0);
    assert.equal(car.x, 0);
    for (let tick = 0; tick < 120; tick++)
      car = circuitVehicleStep(vehicle, car, { throttle: 0.24 }, dt, uphill);
    assert.ok(car.v > 0);
    assert.ok(car.x > 0);
  }
});
