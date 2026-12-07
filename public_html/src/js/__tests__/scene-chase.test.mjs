import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createChaseRig } from "../scene-chase.js";
import { indexChaseRuns, selectChaseRun } from "../scene-chase-selection.js";
import { horizonBasis } from "../scene-horizon.js";
import { createSceneryCamera } from "../scene-scenery-camera.js";
import { createTrackGrounding } from "../scene-track-box.js";

const upSensor = [0, 0, 1];
const track = (id, x, y, extra = {}) => ({
  id,
  x,
  y,
  z: 4.23,
  spd: 8,
  hdg: 0,
  c: "car",
  ...extra,
});
const frame = (t, ...tr) => ({ t, tr });
const near = (actual, expected, tolerance = 1e-4) => {
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `${actual} versus ${expected}`,
  );
};
const settle = (rig) => {
  for (let i = 0; i < 180; i++) rig.advance(1 / 60);
};

test("Chase follows the recorded path from fourteen metres back and uses the box ground pose", () => {
  const grounding = createTrackGrounding(horizonBasis(upSensor), () => 7);
  const orbit = new THREE.PerspectiveCamera(52, 1.25, 0.5, 2000);
  const control = createSceneryCamera(orbit, { upSensor }, grounding);
  control.setMode("chase");
  assert.ok(control.historySeconds >= 2);
  assert.equal(
    control.current(),
    orbit,
    "the orbit holds until there is a target",
  );
  const samples = Array.from({ length: 6 }, (_, i) =>
    frame(i * 250000, track("a", 0, -20 + 4 * i)),
  );
  // The heading points east. The grounded, northbound path determines the shot.
  control.observe(samples.at(-1), 0, samples);
  const camera = control.current();
  near(camera.position.x, 0);
  near(camera.position.y, 12);
  near(camera.position.z, 14);
  assert.equal(camera.aspect, orbit.aspect);
  const look = camera.getWorldDirection(new THREE.Vector3());
  const aim = new THREE.Vector3(0, 8.4, -2).sub(camera.position).normalize();
  near(look.distanceTo(aim), 0);
  control.setMode("aerial");
  assert.equal(control.historySeconds, 0);
  assert.equal(control.current(), orbit);
});

test("without history Chase starts behind travel even when the grounded box yaw is reversed", () => {
  const grounding = createTrackGrounding(horizonBasis(upSensor), () => 7);
  const rig = createChaseRig(upSensor, grounding);
  rig.observe(frame(0, track("a", 4, 0, { hdg: 0, bh: Math.PI })), 0);
  near(rig.view.eye.x, -10);
  near(rig.view.eye.y, 12);
  near(rig.view.target.x, 6);
});

test("a bend is approached smoothly and the camera stays close to its standoff", () => {
  const rig = createChaseRig(upSensor);
  const history = [
    frame(0, track("a", -16, 0)),
    frame(250000, track("a", -12, 0)),
    frame(500000, track("a", -8, 0)),
    frame(750000, track("a", -4, 0)),
    frame(1000000, track("a", 0, 0)),
  ];
  rig.observe(history.at(-1), 0, history);
  const start = rig.view.eye.clone();
  history.push(frame(1250000, track("a", 0, 3)));
  rig.observe(history.at(-1), 0, history);
  near(rig.view.eye.distanceTo(start), 0, 0.01);
  rig.advance(1 / 60);
  assert.ok(rig.view.eye.distanceTo(start) < 0.65);
  for (let i = 0; i < 90; i++) {
    rig.advance(1 / 60);
    const horizontalDistance = Math.hypot(rig.view.eye.x, rig.view.eye.z + 3);
    assert.ok(horizontalDistance >= 11.5 && horizontalDistance <= 16.5);
  }
  near(Math.hypot(rig.view.eye.x, rig.view.eye.z + 3), 14, 0.001);
  assert.ok(rig.view.eye.x < -10 && rig.view.eye.z > -2);
});

