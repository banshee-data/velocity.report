import assert from "node:assert/strict";
import { test } from "node:test";
import published from "../marina-review-geometry.js";
import placement from "../../scenes/marina-broderick/assets/placement.json" with { type: "json" };
import {
  curveOutlineEdge,
  marinaCrosswalkPaint,
  marinaReviewRegions,
  outlineFromSegments,
  outlineSegments,
  paintFromSegments,
  validRing,
} from "../marina-review-editor.js";
import { inMarinaMinimumArea, scoringArea } from "../marina-stop-lanes.js";

test("editable line JSON round-trips the scoring and paint source format", () => {
  const segments = JSON.parse(
    JSON.stringify(outlineSegments(published.scoring)),
  );
  assert.deepEqual(outlineFromSegments(segments), published.scoring);
  segments[1].from[0] += 0.5;
  assert.throws(() => outlineFromSegments(segments), /next segment/);
  assert.throws(() => outlineFromSegments([null]), /segment/);
  const rows = published.crosswalks[0].paint;
  const paint = rows.map(([a, b, c, d, width]) => ({
    from: [a, b],
    to: [c, d],
    width,
  }));
  assert.deepEqual(paintFromSegments(paint), rows);
  assert.throws(
    () => paintFromSegments([{ ...paint[0], width: 0 }]),
    /positive width/,
  );
});

test("bending an outline edge through a point keeps its neighbours joined", () => {
  const outline = [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ];
  const curved = curveOutlineEdge(outline, 3, [-2, 2]);
  assert.deepEqual(curved.slice(0, 4), outline);
  assert.deepEqual(curved[6], [-2, 2]);
  assert.equal(curved.length, 9);
  assert.deepEqual(outlineFromSegments(outlineSegments(curved)), curved);
});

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

test("both sourced scoring curves retain their finer geometry", () => {
  const { curves, feature_id } = published.scoring_source;
  assert.equal(feature_id, published.crosswalks[0].id);
  assert.equal(published.scoring.length, 35);
  for (const [i, start, segments, source] of [
    [0, 3, 15, "datasf:emxt-b6yg/4789"],
    [1, 21, 12, "datasf:emxt-b6yg/2072"],
  ]) {
    assert.deepEqual(curves[i], { source, edges: segments });
    const curve = published.scoring.slice(start, start + segments + 1);
    const [[x, y], [endX, endY]] = [curve[0], curve.at(-1)];
    const chord = Math.hypot(endX - x, endY - y);
    assert.ok(
      curve.some(
        ([px, py]) =>
          Math.abs((endX - x) * (py - y) - (endY - y) * (px - x)) / chord > 0.5,
      ),
    );
    assert.ok(
      curve
        .slice(1)
        .every(([x, y], i) => Math.hypot(x - curve[i][0], y - curve[i][1]) < 1),
    );
  }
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
