// Tests for the trail-reconstruction pieces of the scene player. TrackVisual
// builds real three.js scene-graph objects (BufferGeometry, materials) but
// none of it needs a WebGLRenderer or a DOM, so it runs fine under plain Node.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";

import {
  TrackVisual,
  buildTrailSegments,
  pickTrackAt,
  buildRegionRing,
  createTeardown,
  dampTrackLabel,
  buildTrailHistories,
  pointerToNDC,
  projectTrackLabel,
  projectTrackRoofCorners,
  sceneGroundToENU,
  sceneTrailPoint,
  SPEED_BAND_DIM_OPACITY,
  speedBandOpacity,
  speedBandTracks,
  speedMilestoneMarks,
} from "../scene-player.js";
import { toSceneY } from "../scene-coords.js";
import { SCENE_COLOURS, surveyTrackColour } from "../scene-colours.js";
import { horizonBasis } from "../scene-horizon.js";
import { createTrackGrounding } from "../scene-track-box.js";
import {
  EXTREME_SPEED_PULSE_SECONDS,
  extremeSpeedPulse,
  groundRibbonSection,
} from "../scene-vehicle-ribbon.js";
import { MPS_TO_MPH } from "../survey-model.js";
import { replaySampleSpeedBand } from "../survey-track-speed.js";

describe("sceneTrailPoint", () => {
  // The scene format's z is the box's base (the cluster's lowest return),
  // not its centre, so the trail sits just above z itself. The player used
  // to subtract half the box height here, which put the trail h/2 below the
  // base and moved it every time the box's height changed.
  test("applies the ENU->scene transform and sits just above the base", () => {
    const p = sceneTrailPoint({ x: 3, y: 5, z: -2, h: 2 });
    assert.equal(p[0], 3, "east stays x");
    assert.equal(
      p[1],
      toSceneY(-2) + 0.05,
      "up becomes y, just above the base",
    );
    assert.equal(p[2], -5, "north becomes -z");
  });

  test("does not move when the box height changes", () => {
    const tall = sceneTrailPoint({ x: 0, y: 0, z: -2, h: 2 });
    const short = sceneTrailPoint({ x: 0, y: 0, z: -2, h: 1.5 });
    assert.equal(tall[1], short[1], "same base, same trail height");
  });

  test("a track with no height is placed like any other", () => {
    const p = sceneTrailPoint({ x: 0, y: 0, z: 1 });
    assert.equal(p[1], 1 + 0.05);
  });
});

test("zooming out keeps crowded labels at their boxes' roof anchors", () => {
  const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 1, 200);
  camera.position.z = 50;
  camera.updateMatrixWorld();

  const scene = new THREE.Scene();
  const left = new TrackVisual(scene, 0xff6622);
  const right = new TrackVisual(scene, 0xff6622);
  const box = { x: 0, y: 0, z: 0, h: 2, l: 3, w: 1 };
  left.update(box);
  right.update({ ...box, x: 0.25 });

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  assert.ok(projectTrackLabel(a, left.edges, camera));
  assert.ok(projectTrackLabel(b, right.edges, camera));
  assert.equal(a.x, 0);
  assert.equal(a.y, 0.02);
  assert.equal(b.x, 0.0025);
  assert.equal(b.y, a.y, "both labels keep the same height");
  assert.equal(projectTrackLabel(b, right.edges, camera), true);
  right.edges.position.x = 200;
  assert.equal(projectTrackLabel(b, right.edges, camera), false);
  left.dispose(scene);
  right.dispose(scene);
});

test("emoji corners are actual roof vertices when the camera is tilted", () => {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
  camera.position.set(8, 5, 12);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld();
  const scene = new THREE.Scene();
  const visual = new TrackVisual(scene, 0x10b981);
  visual.update({ x: 0, y: 0, z: 0, l: 5, w: 2, h: 2, bh: 0.3 });
  scene.updateMatrixWorld(true);
  const roof = [
    [-0.5, 0.5, -0.5],
    [-0.5, 0.5, 0.5],
    [0.5, 0.5, -0.5],
    [0.5, 0.5, 0.5],
  ]
    .map((point) =>
      visual.edges.localToWorld(new THREE.Vector3(...point)).project(camera),
    )
    .sort((a, b) => a.x - b.x);
  const { left, right } = projectTrackRoofCorners(visual.edges, camera);
  assert.deepEqual(left, { x: roof[0].x, y: roof[0].y });
  assert.deepEqual(right, { x: roof[3].x, y: roof[3].y });
  assert.notEqual(left.y, right.y);
  visual.dispose(scene);
});

test("Chase labels soften roof jitter by elapsed time and cap their lag", () => {
  const anchor = { x: 100, y: 100, time: 0 };
  assert.equal(dampTrackLabel(anchor, 106, 100, 16), true);
  assert.ok(anchor.x > 100 && anchor.x < 102);

  const singleDraw = { x: 100, y: 100, time: 0 };
  dampTrackLabel(anchor, 106, 100, 32);
  dampTrackLabel(singleDraw, 106, 100, 32);
  assert.deepEqual(anchor, singleDraw);

  const roof = { x: 250, y: 240 };
  assert.equal(dampTrackLabel(anchor, roof.x, roof.y, 48), true);
  assert.ok(Math.hypot(anchor.x - roof.x, anchor.y - roof.y) <= 8);
  assert.ok(roof.y - anchor.y <= 3);
  assert.equal(dampTrackLabel(anchor, roof.x, roof.y, 600), false);
  assert.deepEqual(anchor, { ...roof, time: 600 });
});

test("speed marks persist and only the corresponding threshold pulses", () => {
  const hit = { nearZeroIntervals: [[10, 18]], highAt: 3, extremeAt: 5 };
  const still = {
    nearZero: "✅",
    warning: "⚠️",
    nearZeroScale: 1,
    warningScale: 1,
  };
  assert.deepEqual(speedMilestoneMarks(hit, 0), still);
  assert.deepEqual(speedMilestoneMarks(hit, 3.25), still);
  assert.equal(speedMilestoneMarks(hit, 5.25).warningScale, 1.5);
  assert.deepEqual(speedMilestoneMarks(hit, 6.25), still);
  assert.equal(speedMilestoneMarks(hit, 12).nearZeroScale, 1.6);
  assert.equal(speedMilestoneMarks(hit, 18).nearZeroScale, 1.6);
  assert.ok(speedMilestoneMarks(hit, 19).nearZeroScale > 1);
  assert.deepEqual(speedMilestoneMarks(hit, 21), still);
  assert.deepEqual(speedMilestoneMarks(hit, 15, true), still);

  const high = { highAt: 0 };
  assert.equal(speedMilestoneMarks(high, 0).warning, "⚠️");
  assert.equal(speedMilestoneMarks(high, 0.25).warningScale, 1.5);
  const briefNearZeroReading = { nearZeroIntervals: [[0, 0]] };
  assert.ok(speedMilestoneMarks(briefNearZeroReading, 2).nearZeroScale > 1);
  assert.equal(speedMilestoneMarks(briefNearZeroReading, 3.7).nearZeroScale, 1);
});

