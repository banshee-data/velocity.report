import { timeChart, watchTrackMetric } from "../survey-stop-review.js";
import { TRACK_NEAR_ZERO_MPH } from "../survey-track-speed.js";
import { HOME_CHART_START_TRIM_SECONDS } from "../home-survey-model.js";
import { MPS_TO_MPH } from "../survey-model.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyseStopFrames,
  captureCadence,
  nearbyCleanTracks,
  highMinimumPassages,
  sortStopCandidates,
  TRACK_REVIEW_METRICS,
  trackMetricDistribution,
  trackSpeedMilestones,
} from "../survey-stop-metrics.js";

test("track review honours a maximum selected before loading completes", () => {
  const picker = new EventTarget();
  picker.value = "maximum";
  const controller = new AbortController();
  const seen = [];
  watchTrackMetric(picker, controller.signal, (metric) =>
    seen.push(metric.key),
  );
  assert.deepEqual(seen, ["maximum"]);
  picker.value = "minimum";
  picker.dispatchEvent(new Event("change"));
  assert.deepEqual(seen, ["maximum", "minimum"]);
  controller.abort();
  picker.value = "maximum";
  picker.dispatchEvent(new Event("change"));
  assert.equal(seen.length, 2);
});

test("a missing metric falls back to the same option in the menu and chart", () => {
  const picker = new EventTarget();
  picker.value = "retired";
  const controller = new AbortController();
  watchTrackMetric(picker, controller.signal, (metric) => {
    assert.equal(metric.key, "minimum");
    assert.equal(picker.value, metric.key);
  });
  assert.equal(picker.value, "minimum");
  controller.abort();
});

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
      frame(0, track("a", 0, { x: 24.2, support: "observed" })),
      frame(interval, track("a", 2)),
      frame(2 * interval, track("a", 1)),
      frame(3 * interval, track("a", 0, { x: 24.2, support: "observed" })),
    ];
    const [candidate] = analyseStopFrames(frames, { retainedHz });
    assert.equal(candidate.minimum.speed, 1);
    approx(candidate.minimum.time, 2 * interval);
    approx(candidate.samplingAllowance, 3 * interval);
  });
}

test("recognises a supported bumper zero without a running maximum", () => {
  const frames = [2, 0, 0, 2].map((speed, index) =>
    frame(index * 0.2, track("car", speed, { speed_source: "bumper" })),
  );
  const [candidate] = analyseStopFrames(frames, { retainedHz: 5 });
  assert.equal(candidate.minimum.speed, 0);
  assert.ok(candidate.samples.every(({ usable }) => usable));
  assert.deepEqual(
    trackSpeedMilestones([candidate], true).get("car").nearZeroIntervals,
    [[0.2, 0.4]],
  );
});

