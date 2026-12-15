import assert from "node:assert/strict";
import test from "node:test";
import { DRIVE_CAR, carStep } from "../sf-drive-core.js";

test("hatch preserves the original level pavement trace at 120 Hz", () => {
  assert.deepEqual(DRIVE_CAR, {
    mass: 1280,
    power: 350 * 745.7,
    torque: 420,
    driveRatio: 8,
    efficiency: 0.88,
    tyreRadius: 0.36,
    brakeDeceleration: 1.25 * 9.81,
    topSpeed: 250 / 3.6,
  });
  let car = { x: 0, y: 0, v: 0, heading: 0 };
  const phases = [
    [600, { throttle: 1 }, [77.595626398, 0, 30.630169854, 0]],
    [
      120,
      { steer: 0.5 },
      [107.716909428, 3.417651002, 30.153072633, 0.236781574],
    ],
    [
      240,
      { brake: true },
      [143.638901467, 14.322745379, 6.580927657, 0.305160696],
    ],
  ];
  for (const [ticks, input, expected] of phases) {
    for (let tick = 0; tick < ticks; tick++) car = carStep(car, input, 1 / 120);
    const actual = [car.x, car.y, car.v, car.heading];
    expected.forEach((value, index) =>
      assert.ok(Math.abs(actual[index] - value) < 1e-8),
    );
  }
});
