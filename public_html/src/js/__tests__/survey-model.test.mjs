import test from "node:test";
import assert from "node:assert/strict";

import {
  FAMILIES,
  comparabilityNotes,
  datasetLinks,
  compareFinding,
  compareRows,
  compareSelection,
  excessBands,
  familyAvailability,
  recordingId,
  recordingWhen,
  sensorKind,
  shareAbove,
  speedFinding,
  surveySpeedText,
  surveySpeedTier,
  MPS_TO_MPH,
  summariseSpeed,
  validLimit,
} from "../survey-model.js";

// Columbus at Broadway, build 0.5.1-pre43.
const RAW = {
  units: "mph",
  bucket_size: 5,
  minimum_speed: 5,
  track_count: 337,
  p50: 18.63,
  p85: 22.59,
  p98: 26.82,
  max: 34.18,
  histogram: [
    { start_mph: 5, count: 33 },
    { start_mph: 10, count: 45 },
    { start_mph: 15, count: 138 },
    { start_mph: 20, count: 105 },
    { start_mph: 25, count: 14 },
    { start_mph: 30, count: 2 },
  ],
};

function recording(id, startISO, raw, extra = {}) {
  const startMs = Date.parse(startISO);
  const when = recordingWhen(startMs, 1200);
  return {
    id,
    startMs,
    when,
    label: when.label,
    build: "b1",
    sensor: "lidar",
    families: ["speed"],
    speed: summariseSpeed(raw, 25),
    ...extra,
  };
}

test("speed summary rounds percentiles and turns counts into shares", () => {
  const s = summariseSpeed(RAW);
  assert.equal(s.count, 337);
  assert.deepEqual([s.p50, s.p85, s.p98, s.max], [18.6, 22.6, 26.8, 34.2]);
  assert.equal(s.bins.length, 6);
  assert.ok(Math.abs(s.bins.reduce((a, b) => a + b.share, 0) - 1) < 1e-9);
  assert.equal(summariseSpeed({ histogram: [] }), null);
  assert.equal(summariseSpeed(null), null);
});

test("fixed speed colours and displayed values agree at all three band edges", () => {
  for (const [mph, tier, label] of [
    [19.99, "neighbourhood", "19.9 mph"],
    [20, "over", "20.0 mph"],
    [29.99, "over", "29.9 mph"],
    [30, "high", "30.0 mph"],
    [39.99, "high", "39.9 mph"],
    [40, "extreme", "40.0 mph"],
  ]) {
    assert.equal(surveySpeedTier(mph), tier);
    assert.equal(surveySpeedTier(mph / MPS_TO_MPH, MPS_TO_MPH), tier);
    assert.equal(surveySpeedText(mph), label);
  }
  const speed = summariseSpeed({
    ...RAW,
    p50: 19.99,
    p85: 29.99,
    p98: 39.99,
    max: 40,
  });
  assert.deepEqual(
    [speed.p50, speed.p85, speed.p98, speed.max],
    [19.9, 29.9, 39.9, 40],
  );
});

test("the listing uses the recorded 30 mph boundary before display rounding", () => {
  const report = {
    track_count: 3,
    histogram: [
      { start_mph: 25, count: 1 },
      { start_mph: 30, count: 2 },
    ],
    track_peaks: [29.99, 30, 30.01].map((mph) => ({ mph })),
    p98: 30.01,
  };
  const speed = summariseSpeed(report);
  assert.equal(speed.p98, 30);
  assert.equal(speed.p98Above30, true);
  assert.equal(shareAbove(speed, 30), 1 / 3);
  assert.equal(summariseSpeed({ ...report, p98: 30 }).p98Above30, false);
});

test("strict speed shares count recorded peaks beyond each threshold, excluding equality", () => {
  const report = {
    track_count: 5,
    histogram: [
      { start_mph: 15, count: 1 },
      { start_mph: 20, count: 2 },
      { start_mph: 25, count: 2 },
    ],
    track_peaks: [19, 20, 20.01, 25, 25.01].map((mph) => ({ mph })),
  };
  const speed = summariseSpeed(report, 25);
  assert.equal(shareAbove(speed, 20), 3 / 5);
  assert.equal(shareAbove(speed, 25), 1 / 5);
  assert.deepEqual(excessBands(speed, 25), [
    { from: 25, to: 30, count: 1, share: 1 / 5 },
  ]);
  assert.equal(
    shareAbove(
      summariseSpeed({ ...report, track_peaks: report.track_peaks.slice(1) }),
      20,
    ),
    null,
  );
  assert.match(
    speedFinding(speed, 20)
      .map(({ text }) => text)
      .join(""),
    /^Most cars \(60%\) exceeded the 20 mph limit\./,
  );
});