describe("buildTrailHistories", () => {
  test("distributes samples per track, one pass over the frames", () => {
    const frames = [
      { t: 0, tr: [{ id: "a", x: 0, y: 0, z: 0, h: 1 }] },
      {
        t: 1,
        tr: [
          { id: "a", x: 1, y: 0, z: 0, h: 1 },
          { id: "b", x: 5, y: 0, z: 0, h: 1 },
        ],
      },
    ];
    const byTrack = buildTrailHistories(frames, ["a", "b"]);
    assert.equal(byTrack.get("a").length, 2);
    assert.equal(byTrack.get("b").length, 1);
  });

  test("ignores tracks not in the requested id set", () => {
    const frames = [{ t: 0, tr: [{ id: "gone", x: 0, y: 0, z: 0 }] }];
    const byTrack = buildTrailHistories(frames, ["a"]);
    assert.equal(byTrack.get("a").length, 0);
    assert.equal(byTrack.has("gone"), false);
  });

  test("returns an empty array, not undefined, for a track with no samples", () => {
    const byTrack = buildTrailHistories([], ["a"]);
    assert.deepEqual(byTrack.get("a"), []);
  });
});

describe("TrackVisual box placement", () => {
  // Compare actual scene-graph corners with an independently rotated ENU
  // rectangle. Axis-aligned boxes alone cannot expose mirrored yaw because
  // a rectangle has the same footprint after a half-turn.
  for (const degrees of [
    0, 45, -45, 90, 135, -135, 180, 23, -67, 181, -181, 383,
  ]) {
    test(`maps the full box footprint at ${degrees} degrees`, () => {
      const yaw = (degrees * Math.PI) / 180;
      const t = {
        x: 90,
        y: 80,
        bx: 3,
        by: 7,
        z: -2,
        l: 6,
        w: 2,
        h: 3,
        bh: yaw,
      };
      const visual = new TrackVisual(new THREE.Scene(), 0x00ff00);
      visual.update(t);
      for (const obj of [visual.fill, visual.edges]) {
        obj.updateMatrixWorld(true);
        for (const u of [-0.5, 0.5]) {
          for (const v of [-0.5, 0.5]) {
            for (const up of [-0.5, 0.5]) {
              const actual = obj.localToWorld(new THREE.Vector3(u, up, v));
              // Local +Z is south, so the ENU width coordinate is -v*w.
              const east =
                t.bx + u * t.l * Math.cos(yaw) + v * t.w * Math.sin(yaw);
              const north =
                t.by + u * t.l * Math.sin(yaw) - v * t.w * Math.cos(yaw);
              const expected = new THREE.Vector3(
                east,
                t.z + (up + 0.5) * t.h,
                -north,
              );
              assert.ok(
                actual.distanceTo(expected) < 1e-9,
                `${obj.type} corner follows ENU yaw`,
              );
            }
          }
        }
      }
      visual.dispose(visual.fill.parent);
    });
  }

  test("heading fallback preserves yaw and a zero box heading takes precedence", () => {
    const visual = new TrackVisual(new THREE.Scene(), 0x00ff00);
    for (const [headings, yaw] of [
      [{ hdg: -0.7 }, -0.7],
      [{ bh: null, hdg: 0.4 }, 0.4],
      [{ bh: 0, hdg: 0.8 }, 0],
      [{}, 0],
    ]) {
      visual.update({ x: 0, y: 0, z: 0, l: 5, w: 2, h: 1, ...headings });
      for (const obj of [visual.fill, visual.edges]) {
        const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(obj.quaternion);
        assert.ok(
          axis.distanceTo(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))) <
            1e-9,
        );
      }
    }
    visual.dispose(visual.fill.parent);
  });

  test("published Embarcadero and Lombard box axes retain their stored velocity alignment", () => {
    // Bounded numerical cases from the published chunks, not raw recordings.
    // Provenance and interpretation: docs/lidar/operations/scene-player-yaw.md.
    for (const { bh, vx, vy, minGap, maxGap } of [
      { bh: 2.383, vx: -3.54, vy: 3.57, minGap: 1.7, maxGap: 1.9 },
      { bh: -2.132, vx: -3.53, vy: -4.42, minGap: 6.4, maxGap: 6.6 },
    ]) {
      const visual = new TrackVisual(new THREE.Scene(), 0x00ff00);
      visual.update({ x: 0, y: 0, z: 0, l: 4.3, w: 1.7, h: 1.4, bh });
      const velocity = new THREE.Vector3(vx, 0, -vy).normalize();
      for (const obj of [visual.fill, visual.edges]) {
        const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(obj.quaternion);
        const gap =
          (Math.acos(Math.min(1, Math.abs(axis.dot(velocity)))) * 180) /
          Math.PI;
        assert.ok(gap > minGap && gap < maxGap, `axis/velocity gap ${gap}`);
      }
      visual.dispose(visual.fill.parent);
    }
  });

  test("draws a published box centre, not the tracked position", () => {
    const visual = new TrackVisual(new THREE.Scene(), 0x00ff00);
    visual.update({
      x: 10,
      y: 4,
      z: 1,
      bx: 11.5,
      by: 3,
      l: 4.5,
      w: 1.8,
      h: 1.5,
      bh: 0,
    });
    assert.equal(visual.edges.position.x, 11.5, "east is the box centre's");
    assert.equal(visual.edges.position.z, -3, "north is the box centre's");
  });

  test("draws a legacy box, which has no centre of its own, at the track", () => {
    const visual = new TrackVisual(new THREE.Scene(), 0x00ff00);
    visual.update({ x: 10, y: 4, z: 1, l: 4.5, w: 1.8, h: 1.5, bh: 0 });
    assert.equal(visual.edges.position.x, 10);
    assert.equal(visual.edges.position.z, -4);
  });

  test("draws the box with its base at z, not its centre", () => {
    // z is the cluster's lowest return, so a 2 m tall box at z = -2 stands
    // from -2 up to 0. Centring the unit geometry on z sank it to -3..-1,
    // and put the trail a further metre below where the data said the base
    // was. Fill and edges are placed by the same code, so both are checked.
    const visual = new TrackVisual(new THREE.Scene(), 0x00ff00);
    const t = { x: 0, y: 0, z: -2, l: 4.5, w: 1.8, h: 2, bh: 0 };
    visual.update(t);
    for (const obj of [visual.fill, visual.edges]) {
      const box = new THREE.Box3().setFromObject(obj);
      assert.ok(Math.abs(box.min.y - toSceneY(-2)) < 1e-6, "base at z");
      assert.ok(
        Math.abs(box.max.y - (toSceneY(-2) + 2)) < 1e-6,
        "top at z + h",
      );
    }
    assert.equal(
      visual.edges.position.y,
      toSceneY(-2) + 1,
      "the object's position is the box centre, which labels hang from",
    );
    const trail = sceneTrailPoint(t);
    assert.equal(trail[1], toSceneY(-2) + 0.05, "trail just above the base");
  });

  test("the box's base does not move when only its height changes", () => {
    const visual = new TrackVisual(new THREE.Scene(), 0x00ff00);
    const bases = [1.5, 2].map((h) => {
      visual.update({ x: 0, y: 0, z: -2, l: 4.5, w: 1.8, h, bh: 0 });
      return new THREE.Box3().setFromObject(visual.fill).min.y;
    });
    assert.ok(Math.abs(bases[0] - bases[1]) < 1e-6, "same z, same base");
  });
});

