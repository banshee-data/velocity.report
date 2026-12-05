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

test("each public crossing has uniformly spaced, parallel stripes of one width", () => {
  const byLabel = new Map(
    published.crosswalks.map(({ label, paint }) => [label, paint]),
  );
  for (const [label, count, width] of [
    ["Broderick approach", 7, 0.65],
    ["Marina Boulevard crossing", 12, 0.75],
  ]) {
    const paint = byLabel.get(label);
    assert.equal(paint.length, count);
    const [x, y, endX, endY] = paint[0];
    const dx = endX - x;
    const dy = endY - y;
    const length = Math.hypot(dx, dy);
    const pitch = Math.hypot(paint[1][0] - x, paint[1][1] - y);
    assert.ok(pitch > width);
    // The export rounds sensor coordinates to the nearest millimetre.
    const tolerance = 0.002;
    for (let i = 0; i < paint.length; i++) {
      const [x0, y0, x1, y1, stripeWidth] = paint[i];
      assert.ok(paint[i].every(Number.isFinite));
      assert.equal(stripeWidth, width);
      assert.ok(Math.hypot(x1 - x0 - dx, y1 - y0 - dy) <= tolerance);
      const along = ((x0 - x) * dx + (y0 - y) * dy) / length;
      assert.ok(Math.abs(along) <= tolerance);
      if (i > 0) {
        const [previousX, previousY] = paint[i - 1];
        const pitchToPrevious = Math.hypot(x0 - previousX, y0 - previousY);
        assert.ok(Math.abs(pitchToPrevious - pitch) <= tolerance);
      }
    }
  }
  assert.equal(marinaCrosswalkPaint().length, 19);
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