test("a majority exceeding the posted limit gets a two-sentence finding", () => {
  const speed = { above: { 30: 0.57 }, max: 42.1 };
  assert.equal(
    speedFinding(speed, 30)
      .map(({ text }) => text)
      .join(""),
    "Most cars (57%) exceeded the 30 mph limit. The fastest reached 42.1 mph.",
  );
});

function withTrackPeaks(report) {
  return {
    ...report,
    track_peaks: report.histogram.flatMap(({ start_mph, count }) =>
      Array.from({ length: count }, () => ({ mph: start_mph + 0.1 })),
    ),
  };
}

test("a blank or invalid limit means no limit", () => {
  for (const v of [null, undefined, "", 0, -5, "abc"])
    assert.equal(validLimit(v), null);
  assert.equal(validLimit(25), 25);
  assert.equal(validLimit("30"), 30);
});

test("histogram fallback leaves ambiguous thresholds unknown", () => {
  const s = summariseSpeed(RAW);
  assert.equal(shareAbove(s, 25), null, "the 25 mph bin includes equality");
  assert.equal(shareAbove(s, 27), null, "27 falls inside a populated bin");
  assert.equal(shareAbove(s, 40), 0);
  assert.equal(shareAbove(s, 4), 1);
  assert.equal(shareAbove(s, null), null);
  assert.deepEqual(excessBands(s, 25), []);
});
test("the finding mentions the limit only when one is set", () => {
  const s = summariseSpeed(RAW);
  const without = speedFinding(s, null)
    .map((x) => x.text)
    .join("");
  assert.equal(
    without,
    "Half of vehicles were at or below 18.6 mph and 85 in 100 at or below 22.6 mph. The fastest reached 34.2 mph.",
  );
  const withLimit = speedFinding(summariseSpeed(withTrackPeaks(RAW), 25), 25)
    .map((x) => x.text)
    .join("");
  assert.equal(
    withLimit,
    "Most cars did not exceed the 25 mph limit. 4.7% exceeded the limit. The fastest reached 34.2 mph.",
  );
});

test("sensor kind comes from the sensor id", () => {
  assert.equal(sensorKind("hesai-pandar40p"), "lidar");
  assert.equal(sensorKind("ops243-a"), "radar");
  assert.equal(sensorKind(undefined), "unknown");
});

test("recording ids and times are stable and site-local", () => {
  const ms = Number(1788380476586544330n / 1000000n);
  assert.equal(recordingId(ms), "2026-09-02T2021Z");
  const when = recordingWhen(ms, 1993);
  assert.equal(when.label, "Sep 2026");
  assert.equal(when.time, "Wed 13:21");
  assert.equal(when.context, "Weekday · midday");
  assert.equal(when.minutes, 33);
});

test("compare needs two recordings and defaults the baseline to the earliest", () => {
  const a = recording("a", "2026-01-15T16:05:00Z", RAW);
  const b = recording("b", "2026-09-02T20:21:00Z", RAW);
  assert.equal(compareSelection([a], ["a"]), null);
  assert.equal(compareSelection([a, b], ["a", "nope"]), null);
  const sel = compareSelection([b, a], ["b", "a"]);
  assert.deepEqual(
    sel.recordings.map((r) => r.id),
    ["a", "b"],
  );
  assert.equal(sel.base.id, "a");
  assert.equal(sel.latest.id, "b");
  // The newest recording is what changes are measured to, never the baseline.
  assert.equal(compareSelection([a, b], ["a", "b"], "b").base.id, "a");
  const c = recording("c", "2026-10-02T20:21:00Z", RAW);
  assert.equal(compareSelection([a, b, c], ["a", "b", "c"], "b").base.id, "b");
  assert.equal(compareSelection([a, b, c], ["a", "b", "c"], "c").base.id, "a");
});

test("recording labels carry the day when a site needs it", () => {
  const when = recordingWhen(Date.parse("2026-09-02T20:21:00Z"), 600);
  assert.equal(when.label, "Sep 2026");
  assert.equal(when.labelDay, "2 Sep 2026");
});