describe("TrackVisual trail buffer", () => {
  function fresh() {
    const scene = new THREE.Scene();
    return { scene, visual: new TrackVisual(scene, 0x00ff00) };
  }

  // Regression test: a brand-new track (or trails toggled off) calls
  // setTrail([]) before any non-empty call has ever run. _ensureTrailCapacity
  // used to skip creating the position attribute entirely when the requested
  // count was <= the starting capacity of 0, so setTrail's very next line —
  // reading trailGeo.attributes.position.array — threw
  // "Cannot read properties of undefined (reading 'array')". Caught by
  // exercising the toggle in a real browser; this pins it so it can't return.
  test("setTrail([]) on a freshly-constructed track does not throw", () => {
    const { visual } = fresh();
    assert.doesNotThrow(() => visual.setTrail([]));
    assert.equal(visual.trailPoints.length, 0);
  });

  test("setTrail grows the buffer, then shrinks back to empty without throwing", () => {
    const { visual } = fresh();
    visual.setTrail([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ]);
    assert.equal(visual.trailPoints.length, 3);
    assert.doesNotThrow(() => visual.setTrail([]));
    assert.equal(visual.trailPoints.length, 0);
  });

  test("a trail of 1 point is not visible; 2 or more is", () => {
    const { visual } = fresh();
    visual.setVisible(true);
    visual.setTrailVisible(true);

    visual.setTrail([[0, 0, 0]]);
    assert.equal(visual.trail.visible, false, "a single point draws no line");

    visual.setTrail([
      [0, 0, 0],
      [1, 0, 0],
    ]);
    assert.equal(visual.trail.visible, true);
  });

  test("boxes off hides the trail without discarding the trails preference", () => {
    const { visual } = fresh();
    visual.setVisible(true);
    visual.setTrailVisible(true);
    visual.setTrail([
      [0, 0, 0],
      [1, 0, 0],
    ]);
    assert.equal(visual.trail.visible, true);

    visual.setVisible(false);
    assert.equal(visual.trail.visible, false, "boxes off hides the trail too");

    visual.setVisible(true);
    assert.equal(
      visual.trail.visible,
      true,
      "re-enabling boxes restores the trails preference, not a forced-off state",
    );
  });

  test("the trails toggle alone hides the trail while boxes stay visible", () => {
    const { visual } = fresh();
    visual.setVisible(true);
    visual.setTrailVisible(true);
    visual.setTrail([
      [0, 0, 0],
      [1, 0, 0],
    ]);

    visual.setTrailVisible(false);
    assert.equal(visual.trail.visible, false);
    assert.equal(visual.edges.visible, true, "boxes are a separate concern");
  });
});

describe("pointer picking geometry", () => {
  // The operator tools select tracks and mark ground positions by clicking,
  // so these two conversions decide whether a click lands where it looks.

  const rect = { left: 100, top: 50, width: 800, height: 400 };

  test("centre of the canvas is the origin of device coordinates", () => {
    const ndc = pointerToNDC(100 + 400, 50 + 200, rect);
    assert.ok(Math.abs(ndc.x) < 1e-9);
    assert.ok(Math.abs(ndc.y) < 1e-9);
  });

  test("device coordinates flip vertically but not horizontally", () => {
    // Getting this backwards silently picks the wrong object rather than
    // failing, which is why it is pinned.
    const topLeft = pointerToNDC(rect.left, rect.top, rect);
    assert.deepEqual(topLeft, { x: -1, y: 1 }, "top-left is (-1, +1)");

    const bottomRight = pointerToNDC(
      rect.left + rect.width,
      rect.top + rect.height,
      rect,
    );
    assert.deepEqual(bottomRight, { x: 1, y: -1 }, "bottom-right is (+1, -1)");
  });

  test("the canvas offset on the page is subtracted", () => {
    // A click at the page origin is outside a canvas inset from it.
    const ndc = pointerToNDC(0, 0, rect);
    assert.ok(ndc.x < -1, "left of the canvas");
    assert.ok(ndc.y > 1, "above the canvas");
  });

  test("a ground hit converts back to ENU with north restored", () => {
    // Scene is Y-up with north on -Z; ENU wants north back on +Y, so the
    // round trip through toSceneZ has to negate.
    assert.deepEqual(sceneGroundToENU({ x: 12, y: -3, z: -7 }), {
      x: 12,
      y: 7,
    });
    assert.deepEqual(sceneGroundToENU({ x: -4, y: 0, z: 9 }), {
      x: -4,
      y: -9,
    });
  });
});

