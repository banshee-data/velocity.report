import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import homepageSurvey from "../../_data/homepageSurvey.js";
import surveyData from "../../_data/surveys.js";
import { marinaCrossingEncounter } from "../marina-crossing-encounter.js";
import {
  HOME_CHART_START_TRIM_SECONDS,
  HOME_MINIMUM_TRACK_SECONDS,
  homeCameraVantage,
  isShortHomeTrack,
  openingCarTiming,
  minimumPopupOpacity,
} from "../home-survey-model.js";
import {
  marinaHomepageTrackReview,
  marinaTrackReview,
} from "../marina-track-review.js";
import { mountFeaturedTrack } from "../home-survey-track.js";
import {
  marinaDisplayLanes,
  marinaStraightBoxYaw,
} from "../marina-travel-lanes.js";
import { formatSurveyTrackId, MPS_TO_MPH } from "../survey-model.js";
import {
  inMarinaMinimumArea,
  marinaLaneAt,
  marinaMinimumBoundary,
} from "../marina-stop-lanes.js";
import {
  analyseStopFrames,
  sortStopCandidates,
} from "../survey-stop-metrics.js";
import { formatTrackSpeed, lastNonCoastedTime } from "../survey-track-speed.js";

const inside = { x: 13.22, y: 7.34 };
const farAlongLane = { x: 13.69, y: -3.58 };
const betweenLanes = { x: -1, y: 30 };

import { timeChart } from "../survey-stop-review.js";

test("the homepage opens with all four reviewed Marina cars in recording order", async () => {
  const {
    openingTracks,
    featuredTrack,
    replayAssets,
    reviewedEncounter,
    publishedReviewedEncounter,
  } = await homepageSurvey();
  assert.equal(
    replayAssets,
    "/surveys/marina-broderick/replay-source/bumper-stride-1",
  );
  assert.equal(featuredTrack.id, "13");
  assert.deepEqual(
    openingTracks.map(
      ({ displayId, start, end, samples, trackMinimum, trackMaximum }) => {
        const cut = lastNonCoastedTime(samples);
        assert.equal(samples[0].time, start);
        assert.ok(cut < end);
        return [
          displayId,
          (cut - start).toFixed(1),
          formatTrackSpeed(trackMinimum.speed * MPS_TO_MPH),
          formatTrackSpeed(trackMaximum.speed * MPS_TO_MPH),
        ];
      },
    ),
    [
      ["000v", "10.3", "8.36 mph", "31.60 mph"],
      ["001b", "22.0", "1.81 mph", "29.23 mph"],
      ["002r", "23.7", "0.87 mph", "21.09 mph"],
      ["003a", "15.6", "4.60 mph", "31.20 mph"],
    ],
  );
  assert.equal(reviewedEncounter.id, "2r");
  assert.equal(publishedReviewedEncounter.id, "2s");
  assert.deepEqual(publishedReviewedEncounter.data, reviewedEncounter.data);
  assert.deepEqual(reviewedEncounter.data.approach, {
    start: { time: 51.024265, speed: 0.57 },
    end: { time: 56.12385, speed: 4.94 },
  });
});

test("the continuous opening holds the outgoing chart through overlaps and gaps", () => {
  const timing = openingCarTiming(
    [
      {
        start: 1,
        end: 4,
        samples: [{ time: 3 }, { time: 3.2, coasted: true }],
      },
      {
        start: 2,
        end: 5,
        samples: [{ time: 4.8 }, { time: 5, coasted: true }],
      },
      {
        start: 6,
        end: 9,
        samples: [{ time: 8 }, { time: 8.2, coasted: true }],
      },
    ],
    5,
  );
  assert.deepEqual(timing, { handoffs: [1, 3.2, 6], end: 8.2 });
});

