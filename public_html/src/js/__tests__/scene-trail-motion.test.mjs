import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildTrailSegments, TrackVisual } from "../scene-player.js";
import { interpolateTrackPositions } from "../scene-trail-motion.js";
import * as THREE from "three";

const track = { id: "car", bx: 2, by: 5, x: 10, y: 7, z: 0, spd: 6, bh: 2 };
const first = { f: 100, t: 20_000, tr: [track] };
const end = { ...track, bx: 7, by: 3, x: 20, bh: -2 };
const second = { f: 101, t: 120_000, tr: [end] };

function positionAt(right = second, left = first, us = 45_000, mask) {
  return interpolateTrackPositions(left, right, us, mask)?.get(track.id);
}

function history(left, right, mask) {
  return buildTrailSegments(
    [left, right],
    [track.id],
    mask,
    undefined,
    false,
    null,
    null,
    false,
    { fullRate: true },
  ).get(track.id);
}

describe("opt-in interpolation on consecutive rotations", () => {
  test("weights the same box anchor by capture time and keeps recorded rows intact", () => {
    assert.deepEqual(positionAt(), { bx: 3.25, by: 4.5 });
    assert.equal(first.tr[0].x, 10);
    assert.equal(first.tr[0].bh, 2);
    assert.equal(positionAt(second, first, first.t), undefined);
    assert.equal(positionAt(second, first, second.t), undefined);
    assert.equal(history(first, second).at(-1).toUs, second.t);
  });

  test("uses position only when both rows use that fallback", () => {
    const fallback = { ...track, bx: undefined, by: undefined };
    const endpoint = { ...fallback, x: 14, y: 5 };
    assert.deepEqual(
      positionAt({ ...second, tr: [endpoint] }, { ...first, tr: [fallback] }),
      { x: 11, y: 6.5 },
    );
    assert.equal(positionAt({ ...second, tr: [endpoint] }), undefined);
  });

  for (const [name, change] of Object.entries({
    "missing rotation": { f: 102 },
    "long gap": { t: 145_001 },
    "missing track": { tr: [] },
    "predicted coast": { tr: [{ ...end, coasted: true }] },
    "inferred occlusion": { tr: [{ ...end, support: "occluded_inferred" }] },
    "duplicate ID": { tr: [end, end] },
    "source change": { tr: [{ ...end, source_id: "other" }] },
    "revision change": { tr: [{ ...end, estimate_revision: "next" }] },
    "replay fragment change": { tr: [{ ...end, replayFragmentId: "other" }] },
    "position fallback": { tr: [{ ...end, bx: undefined }] },
  })) {
    test(`does not interpolate or join history across a ${name}`, () => {
      const right = { ...second, ...change };
      assert.equal(positionAt(right), undefined);
      assert.deepEqual(history(first, right), []);
    });
  }

  test("cannot draw a trail through a masked endpoint or a building", () => {
    for (const mask of [
      { hides: (row) => row === end, crosses: () => false },
      { hides: () => false, crosses: () => true },
    ]) {
      assert.equal(positionAt(second, first, 45_000, mask), undefined);
      assert.deepEqual(history(first, second, mask), []);
    }
  });

  test("keeps a dashed tip alongside the recorded ribbon and clears it at an anchor", () => {
    const scene = new THREE.Scene();
    const visual = new TrackVisual(scene, 0xff6622);
    const display = { ...track, ...positionAt() };
    visual.update(display);
    const tip = {
      style: "interpolated",
      points: [
        [track.bx, 0.05, -track.by],
        [display.bx, 0.05, -display.by],
      ],
    };
    visual.setTrailSegments([tip]);
    const line = visual.segmentLines.get("interpolated");
    assert.equal(line.material.isLineDashedMaterial, true);
    assert.equal(
      line.geometry.attributes.position.getX(1),
      visual.fill.position.x,
    );
    const section = {
      left: [2, 0.02, -5],
      right: [3, 0.02, -5],
      t: first.t,
      colour: 0xff6622,
    };
    const segments = [{ section: [section, { ...section, t: second.t }] }];
    visual.setVehicleRibbon(segments, second.t, undefined, tip);
    assert.equal(line.geometry.drawRange.count, 2);
    visual.setVehicleRibbon(segments, second.t);
    assert.equal(line.geometry.drawRange.count, 0);
    visual.dispose(scene);
  });
});