describe("region markers", () => {
  test("sits flat on the ground at the region centre, in scene coordinates", () => {
    const ring = buildRegionRing(
      { center_x: 10, center_y: 4, radius_m: 3 },
      -1.5,
    );

    assert.equal(ring.position.x, 10, "east stays x");
    assert.equal(ring.position.z, -4, "north becomes -z");
    assert.ok(
      ring.position.y > -1.5 && ring.position.y < -1.4,
      "lifted just clear of the ground rather than z-fighting it",
    );
    assert.ok(
      Math.abs(ring.rotation.x + Math.PI / 2) < 1e-9,
      "laid flat, not standing up facing the camera",
    );
  });

  test("is an open ring, so it does not read as sensor returns", () => {
    const ring = buildRegionRing({ center_x: 0, center_y: 0, radius_m: 2 }, 0);
    const { innerRadius, outerRadius } = ring.geometry.parameters;
    assert.ok(innerRadius > 0, "a filled disc would look like a detection");
    assert.equal(outerRadius, 2, "outer edge is the stated radius");
  });

  test("a missing or zero radius still draws something findable", () => {
    // A region saved without a radius is a review record with a position; it
    // should not vanish silently.
    for (const region of [
      { center_x: 1, center_y: 1 },
      { center_x: 1, center_y: 1, radius_m: 0 },
      { center_x: 1, center_y: 1, radius_m: null },
    ]) {
      const ring = buildRegionRing(region, 0);
      assert.ok(ring.geometry.parameters.outerRadius >= 0.25);
    }
  });

  test("a non-finite centre does not produce NaN geometry", () => {
    // A NaN position silently removes the mesh from the scene rather than
    // drawing anywhere, so it has to be coerced, not passed through.
    const ring = buildRegionRing(
      { center_x: undefined, center_y: "x", radius_m: 1 },
      0,
    );
    assert.ok(Number.isFinite(ring.position.x));
    assert.ok(Number.isFinite(ring.position.z));
    assert.equal(Math.abs(ring.position.x), 0);
    assert.equal(Math.abs(ring.position.z), 0);
  });
});

describe("createTeardown", () => {
  test("aborts its signal, so a listener bound to it stops firing", () => {
    const teardown = createTeardown();
    const target = new EventTarget();
    let calls = 0;
    target.addEventListener("ping", () => calls++, { signal: teardown.signal });
    target.dispatchEvent(new Event("ping"));
    teardown.dispose();
    target.dispatchEvent(new Event("ping"));
    assert.equal(calls, 1, "the listener ran before dispose and not after");
    assert.equal(teardown.signal.aborted, true);
  });

  test("runs cleanups once, newest first, and survives one that throws", () => {
    const teardown = createTeardown();
    const ran = [];
    teardown.onDispose(() => ran.push("renderer"));
    teardown.onDispose(() => {
      throw new Error("already gone");
    });
    teardown.onDispose(() => ran.push("visuals"));
    const warn = console.warn;
    console.warn = () => {};
    try {
      teardown.dispose();
      teardown.dispose();
    } finally {
      console.warn = warn;
    }
    assert.deepEqual(ran, ["visuals", "renderer"]);
  });
});

