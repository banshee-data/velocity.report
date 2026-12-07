// Tests for the timeline strip. The 2D context records enough paint operations
// to check which side of the centre line each series uses.

import { test, describe, afterEach } from "node:test";
import assert from "node:assert/strict";

import { createTimelineStrip } from "../scene-timeline.js";
import { MPS_TO_MPH } from "../survey-model.js";
import {
  replayVehiclePeak,
  trackSpeedBand,
  trackSpeedCounts,
} from "../survey-track-speed.js";

test("the peak readout stays steady while tracker and bumper samples select different speed bands", () => {
  const first = { id: "c", spd: 1.8, speed_source: "tracker_fallback" };
  const stopped = { id: "c", spd: 0, speed_source: "bumper" };
  const moving = { id: "c", spd: 10, speed_source: "bumper" };
  const peaks = { c: 11.62 };
  assert.equal(replayVehiclePeak(first, peaks), 11.62);
  assert.equal(replayVehiclePeak(stopped, peaks), 11.62);
  assert.equal(replayVehiclePeak(moving, peaks), 11.62);
  assert.equal(trackSpeedBand(first.spd, MPS_TO_MPH).key, "yield");
  assert.equal(trackSpeedBand(stopped.spd, MPS_TO_MPH).key, "yield");
  assert.equal(trackSpeedBand(moving.spd, MPS_TO_MPH).key, "over");
});

test("vehicle peaks are local to a part and keep a measured zero", () => {
  const row = { id: "c", spd: 2 };
  assert.equal(replayVehiclePeak(row, { c: 0 }), 0);
  assert.equal(replayVehiclePeak(row, { c: 4 }), 4);
  assert.equal(replayVehiclePeak(row, { d: 17 }), undefined);
  assert.equal(replayVehiclePeak(row, { c: null }), undefined);
  assert.equal(replayVehiclePeak(row, undefined), undefined);
});

/** A canvas stand-in that lets tests fire events and read attributes. */
function fakeCanvas({ width = 600 } = {}) {
  const handlers = new Map();
  const attrs = new Map();
  const noop = () => {};
  const fills = [];
  const strokes = [];
  let path = [];
  const ctx = new Proxy(
    {
      canvas: null,
      fillRect(x, y, width, height) {
        fills.push({ colour: this.fillStyle, x, y, width, height });
      },
      beginPath() {
        path = [];
      },
      moveTo(x, y) {
        path.push([x, y]);
      },
      lineTo(x, y) {
        path.push([x, y]);
      },
      stroke() {
        strokes.push({ colour: this.strokeStyle, path: [...path] });
      },
    },
    {
      get: (t, k) =>
        k in t ? t[k] : typeof k === "string" ? (t[k] ?? noop) : undefined,
      set: (t, k, v) => ((t[k] = v), true),
    },
  );
  return {
    clientWidth: width,
    clientHeight: 76,
    paint: { fills, strokes },
    style: {},
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, width, top: 0, height: 76 }),
    addEventListener(type, fn) {
      handlers.set(type, fn);
    },
    setPointerCapture: noop,
    setAttribute(k, v) {
      attrs.set(k, v);
    },
    getAttribute: (k) => attrs.get(k) ?? null,
    fire(type, event) {
      handlers.get(type)?.({ preventDefault() {}, ...event });
    },
  };
}

function setup({ duration = 600, width = 600, darkTheme } = {}) {
  const canvas = fakeCanvas({ width });
  const seeks = [];
  const strip = createTimelineStrip({
    canvas,
    summary: {
      bucket_seconds: 5,
      max_speed: 20,
      buckets: Array.from({ length: 120 }, (_, i) => ({
        ped: i % 3,
        cyc: i % 5 === 0 ? 1 : 0,
        veh: i % 2,
        spd: 10,
      })),
    },
    duration,
    onSeek: (s) => seeks.push(s),
    darkTheme,
  });
  return { canvas, strip, seeks };
}

