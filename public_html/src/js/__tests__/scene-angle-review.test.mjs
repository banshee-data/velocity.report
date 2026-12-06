import assert from "node:assert/strict";
import { test } from "node:test";
import { createScenerySession } from "../scene-scenery.js";
import {
  reviewedOrbitElevations,
  snapOrbitElevation,
} from "../scene-angle-review.js";

test("snaps edited elevations to the nearest 5 degrees and clamps to the horizon and overhead", () => {
  assert.deepEqual(
    [-3, -1, 0, 12, 13, 87, 89, 93].map(snapOrbitElevation),
    [0, 0, 0, 10, 15, 85, 90, 90],
  );
});

test("exports only a fully reviewed corpus with canonical elevations", () => {
  const rows = [
    { id: "lombard-broderick", elevation: 0, verified: true },
    { id: "bush-powell", elevation: 85, verified: false },
  ];
  assert.equal(reviewedOrbitElevations(rows), null);
  rows[1].verified = true;
  assert.deepEqual(Object.entries(reviewedOrbitElevations(rows)), [
    ["bush-powell", 85],
    ["lombard-broderick", 0],
  ]);
  rows[1].elevation = 86;
  assert.equal(reviewedOrbitElevations(rows), null);
  rows[1] = { ...rows[1], elevation: 12, configuredElevation: 12 };
  assert.equal(reviewedOrbitElevations(rows)["bush-powell"], 12);
  assert.equal(reviewedOrbitElevations([]), null);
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