describe("capture-time trail segments", () => {
  const track = (x, extra = {}) => ({
    id: "a",
    x,
    y: 2,
    z: 0,
    support: "observed",
    ...extra,
  });
  const frame = (t, tr) => ({ t, tr });
  test("uses the same complete published centre as the box", () => {
    assert.deepEqual(sceneTrailPoint(track(1, { bx: 7, by: 8 })), [
      7,
      toSceneY(0) + 0.05,
      -8,
    ]);
    assert.deepEqual(
      sceneTrailPoint(track(1, { bx: 7 })),
      sceneTrailPoint(track(1)),
    );
  });
  test("breaks at missing tracks, capture gaps and backwards time", () => {
    for (const middle of [
      frame(100000, []),
      frame(900000, [track(2)]),
      frame(-1, [track(2)]),
    ]) {
      const frames = [frame(0, [track(1)]), middle, frame(2000000, [track(3)])];
      assert.equal(buildTrailSegments(frames, ["a"]).get("a").length, 0);
    }
  });
  test("keeps the movement threshold for non-survey trails", () => {
    const oneMph = 1 / MPS_TO_MPH;
    const samples = [
      frame(0, [track(0, { c: "car", spd: oneMph })]),
      frame(100000, [track(1, { c: "car", spd: oneMph })]),
      frame(200000, [track(2, { c: "car", spd: oneMph * 0.99 })]),
      frame(300000, [track(3, { c: "car", spd: oneMph })]),
      frame(400000, [track(4, { c: "car", spd: oneMph })]),
    ];
    const build = (length) =>
      buildTrailSegments(samples.slice(0, length), ["a"]).get("a");
    assert.equal(build(2).length, 1);
    assert.deepEqual(build(3), []);
    assert.deepEqual(build(4), []);
    const [edge] = build(5);
    assert.deepEqual(
      edge.points.map((point) => point[0]),
      [3, 4],
    );
  });
  test("keeps a survey car's observed trail through a stop and restart", () => {
    const car = (x, extra = {}) =>
      track(x, { c: "car", bh: 0, hdg: Math.PI, spd: 4, ...extra });
    const samples = [
      frame(0, [car(7)]),
      frame(100000, [car(6)]),
      frame(200000, [car(5, { spd: 0.15, hdg: 0 })]),
      frame(300000, [car(5, { c: "dynamic", spd: 0, hdg: 0 })]),
      frame(400000, [car(5, { c: "pedestrian", spd: 0, hdg: 0 })]),
      frame(500000, [car(4)]),
    ];
    const build = (frames) =>
      buildTrailSegments(frames, ["a"], null, undefined, true).get("a");
    const stopped = build(samples.slice(0, 5));
    assert.equal(stopped.length, 4);
    assert.equal(stopped.at(-1).section[1].mph, 0);
    // The stationary estimate can drop the heading to the box axis.
    assert.deepEqual(
      stopped.at(-1).section[1].ends,
      stopped[1].section[1].ends,
    );
    const resumed = build(samples);
    assert.deepEqual(
      resumed.map(({ section }) => section.map((sample) => sample.time)),
      [
        [0, 100000],
        [100000, 200000],
        [200000, 300000],
        [300000, 400000],
        [400000, 500000],
      ],
    );
    assert.equal(resumed[3].section[1], resumed[4].section[0]);
    assert.deepEqual(build(samples.slice(2, 5)), []);
  });
  test("keeps observed zero-speed samples in stop review without joining predictions", () => {
    const review = (frames) =>
      buildTrailSegments(
        frames,
        ["a"],
        null,
        undefined,
        true,
        null,
        new Set(["a"]),
        true,
      ).get("a");
    const stopped = [
      frame(0, [track(0, { c: "dynamic", spd: 0 })]),
      frame(100000, [track(0, { c: "dynamic", spd: 0 })]),
    ];
    assert.equal(review(stopped).length, 1);
    assert.ok(Number.isFinite(review(stopped)[0].colour));
    assert.deepEqual(
      review([
        ...stopped,
        frame(200000, [track(0, { spd: 0, support: "coasted" })]),
        frame(300000, [track(0, { spd: 0 })]),
      ]),
      [],
    );
  });
  test("keeps the gap when the survey track is missing during a stop", () => {
    const samples = [
      frame(0, [track(0, { c: "car", spd: 4 })]),
      frame(100000, [track(1, { c: "car", spd: 0 })]),
      frame(200000, []),
      frame(300000, [track(2, { c: "car", spd: 0 })]),
      frame(400000, [track(3, { c: "car", spd: 4 })]),
    ];
    const edges = buildTrailSegments(samples, ["a"], null, undefined, true).get(
      "a",
    );
    assert.deepEqual(
      edges.map(({ section }) => section.map((sample) => sample.time)),
      [
        [0, 100000],
        [300000, 400000],
      ],
    );
  });
  test("replaces older geometry on revision, stage, source and anchor changes", () => {
    for (const change of [
      { estimate_revision: "2" },
      { estimate_stage: "final" },
      { source_id: "replay-2" },
      { bx: 5, by: 6 },
    ]) {
      const frames = [
        frame(0, [track(0)]),
        frame(1, [track(1)]),
        frame(2, [track(2, change)]),
        frame(3, [track(3, change)]),
      ];
      const edges = buildTrailSegments(frames, ["a"]).get("a");
      assert.equal(edges.length, 1);
      assert.deepEqual(edges[0].points[0], sceneTrailPoint(track(2, change)));
    }
  });
  test("labels predicted, legacy, provisional and final edges without inventing support", () => {
    for (const [extra, style] of [
      [{ support: "coasted" }, "predicted"],
      [{ support: "" }, "unknown"],
      [{ estimate_stage: "final" }, "final"],
      [{ estimate_stage: "provisional" }, "provisional"],
      [{}, "observed"],
    ]) {
      const edges = buildTrailSegments(
        [frame(0, [track(0, extra)]), frame(1, [track(1, extra)])],
        ["a"],
      ).get("a");
      assert.equal(edges[0].style, style);
    }
  });
  test("seeking reconstructs identical geometry and excludes absent IDs", () => {
    const frames = [
      frame(0, [track(0)]),
      frame(1, [track(1)]),
      frame(2, [track(2)]),
    ];
    const sequential = frames.map((_, i) =>
      buildTrailSegments(frames.slice(0, i + 1), ["a"]).get("a"),
    );
    assert.deepEqual(
      buildTrailSegments(frames, ["a"]).get("a"),
      sequential.at(-1),
    );
    assert.equal(buildTrailSegments(frames, []).size, 0);
  });
  test("invalid points and duplicate samples clear ambiguous geometry", () => {
    for (const tr of [[track(NaN)], [track(1), track(2)]]) {
      assert.deepEqual(
        buildTrailSegments([frame(0, [track(0)]), frame(1, tr)], ["a"]).get(
          "a",
        ),
        [],
      );
    }
  });
  test("mask crossings use published anchors and cannot bridge hidden geometry", () => {
    let anchors;
    const mask = {
      hides: () => false,
      crosses: (a, b) => {
        anchors = [a, b];
        return true;
      },
    };
    const edges = buildTrailSegments(
      [
        frame(0, [track(0, { bx: 3, by: 4 })]),
        frame(1, [track(1, { bx: 5, by: 6 })]),
      ],
      ["a"],
      mask,
    ).get("a");
    assert.deepEqual(anchors, [
      [3, 4],
      [5, 6],
    ]);
    assert.equal(edges.length, 0);
  });
  test("debug highlighting fills even outline-only vehicles and restores their normal fill", () => {
    const scene = new THREE.Scene();
    const visual = new TrackVisual(scene, 0x123456);
    visual.setVisible(true, true);
    assert.equal(visual.fill.visible, false);
    visual.setTrailHighlight(true);
    visual.setOpacity(0.7);
    visual.setVisible(true, true);
    assert.equal(visual.fill.visible, true);
    assert.equal(
      visual.fill.material.color.getHex(),
      SCENE_COLOURS.shortTrailReview,
    );
    assert.equal(visual.fill.material.opacity, 0.78);
    visual.setColour(0xabcdef);
    assert.equal(
      visual.fill.material.color.getHex(),
      SCENE_COLOURS.shortTrailReview,
    );
    visual.setTrailHighlight(false);
    visual.setOpacity(0.7);
    visual.setVisible(true, true);
    assert.equal(visual.fill.material.color.getHex(), 0xabcdef);
    assert.equal(visual.fill.material.depthTest, true);
    assert.equal(visual.fill.visible, false);
    visual.dispose(scene);
  });

  test("homepage trails stay opaque above scenery and restore vector styling", () => {
    const scene = new THREE.Scene();
    const visual = new TrackVisual(scene, 0x123456, {
      foreground: true,
      emphasiseTrails: true,
    });
    visual.setOpacity(0.7);
    assert.ok(Math.abs(visual.trail.material.opacity - 0.49) < 1e-9);
    visual.setSceneryVisible(true);
    assert.equal(visual.trail.material.opacity, 1);
    assert.equal(visual.trail.material.depthTest, false);
    visual.setSceneryVisible(false);
    assert.ok(Math.abs(visual.trail.material.opacity - 0.49) < 1e-9);
    assert.equal(visual.trail.material.depthTest, true);
    visual.dispose(scene);
  });

  test("renders disconnected styled edges, respects toggles and disposes objects", () => {
    const scene = new THREE.Scene();
    const visual = new TrackVisual(scene, 0x123456);
    const segments = [
      {
        style: "predicted",
        points: [
          [0, 0, 0],
          [1, 0, 0],
        ],
      },
      {
        style: "observed",
        points: [
          [3, 0, 0],
          [4, 0, 0],
        ],
      },
    ];
    visual.setTrailSegments(segments);
    const predicted = visual.segmentLines.get("predicted");
    assert.ok(predicted.material.isLineDashedMaterial);
    assert.equal(predicted.geometry.drawRange.count, 2);
    assert.equal(visual.trail.visible, false);
    visual.setTrailVisible(false);
    assert.equal(predicted.visible, false);
    visual.setTrailVisible(true);
    assert.equal(predicted.visible, true);
    visual.setVisible(false);
    assert.equal(predicted.visible, false);
    visual.setVisible(true);
    visual.setOpacity(0.5);
    assert.equal(predicted.material.opacity, 0.35);
    visual.setColour(0xabcdef);
    assert.equal(
      visual.segmentLines.get("observed").material.color.getHex(),
      0xabcdef,
    );
    visual.setTrailSegments(segments, 0xff425a);
    assert.equal(predicted.material.color.getHex(), 0xff425a);
    assert.equal(visual.edges.material.color.getHex(), 0xabcdef);
    visual.setTrailSegments(segments);
    assert.equal(predicted.material.color.getHex(), 0xf59e0b);
    visual.setTrailSegments([]);
    assert.equal(predicted.visible, false);
    visual.dispose(scene);
    assert.equal(scene.children.length, 0);
  });
  test("a foreground box draws and picks ahead of a closer box", () => {
    const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 50);
    camera.position.z = 10;
    camera.updateMatrixWorld();
    const scene = new THREE.Scene();
    const nearer = new TrackVisual(scene, 0x38bdf8);
    nearer.fill.position.z = 2;
    const featured = new TrackVisual(scene, 0x10b981, { foreground: true });
    scene.updateMatrixWorld(true);
    const tracks = new Map([
      ["nearer", nearer],
      ["featured", featured],
    ]);
    const rect = { left: 0, top: 0, width: 200, height: 200 };
    assert.equal(pickTrackAt(tracks, camera, rect, 100, 100), "featured");
    assert.ok(featured.fill.renderOrder > nearer.fill.renderOrder);
    assert.ok(featured.edges.renderOrder > featured.fill.renderOrder);
    assert.equal(featured.fill.material.depthTest, false);
    assert.equal(featured.edges.material.depthTest, false);
    featured.setVisible(false);
    assert.equal(pickTrackAt(tracks, camera, rect, 100, 100), "nearer");
    featured.dispose(scene);
    nearer.dispose(scene);
  });

  test("selects an outlined box and nearby visible trail in screen pixels", () => {
    const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 50);
    camera.position.z = 10;
    camera.updateMatrixWorld();
    const scene = new THREE.Scene();
    const visual = new TrackVisual(scene, 0x86efac);
    visual.fill.position.x = 2;
    visual.setVisible(true, true);
    visual.setTrailSegments([
      {
        style: "observed",
        points: [
          [-4, 1, 0],
          [-2, 1, 0],
        ],
      },
    ]);
    scene.updateMatrixWorld(true);
    const tracks = new Map([["track", visual]]);
    const rect = { left: 10, top: 20, width: 200, height: 200 };
    assert.equal(pickTrackAt(tracks, camera, rect, 130, 120, true), "track");
    assert.equal(pickTrackAt(tracks, camera, rect, 130, 120), null);
    assert.equal(
      pickTrackAt(tracks, camera, rect, 130, 120, false, true),
      "track",
    );
    assert.equal(pickTrackAt(tracks, camera, rect, 80, 114, false, true), null);
    assert.equal(pickTrackAt(tracks, camera, rect, 80, 114, true), "track");
    assert.equal(pickTrackAt(tracks, camera, rect, 80, 118, true), null);
    visual.setTrailVisible(false);
    assert.equal(pickTrackAt(tracks, camera, rect, 80, 114, true), null);
    visual.dispose(scene);
  });
  test("colours unclassified trails from the recorded speed of each edge", () => {
    const scene = new THREE.Scene();
    const visual = new TrackVisual(scene, 0x8899a6);
    const frames = [1, 4.9, 5, 15, 24].map((mph, i) =>
      frame(i * 100_000, [
        track(i, { c: "dynamic", spd: mph / MPS_TO_MPH, support: undefined }),
      ]),
    );
    const segments = buildTrailSegments(
      frames,
      ["a"],
      null,
      undefined,
      true,
      null,
      null,
      true,
    ).get("a");
    visual.setTrailSegments(segments);
    const line = visual.segmentLines.get("unknown");
    assert.ok(line.material.isLineDashedMaterial);
    assert.ok(line.material.vertexColors);
    assert.equal(line.geometry.drawRange.count, 8);
    const attr = line.geometry.getAttribute("color");
    const colours = Array.from({ length: attr.count }, (_, i) =>
      new THREE.Color().fromBufferAttribute(attr, i).getHex(),
    );
    assert.deepEqual(
      colours,
      [
        0x10b981, 0x10b981, 0x10b981, 0x10b981, 0x06b6d4, 0x06b6d4, 0xf59e0b,
        0xf59e0b,
      ],
    );
    visual.dispose(scene);
  });
});