test("following timeline shades gaps between stationary review periods", () => {
  const canvas = fakeCanvas({ width: 100 });
  const strip = createTimelineStrip({
    canvas,
    summary: { buckets: [] },
    duration: 10,
    mode: "following",
    reviewPeriods: [
      { start: 1, end: 3 },
      { start: 6, end: 9 },
    ],
    onSeek: () => {},
  });
  const gaps = canvas.paint.fills.filter((f) => f.colour === "#4b3e4a");
  assert.deepEqual(
    gaps.map((f) => [f.x, f.width]),
    [
      [0, 10],
      [30, 30],
      [90, 10],
    ],
  );
  strip.dispose();
});

test("following mode preserves missing DRAC and supports exact seek", () => {
  const canvas = fakeCanvas(),
    seeks = [];
  const strip = createTimelineStrip({
    canvas,
    mode: "following",
    duration: 10,
    onSeek: (s) => seeks.push(s),
    summary: {
      bucket_seconds: 5,
      buckets: [
        { maximum_experimental_drac_mps2: 0, minimum_time_gap_s: 0.1 },
        {},
      ],
    },
  });
  assert.equal(
    canvas.paint.fills.filter((f) => f.colour === "#ffae62").length,
    1,
  );
  assert.equal(
    canvas.paint.fills.filter((f) => f.colour === "#34404b").length,
    1,
  );
  canvas.fire("pointerdown", { clientX: 300 });
  assert.deepEqual(seeks, [5]);
  assert.equal(strip.bucketAt(7).maximum_experimental_drac_mps2, undefined);
  strip.dispose();
});

