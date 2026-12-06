import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceSceneClock,
  autoplayScene,
  createPlaybackWallClock,
  pointCloudOverlayOpacity,
  sceneLoopDuration,
  sceneGeneratorVersions,
  sceneSkipTarget,
  sceneSourcesAlign,
} from "../scene-playback.js";

test("scenes autoplay when the page loads", () => {
  assert.equal(autoplayScene(), true);
});

test("a skip moves on to the next chunk that may play", () => {
  const session = { playableFrom: (s) => (s === 70 ? 120 : s) };
  assert.deepEqual(sceneSkipTarget(session, 70), {
    seconds: 120,
    wrapped: false,
  });
});

test("a skip with nothing ahead goes back to the start", () => {
  const session = { playableFrom: (s) => (s === 70 ? null : s) };
  assert.deepEqual(sceneSkipTarget(session, 70), { seconds: 0, wrapped: true });
});

test("a skip goes back to the first chunk held when the start is missing too", () => {
  const session = { playableFrom: (s) => (s === 70 ? null : 60) };
  assert.deepEqual(sceneSkipTarget(session, 70), {
    seconds: 60,
    wrapped: true,
  });
});

test("a skip with no chunk left at all has nowhere to go", () => {
  assert.equal(sceneSkipTarget({ playableFrom: () => null }, 70), null);
});

test("the point cloud fades out over its last five seconds", () => {
  assert.equal(pointCloudOverlayOpacity(0, 30), 1);
  assert.equal(pointCloudOverlayOpacity(24.9, 30), 1);
  assert.equal(pointCloudOverlayOpacity(27.5, 30), 0.5);
  assert.equal(pointCloudOverlayOpacity(30, 30), 0);
  assert.equal(pointCloudOverlayOpacity(300, 30), 0);
});

test("the point cloud fades back in for two seconds only after a loop", () => {
  const looping = { loopingIn: true };
  assert.equal(pointCloudOverlayOpacity(0, 30, looping), 0);
  assert.equal(pointCloudOverlayOpacity(1, 30, looping), 0.5);
  assert.equal(pointCloudOverlayOpacity(2, 30, looping), 1);
  assert.equal(pointCloudOverlayOpacity(0, 30), 1);
});

test("point and track exports must identify the same recording and frame", () => {
  const header = {
    start_ns: "123",
    source_vrlog_sha256: "abc",
    sensor_id: "lidar",
    coordinate_frame: { frame_id: "site/lidar", reference_frame: "ENU" },
  };
  assert.equal(sceneSourcesAlign(header, structuredClone(header)), true);
  assert.equal(
    sceneSourcesAlign(header, { ...header, start_ns: "124" }),
    false,
  );
  assert.equal(
    sceneSourcesAlign(header, { ...header, source_vrlog_sha256: "def" }),
    false,
  );
});

test("generator versions come from VRLOG provenance, without blanks or duplicates", () => {
  assert.deepEqual(
    sceneGeneratorVersions([
      { header: { build_version: "0.5.1-pre32" } },
      { header: { build_version: " 0.5.1-pre32 " } },
      { header: {} },
      { header: { build_version: "0.5.1-pre31" } },
    ]),
    ["0.5.1-pre32", "0.5.1-pre31"],
  );
});

test("the scene clock loops instead of stopping at the end", () => {
  const wrapped = advanceSceneClock(29.8, 0.4, 1, 30);
  assert.equal(wrapped.wrapped, true);
  assert.ok(Math.abs(wrapped.seconds - 0.2) < 1e-9);
  assert.deepEqual(advanceSceneClock(12, 0.25, 8, 30), {
    seconds: 14,
    wrapped: false,
  });
  assert.deepEqual(advanceSceneClock(0, 0.25, 1, 0), {
    seconds: 0,
    wrapped: false,
  });
});

test("the loop boundary can follow the opening or the full recording", () => {
  assert.equal(sceneLoopDuration(1994, 29.8, false), 1994);
  assert.equal(sceneLoopDuration(1994, 29.8, true), 29.8);
  assert.equal(sceneLoopDuration(1994, 0, true), 1994);
});

test("visible playback accounts for all elapsed time after a slow draw", () => {
  let now = 50;
  const clock = createPlaybackWallClock(() => now, true);
  now = 66;
  const first = advanceSceneClock(20, clock.elapsed(), 1, 100);
  now = 506;
  const afterStall = advanceSceneClock(first.seconds, clock.elapsed(), 1, 100);
  assert.ok(Math.abs(afterStall.seconds - 20.456) < 1e-9);
  now = 606;
  const slower = advanceSceneClock(
    afterStall.seconds,
    clock.elapsed(),
    0.25,
    100,
  );
  assert.ok(Math.abs(slower.seconds - 20.481) < 1e-9);
});

test("hidden and paused time can be omitted without losing the next visible interval", () => {
  let now = 0;
  const clock = createPlaybackWallClock(() => now, true);
  now = 20;
  assert.equal(clock.elapsed(), 0.02);
  clock.setVisible(false);
  now = 5_000;
  assert.equal(clock.elapsed(), 0);
  clock.setVisible(true);
  now = 5_050;
  assert.equal(clock.elapsed(), 0.05);
  now = 8_000;
  clock.reset();
  now = 8_030;
  assert.equal(clock.elapsed(), 0.03);
});
