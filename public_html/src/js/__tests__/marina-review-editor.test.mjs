import assert from "node:assert/strict";
import { test } from "node:test";
import published from "../marina-review-geometry.json" with { type: "json" };
import placement from "../../scenes/marina-broderick/assets/placement.json" with { type: "json" };
import {
  marinaCrosswalkPaint,
  marinaReviewRegions,
  validRing,
} from "../marina-review-editor.js";
import { inMarinaMinimumArea, scoringArea } from "../marina-stop-lanes.js";

test("published overlays share the validated Marina placement and scoring ring", () => {
  assert.equal(published.placement, placement.record.record_id);
  const [scoring, ...crosswalks] = marinaReviewRegions();
  assert.ok(validRing(scoring.corners));
  const labels = new Set(published.crosswalks.map(({ label }) => label));
  assert.ok(labels.has("Broderick approach"));
  assert.ok(labels.has("Marina Boulevard crossing"));
  assert.equal(crosswalks.length, published.crosswalks.length);
  assert.ok(crosswalks.every(({ corners }) => validRing(corners)));
  assert.ok(scoring.corners.every(([x, y]) => inMarinaMinimumArea({ x, y })));
});

test("both public crosswalks have measured white paint and separate edit outlines", () => {
  for (const crossing of published.crosswalks) {
    assert.ok(crossing.paint.length > 2);
    for (const stroke of crossing.paint) {
      assert.equal(stroke.length, 5);
      assert.ok(stroke.every(Number.isFinite));
      assert.ok(stroke[4] > 0);
    }
  }
  assert.equal(marinaCrosswalkPaint().length, 17);
  assert.equal(
    marinaReviewRegions(undefined, { showCrosswalks: false }).length,
    1,
  );
});

test("geometry accepts inserted edge points and rejects invalid outlines", () => {
  assert.ok(
    validRing([
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]),
  );
  assert.ok(
    !validRing([
      [0, 0],
      [2, 2],
      [2, 0],
      [0, 2],
    ]),
  );
  assert.ok(
    !validRing([
      [0, 0],
      [1, 0],
      [1, 0],
      [0, 2],
    ]),
  );
  assert.ok(
    !validRing([
      [0, 0],
      [1, 0],
      [2, 0],
    ]),
  );
  assert.ok(
    !validRing([
      [0, 0],
      [1, 0],
      [NaN, 2],
    ]),
  );
});

test("moving a scoring vertex changes membership independently of clearing paint", () => {
  const draft = {
    ...published,
    scoring: [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ],
    crosswalks: [],
  };
  const sample = { x: 2.5, y: 1 };
  assert.ok(!scoringArea(draft.scoring)(sample));
  draft.scoring[1][0] = 4;
  assert.ok(scoringArea(draft.scoring)(sample));
  assert.equal(marinaReviewRegions(draft).length, 1);
});