describe("speed-band highlight", () => {
  const summary = {
    vehicle_speed: {
      histogram: [
        { start_mph: 5, count: 1 },
        { start_mph: 10, count: 0 },
        { start_mph: 20, count: 2 },
      ],
      track_peaks: [
        { id: "a", mph: 10, start_mph: 5 },
        { id: "b", mph: 21.4, start_mph: 20 },
        { id: "c", mph: 24.99, start_mph: 20 },
      ],
    },
  };

  test("groups tracks by the bucket of their whole-track peak", () => {
    const bands = speedBandTracks(summary);
    assert.deepEqual([...bands.keys()], [5, 20]);
    assert.deepEqual([...bands.get(20)], ["b", "c"]);
    // A peak shown as 10.00 mph still belongs to the 5 mph bucket.
    assert.ok(bands.get(5).has("a"));
    for (const bucket of summary.vehicle_speed.histogram)
      assert.equal(bands.get(bucket.start_mph)?.size ?? 0, bucket.count);
  });

  test("is unavailable for exports without track_peaks", () => {
    assert.equal(speedBandTracks({ vehicle_speed: { histogram: [] } }), null);
    assert.equal(speedBandTracks(null), null);
    assert.equal(
      speedBandTracks({ vehicle_speed: { track_peaks: [{ id: 3 }] } }),
      null,
    );
  });

  test("dims tracks outside the band and leaves all alone with none", () => {
    const members = new Set(["b"]);
    assert.equal(speedBandOpacity("b", members), 1);
    assert.equal(speedBandOpacity("a", members), SPEED_BAND_DIM_OPACITY);
    assert.equal(speedBandOpacity("a", null), 1);
  });
});

test("survey boxes use the shared mph tiers across road-user classes", () => {
  assert.equal(surveyTrackColour("pedestrian", 4.99), 0x10b981);
  assert.equal(surveyTrackColour("cyclist", 5), 0x06b6d4);
  assert.equal(surveyTrackColour("car", 15), 0xf59e0b);
  assert.equal(surveyTrackColour("car", 20), 0xf97316);
  assert.equal(surveyTrackColour("truck", 30), 0xef4444);
  assert.equal(surveyTrackColour("bus", 40), 0xffffff);
  assert.equal(surveyTrackColour("car", undefined), SCENE_COLOURS.vehicle);
});

