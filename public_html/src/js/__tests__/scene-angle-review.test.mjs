import assert from "node:assert/strict";
import { test } from "node:test";
import { createScenerySession } from "../scene-scenery.js";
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

test("an enabled angle review shares the root request and clears it when disabled", async (t) => {
  const url = new URL("https://tile.example.test/v1/3dtiles/root.json");
  const calls = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ root: {} }),
  );
  const session = createScenerySession();
  assert.equal(calls.mock.callCount(), 0);
  const [a, b] = await Promise.all([
    session.loadRoot(url),
    session.loadRoot(url),
  ]);
  assert.equal(calls.mock.callCount(), 1);
  assert.deepEqual(a.json(), b.json());
  assert.notEqual(a.json().root, b.json().root);
  const { signal } = calls.mock.calls[0].arguments[1];
  session.dispose();
  assert.equal(signal.aborted, true);
  await assert.rejects(session.loadRoot(url), { name: "AbortError" });
});
