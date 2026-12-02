import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyseStopFrames,
  brakingSamples,
  captureCadence,
  sampleAt,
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
  test(`dwell bounds contain known stops at each sampled phase at ${retainedHz} Hz`, () => {
    const dt = 1 / retainedHz;
    for (let phase = 0.1; phase < 1; phase += 0.2) {
      const start = 1 + phase * dt;
      const end = start + 0.84;
      const frames = Array.from({ length: 3 * retainedHz }, (_, i) => {
        const seconds = i * dt;
        const stopped = seconds >= start && seconds <= end;
        return frame(seconds, track("a", stopped ? 0.02 : 1));
      });
      const [{ dwell }] = analyseStopFrames(frames, { retainedHz });
      assert.ok(dwell.lower <= end - start && dwell.upper >= end - start);
      approx((dwell.upper - dwell.lower) / 2, dt);
    }
  });
}

test("widens dwell brackets over threshold ambiguity and uses irregular timestamps", () => {
  const times = [0, 0.18, 0.41, 0.6, 0.82, 1.03, 1.2];
  const speeds = [1, 0.3, 0.1, 0.11, 0.1, 0.3, 1];
  const [{ dwell }] = analyseStopFrames(
    times.map((t, i) => frame(t, track("a", speeds[i]))),
    { retainedHz: 5 },
  );
  approx(dwell.lower, 0.41);
  approx(dwell.upper, 1.2);
  assert.equal(dwell.startLo, 0);
  assert.equal(dwell.endHi, 1.2);
});

test("coasts, dropped samples and single low points cannot add dwell or bridge braking", () => {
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
  assert.equal(candidate.partial, true);
  assert.equal(candidate.samplingAllowance, null);
  assert.equal(candidate.dwell, null);
  assert.equal(sampleAt(candidate, 0.4, 0.23), null);
  assert.deepEqual(brakingSamples(candidate.samples), []);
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
  assert.equal(joined.dwell, null);
  frames[2].tr.push(moving("c", 7.2));
  frames[3].tr.push(moving("c", 7.6));
  assert.deepEqual(
    analyseStopFrames(frames, { retainedHz: 5 }).map(({ ids }) => ids),
    [["a"], ["b"], ["c"]],
  );
});

test("shows positive braking using elapsed capture time and resets after a gap", () => {
  const times = [0, 0.21, 0.41, 0.62, 1.15, 1.31, 1.52, 1.75];
  const [candidate] = analyseStopFrames(
    times.map((time) => frame(time, track("a", 8 - time * 2))),
    { retainedHz: 5 },
  );
  const points = brakingSamples(candidate.samples);
  assert.equal(points.length, 2);
  for (const point of points) {
    approx(point.speed, 2);
    assert.equal(point.gap, true);
    assert.ok(point.error > 0);
  }
});

test("sorts estimates and dwell lower bounds numerically with unknowns last in both directions", () => {
  const candidates = [
    { id: "missing", start: 0 },
    {
      id: "a",
      start: 1,
      minimum: { speed: 0.3 },
      dwell: { value: 0.5, upper: null },
    },
    {
      id: "b",
      start: 2,
      minimum: { speed: 0.1 },
      dwell: { value: 0.8, upper: 1 },
    },
  ];
  const ids = (order) =>
    sortStopCandidates(candidates, order).map(({ id }) => id);
  assert.deepEqual(ids("dwell"), ["b", "a", "missing"]);
  assert.deepEqual(ids("dwell-asc"), ["a", "b", "missing"]);
  assert.deepEqual(ids("minimum"), ["b", "a", "missing"]);
  assert.deepEqual(ids("minimum-desc"), ["a", "b", "missing"]);
});