test("track handoff holds through a stop and a brief gap, then blends without a look flip", () => {
  const rig = createChaseRig(upSensor);
  const first = track("a", 0, 0);
  const opposite = track("b", 24, 0, { hdg: Math.PI });
  rig.observe(frame(0, first), 0);
  const initial = rig.view.eye.clone();
  rig.observe(frame(100000, { ...first, spd: 0, hdg: Math.PI }, opposite), 0);
  rig.advance(1 / 60);
  near(rig.view.eye.distanceTo(initial), 0);
  rig.observe(frame(400000, opposite), 0);
  rig.advance(1 / 60);
  near(rig.view.eye.distanceTo(initial), 0);
  rig.observe(frame(1100000, opposite), 0);
  near(rig.view.eye.distanceTo(initial), 0);
  rig.advance(1 / 60);
  assert.ok(rig.view.eye.distanceTo(initial) < 0.1);
  for (let i = 0; i < 65; i++) {
    rig.advance(1 / 60);
    near(
      Math.hypot(
        rig.view.eye.x - rig.view.target.x,
        rig.view.eye.z - rig.view.target.z,
      ),
      16,
    );
  }
  near(rig.view.eye.x, 38);
  rig.reset();
  near(rig.view.eye.x, 38, 0.001);
  rig.observe(frame(0, first), 1);
  near(rig.view.eye.x, -14);
});

test("a selected Chase subject stays locked through stops, missing samples, and loop rewinds", () => {
  const rig = createChaseRig(upSensor);
  const other = track("other", 0, 90);
  const subject = track("subject", 4, 0, { spd: 0 });
  rig.observe(frame(0, other, subject), 0);
  near(rig.view.target.z, -90);

  const selection = { subjectIds: new Set([subject.id]) };
  rig.observe(frame(0, other, subject), 0, [], null, selection);
  near(rig.view.eye.x, -10);
  near(rig.view.target.z, 0);
  rig.observe(frame(4_000_000, other), 0, [], null, selection);
  settle(rig);
  near(rig.view.target.z, 0);

  const rejoin = frame(4_200_000, other, { ...subject, x: 5, c: "unknown" });
  rig.observe(rejoin, 0, [], null, selection);
  settle(rig);
  near(rig.view.eye.x, -9);
  rig.observe(frame(0, other, subject), 0, [], null, selection);
  near(rig.view.eye.x, -10);

  rig.observe(frame(0, other, subject), 0);
  near(rig.view.target.z, -90);
});

test("settling follows elapsed time rather than the number of draw calls", () => {
  const tick = (interval) => {
    const rig = createChaseRig(upSensor);
    rig.observe(frame(0, track("a", 0, 0)), 0);
    rig.observe(frame(100000, track("a", 1, 0)), 0);
    for (let t = 0; t < Math.round(0.3 / interval); t++) rig.advance(interval);
    return rig;
  };
  const coarse = tick(1 / 30);
  const fine = tick(1 / 120);
  near(coarse.view.eye.distanceTo(fine.view.eye), 0);
  settle(coarse);
  assert.equal(coarse.advance(1 / 60), false);
});

test("Chase follows interpolated positions between recorded samples", () => {
  const rig = createChaseRig(upSensor);
  const sample = track("car", 4, 0);
  const recorded = frame(100_000, sample);
  rig.observe(recorded, 0);
  rig.interpolatePosition(recorded, new Map([["car", { x: 4.8, y: 0 }]]));
  settle(rig);
  assert.equal(rig.subjectId, "car");
  near(rig.view.target.x, 6.8);
  near(sample.x, 4);
  rig.interpolatePosition(recorded, null);
  settle(rig);
  near(rig.view.target.x, 6);
});