test("the opening switches focused cars without seeking until the whole range wraps", (t) => {
  const previousObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  t.after(() => {
    if (previousObserver) globalThis.ResizeObserver = previousObserver;
    else delete globalThis.ResizeObserver;
  });
  const controls = new Map();
  const find = (name) => {
    if (!controls.has(name)) {
      controls.set(
        name,
        Object.assign(new EventTarget(), {
          clientWidth: 320,
          querySelector: () => null,
          setAttribute() {},
        }),
      );
    }
    return controls.get(name);
  };
  find("play").querySelector = () => ({ toggleAttribute() {} });
  const cars = [1, 4, 7, 10].map((start, index) => ({
    id: `${index + 1}`,
    start,
    end: start + 2,
    samples: [start, start + 1.8].map((time) => ({
      time,
      speed: 6,
      usable: true,
    })),
  }));
  const seeks = [];
  const focused = [];
  let seconds = cars[0].start;
  let onClock;
  let range;
  const tick = (time) => {
    seconds = time;
    onClock({ seconds });
  };
  const controller = new AbortController();
  const viewer = mountFeaturedTrack(
    find,
    {
      parts: [{ header: { frame_count: 21, duration_sec: 4 } }],
      playback: {
        setPlaying() {},
        snapshot: () => ({ seconds }),
        onChange(listener) {
          onClock = listener;
          return () => {};
        },
        setReviewRange(value) {
          range = value;
        },
        seek(time) {
          seeks.push(time);
          tick(time);
        },
      },
      interaction: {
        setReviewTracks(ids) {
          focused.push(...ids);
        },
      },
    },
    { id: "13" },
    cars,
    new Map(),
    controller.signal,
  );
  t.after(() => {
    viewer.dispose();
    controller.abort();
  });
  viewer.setVisible(true);
  const openingRange = range;
  tick(3.8);
  assert.deepEqual(focused, ["1"]);
  for (const time of [4, 7, 10]) tick(time);
  assert.deepEqual(focused, ["1", "2", "3", "4"]);
  assert.equal(range, openingRange);
  assert.deepEqual(seeks, []);
  range.onEnd();
  assert.deepEqual(seeks, [1]);
  assert.deepEqual(focused, ["1", "2", "3", "4", "1"]);
});

test("Marina through lanes share one axis, preserve approaches and yield to revised rows", () => {
  const asset = new URL(
    "../../scenes/marina-broderick/assets/vectors/vectors.geojson.gz",
    import.meta.url,
  );
  const source = JSON.parse(gunzipSync(readFileSync(asset)));
  const corrected = marinaDisplayLanes(source);
  const changed = corrected.features.filter(
    (feature, index) => feature !== source.features[index],
  );
  assert.equal(changed.length, 4);
  const crossing = (points) => points.filter(([, y]) => y >= -4 && y <= 28);
  const slopes = changed.map((feature) => {
    const points = feature.geometry.coordinates;
    const inside = crossing(points);
    const original = source.features.find(({ id }) => id === feature.id)
      .geometry.coordinates;
    const outside = (rows) => rows.filter((point) => !crossing([point]).length);
    assert.deepEqual(outside(points), outside(original));
    const [a, b] = [inside[0], inside.at(-1)];
    return (b[0] - a[0]) / (b[1] - a[1]);
  });
  assert.ok(slopes.every((slope) => Math.abs(slope - slopes[0]) < 1e-12));
  assert.equal(marinaDisplayLanes(corrected), corrected);
  const revised = structuredClone(source);
  const changedRow = revised.features.find(({ id }) => id === changed[0].id);
  crossing(changedRow.geometry.coordinates)[0][0] += 0.1;
  assert.equal(marinaDisplayLanes(revised), revised);
});

test("straight Marina box headings follow the lane through lateral drift and preserve turns", () => {
  const car = (positions) => ({
    classification: "car",
    samples: positions.map(([x, y]) => ({ x, y, usable: true })),
  });
  const through = [
    [5, 23],
    [5.3, 18],
    [7.4, 13],
    [7.1, 8],
    [6.2, 2],
    [7.6, -4],
  ];
  const negativeY = marinaStraightBoxYaw(car(through));
  assert.ok(Math.abs(negativeY + Math.PI / 2) < 0.1);
  assert.ok(
    Math.abs(
      marinaStraightBoxYaw(car(through.toReversed())) - negativeY - Math.PI,
    ) < 1e-8,
  );
  assert.equal(
    marinaStraightBoxYaw(
      car([
        [10, -12],
        [10, -5],
        [9.4, 1],
        [8, 4],
        [5, 8],
        [-2, 11],
        [-9, 12],
      ]),
    ),
    undefined,
  );
  assert.equal(
    marinaStraightBoxYaw({ ...car(through), classification: "pedestrian" }),
    undefined,
  );
});