describe("timeline strip", () => {
  test("vehicles rise above the line while walking and cycling fall below", () => {
    const canvas = fakeCanvas({ width: 100 });
    createTimelineStrip({
      canvas,
      summary: {
        bucket_seconds: 5,
        max_speed: 20,
        buckets: [{ ped: 1, cyc: 1, veh: 1, spd: 20 }],
      },
      duration: 5,
    });
    const middle = canvas.clientHeight / 2;
    const vehicle = canvas.paint.fills.find(
      (fill) => fill.colour === "#f2504b",
    );
    const walking = canvas.paint.fills.find(
      (fill) => fill.colour === "#10b981",
    );
    const cycling = canvas.paint.fills.find(
      (fill) => fill.colour === "#6aa9ff",
    );
    assert.ok(vehicle.y < middle && vehicle.y + vehicle.height <= middle);
    assert.ok(walking.y >= middle);
    assert.ok(cycling.y >= walking.y + walking.height);
  });

  test("a click seeks to the fraction of the recording under it", () => {
    const { canvas, seeks } = setup({ duration: 600, width: 600 });
    canvas.fire("pointerdown", { pointerId: 1, clientX: 150 });
    assert.equal(seeks.at(-1), 150);
  });

  test("a seek is clamped to the recording", () => {
    const { canvas, seeks } = setup({ duration: 600, width: 600 });
    canvas.fire("pointerdown", { pointerId: 1, clientX: -80 });
    canvas.fire("pointerdown", { pointerId: 1, clientX: 5000 });
    assert.deepEqual(seeks, [0, 600]);
  });

  // The strip replaced a range input, which was the only way to scrub without
  // a pointer. These keys are that capability, not a nicety.
  describe("keyboard scrubbing", () => {
    const cases = [
      ["ArrowRight", {}, 101],
      ["ArrowLeft", {}, 99],
      ["ArrowRight", { shiftKey: true }, 130],
      ["PageDown", {}, 130],
      ["PageUp", {}, 70],
      ["Home", {}, 0],
      ["End", {}, 600],
    ];
    for (const [key, mods, want] of cases) {
      test(`${key}${mods.shiftKey ? " with shift" : ""} seeks to ${want}`, () => {
        const { canvas, strip, seeks } = setup({ duration: 600 });
        strip.setPlayhead(100);
        canvas.fire("keydown", { key, ...mods });
        assert.equal(seeks.at(-1), want);
      });
    }

    test("stepping past either end stops at it", () => {
      const { canvas, strip, seeks } = setup({ duration: 600 });
      strip.setPlayhead(0);
      canvas.fire("keydown", { key: "ArrowLeft" });
      assert.equal(seeks.at(-1), 0);
      strip.setPlayhead(600);
      canvas.fire("keydown", { key: "ArrowRight" });
      assert.equal(seeks.at(-1), 600);
    });

    test("an unrelated key is left to the page", () => {
      const { canvas, seeks } = setup();
      canvas.fire("keydown", { key: "a" });
      assert.deepEqual(seeks, []);
    });
  });

  test("the strip announces its range to a screen reader", () => {
    const { canvas } = setup({ duration: 663 });
    assert.equal(canvas.getAttribute("aria-valuemin"), "0");
    assert.equal(canvas.getAttribute("aria-valuemax"), "663");
  });

  test("the strip can focus seeking on a shorter loop", () => {
    const { canvas, strip, seeks } = setup({ duration: 600, width: 600 });
    strip.setDuration(30);
    canvas.fire("pointerdown", { pointerId: 1, clientX: 300 });
    assert.equal(seeks.at(-1), 15);
    assert.equal(canvas.getAttribute("aria-valuemax"), "30");
  });

  test("a collapsed strip seeks to zero rather than NaN", () => {
    const { canvas, seeks } = setup({ width: 0 });
    canvas.fire("pointerdown", { pointerId: 1, clientX: 40 });
    assert.equal(seeks.at(-1), 0);
  });

  // The playhead follows the page's colour scheme. Outside a browser there is
  // no scheme to ask, and the strip must still draw rather than throw.
  describe("playhead colour", () => {
    const originalMatchMedia = globalThis.matchMedia;
    afterEach(() => {
      if (originalMatchMedia === undefined) delete globalThis.matchMedia;
      else globalThis.matchMedia = originalMatchMedia;
    });

    /** The playhead is the full-height vertical stroke at its position. */
    function playheadAt(canvas, x) {
      return canvas.paint.strokes.findLast(
        ({ path }) =>
          path.length === 2 &&
          path.every(([px]) => px === x) &&
          path[0][1] === 0 &&
          path[1][1] === canvas.clientHeight,
      );
    }

    test("a dark survey canvas keeps a white playhead under a light OS preference", () => {
      globalThis.matchMedia = () => ({ matches: false });
      const { canvas, strip } = setup({ darkTheme: true });
      strip.setPlayhead(300);
      assert.equal(playheadAt(canvas, 300)?.colour, "#ffffff");
    });

    const cases = [
      [
        "with no colour scheme to ask, it is drawn for a dark page",
        undefined,
        "#ffffff",
      ],
      ["a dark page gets a white playhead", true, "#ffffff"],
      ["a light page gets a near-black playhead", false, "#111827"],
    ];
    for (const [name, dark, colour] of cases) {
      test(name, () => {
        const queries = [];
        if (dark === undefined) delete globalThis.matchMedia;
        else
          globalThis.matchMedia = (query) => {
            queries.push(query);
            return { matches: dark };
          };
        const { canvas, strip } = setup({ duration: 600, width: 600 });
        strip.setPlayhead(300);
        assert.equal(playheadAt(canvas, 300)?.colour, colour);
        if (dark !== undefined) {
          assert.ok(queries.length > 0);
          assert.ok(queries.every((q) => q === "(prefers-color-scheme: dark)"));
        }
      });
    }
  });
});

test("traffic timelines draw counts and the playhead without a maximum-speed line", () => {
  const { canvas } = setup();
  assert.equal(canvas.paint.strokes.length, 2);
  assert.ok(canvas.paint.fills.length > 0);
});