test("fast replay keeps the vehicle within the chase distance band", () => {
  const rig = createChaseRig(upSensor);
  const frames = [];
  let previous = null;
  for (let i = 0; i < 60; i++) {
    // At 8× playback a 10 m/s vehicle moves about 1.33 m per display tick.
    const subject = track("a", (4 * i) / 3, i % 2 ? 0.15 : -0.15);
    const sample = frame(i * 133333, subject);
    frames.push(sample);
    rig.observe(sample, 0, frames);
    rig.advance(1 / 60);
    const { eye } = rig.view;
    const distance = Math.hypot(eye.x - subject.x, eye.z + subject.y);
    assert.ok(distance >= 11.499 && distance <= 16.501);
    if (previous) assert.ok(eye.distanceTo(previous) < 2);
    previous = eye.clone();
  }
});

test("Chase picks the longest useful run and keeps it while other cars arrive", async () => {
  const rig = createChaseRig(upSensor);
  const frames = Array.from({ length: 31 }, (_, i) =>
    frame(
      i * 200000,
      ...(i < 3 ? [track("short", i, 0)] : []),
      track("long", 0, 100 + i),
      ...(i >= 5 ? [track("later", i, 200)] : []),
    ),
  );
  const playback = {
    readAhead: async () => frames,
  };
  rig.observe(frames[0], 0, [], null, playback);
  assert.equal(rig.view, null);
  await Promise.resolve();
  rig.observe(frames[1], 0, [], null, playback);
  near(rig.view.target.z, -101);
  rig.observe(frames[10], 0, [], null, playback);
  settle(rig);
  near(rig.view.target.z, -110);
});

test("a substantially longer upcoming shot wins, while counted wait and late arrivals favour a car on screen", () => {
  const short = track("short", 0, 0);
  const future = track("future", 10, 0);
  const makeRuns = (start, end) =>
    indexChaseRuns(
      Array.from({ length: 61 }, (_, i) =>
        frame(
          i * 100000,
          ...(i <= 12 ? [short] : []),
          ...(i >= start && i <= end ? [future] : []),
        ),
      ),
    );
  const available = new Map([[short.id, short]]);
  assert.equal(
    selectChaseRun(makeRuns(15, 59), available, 0, 1, true).track.id,
    "future",
  );
  assert.equal(
    selectChaseRun(makeRuns(15, 36), available, 0, 1, true).track.id,
    "short",
  );
  assert.equal(
    selectChaseRun(makeRuns(26, 59), available, 0, 1, true).track.id,
    "short",
  );
  assert.equal(
    selectChaseRun(makeRuns(26, 60), available, 0, 2, true).track.id,
    "short",
    "arrival within the window still needs to repay the wait",
  );
  assert.equal(
    selectChaseRun(makeRuns(26, 60), new Map(), 0, 2, true).track.id,
    "future",
    "the lead window grows in recorded time when replay is faster",
  );
  assert.equal(
    selectChaseRun(makeRuns(15, 59), available, 0, 1, false).track.id,
    "short",
  );
});

test("Chase stages the next long shot after half a wall second off target", async () => {
  const rig = createChaseRig(upSensor);
  const frames = Array.from({ length: 27 }, (_, i) =>
    frame(
      i * 200000,
      ...(i < 3 ? [track("first", i, 0)] : []),
      ...(i >= 5 ? [track("next", i, 25)] : []),
    ),
  );
  const playback = { readAhead: async () => frames, rate: 1 };
  rig.observe(frames[0], 0);
  rig.observe(frames[2], 0, [], null, playback);
  await Promise.resolve();
  settle(rig);
  const firstEye = rig.view.eye.clone();
  rig.observe(frames[3], 0, [], null, playback);
  settle(rig);
  near(rig.view.eye.distanceTo(firstEye), 0);
  rig.observe(frame(900000), 0, [], null, playback);
  rig.advance(1 / 60);
  assert.ok(rig.view.eye.distanceTo(firstEye) < 0.1);
  settle(rig);
  near(rig.view.target.z, -25);
  rig.observe(frames[5], 0, [], null, playback);
  settle(rig);
  near(rig.view.target.z, -25);
});
