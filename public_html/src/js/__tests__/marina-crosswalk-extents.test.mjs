import assert from "node:assert/strict";
import { test } from "node:test";
import geometry from "../marina-review-geometry.json" with { type: "json" };
import {
  crosswalkExtents,
  resizeCrosswalk,
} from "../marina-crosswalk-extents.js";

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
}

test("edits each edge relative to the same intersection origin", () => {
  for (const crossing of geometry.crosswalks) {
    const original = crosswalkExtents(crossing);
    const directions = { left: -1, right: 1, up: 1, down: -1 };
    for (const [edge, direction] of Object.entries(directions)) {
      const next = { ...original, [edge]: original[edge] + direction };
      const changed = resizeCrosswalk(crossing, next);
      const projected = crosswalkExtents(changed);
      for (const key of Object.keys(next)) near(projected[key], next[key]);
      assert.equal(changed.id, crossing.id);
      assert.equal(changed.paint.length, crossing.paint.length);
      assert.equal(crossing, resizeCrosswalk(crossing, original));
    }
  }
});

test("resizing keeps all paint bars parallel with equal width and pitch", () => {
  const crossing = geometry.crosswalks[1];
  const frame = crosswalkExtents(crossing);
  const { paint } = resizeCrosswalk(crossing, {
    ...frame,
    left: frame.left - 2,
    up: frame.up + 3,
  });
  const [x0, y0, x1, y1, width] = paint[0];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const stepX = paint[1][0] - x0;
  const stepY = paint[1][1] - y0;
  assert.ok(width > crossing.paint[0][4]);
  for (const [i, [a, b, c, d, barWidth]] of paint.entries()) {
    near(c - a, dx, 0.003);
    near(d - b, dy, 0.003);
    near(a, x0 + i * stepX, 0.016);
    near(b, y0 + i * stepY, 0.016);
    assert.equal(barWidth, width);
  }
});

test("inverted, collapsed and empty bounds are rejected", () => {
  const crossing = geometry.crosswalks[0];
  const extents = crosswalkExtents(crossing);
  assert.equal(
    resizeCrosswalk(crossing, { ...extents, left: extents.right }),
    null,
  );
  assert.equal(
    resizeCrosswalk(crossing, { ...extents, up: extents.down - 1 }),
    null,
  );
  assert.equal(resizeCrosswalk(crossing, { ...extents, right: NaN }), null);
});