test("a speed ribbon spans the grounded track centre, expires after two seconds, and breaks across gaps", () => {
  const frame = (t, extras = {}) => ({
    t,
    tr: [
      {
        id: "test",
        c: "car",
        x: t / 100000,
        y: 0,
        z: 0,
        l: 4,
        w: 2,
        bh: 0,
        hdg: 0,
        spd: t < 1500000 ? 8 : t < 2250000 ? 10 : t < 2500000 ? 15 : 20,
        ...extras,
      },
    ],
  });
  const section = groundRibbonSection(frame(0).tr[0], 0);
  assert.deepEqual(section.ends, [
    [0, 0.045, -0.6],
    [0, 0.045, 0.6],
  ]);

  const frames = Array.from({ length: 11 }, (_, i) => frame(i * 250000));
  const scene = new THREE.Scene();
  const visual = new TrackVisual(scene, SCENE_COLOURS.surveyCarSlow);
  const build = (samples) =>
    buildTrailSegments(samples, ["test"], null, 500000, true).get("test");
  visual.setVehicleRibbon(build(frames), 2500000);
  const { geometry, material } = visual.ribbon;
  assert.ok(visual.ribbon.visible);
  assert.equal(geometry.drawRange.count, 8 * 6);
  assert.equal(geometry.attributes.color.getW(0), 0);
  assert.equal(geometry.attributes.color.getW(geometry.drawRange.count - 1), 1);
  assert.equal(
    geometry.attributes.position.getX(0),
    5,
    "oldest ground point at 0.5 seconds",
  );
  assert.equal(
    geometry.attributes.position.getX(geometry.drawRange.count - 1),
    25,
    "latest ground point attaches at the box centre",
  );
  assert.equal(material.opacity, 0.9);
  assert.ok(material.opacity > visual.fill.material.opacity);
  visual.setOpacity(SPEED_BAND_DIM_OPACITY);
  assert.equal(material.opacity, 0.9 * SPEED_BAND_DIM_OPACITY);
  visual.setOpacity(1);
  const rgb = geometry.attributes.color;
  const verifyColour = (index, hex) => {
    const colour = new THREE.Color(hex);
    assert.ok(Math.abs(rgb.getX(index) - colour.r) < 1e-6);
    assert.ok(Math.abs(rgb.getY(index) - colour.g) < 1e-6);
    assert.ok(Math.abs(rgb.getZ(index) - colour.b) < 1e-6);
  };
  verifyColour(0, 0xf59e0b);
  verifyColour(4 * 6, SCENE_COLOURS.surveyCarFast);
  verifyColour(6 * 6, SCENE_COLOURS.surveyCarFast);
  verifyColour(geometry.drawRange.count - 1, 0xef4444);
  const shader = {
    uniforms: {},
    vertexShader: "#include <common>",
    fragmentShader: "#include <common>\n#include <color_fragment>",
  };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.trailFadeExponent.value, 1);
  visual.setSceneryVisible(true);
  assert.equal(shader.uniforms.trailFadeExponent.value, 0.5);
  assert.equal(material.opacity, 1);
  visual.setOpacity(SPEED_BAND_DIM_OPACITY);
  assert.equal(material.opacity, SPEED_BAND_DIM_OPACITY);
  visual.setOpacity(1);
  visual.setSceneryVisible(false);
  assert.equal(shader.uniforms.trailFadeExponent.value, 1);
  assert.equal(material.opacity, 0.9);
  visual.setTrailVisible(false);
  assert.equal(visual.ribbon.visible, false);
  visual.setTrailVisible(true);
  assert.equal(visual.ribbon.visible, true);

  const interrupted = frames
    .slice(0, -1)
    .concat({ t: 2500000, tr: [] }, frame(2750000));
  visual.setVehicleRibbon(build(interrupted), 2750000);
  assert.equal(visual.ribbon.visible, false);
  visual.setVehicleRibbon(
    build([...frames, frame(2750000, { support: "coasted" })]),
    2750000,
  );
  assert.equal(visual.ribbon.visible, false);
  visual.dispose(scene);
  assert.equal(scene.children.length, 0);
});

test("both ribbon edges follow the independent sloping terrain", () => {
  const basis = horizonBasis([0.13, 0.2, Math.sqrt(1 - 0.13 ** 2 - 0.2 ** 2)]);
  const heightAt = (x, z) => 1 + x * 0.14 + z * 0.06;
  const grounding = createTrackGrounding(basis, heightAt);
  const track = {
    x: 8,
    y: 2,
    z: 5,
    l: 4,
    w: 2,
    h: 2,
    bh: 0,
    hdg: 0,
    spd: 8,
    id: "car",
    c: "car",
  };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8);
  const pose = grounding.pose(track);
  const [x, y, z] = basis.toLevel(pose.base);
  near(y, heightAt(x, z));
  const point = basis.toLevel(sceneTrailPoint(track, pose));
  near(point[1], heightAt(x, z) + 0.05);

  const previous = { ...track, x: track.x - 1 };
  const segments = buildTrailSegments(
    [
      { t: 0, tr: [previous] },
      { t: 250000, tr: [track] },
    ],
    [track.id],
    null,
    undefined,
    true,
    grounding,
  ).get(track.id);
  const edges = segments[0].section[1].ends.map((edge) => basis.toLevel(edge));
  for (const [edgeX, edgeY, edgeZ] of edges) {
    near(edgeY, heightAt(edgeX, edgeZ) + 0.045);
  }
  near((edges[0][0] + edges[1][0]) / 2, x);
  near((edges[0][2] + edges[1][2]) / 2, z);
  near(Math.hypot(edges[0][0] - edges[1][0], edges[0][2] - edges[1][2]), 1.2);
  const scene = new THREE.Scene();
  const visual = new TrackVisual(scene, SCENE_COLOURS.surveyCarSlow);
  visual.update(track, pose);
  const boxBase = visual.fill.localToWorld(new THREE.Vector3(0, -0.5, 0));
  near(boxBase.distanceTo(new THREE.Vector3(...pose.base)), 0);
  visual.dispose(scene);

  const noCoverage = createTrackGrounding(basis, () => null);
  assert.deepEqual(noCoverage.pose(track).base, [track.x, track.z, -track.y]);
});

