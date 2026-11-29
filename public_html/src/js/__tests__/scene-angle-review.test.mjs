import assert from "node:assert/strict";
import { test } from "node:test";
import {
  reviewedOrbitStarts,
  snapOpeningBearing,
} from "../scene-angle-review.js";

test("snaps edited bearings to the nearest 5 degrees and wraps at north", () => {
  assert.deepEqual(
    [-3, -1, 0, 12, 13, 357, 359, 368].map(snapOpeningBearing),
    [355, 0, 0, 10, 15, 355, 0, 10],
  );
});

test("exports only a fully reviewed corpus with canonical bearings", () => {
  const rows = [
    { id: "lombard-broderick", bearing: 0, verified: true },
    { id: "bush-powell", bearing: 355, verified: false },
  ];
  assert.equal(reviewedOrbitStarts(rows), null);
  rows[1].verified = true;
  assert.deepEqual(Object.entries(reviewedOrbitStarts(rows)), [
    ["bush-powell", 355],
    ["lombard-broderick", 0],
  ]);
  rows[1].bearing = 356;
  assert.equal(reviewedOrbitStarts(rows), null);
  assert.equal(reviewedOrbitStarts([]), null);
});