test("the timeline stacks vehicle counts white, crimson, orange, amber and uses grey for missing data", () => {
  const canvas = fakeCanvas({ width: 150 });
  const strip = createTimelineStrip({
    canvas,
    duration: 15,
    summary: {
      bucket_seconds: 5,
      buckets: [{ veh: 4, ped: 1 }, { veh: 2, spd: 70 }, { veh: 0 }],
    },
    vehicleTimelineBands: [
      { extreme: 0.5, high: 0.5, over: 1, neighbourhood: 2 },
      null,
      { extreme: 0, high: 0, over: 0, neighbourhood: 0 },
    ],
  });
  assert.deepEqual(
    canvas.paint.fills.map(({ colour, x, y, height }) => [
      colour,
      x,
      y,
      height,
    ]),
    [
      ["#FFFFFF", 0, 33.75, 4.25],
      ["#EF4444", 0, 29.5, 4.25],
      ["#F97316", 0, 21, 8.5],
      ["#F59E0B", 0, 4, 17],
      ["#10b981", 0, 38, 8.5],
      ["#8899a6", 50, 21, 17],
    ],
  );
  strip.dispose();
});

test("the track palette has the same boundaries in mph and recorded units", () => {
  const boundaries = [
    [0, "yield", "#10B981"],
    [5, "human", "#06B6D4"],
    [15, "neighbourhood", "#F59E0B"],
    [20, "over", "#F97316"],
    [30, "high", "#EF4444"],
    [40, "extreme", "#FFFFFF"],
  ];
  boundaries.forEach(([mph, key, css], i) => {
    assert.equal(trackSpeedBand(mph).css, css);
    assert.equal(trackSpeedBand(mph / MPS_TO_MPH, MPS_TO_MPH).key, key);
    if (i > 0)
      assert.equal(trackSpeedBand(mph - 0.01).key, boundaries[i - 1][1]);
  });
  assert.equal(trackSpeedBand(-1), null);
  assert.equal(trackSpeedBand(undefined), null);
});

test("the speed timeline counts each ID once at its peak, on the side of its prevailing mode", () => {
  const sample = (id, mph, c) => ({ id, c, spd: mph / MPS_TO_MPH });
  const summary = {
    bucket_seconds: 5,
    buckets: [{ n: 3, veh: 9, ped: 9, cyc: 9 }, { n: 1 }, { n: 2 }],
  };
  const bands = trackSpeedCounts(
    [
      {
        t: 0,
        tr: [
          sample("a", 0, "car"),
          sample("b", 7),
          sample("c", 1, "cyclist"),
          sample("d", 2, "pedestrian"),
          sample("e", 12, "car"),
        ],
      },
      {
        t: 200_000,
        tr: [
          sample("a", 7, "pedestrian"),
          sample("b", 6, "unknown"),
          sample("c", 25, "cyclist"),
          sample("e", 12, "pedestrian"),
        ],
      },
      { t: 400_000, tr: [sample("a", 2, "car"), { id: "d", spd: null }] },
      { t: 5_000_000, tr: [sample("a", 3, "pedestrian")] },
      { t: 10_000_000, tr: [sample("a", 3, "pedestrian")] },
    ],
    summary,
  );
  const nonzero = (band) =>
    Object.fromEntries(Object.entries(band).filter(([, count]) => count));
  assert.deepEqual(nonzero(bands[0].vehicles), { human: 1 });
  assert.deepEqual(nonzero(bands[0].walkingCycling), { yield: 1, over: 1 });
  assert.deepEqual(nonzero(bands[1].vehicles), {});
  assert.deepEqual(nonzero(bands[1].walkingCycling), { yield: 1 });
  assert.equal(bands[2], null);

  const canvas = fakeCanvas({ width: 150 });
  const strip = createTimelineStrip({
    canvas,
    summary,
    trackTimelineBands: bands,
    duration: 15,
  });
  assert.deepEqual(
    canvas.paint.fills.map(({ colour, x, y, height }) => [
      colour,
      x,
      y,
      height,
    ]),
    [
      ["#10B981", 0, 38, 17],
      ["#06B6D4", 0, 21, 17],
      ["#F97316", 0, 55, 17],
      ["#10B981", 50, 38, 17],
    ],
  );
  canvas.fire("pointermove", { clientX: 25, buttons: 0 });
  assert.match(canvas.title, /People and bikes · 20–<30 mph · 1/);
  assert.match(canvas.title, /Motor vehicles · 5–<15 mph · 1/);
  strip.dispose();
});