for (const [surface, joinFragments, chartOptions] of [
  [
    "homepage",
    false,
    {
      markBox: true,
      fullWidth: true,
      startTrimSeconds: HOME_CHART_START_TRIM_SECONDS,
    },
  ],
  ["dedicated survey", true, { metric: TRACK_REVIEW_METRICS[0] }],
]) {
  test(`${surface} charts a rounded fallback zero without scoring it as near-zero`, () => {
    const rawSpeed = 0.0049;
    assert.ok(rawSpeed * MPS_TO_MPH > TRACK_NEAR_ZERO_MPH);
    const roundedSpeed = Math.round(rawSpeed * 100) / 100;
    const bumper = { speed_source: "bumper" };
    const fallback = { speed_source: "tracker_fallback" };
    const sampled = { ...fallback, speed_sampled: true };
    const frames = [
      frame(0, track("car", 0, fallback)),
      frame(1.6, track("car", 7.84, { ...bumper, vx: 7.84 })),
      frame(1.7, track("car", 7.68, fallback)),
      frame(1.8, track("car", roundedSpeed, sampled)),
      frame(1.9, track("car", 0.01, fallback)),
      frame(2, track("car", 0, { ...sampled, coasted: true })),
      frame(2.1, track("car", 0.02, fallback)),
      frame(2.2, track("car", 1.71, { ...bumper, vx: 1.71 })),
    ];
    const [car] = analyseStopFrames(
      frames,
      { retainedHz: 10 },
      { joinFragments },
    );
    assert.equal(car.samples[3].inMinimumBox, true);
    assert.deepEqual(
      car.samples.filter(({ usable }) => usable).map(({ time }) => time),
      [1.6, 1.7, 1.9, 2.1, 2.2],
    );
    assert.equal(car.minimum.time, 1.9);
    assert.equal(car.trackMinimum.time, 1.9);
    assert.equal(car.samplingAllowance, null);
    assert.equal(trackSpeedMilestones([car], true).has("car"), false);
    assert.equal(car.samples[3].gap, true);
    assert.equal(car.samples[3].chartGap, false);
    assert.equal(car.samples[6].gap, true);
    const { html } = timeChart(car, 500, chartOptions);
    const lines = [...html.matchAll(/class="stop-series"[^>]* d="([^"]+)"/g)];
    assert.deepEqual(
      lines.map(([, path]) => path.split("L").length),
      [4, 2],
    );
    assert.match(html, /data-stop-minimum-callout[\s\S]*?Min 0\.02 mph/);
    const counted = html.match(/class="stop-counted-samples" d="([^"]+)"/);
    assert.equal(counted[1].split("v4").length - 1, 5);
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

test("outgoing coasts preserve a clean observed passage while an internal coast breaks it", () => {
  const analyse = (isCoasted) =>
    analyseStopFrames(
      Array.from({ length: 8 }, (_, index) => {
        const coasted = isCoasted(index);
        return frame(
          index,
          track("car", 3, {
            x: index * 3,
            vx: 3,
            c: "car",
            coasted,
            speed_source: coasted ? "coasted" : "bumper",
          }),
        );
      }),
      { retainedHz: 1 },
      { scoringArea: null },
    )[0];
  const coastedTail = analyse((index) => index >= 6);
  assert.equal(coastedTail.clean, true);
  assert.equal(coastedTail.end, 7);
  assert.equal(coastedTail.samples.at(-1).usable, false);
  assert.equal(analyse((index) => index === 3 || index >= 6).clean, false);
});

test("speed milestones record near-zero speed intervals and first speed hits for each box", () => {
  const at = (seconds, id, mph, changes) =>
    frame(
      seconds,
      track(id, mph / MPS_TO_MPH, { support: "observed", ...changes }),
    );
  const frames = [
    at(0, "a", 0, { x: 100 }),
    at(1, "a", 0.01),
    at(2, "a", 0, { coasted: true, support: undefined, mspd: 1 }),
    at(3, "a", 0.009),
    at(4, "a", 0),
    at(5, "a", 29.99),
    at(6, "a", 30),
    at(7, "a", 40, { support: "coasted" }),
    at(8, "a", 39.99),
    at(9, "a", 40),
    at(10, "a", 45),
    at(11, "b", 40),
    at(14, "a", 0),
    at(16, "a", 0),
    at(17, "a", 0, { support: "coasted" }),
    at(18, "a", 0),
  ];
  const candidates = analyseStopFrames(frames, { retainedHz: 1 });
  assert.deepEqual(
    trackSpeedMilestones(candidates, true),
    new Map([
      [
        "a",
        {
          nearZeroIntervals: [
            [3, 4],
            [14, 14],
            [16, 16],
            [18, 18],
          ],
          highAt: 6,
          extremeAt: 9,
        },
      ],
      ["b", { highAt: 11, extremeAt: 11 }],
    ]),
  );
  assert.deepEqual(
    trackSpeedMilestones(candidates, false).get("a").nearZeroIntervals[0],
    [0, 0],
  );
});

test("unscored surveys measure extrema across retained observations at their own site", () => {
  const rows = [12, 0, 7, 40].map((speed, i) =>
    frame(
      i * 0.2,
      track("a", speed, {
        x: 100,
        support: i === 3 ? "coasted" : "observed",
      }),
    ),
  );
  const [candidate] = analyseStopFrames(
    rows,
    { retainedHz: 5 },
    {
      scoringArea: null,
      joinFragments: false,
    },
  );
  assert.equal(candidate.minimum, null);
  assert.equal(candidate.reviewMinimum.speed, 0);
  assert.equal(candidate.trackMaximum.speed, 12);
  assert.ok(
    candidate.samples.every(({ lane, inMinimumBox }) => !lane && !inMinimumBox),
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

test("automatic highlights select clean cars with higher sampled minima and favour the longer tie", () => {
  const passage = (id, speed, overrides = {}) => ({
    id,
    start: 0,
    end: 10,
    minimum: { speed },
    classification: "car",
    clean: true,
    ...overrides,
  });
  const highlighted = highMinimumPassages([
    passage("rolling", 3),
    passage("long", 3, { end: 18 }),
    passage("fastest", 4),
    passage("slow", 2),
    passage("jumping", 20, { clean: false }),
    passage("cycle", 20, { classification: "cyclist" }),
  ]);
  assert.deepEqual(
    highlighted.map(({ id }) => id),
    ["fastest", "long", "rolling"],
  );
});

test("metric distributions include one value per eligible track at its measured bin", () => {
  const [minimum, maximum] = TRACK_REVIEW_METRICS;
  const tracks = [
    {
      id: "a",
      start: 0,
      reviewMinimum: { speed: 0 },
      trackMaximum: { speed: 10 / MPS_TO_MPH },
    },
    {
      id: "b",
      start: 1,
      reviewMinimum: null,
      trackMaximum: { speed: 5 / MPS_TO_MPH },
    },
    {
      id: "slow",
      start: 2,
      reviewMinimum: { speed: 0.01 },
      trackMaximum: null,
    },
    { id: "missing", start: 3 },
  ];
  assert.deepEqual(trackMetricDistribution(tracks, minimum), {
    count: 1,
    bins: [{ from: 0, to: 5, count: 1, share: 1 }],
  });
  assert.deepEqual(trackMetricDistribution(tracks, maximum), {
    count: 2,
    bins: [
      { from: 5, to: 10, count: 1, share: 0.5 },
      { from: 10, to: 15, count: 1, share: 0.5 },
    ],
  });
  assert.deepEqual(
    sortStopCandidates(tracks, "minimum", maximum.sample).map(({ id }) => id),
    ["b", "a", "slow", "missing"],
  );
  assert.deepEqual(
    sortStopCandidates(tracks, "minimum-desc", maximum.sample).map(
      ({ id }) => id,
    ),
    ["a", "b", "slow", "missing"],
  );
});

test("a 5 mph observed sample qualifies a track without removing slow samples or positions", () => {
  const peak = 5 / MPS_TO_MPH;
  const frames = [
    frame(
      0,
      track("slow", 0, { support: "observed" }),
      track("exact", 0, { support: "observed" }),
    ),
    frame(
      1,
      track("slow", peak - 0.00001, { support: "observed" }),
      track("exact", peak, { support: "observed" }),
    ),
    frame(2, track("slow", peak * 2, { support: "coasted", x: 9 })),
  ];
  const [slow, exact] = analyseStopFrames(
    frames,
    { retainedHz: 1 },
    { scoringArea: null, joinFragments: false },
  );
  assert.equal(slow.trackMaximum, null);
  assert.equal(slow.trackMinimum.speed, 0);
  assert.equal(slow.samples.length, 3);
  assert.equal(slow.samples.at(-1).x, 9);
  assert.equal(exact.trackMaximum.speed, peak);
  assert.equal(exact.trackMinimum.speed, 0);
});

test("restores the centre-speed trace through the Marina d bumper handoff", () => {
  const rows = [
    [17.224, 9.19, 7.26, "bumper"],
    [17.424, 7.61, 7.61, "tracker_fallback"],
    [17.624, 7.92, 7.92, "tracker_fallback"],
    [18.424, 10.53, 8.69, "bumper"],
  ];
  const [car] = analyseStopFrames(
    rows.map(([time, spd, vx, speed_source]) =>
      frame(time, track("d", spd, { vx, speed_source })),
    ),
    { retainedHz: 5 },
    { scoringArea: null },
  );
  assert.deepEqual(
    car.samples.map((row) => row.chartSpeed ?? row.speed),
    [7.26, 7.61, 7.92, 8.69],
  );
  assert.equal(car.trackMaximum.speed, 10.53);
  assert.equal(car.samples[3].gap, true);
  const { html } = timeChart(car, 500);
  assert.match(html, /aria-label="Selected track speed over time"/);
  assert.match(html, /<desc>Trace uses recorded centre speed\.<\/desc>/);
  assert.match(html, /Max 19\.43 mph/);
});