test("a recording without a pipeline build is a comparability warning", () => {
  const a = recording("a", "2026-01-15T16:05:00Z", RAW, { build: null });
  const b = recording("b", "2026-09-02T20:21:00Z", RAW);
  const notes = comparabilityNotes(compareSelection([a, b], ["a", "b"]));
  assert.equal(notes.length, 1);
  assert.equal(notes[0].tone, "warn");
  assert.match(notes[0].text, /^Jan 2026 does not record the pipeline build/);
  assert.doesNotMatch(notes[0].text, /null/);
});

test("compare rows give latest minus baseline, and add the limit row only with a limit", () => {
  const faster = {
    ...RAW,
    p85: 24.9,
    track_count: 100,
    histogram: [
      { start_mph: 20, count: 60 },
      { start_mph: 25, count: 40 },
    ],
  };
  const a = recording("a", "2026-01-15T16:05:00Z", withTrackPeaks(faster));
  const b = recording("b", "2026-09-02T20:21:00Z", withTrackPeaks(RAW));
  const sel = compareSelection([a, b], ["a", "b"]);
  const rows = compareRows(sel, null);
  assert.deepEqual(
    rows.map((r) => r.key),
    ["p50", "p85", "p98", "max", "aboveThreshold"],
  );
  assert.equal(rows[1].delta, -2.3);
  const limited = compareRows(sel, 25);
  const over = limited.at(-1);
  assert.equal(over.key, "over");
  assert.equal(over.delta, Math.round((16 / 337 - 0.4) * 1000) / 10);
  const text = compareFinding(sel, 25)
    .map((s) => s.text)
    .join("");
  assert.match(text, /^P85 fell 2\.3 mph to 22\.6 mph/);
  assert.match(text, /from 40\.0% to 4\.7%\.$/);
});

test("comparability notes flag weekends, mixed builds and mixed sensors", () => {
  const a = recording("a", "2026-06-13T18:20:00Z", RAW, {
    sensor: "radar",
    families: ["speed"],
  });
  const b = recording("b", "2026-09-02T20:21:00Z", RAW, { build: "b2" });
  const notes = comparabilityNotes(compareSelection([a, b], ["a", "b"]));
  assert.equal(notes.length, 3);
  assert.match(notes[0].text, /weekend recording/);
  assert.match(notes[1].text, /different pipeline builds/);
  assert.match(notes[2].text, /radar survey/);
  const c = recording("c", "2026-09-01T20:00:00Z", RAW, { build: "b2" });
  const same = comparabilityNotes(compareSelection([c, b], ["c", "b"]));
  assert.deepEqual(
    same.map((n) => n.tone),
    ["info"],
  );
  assert.match(same[0].text, /^Both were processed/);
});

test("family availability distinguishes not recorded by the sensor from not reported", () => {
  const extra = { id: "stop", name: "Stop compliance", sensors: ["lidar"] };
  FAMILIES.push(extra);
  try {
    const a = recording("a", "2026-01-15T16:05:00Z", RAW, { sensor: "radar" });
    const b = recording("b", "2026-06-02T20:21:00Z", RAW);
    const c = recording("c", "2026-09-02T20:21:00Z", RAW, {
      families: ["speed", "stop"],
    });
    const avail = familyAvailability(
      compareSelection([a, b, c], ["a", "b", "c"]),
    );
    assert.deepEqual(avail, [
      { family: extra, cells: ["not-recorded", "missing", "measured"] },
    ]);
  } finally {
    FAMILIES.pop();
  }
  assert.equal(FAMILIES.length, 1);
});

test("dataset links name the file, its page and its format from the path", () => {
  const links = datasetLinks(
    "https://huggingface.co/datasets/x/y/",
    "raw/lidar/a.pcapng",
  );
  assert.equal(
    links.download,
    "https://huggingface.co/datasets/x/y/resolve/main/raw/lidar/a.pcapng?download=true",
  );
  assert.equal(
    links.page,
    "https://huggingface.co/datasets/x/y/blob/main/raw/lidar/a.pcapng",
  );
  assert.equal(links.format, "PCAPNG");
  assert.equal(datasetLinks("https://h/d", "raw/radar/a.log").format, "LOG");
  assert.equal(datasetLinks("https://h/d", "raw/radar/noext").format, null);
  assert.equal(datasetLinks(null, "raw/lidar/a.pcapng"), null);
  assert.equal(datasetLinks("https://h/d", null), null);
});