test("the scoring box extends along both approaches and includes its boundaries", () => {
  for (const point of [
    { x: 13.3, y: -2 },
    { x: 11.5, y: 30 },
  ]) {
    assert.ok(inMarinaMinimumArea(point));
    assert.equal(marinaLaneAt(point), "Marina westbound outer");
  }
  assert.ok(!inMarinaMinimumArea({ x: 13, y: -4 }));
  assert.ok(!inMarinaMinimumArea({ x: 11.5, y: 33 }));
  assert.ok(!inMarinaMinimumArea({ x: 20, y: 14 }));
  assert.ok(
    marinaMinimumBoundary.every(([x, y]) => inMarinaMinimumArea({ x, y })),
  );
});

test("the scoring area cuts out the sidewalks and leaves the Broderick mouth open", () => {
  assert.ok(inMarinaMinimumArea({ x: -8, y: 12 }));
  assert.ok(inMarinaMinimumArea({ x: 15, y: 11 }));
  for (const point of [
    { x: -8.25, y: 5.56 },
    { x: -7, y: 22 },
    { x: -4, y: 1 },
    { x: 17, y: 11 },
  ]) {
    assert.ok(!inMarinaMinimumArea(point));
  }
});

test("the maximum spans all usable samples while minima use the scoring box and lanes", () => {
  assert.equal(marinaLaneAt(inside), "Marina westbound outer");
  assert.ok(!inMarinaMinimumArea(farAlongLane));
  assert.ok(inMarinaMinimumArea(betweenLanes));
  assert.equal(marinaLaneAt(betweenLanes), null);
  const frame = (t, ...rows) => ({ t: t * 1e6, tr: rows });
  const a = { id: "a", ...inside };
  const b = { id: "b", ...inside };
  const tracks = analyseStopFrames(
    [
      frame(0, { ...a, spd: 0 }, { ...b, ...farAlongLane, spd: 0.1 }),
      frame(
        1,
        { ...a, spd: 20, support: "predicted" },
        { ...b, ...betweenLanes, spd: 0.2 },
      ),
      frame(2, { ...a, spd: 1.44 }, { ...b, spd: 2, support: "observed" }),
      frame(
        3,
        { ...a, ...betweenLanes, spd: 0, mspd: 1.44 },
        { ...b, ...farAlongLane, spd: 8 },
        { id: "c", ...farAlongLane, spd: 0.1 },
      ),
      frame(4, { id: "d", ...inside, spd: 0, mspd: 5 }),
    ],
    { retainedHz: 1 },
    { joinFragments: false },
  );
  assert.deepEqual(
    tracks.map(({ minimum }) => minimum?.speed),
    [1.44, 2, undefined, 0],
  );
  assert.deepEqual(
    tracks.map(({ trackMinimum }) => trackMinimum?.speed),
    [0, 0.2, undefined, 0],
  );
  assert.deepEqual(
    tracks.map(({ trackMaximum }) => trackMaximum?.speed),
    [undefined, 8, undefined, undefined],
  );
  assert.equal(tracks[1].trackMaximum.time, 3);
  const { html } = timeChart(tracks[1], 460, { markBox: true });
  assert.match(html, /data-stop-maximum-callout/);
  assert.match(html, /Track maximum · 17.89 mph at 3.0s/);
  assert.equal(tracks[0].minimum.lane, marinaLaneAt(inside));
  assert.deepEqual(
    sortStopCandidates(tracks, "minimum").map(({ id }) => id),
    ["d", "a", "b", "c"],
  );
  assert.deepEqual(
    sortStopCandidates(tracks, "minimum-desc").map(({ id }) => id),
    ["b", "a", "d", "c"],
  );
});

test("homepage scroll visits all three vantages and takes the shortest turn", () => {
  const a = { azimuth_deg: 350, polar_deg: 50, distance_m: 80 };
  const b = { azimuth_deg: 10, polar_deg: 62, distance_m: 60, offset_x: 4 };
  const c = { azimuth_deg: 15, polar_deg: 0, distance_m: 44, zoom: 0.25 };
  const views = [a, b, c];
  assert.deepEqual(homeCameraVantage(views, 0.25), {
    azimuth_deg: 0,
    polar_deg: 56,
    distance_m: 70,
    zoom: 1,
    offset_x: 2,
    offset_y: 0,
  });
  assert.equal(homeCameraVantage(views, -1).azimuth_deg, 350);
  assert.equal(homeCameraVantage(views, 0.5).azimuth_deg, 10);
  assert.equal(homeCameraVantage(views, 0.75).polar_deg, 31);
  assert.equal(homeCameraVantage(views, 2).polar_deg, 0);
  assert.equal(homeCameraVantage(views, 2).distance_m, 44);
});

