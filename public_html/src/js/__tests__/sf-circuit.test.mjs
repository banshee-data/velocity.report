import assert from "node:assert/strict";
import test from "node:test";
import { readCircuit, circuitFragment } from "../sf-circuit.js";

const release = {
  map: "1",
  rules: "1",
  waypoints: { a: { node: "west" }, b: { node: "east" } },
  edges: {
    w: { from: "west", to: "upper" },
    e: { from: "upper", to: "east" },
    r: { from: "east", to: "west" },
    x: { from: "lower", to: "east" },
  },
  legs: { ab: { 0: ["w", "e"], 1: ["w", "x"] }, ba: { 0: ["r"] } },
};
const releases = { 11: release };
test("course link reproduces each directed edge including closure", () => {
  const fragment = "#c=11h.ab.00";
  const { course, legs } = readCircuit(fragment, releases);
  assert.equal(circuitFragment(course, releases), fragment);
  assert.deepEqual(
    legs.map(({ edges, closing }) => [edges, closing]),
    [
      [["w", "e"], false],
      [["r"], true],
    ],
  );
});
test("never repairs stale versions, crossings, missing choices or broken closing legs", () => {
  for (const fragment of [
    "#c=12h.ab.00",
    "#c=11h.ab.10",
    "#c=11h.ab.01",
    "#c=11h.ab.0",
    "#c=11h.aa.00",
    "#c=11h.ac.00",
    "#c=11h.ab.00\n",
  ])
    assert.throws(() => readCircuit(fragment, releases));
});