test("ribbon and line colours hold each observed speed through acceleration and slowdown", () => {
  const speeds = [29, 30.46, 30, 31, 24, 42, 25];
  const frames = speeds.map((mph, index) => ({
    t: index * 100_000,
    tr: [{ id: "a", x: index, y: 0, z: 0, w: 2, spd: mph / MPS_TO_MPH }],
  }));
  const trail = buildTrailSegments(frames, ["a"], null, 500_000, true).get("a");
  const colours = [0xf97316, 0xef4444, 0xf97316, 0xef4444, 0xf97316, 0xffffff];
  assert.deepEqual(
    trail.map(({ colour }) => colour),
    colours,
  );
  const scene = new THREE.Scene();
  const visual = new TrackVisual(scene, 0xef4444);
  visual.setVehicleRibbon(trail, frames.at(-1).t);
  const rgb = visual.ribbon.geometry.getAttribute("color");
  colours.forEach((hex, i) => {
    const expected = new THREE.Color(hex);
    for (let vertex = i * 6; vertex < (i + 1) * 6; vertex++) {
      assert.ok(Math.abs(rgb.getX(vertex) - expected.r) < 1e-6);
      assert.ok(Math.abs(rgb.getY(vertex) - expected.g) < 1e-6);
      assert.ok(Math.abs(rgb.getZ(vertex) - expected.b) < 1e-6);
    }
  });
  visual.dispose(scene);
});

test("box fill, outlines and halo follow the observed band and reset on a coast", () => {
  const scene = new THREE.Scene();
  const outline = {
    group: new THREE.Group(),
    setColour(colour) {
      this.colour = colour;
    },
    setOverImagery() {},
    setOpacity() {},
    setWidth(width) {
      this.width = width;
    },
    dispose() {
      this.group.removeFromParent();
    },
  };
  const visual = new TrackVisual(scene, 0x10b981, {
    createOutline: (_geometry, colour) => {
      outline.colour = colour;
      return outline;
    },
  });
  const track = { x: 2, y: 6, z: 1, l: 4, w: 2, h: 2, bh: 0.7 };
  for (const [mph, width, opacity, colour] of [
    [0, 1.25, 0.15, 0x10b981],
    [12, 1.25, 0.15, 0x06b6d4],
    [15, 1.8, 0.25, 0xf59e0b],
    [30, 1.8, 0.25, 0xf97316],
    [30.46, 2.6, 0.35, 0xef4444],
    [40, 2.8, 0.45, 0xffffff],
  ]) {
    visual.setColour(colour);
    visual.setSpeedHarmBand(replaySampleSpeedBand(mph));
    visual.update(track);
    visual.setVisible(true);
    visual.setOpacity(1);
    assert.equal(outline.width, width);
    assert.equal(outline.colour, colour);
    assert.equal(visual.edges.material.color.getHex(), colour);
    assert.equal(visual.fill.material.opacity, opacity);
    assert.equal(
      visual.fill.material.color.getHex(),
      mph >= 40 ? 0xef4444 : colour,
    );
    assert.equal(Boolean(visual.halo?.visible), mph === 30.46);
    if (mph === 30.46)
      assert.deepEqual(visual.halo.position.toArray(), [2, 1.06, -6]);
  }
  visual.setSpeedPulse(0.92);
  assert.equal(visual.fill.material.opacity, 0.45 * 0.92);
  visual.setColour(SCENE_COLOURS.dynamic);
  visual.setSpeedHarmBand(null);
  assert.equal(outline.width, 1.25);
  assert.equal(visual.fill.material.color.getHex(), SCENE_COLOURS.dynamic);
  visual.setVisible(false);
  assert.equal(visual.fill.visible, false);
  visual.dispose(scene);
  assert.equal(scene.children.length, 0);
});

test("the beam follows the roof and the current speed with a strict 30 mph boundary", () => {
  const scene = new THREE.Scene();
  const phase = { value: 0 };
  const visual = new TrackVisual(scene, 0x10b981, {
    speedBeamHeight: 4000,
    speedBeamPhase: phase,
  });
  const track = { x: 2, y: 6, z: 1, l: 4, w: 2, h: 2, bh: 0.7 };
  const basis = horizonBasis([0.1, 0.2, 1]);
  const pose = createTrackGrounding(basis, () => null).pose(track);
  visual.update(track, pose);

  for (const mph of [29.99, 30]) {
    visual.setSpeedHarmBand(
      replaySampleSpeedBand(mph / MPS_TO_MPH, MPS_TO_MPH),
    );
    assert.equal(visual.speedBeam, null);
  }
  visual.setSpeedHarmBand(replaySampleSpeedBand(30.46));
  const beam = visual.speedBeam;
  const { baseColour, colour, drift, opacity } = beam.material.uniforms;
  assert.equal(beam.visible, true);
  assert.equal(colour.value.getHex(), 0xef4444);
  assert.ok(baseColour.value.r < colour.value.r);
  assert.equal(drift.value, 1);
  assert.equal(beam.material.uniforms.phase, phase);

  for (const height of [2, 3]) {
    visual.update({ ...track, h: height }, pose);
    scene.updateMatrixWorld(true);
    const origin = new THREE.Vector3(0, -0.5, 0).applyMatrix4(beam.matrixWorld);
    const end = new THREE.Vector3(0, 0.5, 0).applyMatrix4(beam.matrixWorld);
    const up = new THREE.Vector3(...pose.up);
    const roof = new THREE.Vector3(...pose.base).addScaledVector(up, height);
    assert.ok(origin.distanceTo(roof) < 1e-9);
    assert.ok(end.distanceTo(roof.addScaledVector(up, 4000)) < 1e-9);
  }

  visual.setSpeedHarmBand(replaySampleSpeedBand(40));
  assert.equal(visual.speedBeam, beam);
  assert.equal(colour.value.getHex(), 0xffffff);
  assert.equal(baseColour.value.getHex(), 0x8a8a8a);
  assert.equal(drift.value, 0);
  visual.setOpacity(0.7);
  visual.setSpeedPulse(0.92);
  assert.equal(opacity.value, 0.7);
  assert.equal(beam.visible, true);

  visual.setVisible(false);
  assert.equal(beam.visible, false);
  visual.setVisible(true);
  assert.equal(beam.visible, true);
  visual.setSpeedHarmBand(replaySampleSpeedBand(29));
  assert.equal(beam.visible, false);
  assert.equal(visual.halo.visible, false);
  assert.equal(visual.fill.material.color.getHex(), 0xf97316);

  let disposed = false;
  beam.material.addEventListener("dispose", () => {
    disposed = true;
  });
  visual.dispose(scene);
  assert.equal(disposed, true);
  assert.equal(beam.parent, null);
  assert.equal(scene.children.length, 0);
});

test("the 40 mph accent stays visible through a smooth, sub-1 Hz brightness pulse", () => {
  assert.ok(EXTREME_SPEED_PULSE_SECONDS > 1);
  assert.equal(extremeSpeedPulse(0), 1);
  assert.ok(
    Math.abs(extremeSpeedPulse(EXTREME_SPEED_PULSE_SECONDS / 2) - 0.92) < 1e-12,
  );
  assert.equal(extremeSpeedPulse(EXTREME_SPEED_PULSE_SECONDS), 1);
});