test("a speed plot shows five-second ticks and a fractional track endpoint", () => {
  const samples = [10, 23.2].map((time) => ({ time, speed: 1, usable: true }));
  const { html } = timeChart({ start: 10, end: 23.2, samples }, 460);
  assert.deepEqual(
    [...html.matchAll(/class="stop-time-tick"[^>]*>([^<]+)/g)].map(
      (match) => match[1],
    ),
    ["0s", "5s", "10s", "13.2s"],
  );
});

test("only the homepage chart skips the first 1.5 seconds of the trace", () => {
  const samples = [
    { time: 10, speed: 0, usable: true, inMinimumBox: true },
    { time: 11, speed: 0.04, usable: true, inMinimumBox: true },
    { time: 11.5, speed: 2, usable: true, inMinimumBox: true },
    { time: 15, speed: 2, usable: true, inMinimumBox: true },
  ];
  const track = { start: 10, end: 15, samples, trackMinimum: samples[0] };
  const survey = timeChart(track, 460);
  assert.equal(survey.timeAt(34), 10);
  assert.match(
    survey.html,
    /gradientUnits="userSpaceOnUse" x1="34" x2="444" y1="0" y2="0"/,
  );
  assert.match(survey.html, /class="stop-track-minimum"[^>]+stroke="#10B981"/);
  const home = timeChart(track, 460, {
    markBox: true,
    startTrimSeconds: HOME_CHART_START_TRIM_SECONDS,
  });
  assert.equal(home.timeAt(34), 11.5);
  assert.equal(home.timeAt(444), 15);
  assert.equal(home.x(11.49), null);
  assert.match(home.html, /text-anchor="start">1.5s/);
  assert.match(home.html, /data-stop-minimum-callout[\s\S]*?Min 4\.47 mph/);
  assert.match(home.html, /data-stop-maximum-callout[\s\S]*?Max 4\.47 mph/);
  const labelYs = [
    ...home.html.matchAll(
      /data-stop-(?:minimum|maximum)-callout>[\s\S]*?<text [^>]*y="([^"]+)"/g,
    ),
  ];
  assert.ok(Math.abs(Number(labelYs[0][1]) - Number(labelYs[1][1])) >= 13);
  assert.equal(
    timeChart({ ...track, end: 11, samples: samples.slice(0, 2) }, 460, {
      startTrimSeconds: HOME_CHART_START_TRIM_SECONDS,
    }).timeAt,
    null,
  );
});

function gradientStops(html) {
  return [...html.matchAll(/<stop offset="([^"]+)" stop-color="([^"]+)"/g)].map(
    ([, offset, colour]) => [Number(offset), colour],
  );
}

