import assert from "node:assert/strict";
import test from "node:test";
import { circuitTrack, hitsCircuitBarrier } from "../sf-circuit-track.js";

const points = [
  { x: -90, y: 0 },
  { x: 0, y: 0 },
  { x: 90, y: 0 },
  { x: 90, y: 90 },
  { x: -90, y: 90 },
];
const { cones, barriers } = circuitTrack(points, true);
test("turns close the unused arms and leave the chosen turn open", () => {
  assert.equal(barriers.length, 12);
  assert.ok(hitsCircuitBarrier(barriers, { x: 98, y: 0 }, { x: 99, y: 0 }));
  assert.ok(!hitsCircuitBarrier(barriers, { x: 99, y: 0 }, { x: 98, y: 0 }));
  assert.ok(!hitsCircuitBarrier(barriers, { x: 90, y: 0 }, { x: 90, y: 3 }));
  assert.ok(!hitsCircuitBarrier(barriers, { x: 87, y: 0 }, { x: 90, y: 0 }));
});

test("the straight junction's cones do not block leaving the course", () => {
  assert.equal(cones.length, 4);
  for (const cone of cones)
    assert.ok(!hitsCircuitBarrier(barriers, { ...cone, x: cone.x - 1 }, cone));
  assert.deepEqual(circuitTrack(points, false).barriers, []);
});
