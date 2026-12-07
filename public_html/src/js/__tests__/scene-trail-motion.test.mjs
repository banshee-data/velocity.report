import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildTrailSegments, TrackVisual } from "../scene-player.js";
import {
  heldTrackSpeeds,
  interpolateTrackPositions,
} from "../scene-trail-motion.js";
import {
  groundRibbonSection,
  sampleGroundRibbon,
} from "../scene-vehicle-ribbon.js";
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

describe("speed captions on frames without an observed speed", () => {
  const coasted = { ...track, coasted: true, spd: 99 };
  const frame = (index, tracks = [coasted]) => ({
    f: first.f + index,
    t: first.t + index * 100_000,
    tr: tracks,
  });

  test("holds the nearest observation for half a second of replay time", () => {
    const frames = [first, frame(1), frame(2), frame(3), frame(4), frame(5)];
    const last = frames.at(-1);
    assert.equal(heldTrackSpeeds(last, frames, last.t).get(track.id), 6);
    assert.equal(heldTrackSpeeds(last, frames, last.t + 1).size, 0);
    assert.equal(
      heldTrackSpeeds(frames[1], frames, frames[1].t).get(track.id),
      6,
    );
    assert.equal(heldTrackSpeeds(first, frames, first.t).size, 0);
  });

  test("holds a supported zero on stride two and rejects unsupported samples", () => {
    const zero = frame(0, [{ ...track, spd: 0, speed_source: "bumper" }]);
    const carried = frame(2, [{ ...track, spd: 9, speed_source: "coasted" }]);
    const inferred = frame(4, [
      { ...track, spd: 8, support: "occluded_inferred" },
    ]);
    assert.equal(
      heldTrackSpeeds(inferred, [zero, carried], inferred.t, 2).get(track.id),
      0,
    );
    assert.equal(heldTrackSpeeds(inferred, [carried], inferred.t, 2).size, 0);
    const initial = frame(0, [{ ...track, spd: 0 }]);
    assert.equal(heldTrackSpeeds(carried, [initial], carried.t, 2).size, 0);
  });

  test("never fills before the first observation or across track or recording gaps", () => {
    const current = frame(2);
    const later = frame(3, [track]);
    assert.equal(heldTrackSpeeds(current, [later], current.t).size, 0);
    assert.equal(heldTrackSpeeds(current, [first], current.t).size, 0);
    for (const tracks of [
      [],
      [{ ...coasted, id: "other" }],
      [{ ...coasted, replayFragmentId: "other" }],
      [coasted, coasted],
    ]) {
      assert.equal(
        heldTrackSpeeds(current, [first, frame(1, tracks)], current.t).size,
        0,
      );
    }
  });
});

describe("opt-in interpolation on consecutive rotations", () => {
  test("weights the same box anchor by capture time and keeps recorded rows intact", () => {
    assert.deepEqual(positionAt(), { bx: 3.25, by: 4.5 });
    assert.equal(first.tr[0].x, 10);
    assert.equal(first.tr[0].bh, 2);
    assert.equal(positionAt(second, first, first.t), undefined);
    assert.equal(positionAt(second, first, second.t), undefined);
    assert.equal(history(first, second).at(-1).toUs, second.t);
  });

  test("brackets stride-two exports without joining over a skipped sample", () => {
    const retained = { ...second, f: 102, t: 220_000 };
    const midpoint = interpolateTrackPositions(
      first,
      retained,
      120_000,
      null,
      2,
    );
    assert.deepEqual(midpoint.get(track.id), { bx: 4.5, by: 4 });
    assert.equal(
      interpolateTrackPositions(
        first,
        { ...retained, f: 104 },
        120_000,
        null,
        2,
      ),
      null,
    );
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

  test("the line-trail fallback reaches the displayed box", () => {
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
    visual.dispose(scene);
  });

  test("the filled ground ribbon grows to the interpolated box and ages at the playhead", () => {
    const visual = new TrackVisual(new THREE.Scene(), 0xff6622);
    const left = groundRibbonSection(track, first.t);
    const right = groundRibbonSection(end, second.t);
    const midpoint = (cap) =>
      cap.ends[0].map((value, axis) => (value + cap.ends[1][axis]) / 2);
    const older = {
      ...left,
      time: -1_900_000,
      ends: left.ends.map(([x, y, z]) => [x - 5, y, z]),
    };
    for (const us of [45_000, 70_000, 95_000]) {
      const cap = sampleGroundRibbon(left, right, us);
      const rendered = { ...track, ...positionAt(second, first, us) };
      visual.update(rendered);
      const centre = midpoint(cap);
      assert.ok(Math.abs(centre[0] - visual.fill.position.x) < 1e-12);
      assert.ok(Math.abs(centre[2] - visual.fill.position.z) < 1e-12);
      visual.setVehicleRibbon(
        [{ section: [older, left] }, { section: [left, cap] }],
        us,
      );
      const geometry = visual.ribbon.geometry;
      assert.equal(geometry.drawRange.count, 12);
      const positions = geometry.getAttribute("position");
      for (const [vertex, x] of [
        [8, cap.ends[0][0]],
        [10, cap.ends[1][0]],
      ])
        assert.ok(Math.abs(positions.getX(vertex) - x) < 1e-6);
      const alpha = geometry.getAttribute("color");
      assert.equal(alpha.getW(8), 1);
      assert.ok(alpha.getW(2) < 1);
    }
    visual.setVehicleRibbon(
      [{ section: [older, left] }],
      left.time,
      undefined,
      2_020_000,
    );
    assert.equal(visual.ribbon.geometry.drawRange.count, 0);
  });

  test("a half-turn of the fitted box keeps the ribbon cap wide and centred", () => {
    const left = groundRibbonSection({ ...track, bh: 0, w: 2 }, first.t);
    const right = groundRibbonSection({ ...end, bh: Math.PI, w: 2 }, second.t);
    const cap = sampleGroundRibbon(left, right, 70_000);
    assert.ok(
      Math.abs(Math.abs(cap.ends[1][2] - cap.ends[0][2]) - 1.2) < 1e-12,
    );
    assert.ok(Math.abs((cap.ends[0][2] + cap.ends[1][2]) / 2 + 4) < 1e-12);
  });
});