test("track telemetry maps the gradient, fill and extrema to the shared mph scale", () => {
  const samples = [0, 5, 15, 20, 30, 40, 49].map((mph, time) => ({
    time,
    speed: mph / MPS_TO_MPH,
    usable: true,
  }));
  const track = {
    start: 0,
    end: 6,
    samples,
    trackMinimum: samples[0],
    trackMaximum: samples[5],
  };
  const { html } = timeChart(track, 480, { markBox: true });
  assert.deepEqual(gradientStops(html), [
    [0, "#10B981"],
    [1 / 6, "#10B981"],
    [1 / 6, "#06B6D4"],
    [2 / 6, "#06B6D4"],
    [2 / 6, "#F59E0B"],
    [3 / 6, "#F59E0B"],
    [3 / 6, "#F97316"],
    [4 / 6, "#F97316"],
    [4 / 6, "#EF4444"],
    [1, "#EF4444"],
  ]);
  assert.match(html, /data-stop-speed-area fill="url\(#stop-speed-scale-/);
  assert.match(html, /class="stop-series" stroke="url\(#stop-speed-scale-/);
  assert.match(html, /data-stop-harm-threshold stroke-dasharray="4 3"/);
  assert.doesNotMatch(html, /20 mph harm threshold/);
  assert.match(
    html,
    /class="stop-track-minimum"[^>]*fill="#10B981" stroke="#10B981"/,
  );
  assert.match(
    html,
    /class="stop-track-maximum"[^>]*fill="#EF4444" stroke="#FFFFFF"/,
  );
});

test("the area uses orange through the full 21 mph interval between threshold crossings", () => {
  const samples = [
    [0, 19],
    [2, 21],
    [6, 21],
    [8, 19],
  ].map(([time, mph]) => ({
    time,
    speed: mph / MPS_TO_MPH,
    usable: true,
  }));
  const { html } = timeChart({ start: 0, samples }, 480);
  assert.deepEqual(gradientStops(html), [
    [0, "#F59E0B"],
    [0.125, "#F59E0B"],
    [0.125, "#F97316"],
    [0.875, "#F97316"],
    [0.875, "#F59E0B"],
    [1, "#F59E0B"],
  ]);
});

test("the speed fill holds each run's colour up to a gap", () => {
  const samples = [
    [0, 12],
    [1, 12],
    [3, 21],
    [4, 21],
  ].map(([time, mph]) => ({
    time,
    speed: mph / MPS_TO_MPH,
    usable: true,
    gap: time === 3,
  }));
  const { html } = timeChart({ start: 0, samples }, 480);
  assert.deepEqual(gradientStops(html), [
    [0, "#06B6D4"],
    [0.25, "#06B6D4"],
    [0.75, "#F97316"],
    [1, "#F97316"],
  ]);
  assert.equal([...html.matchAll(/data-stop-speed-area/g)].length, 2);
});

test("encounter marks appear only when a survey view supplies them", () => {
  const samples = [0, 1, 2].map((time) => ({ time, speed: 2, usable: true }));
  const encounter = {
    approach: { start: samples[0], end: samples[1] },
    closest: { time: 1.5, distance: 2 },
  };
  const track = { start: 0, samples, encounter };
  // The homepage can carry the reviewed encounter in its data without drawing it.
  const home = timeChart(track, 460, { markBox: true });
  assert.doesNotMatch(home.html, /data-stop-(crossing|closest)-approach/);
  const fullscreen = timeChart(track, 460, { encounter });
  assert.match(fullscreen.html, /data-stop-crossing-approach/);
  assert.match(fullscreen.html, /data-stop-closest-approach/);
});

test("speed charts end before the final coast while the replay keeps its full lifetime", () => {
  const [track] = analyseStopFrames(
    [
      { t: 0, tr: [{ ...inside, id: "a", spd: 2 }] },
      { t: 1e6, tr: [{ ...inside, id: "a", spd: 2, coasted: true }] },
      { t: 2e6, tr: [{ ...inside, id: "a", spd: 3 }] },
      { t: 3e6, tr: [{ ...inside, id: "a", spd: 4, coasted: true }] },
      { t: 4e6, tr: [{ ...inside, id: "a", spd: 4, support: "coasted" }] },
    ],
    { retainedHz: 1 },
  );
  assert.equal(track.end, 4);
  assert.equal(track.samples.length, 5);
  for (const startTrimSeconds of [0, HOME_CHART_START_TRIM_SECONDS]) {
    const chart = timeChart(track, 460, { markBox: true, startTrimSeconds });
    assert.equal(chart.timeAt(444), 2);
    assert.equal(chart.x(2), 444);
    assert.equal(chart.x(3), null);
    assert.match(chart.html, /data-stop-maximum-callout[\s\S]*?Max 6\.71 mph/);
    assert.match(chart.html, /data-stop-minimum-callout/);
  }
});

test("home trail filtering uses the recorded track lifetime and keeps tracks exactly at the cutoff", () => {
  assert.equal(HOME_MINIMUM_TRACK_SECONDS, 3);
  assert.ok(isShortHomeTrack([20, 22.999999], HOME_MINIMUM_TRACK_SECONDS));
  assert.ok(!isShortHomeTrack([20, 23], HOME_MINIMUM_TRACK_SECONDS));
  assert.ok(isShortHomeTrack([20, 24.999999], 5));
  assert.ok(!isShortHomeTrack([17.024327, 22.024327], 5));
  assert.ok(isShortHomeTrack([20, 25], 10));
  assert.ok(!isShortHomeTrack([20, 20], 0));
  assert.ok(!isShortHomeTrack(undefined, 20));
});

test("public track IDs are left-padded without truncating longer IDs", () => {
  assert.equal(formatSurveyTrackId("2a"), "002a");
  assert.equal(formatSurveyTrackId("abc"), "0abc");
  assert.equal(formatSurveyTrackId("abcde"), "abcde");
});

test("the reviewed Marina handoff keeps one track and breaks its speed trace", () => {
  const header = {
    site: "marina-broderick",
    start_ns: "1788368604602530330",
    source_vrlog_sha256:
      "e8fad59d1262159ce3880b5efece6b9fe9763eecd1bbbf48820a51fae9e005d7",
    frame_stride: 2,
  };
  const review = marinaTrackReview(header);
  assert.equal(
    marinaTrackReview({ ...header, source_vrlog_sha256: "new-export" }),
    undefined,
  );
  assert.equal(marinaTrackReview({ ...header, start_ns: "0" }), undefined);
  const first = { id: "10", ...inside, spd: 1, c: "car" };
  const second = { id: "1s", ...farAlongLane, spd: 2, c: "car" };
  const other = { id: "unrelated" };
  const before = { t: 26_024_321, tr: [first, second, other] };
  const after = { t: 26_224_231, tr: [second, first, other] };
  assert.deepEqual(review(before).tr, [first, other]);
  assert.deepEqual(review(after).tr, [
    { ...second, id: "10", replayFragmentId: "1s" },
    other,
  ]);
  assert.deepEqual(after.tr, [second, first, other]);
  const tracks = analyseStopFrames([review(before), review(after)], {
    retainedHz: 5,
  });
  assert.equal(tracks.length, 1);
  assert.deepEqual(
    tracks[0].samples.map(({ speed, gap }) => [speed, gap]),
    [
      [1, false],
      [2, true],
    ],
  );
});

test("Marina review deduplicates and removes the flagged detections in the published frames", () => {
  const part = new URL(
    "../../scenes/marina-broderick/assets/part-000/",
    import.meta.url,
  );
  const read = (name) => JSON.parse(readFileSync(new URL(name, part), "utf8"));
  const header = read("header.json");
  const review = marinaTrackReview(header);
  assert.equal(marinaTrackReview({ ...header, frame_stride: 1 }), undefined);
  assert.equal(
    marinaTrackReview({ ...header, site: "ashbury-downey" }),
    undefined,
  );
  const pairs = new Map([
    ["3a", "3b"],
    ["3h", "3g"],
    ["1o", "1z"],
    ["2s", "2v"],
    ["33", "32"],
  ]);
  const removed = ["t", "1j"];
  const seenFragments = new Set();
  const aliasPrefix = [];
  const { chunks } = read("index.json");
  for (const frame of surveyData.timelineFrames(
    fileURLToPath(part),
    chunks.slice(0, 2),
  )) {
    const reviewed = review(frame);
    const raw = new Map(frame.tr?.map((track) => [track.id, track]));
    const tracks = reviewed.tr ?? [];
    for (const [id, fragment] of pairs) {
      const primary = raw.get(id);
      const alias = raw.get(fragment);
      const samples = tracks.filter((track) => track.id === id);
      assert.equal(samples.length, primary || alias ? 1 : 0);
      assert.ok(tracks.every((track) => track.id !== fragment));
      if (alias) seenFragments.add(fragment);
      if (primary) assert.equal(samples[0], primary);
      else if (alias) {
        assert.deepEqual(samples[0], {
          ...alias,
          id,
          replayFragmentId: fragment,
        });
        aliasPrefix.push([fragment, frame.t]);
      }
    }
    for (const id of removed) {
      if (raw.has(id)) seenFragments.add(id);
      assert.ok(tracks.every((track) => track.id !== id));
    }
  }
  assert.deepEqual(seenFragments, new Set([...pairs.values(), ...removed]));
  assert.deepEqual(aliasPrefix, [
    ["32", 60_423_826],
    ["32", 60_624_144],
    ["3g", 75_823_898],
  ]);
});

test("the homepage review follows the same observed subjects through the new export", () => {
  function readOpening(variant) {
    const part = new URL(
      `../../scenes/marina-broderick/${variant}/part-000/`,
      import.meta.url,
    );
    const read = (name) =>
      JSON.parse(readFileSync(new URL(name, part), "utf8"));
    return {
      header: read("header.json"),
      frames: surveyData.timelineFrames(
        fileURLToPath(part),
        read("index.json").chunks.slice(0, 2),
      ),
    };
  }

  const published = readOpening("assets");
  const homepage = readOpening("replay-source/bumper-stride-1");
  const review = marinaHomepageTrackReview(homepage.header);
  assert.equal(typeof review, "function");
  assert.equal(marinaHomepageTrackReview(published.header), undefined);
  assert.equal(marinaTrackReview(homepage.header), undefined);
  assert.equal(homepage.header.frame_stride, 1);
  assert.equal(homepage.header.frame_count, 12021);
  assert.equal(
    homepage.header.source_vrlog_sha256,
    published.header.source_vrlog_sha256,
  );

  const matches = new Map([
    ["v", "v"],
    ["1b", "1b"],
    ["2s", "2r"],
    ["3a", "3a"],
    ["13", "13"],
    ["10", "10"],
    ["1s", "1s"],
    ["3b", "3b"],
    ["3h", "3h"],
    ["3g", "3g"],
    ["1o", "1o"],
    ["1z", "1z"],
    ["2v", "2v"],
    ["2a", "2a"],
    ["33", "33"],
    ["32", "32"],
    ["t", "t"],
    ["1j", "1j"],
  ]);
  const seen = new Set();
  const byRotation = new Map(
    Array.from(homepage.frames, (frame) => [frame.f, frame]),
  );
  for (const frame of published.frames) {
    if (frame.t > 90_000_000) break;
    const native = byRotation.get(frame.f);
    assert.equal(native.t, frame.t);
    const reviewed = review(native);
    for (const { id, x, y, vx, vy, coasted } of frame.tr ?? []) {
      const replayId = matches.get(id);
      if (!replayId || coasted) continue;
      const row = native.tr?.find((track) => track.id === replayId);
      assert.deepEqual(
        [row?.x, row?.y, row?.vx, row?.vy, Boolean(row?.coasted)],
        [x, y, vx, vy, false],
      );
      if (id === "t" || id === "1j" || id === "3g")
        assert.ok(!reviewed.tr.some((track) => track.id === replayId));
      seen.add(id);
    }
  }
  assert.deepEqual(seen, new Set(matches.keys()));
});

test("the minimum popup holds for five seconds, then fades over 600 ms", () => {
  assert.equal(minimumPopupOpacity(19.999, 20), 0);
  assert.equal(minimumPopupOpacity(20, 20), 1);
  assert.equal(minimumPopupOpacity(25, 20), 1);
  assert.ok(Math.abs(minimumPopupOpacity(25.3, 20) - 0.5) < 1e-9);
  assert.equal(minimumPopupOpacity(25.601, 20), 0);
  assert.equal(minimumPopupOpacity(25.3, 20, true), 0);
});

test("crossing review distinguishes speeding up on approach from entering an occupied crossing", () => {
  const vehicle = { id: "car", trackMinimum: { time: 0, speed: 0.57 } };
  const pedestrian = { id: "ped" };
  const frame = (time, y, speed, x, support) => ({
    t: time * 1e6,
    tr: [
      {
        id: "car",
        bx: 4,
        by: y,
        l: 2,
        w: 2,
        bh: -Math.PI / 2,
        spd: speed,
        support,
      },
      { id: "ped", bx: x, by: 6, l: 0.6, w: 0.6, bh: 0 },
    ],
  });
  const frames = [
    frame(0, 14, 0.57, 4),
    frame(1, 11.8, 4.79, 1),
    frame(2, 9.2, 5.7, -2.4),
    frame(3, 6, 6, 4, "predicted"),
  ];
  const event = marinaCrossingEncounter(frames, vehicle, pedestrian);
  assert.deepEqual(event.entry, { time: 2, pedestrianInCrossing: false });
  assert.deepEqual(event.approach.end, { time: 1, speed: 4.79 });
  assert.equal(event.closest.time, 1);
  assert.ok(Math.abs(event.closest.distance - Math.hypot(1.7, 4.5)) < 1e-9);
});
