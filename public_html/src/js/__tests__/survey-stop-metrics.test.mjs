import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyseStopFrames,
  captureCadence,
  nearbyCleanTracks,
  previewPassages,
  sortStopCandidates,
} from "../survey-stop-metrics.js";

const track = (id, spd, changes = {}) => ({
  id,
  spd,
  x: 6.16,
  y: 14.08,
  vx: 0,
  vy: 0,
  ...changes,
});
const frame = (seconds, ...tracks) => ({
  t: Math.round(seconds * 1e6),
  tr: tracks,
});
const approx = (a, b) =>
  assert.ok(Math.abs(a - b) < 1e-5, `${a} differs from ${b}`);

test("distinguishes the retained cadence from the inferred source cadence", () => {
  assert.deepEqual(
    captureCadence({ frame_count: 501, duration_sec: 100, frame_stride: 2 }),
    {
      retainedHz: 5,
      sourceHz: 10,
      stride: 2,
    },
  );
});

for (const retainedHz of [5, 10, 20]) {
  test(`uses capture-time intervals for the minimum-speed allowance at ${retainedHz} Hz`, () => {
    const interval = 1 / retainedHz;
    const frames = [
      frame(0, track("a", 0, { x: 24.2 })),
      frame(interval, track("a", 2)),
      frame(2 * interval, track("a", 1)),
      frame(3 * interval, track("a", 0, { x: 24.2 })),
    ];
    const [candidate] = analyseStopFrames(frames, { retainedHz });
    assert.equal(candidate.minimum.speed, 1);
    approx(candidate.minimum.time, 2 * interval);
    approx(candidate.samplingAllowance, 3 * interval);
  });
}

test("excludes coasts from the minimum and breaks the speed trace at gaps", () => {
  const rows = [1, 0.1, 0.01, 0.15, 0.13, 0.14, 1].map((speed, index) =>
    frame(
      index * 0.2,
      track("unknown", speed, {
        support: index === 2 ? "coasted" : "observed",
      }),
    ),
  );
  rows.splice(4, 1);
  const [candidate] = analyseStopFrames(rows, { retainedHz: 5 });
  assert.equal(candidate.classification, "unclassified");
  assert.equal(candidate.minimum.speed, 0.1);
  assert.equal(candidate.samplingAllowance, null);
  assert.deepEqual(
    candidate.samples
      .filter((row) => row.usable && row.gap)
      .map(({ time }) => time),
    [0.6, 1],
  );
});

test("trajectory joins require an unambiguous match and preserve the evidence gap", () => {
  const moving = (id, x) => track(id, 2, { x, vx: 2 });
  const frames = [
    frame(0, moving("a", 6)),
    frame(0.2, moving("a", 6.4)),
    frame(0.6, moving("b", 7.2)),
    frame(0.8, moving("b", 7.6)),
  ];
  const [joined] = analyseStopFrames(frames, { retainedHz: 5 });
  assert.deepEqual(joined.ids, ["a", "b"]);
  assert.equal(joined.samples[2].gap, true);
  frames[2].tr.push(moving("c", 7.2));
  frames[3].tr.push(moving("c", 7.6));
  assert.deepEqual(
    analyseStopFrames(frames, { retainedHz: 5 }).map(({ ids }) => ids),
    [["a"], ["b"], ["c"]],
  );
});

test("sorts minimum speed numerically with unknowns last in both directions", () => {
  const candidates = [
    { id: "missing", start: 0 },
    {
      id: "a",
      start: 1,
      minimum: { speed: 0.3 },
    },
    {
      id: "b",
      start: 2,
      minimum: { speed: 0.1 },
    },
  ];
  const ids = (order) =>
    sortStopCandidates(candidates, order).map(({ id }) => id);
  assert.deepEqual(ids("minimum"), ["b", "a", "missing"]);
  assert.deepEqual(ids("minimum-desc"), ["a", "b", "missing"]);
});

test("the nearby list screens short, jumping, and discontinuous tracks and follows the playhead", () => {
  const frames = Array.from({ length: 80 }, (_, i) => {
    const t = i / 5;
    const pass = (id, start, jump = 0) =>
      track(id, 4, { c: "car", x: 6.16 + (t - start) * 4 + jump, vx: 4 });
    return frame(
      t,
      ...(i <= 25 ? [pass("early", 0), pass("jump", 0, i > 8 ? 3 : 0)] : []),
      ...(i >= 45 && i !== 52 ? [pass("gap", 9)] : []),
      ...(i >= 50 ? [pass("late", 10)] : []),
      ...(i === 5 ? [pass("single", 0)] : []),
    );
  });
  const tracks = analyseStopFrames(frames, { retainedHz: 5 });
  assert.equal(tracks.find(({ id }) => id === "single").samples.length, 1);
  assert.deepEqual(
    nearbyCleanTracks(tracks, 1).map(({ id }) => id),
    ["early", "late"],
  );
  assert.deepEqual(
    nearbyCleanTracks(tracks, 13).map(({ id }) => id),
    ["late", "early"],
  );
});

test("the default play shortlist samples one clean car per four and includes contrasting speeds", () => {
  const tracks = Array.from({ length: 9 }, (_, i) => ({
    start: 10 * i,
    minimum: { speed: i % 4 },
    classification: "car",
    clean: true,
  }));
  const shortlist = previewPassages([
    ...tracks,
    { start: 7, minimum: { speed: 20 }, classification: "car", clean: false },
    {
      start: 8,
      minimum: { speed: 20 },
      classification: "cyclist",
      clean: true,
    },
  ]);
  assert.equal(shortlist.length, 3);
  assert.ok(shortlist.some(({ minimum }) => minimum.speed === 0));
  assert.ok(shortlist.some(({ minimum }) => minimum.speed === 3));
  assert.deepEqual(
    shortlist.map(({ start }) => Math.floor(start / 40)),
    [0, 1, 2],
  );
});
