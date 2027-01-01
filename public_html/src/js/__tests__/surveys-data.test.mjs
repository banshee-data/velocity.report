import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";

import {
  laneWindowContains,
  laneWindowsForPart,
} from "../scene-lane-windows.js";
import { MPS_TO_MPH } from "../survey-model.js";
import { isSavedTravelLane, savedLaneStrokes } from "../scene-lane-markings.js";
import { lanePlan } from "../../lane-tools/lane-plan.mjs";

const require = createRequire(import.meta.url);
const { loadSurveys, readSurveyDRAC } = require("../../_data/surveys.js");
const { marks } = require("../../../../tools/s2-archive/map-marks.json");
const markLimit = new Map(marks.map((m) => [m.id, m.speed_limit_mph]));
const markById = new Map(marks.map((m) => [m.id, m]));

test("all 24 street surveys ship placed, drawable travel lanes", async () => {
  const surveys = await loadSurveys();
  const streets = surveys.sceneSites.filter(({ listed }) => listed);
  assert.ok(streets.length >= 24);
  assert.equal(surveys.featuredSite.id, "marina-broderick");
  assert.equal(surveys.featuredSite.page, "/surveys/marina-broderick/");

  for (const { id } of streets) {
    const assets = new URL(`../../scenes/${id}/assets/`, import.meta.url);
    const collection = JSON.parse(
      gunzipSync(
        fs.readFileSync(new URL("vectors/vectors.geojson.gz", assets)),
      ),
    );
    const placement = JSON.parse(
      fs.readFileSync(new URL("placement.json", assets), "utf8"),
    );
    assert.equal(
      collection.placement.record_id,
      placement.record.record_id,
      id,
    );
    assert.equal(collection.units.length, "m", id);
    const laneSource =
      id === "lombard-laguna" ? "survey-repeat-passes" : "operator";
    const source = collection.sources.find((s) => s.id === laneSource);
    assert.ok(source, id);
    if (laneSource === "operator") assert.equal(source.kind, "operator", id);

    const lanes = collection.features.filter(isSavedTravelLane);
    assert.ok(lanes.length > 0, id);
    const plan = lanePlan(collection);
    assert.ok(plan.lanes.length > 0, id);
    const { x, y, width } = plan.frame;
    for (const lane of plan.lanes) {
      assert.ok(Number.isFinite(lane.bearing), id);
      assert.ok(
        lane.path.some(
          ([east, south]) =>
            Math.abs(east - x) < width / 2 && Math.abs(south - y) < width * 0.3,
        ),
        `${id} · ${lane.street} lies outside the lane preview`,
      );
    }
    assert.equal(lanes.length, collection.layers.street_use, id);
    assert.equal(new Set(lanes.map((f) => f.id)).size, lanes.length, id);
    for (const { geometry, properties: p } of lanes) {
      assert.equal(p.evidence_status, "inferred", id);
      assert.deepEqual(p.source_ids, [laneSource], id);
      assert.ok(
        Number.isFinite(Number(p.width_m)) && Number(p.width_m) > 0,
        id,
      );
      assert.ok(
        Number.isFinite(Number(p.bearing_deg)) && p.bearing_deg !== "",
        id,
      );
      assert.match(p.bound, /^(N|NE|E|SE|S|SW|W|NW)$/);
      assert.ok(
        geometry.coordinates.every(
          (xyz) => xyz.length === 3 && xyz.every(Number.isFinite),
        ),
        id,
      );
    }
    assert.ok(
      savedLaneStrokes(collection).some(
        ({ kind, positions }) => kind === "chevrons" && positions.length > 0,
      ),
      id,
    );

    const directed = (street, bound) =>
      lanes.filter(
        ({ properties: p }) => p.street === street && p.bound === bound,
      );
    const joins = (outgoing, incoming) =>
      outgoing !== incoming &&
      Math.hypot(...incoming[0].map((v, i) => v - outgoing.at(-1)[i])) <= 0.75;

    if (id === "embarcadero-broadway") {
      const northwest = directed("THE EMBARCADERO", "NW").map(
        ({ geometry }) => geometry.coordinates,
      );
      assert.ok(northwest.length >= 6);
      const crossing = northwest.filter(
        (line) =>
          northwest.some((a) => joins(a, line)) &&
          northwest.some((b) => joins(line, b)),
      );
      assert.ok(
        crossing.length >= 2,
        "both northwest paths cross the junction",
      );
      assert.ok(directed("THE EMBARCADERO", "SE").length >= 2);
      assert.ok(directed("BROADWAY", "NE").length >= 1);
      assert.ok(directed("BROADWAY", "SW").length >= 1);
    }

    if (id === "columbus-north-point") {
      assert.ok(directed("NORTH POINT ST", "E").length >= 2);
      assert.ok(directed("NORTH POINT ST", "W").length >= 2);
      assert.ok(directed("COLUMBUS AVE", "SE").length >= 1);
      const northbound = directed("COLUMBUS AVE", "NW").map(
        ({ geometry }) => geometry.coordinates,
      );
      assert.ok(
        northbound.some((a) => northbound.some((b) => joins(a, b))),
        "the northbound Columbus lane continues across the junction",
      );
    }

    if (id === surveys.featuredSite.id) {
      const directions = lanes.map(({ properties: p }) =>
        p.lane_type === "turn" ? "turn" : `${p.street} ${p.bound}`,
      );
      assert.deepEqual(directions.sort(), [
        "BRODERICK ST N",
        "BRODERICK ST S",
        "MARINA BLVD E",
        "MARINA BLVD E",
        "MARINA BLVD W",
        "MARINA BLVD W",
        "turn",
      ]);
    }
  }
});

// The build-time data file reads the published scene assets, so this test
// holds the conventions it relies on against the real tree.
test("every published survey site resolves to a recording with a speed summary", async () => {
  const surveys = await loadSurveys();
  assert.ok(surveys.sites.length >= 24);
  assert.ok(!surveys.sites.some(({ id }) => id === "soma1"));
  assert.ok(!surveys.playbackSites.some(({ id }) => id === "soma1"));
  assert.equal(surveys.pickerById.soma1, undefined);
  assert.ok(surveys.sceneSites.some(({ id }) => id === "soma1"));
  assert.equal(surveys.totals.sites, surveys.sites.length);
  for (const site of surveys.sites.filter((s) => s.published)) {
    assert.ok(site.recordings.length >= 1, `${site.id} has no recording`);
    assert.ok(site.latest.speed, `${site.id} has no speed summary`);
    assert.ok(site.latest.hasPlayback, `${site.id} has no 3D playback`);
    assert.ok(
      site.latest.trackTimelineBands.some((bucket) => bucket?.vehicles),
      `${site.id} has no speed-banded replay timeline`,
    );
    assert.equal(site.latest.sensor, "lidar");
    assert.match(site.latest.id, /^\d{4}-\d{2}-\d{2}T\d{4}Z$/);
    assert.ok(site.latest.when.minutes > 0);
    assert.deepEqual(site.families, ["speed"]);
    assert.ok(site.years.every((y) => y >= 2025));
    assert.match(site.latest.summaryUrl, /part-000\/timeline\.json$/);
  }
  for (const site of surveys.sites) {
    // The posted limit comes from the field mark. Unmarked surveys leave it unknown.
    assert.equal(
      site.speedLimitMph,
      markLimit.get(site.id) ?? null,
      `${site.id} limit`,
    );
    // The viewer angles reach the page from the mark, not a copy in the page.
    const mark = markById.get(site.id);
    assert.equal(site.gridAzimuthDeg, mark?.grid_azimuth_deg ?? null, site.id);
    assert.equal(
      site.northAzimuthDeg,
      mark?.north_azimuth_deg ?? null,
      site.id,
    );
    if (mark) {
      assert.match(
        site.capture.raw_path,
        /^raw\/lidar\/\d{8}T\d{4}_80858-[0-9a-f]{3}_[a-z0-9-]+\.pcapng$/,
        site.id,
      );
      assert.ok(site.capture.raw_path.endsWith(`_${site.id}.pcapng`), site.id);
      assert.equal(site.latest.raw.path, site.capture.raw_path);
    } else {
      assert.equal(site.capture, null, site.id);
      assert.equal(site.latest.raw, null, site.id);
    }
  }
  assert.equal(
    surveys.byId.soma1.capture,
    null,
    "not in the archive, so no dataset file",
  );
  assert.equal(surveys.byId.soma1.latest.raw, null);
  const laguna = surveys.byId["laguna-eddy"].latest;
  assert.equal(laguna.wholeTracksBeforeNs, "1788304102295932330");
  assert.equal(laguna.durationSec, 1305.615393);
  assert.equal(laguna.speed.count, 231);
  assert.equal(laguna.speed.p85, 23.1);
  const columbus = surveys.byId["columbus-broadway"];
  assert.equal(columbus.latest.wholeTracksBeforeNs, undefined);
  assert.equal(
    columbus.latest.raw.download,
    "https://huggingface.co/datasets/banshee-data/sf-street-speeds/resolve/main/raw/lidar/20260902T1320_80858-0f4_columbus-broadway.pcapng?download=true",
  );
  assert.equal(columbus.latest.speed.count, 1296);
  assert.equal(columbus.latest.speed.p85, 23.8);
  assert.equal(columbus.latest.build, "0.5.1-pre53");
  assert.equal(columbus.latest.assetsUrl, "/surveys/columbus-broadway/assets");
  assert.equal(columbus.latest.hasPointCloud, true);
  assert.ok(surveys.pipeline.build);
  assert.deepEqual(surveys.sensorKinds, ["lidar"]);
});

test("Laguna keeps the reviewed street geometry and only complete tracks before movement", () => {
  const assets = new URL("../../scenes/laguna-eddy/assets/", import.meta.url);
  const read = (file) => fs.readFileSync(new URL(file, assets));
  const header = JSON.parse(read("part-000/header.json"));
  const timeline = JSON.parse(read("part-000/timeline.json"));
  const vectors = JSON.parse(gunzipSync(read("vectors/vectors.geojson.gz")));
  const start = BigInt(header.start_ns);
  const end = 1788304102295932330n;
  assert.equal(header.whole_tracks.end_exclusive_ns, String(end));
  assert.equal(header.frame_stride, 1);
  assert.equal(
    header.source_vrlog_sha256,
    "a71d178fa4af7f1466c8c8127c813d802e0b39fca773f53834f87295c03b73ba",
  );
  assert.equal(vectors.placement.record_id, "gms:01M65714J5XHHJPWBYM3WPZ3D1");
  const lanes = vectors.features.filter(isSavedTravelLane);
  assert.deepEqual(
    lanes.map((l) => l.id),
    ["gms:01M8QAY3PSHGCK4PMV48R8A105"],
  );
  const [lane] = lanes;
  assert.deepEqual(lane.geometry.coordinates, [
    [22.27, 15.45, -0.46],
    [-4.73, 15.05, 0.15],
  ]);
  const windows = laneWindowsForPart(lane.properties, header);
  assert.deepEqual(windows, [[6.67, Number(end - start) / 1000]]);
  assert.equal(laneWindowContains(windows, 0), false);
  assert.equal(laneWindowContains(windows, 6.67), true);
  assert.equal(laneWindowContains(windows, header.duration_sec * 1e6), true);
  assert.equal(laneWindowContains(windows, Number(end - start) / 1000), false);
  assert.deepEqual(
    vectors.crosswalks.map((c) => [
      c.source_row,
      c.stripe_count ?? c.paint.length,
      c.paint.length,
    ]),
    [
      ["gms:01MB4D5SV2Q1HKN8MJRHMTY91S", 7, 7],
      ["gms:01MB4D5SVA0BHK9M6MAAQR1JVJ", 7, 7],
      ["gms:01MB4D5SVHDY3Q43Z7GQBS70KA", 7, 7],
      ["gms:01MB4D5SVSZVCHV60XB3ZY91QK", 7, 8],
    ],
  );
  const south = vectors.crosswalks[3].paint;
  assert.deepEqual([south[5][3], south[6][1]], [20.847, 22.066]);

  const { chunks } = JSON.parse(read("part-000/index.json"));
  const tracks = new Set();
  const observedPeaks = new Map();
  let observed = 0;
  let coasts = 0;
  let frames = 0;
  let previous = -1;
  for (const chunk of chunks) {
    const name = "chunk_" + String(chunk.c).padStart(4, "0") + ".ndjson.gz";
    const lines = gunzipSync(read("part-000/frames/" + name))
      .toString()
      .trim()
      .split("\n");
    assert.equal(lines.length, chunk.n);
    for (const line of lines) {
      const frame = JSON.parse(line);
      assert.ok(frame.t > previous && start + BigInt(frame.t) * 1000n < end);
      previous = frame.t;
      frames++;
      for (const track of frame.tr ?? []) {
        tracks.add(track.id);
        if (track.support === "coasted") {
          coasts++;
          continue;
        }
        assert.equal(track.support, "observed");
        observed++;
        const peakTime = timeline.replay_vehicle_peak_frame_ns[track.id];
        if (peakTime && BigInt(peakTime) === start + BigInt(frame.t) * 1000n) {
          observedPeaks.set(track.id, track.spd);
        }
      }
    }
  }
  assert.deepEqual(
    [frames, tracks.size, observed, coasts],
    [13057, 793, 69144, 25249],
  );
  assert.equal(previous / 1e6, header.duration_sec);
  assert.equal(timeline.duration_sec, header.duration_sec);
  assert.equal(observedPeaks.size, 233);
  assert.deepEqual(
    Object.fromEntries(observedPeaks),
    timeline.replay_vehicle_peaks_mps,
  );
  assert.equal(timeline.vehicle_speed.track_count, 231);
  assert.equal(timeline.vehicle_speed.p85, 23.08);
});

test("Scott's pre-bump replay and summaries use the same observed frames", () => {
  const assets = new URL("../../scenes/scott-clay/assets/", import.meta.url);
  const readJSON = (file) => JSON.parse(fs.readFileSync(new URL(file, assets)));
  const readGzip = (file) => gunzipSync(fs.readFileSync(new URL(file, assets)));
  const header = readJSON("part-000/header.json");
  const timeline = readJSON("part-000/timeline.json");
  const { chunks } = readJSON("part-000/index.json");
  const background = JSON.parse(readGzip("background/background.json.gz"));
  const vectors = JSON.parse(readGzip("vectors/vectors.geojson.gz"));
  const start = BigInt(header.start_ns);
  const end = 1796695064226558330n;
  assert.deepEqual(readJSON("manifest.json").parts, [
    { url: "./part-000/", start_seconds: 0 },
  ]);
  assert.equal(background.source_vrlog_sha256, header.source_vrlog_sha256);
  assert.equal(BigInt(background.acquired_interval.start_ns), start);
  assert.ok(BigInt(background.acquired_interval.end_ns) < end);
  assert.equal(vectors.placement.registration_state, "manually_placed");
  assert.equal(vectors.crosswalks.length, 1);
  const [north] = vectors.crosswalks;
  assert.equal(north.id, "gms:01MB4Q58RVZNBG28QPVZNSTVBZ");
  assert.equal(north.source_row, "gms:01MB4Q58SDFZGD1S2HNB7EQ7Q2");
  assert.equal(north.paint.length, 7);
  // Sensor XY is rounded to millimetres. The road crown is applied in the viewer.
  const [first, last] = [north.paint[0], north.paint.at(-1)];
  assert.deepEqual(first.slice(0, 4), [0.366, -4.019, 0.727, -8.433]);
  assert.deepEqual(last.slice(0, 4), [9.38, -3.175, 9.74, -7.588]);
  for (const [i, stroke] of north.paint.entries()) {
    assert.equal(stroke[4], first[4]);
    assert.equal(stroke[4].toFixed(3), "0.597");
    for (let axis = 0; axis < 4; axis++) {
      const expected = first[axis] + ((last[axis] - first[axis]) * i) / 6;
      assert.ok(Math.abs(stroke[axis] - expected) < 0.0011);
    }
  }

  const lanes = vectors.features.filter(isSavedTravelLane);
  assert.deepEqual(lanes.map(({ id }) => id).sort(), [
    "gms:01M9HD1M9NFWZKQ7GQZRBEG7QK",
    "gms:01M9HD1M9VE4JHQ4YS87CPRV6J",
  ]);
  for (const lane of lanes) {
    assert.deepEqual(lane.properties.reviewed_lane_windows, [
      {
        source_vrlog_sha256: header.source_vrlog_sha256,
        part_start_ns: header.start_ns,
        start_ns: header.start_ns,
        end_ns: String(end),
      },
    ]);
  }

  const round2 = (value) => Math.round(value * 100) / 100;
  const counts = timeline.buckets.map(() => ({
    n: 0,
    veh: 0,
    cyc: 0,
    ped: 0,
    oth: 0,
  }));
  const classes = new Map([
    ["car", "veh"],
    ["bus", "veh"],
    ["truck", "veh"],
    ["pedestrian", "ped"],
    ["cyclist", "cyc"],
    ["motorcyclist", "cyc"],
  ]);
  const peaks = new Map();
  const vehicles = new Set();
  const cars = new Set();
  let frameCount = 0;
  let previous = -1;
  for (const chunk of chunks) {
    const file = `part-000/frames/chunk_${String(chunk.c).padStart(4, "0")}.ndjson.gz`;
    const frames = readGzip(file).toString().trim().split("\n").map(JSON.parse);
    assert.equal(frames.length, chunk.n);
    assert.equal(frames[0].t, chunk.t0);
    assert.equal(frames.at(-1).t, chunk.t1);
    for (const frame of frames) {
      assert.ok(frame.t > previous);
      assert.ok(start + 1000n * BigInt(frame.t) < end);
      previous = frame.t;
      frameCount++;
      const bucket =
        counts[Math.floor(frame.t / 1e6 / timeline.bucket_seconds)];
      bucket.n++;
      for (const track of frame.tr ?? []) {
        assert.ok(!track.coasted);
        const group = classes.get(track.c) ?? "oth";
        bucket[group]++;
        if (group === "veh") vehicles.add(track.id);
        if (track.c === "car") cars.add(track.id);
        const peak = Math.max(peaks.get(track.id) ?? 0, track.spd);
        assert.equal(track.mspd ?? 0, peak);
        peaks.set(track.id, peak);
      }
    }
  }
  assert.equal(frameCount, header.frame_count);
  assert.equal(previous / 1e6, timeline.duration_sec);
  assert.deepEqual(
    timeline.replay_vehicle_peaks_mps,
    Object.fromEntries([...vehicles].map((id) => [id, peaks.get(id)])),
  );
  const mphPeaks = [...cars]
    .map((id) => peaks.get(id) * MPS_TO_MPH)
    .filter((mph) => mph > 5);
  assert.equal(timeline.vehicle_speed.track_count, mphPeaks.length);
  assert.equal(timeline.vehicle_speed.max, round2(Math.max(...mphPeaks)));
  for (const [i, bucket] of counts.entries()) {
    assert.equal(timeline.buckets[i].n, bucket.n);
    for (const mode of ["veh", "cyc", "ped", "oth"])
      assert.equal(timeline.buckets[i][mode], round2(bucket[mode] / bucket.n));
  }
});

// A scratch scenes tree exercising the paths no published site takes yet.
const SPEED = {
  units: "mph",
  bucket_size: 5,
  minimum_speed: 5,
  track_count: 4,
  p50: 18,
  p85: 22,
  p98: 26,
  max: 30,
  histogram: [
    { start_mph: 15, count: 2 },
    { start_mph: 20, count: 2 },
  ],
};
const INDEX = {
  dataset: {
    repo: "banshee-data/sf-street-speeds",
    url: "https://huggingface.co/datasets/banshee-data/sf-street-speeds",
  },
  sites: [
    {
      id: "x",
      title: "X",
      page: "/surveys/x/",
      summary: "",
      published: true,
      located: false,
      cells: null,
      speed_limit_mph: 25,
      capture: { raw_path: "raw/lidar/20260902T1320_80858-0f4_x.pcapng" },
    },
  ],
};

function scratch(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "surveys-"));
  for (const [rel, body] of Object.entries(files)) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      typeof body === "string" || Buffer.isBuffer(body)
        ? body
        : JSON.stringify(body),
    );
  }
  return root;
}
const header = (ns, extra = {}) => ({
  sensor_id: "hesai-pandar40p",
  start_ns: String(ns),
  duration_sec: 600,
  build_version: "b1",
  ...extra,
});
const NS = 1788380476586544330n; // 2026-09-02T20:21Z

const DRAC_HEADLINE = `## Survey figures

| Site | Capture | Stationary seconds | Accounted follower-seconds | Supported follower-seconds | Below 1 | 1 to below 2 | 2 to below 4 | 4 and above |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| x | 20260902T1320_80858-0f4_x.pcapng | 512 | 1085.6 | 14.2 | 2 | 1 | 0 | 1 |

## Private evidence

| Should be ignored |
| --- |
| sample identities |
`;

test("survey DRAC uses only the reviewed aggregates for the matching capture", async () => {
  const drac = readSurveyDRAC(DRAC_HEADLINE);
  const summary = drac.get("x");
  assert.equal(summary.date, "2026-09-02");
  assert.equal(summary.supported, 14.2);
  assert.equal(summary.episodes, 4);
  assert.deepEqual(
    summary.bands.map((band) => band.bar),
    [100, 50, 0, 50],
  );
  assert.equal(summary.rows, undefined);

  const { byId } = await loadSurveys({
    scenesDir: scratch({}),
    index: INDEX,
    drac,
  });
  assert.deepEqual(byId.x.experimentalDRAC, summary);
  const otherCapture = structuredClone(INDEX);
  otherCapture.sites[0].capture.raw_path =
    "raw/lidar/20260903T1320_80858-0f4_x.pcapng";
  const warnings = [];
  const other = await loadSurveys({
    scenesDir: scratch({}),
    index: otherCapture,
    drac,
    warn: (message) => warnings.push(message),
  });
  assert.equal(other.byId.x.experimentalDRAC, null);
  assert.match(warnings.join("\n"), /belongs to a different capture/);
});

test("survey DRAC refuses mislabelled totals and malformed headline tables", () => {
  assert.throws(
    () => readSurveyDRAC(DRAC_HEADLINE.replace("Below 1", "Below 2")),
    /headline table/,
  );
  assert.throws(
    () => readSurveyDRAC(DRAC_HEADLINE.replace("14.2", "1086")),
    /inconsistent/,
  );
  assert.throws(
    () =>
      readSurveyDRAC(
        DRAC_HEADLINE.replace("| 2 | 1 | 0 | 1 |", "| 2.5 | 1 | 0 | 1 |"),
      ),
    /inconsistent/,
  );
  assert.throws(
    () => readSurveyDRAC(DRAC_HEADLINE.replace("_x.pcapng", "_y.pcapng")),
    /invalid/,
  );
});

// Playback fetches frames as it reaches them, so a page save records only the
// first few. Archived playback then stopped with "chunk_0002.ndjson.gz returned
// 404" unless every file was reachable from the page as a link.
test("a recording links every frames file, outside the page's script data", async () => {
  const { surveyView } = await import("../survey-view.js");
  const surveys = await loadSurveys();
  for (const site of surveys.sites.filter((s) => s.published)) {
    const rec = site.latest;
    const dir = rec.assetsUrl.slice("/surveys".length);
    const index = JSON.parse(
      fs.readFileSync(
        new URL(`../../scenes${dir}/part-000/index.json`, import.meta.url),
        "utf8",
      ),
    );
    const files = new Set(rec.files);
    assert.ok(files.has(`${rec.assetsUrl}/manifest.json`), site.id);
    for (const { c } of index.chunks) {
      const name = `chunk_${String(c).padStart(4, "0")}.ndjson.gz`;
      assert.ok(
        files.has(`${rec.assetsUrl}/part-000/frames/${name}`),
        `${site.id} does not link ${name}`,
      );
    }
    assert.ok(rec.files.every((f) => !f.split("/").at(-1).startsWith(".")));
    const client = surveyView(site, 25).client.recordings.at(-1);
    assert.equal(client.files, undefined);
  }
});

test("survey timeline bands average the per-frame counts using current vehicle speeds", async () => {
  const vehicle = (c, mph) => ({ c, spd: mph / MPS_TO_MPH, mspd: 40 });
  const frames = [
    {
      t: 0,
      tr: [
        vehicle("car", 19.99),
        vehicle("truck", 20),
        vehicle("bus", 30),
        vehicle("truck", 40),
        vehicle("pedestrian", 99),
      ],
    },
    { t: 200000, tr: [vehicle("car", 25.99), vehicle("car", 27)] },
    { t: 5000000, tr: [vehicle("car", 30)] },
    { t: 10000000, tr: [] },
    { t: 15000000, tr: [{ c: "car", spd: null }] },
  ];
  const root = scratch({
    "x/assets/manifest.json": { version: 1 },
    "x/assets/part-000/header.json": header(NS),
    "x/assets/part-000/index.json": { chunks: [{ c: 0 }, { c: 1 }] },
    "x/assets/part-000/timeline.json": {
      bucket_seconds: 5,
      buckets: [{ n: 2 }, { n: 2 }, { n: 1 }, { n: 1 }],
      vehicle_speed: SPEED,
    },
    "x/assets/part-000/frames/chunk_0000.ndjson.gz": gzipSync(
      frames.map((frame) => JSON.stringify(frame)).join("\n"),
    ),
  });
  try {
    const { byId } = await loadSurveys({ scenesDir: root, index: INDEX });
    assert.deepEqual(byId.x.latest.vehicleTimelineBands, [
      {
        yield: 0,
        human: 0,
        neighbourhood: 0.5,
        over: 1.5,
        high: 0.5,
        extreme: 0.5,
      },
      null,
      { yield: 0, human: 0, neighbourhood: 0, over: 0, high: 0, extreme: 0 },
      null,
    ]);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test("a radar summary, a same-month visit and a same-minute pair are told apart", async () => {
  const root = scratch({
    "x/assets/manifest.json": { version: 1 },
    "x/assets/part-000/header.json": header(NS),
    "x/assets/part-000/timeline.json": { vehicle_speed: SPEED },
    "x/recordings/radar-same-minute/summary.json": {
      sensor_id: "ops243-a",
      start: "2026-09-02T20:21:30Z",
      duration_sec: 900,
      build_version: "b1",
      raw_path: "raw/radar/20260902T1321_80858-0f4_x.log",
      vehicle_speed: SPEED,
    },
    "x/recordings/later-in-month/summary.json": {
      sensor_id: "ops243-a",
      start: "2026-09-20T18:00:00Z",
      duration_sec: 900,
      vehicle_speed: SPEED,
    },
    "x/recordings/january/summary.json": {
      sensor_id: "ops243-a",
      start: "2026-01-15T16:05:00Z",
      duration_sec: 900,
      build_version: "b0",
      vehicle_speed: SPEED,
    },
  });
  const warnings = [];
  const { sites, sensorKinds, totals } = await loadSurveys({
    scenesDir: root,
    index: INDEX,
    warn: (m) => warnings.push(m),
  });
  const [site] = sites;
  assert.deepEqual(
    site.recordings.map((r) => r.label),
    ["Jan 2026", "2 Sep 2026", "2 Sep 2026", "20 Sep 2026"],
  );
  assert.deepEqual(
    site.recordings.map((r) => r.id),
    [
      "2026-01-15T1605Z",
      "2026-09-02T2021Z",
      "2026-09-02T2021Z-radar",
      "2026-09-20T1800Z",
    ],
  );
  assert.deepEqual(
    site.recordings.map((r) => r.sensor),
    ["radar", "lidar", "radar", "radar"],
  );
  assert.deepEqual(
    site.recordings.map((r) => r.hasPlayback),
    [false, true, false, false],
  );
  assert.equal(
    site.recordings[1].summaryUrl,
    "/surveys/x/assets/part-000/timeline.json",
  );
  assert.equal(
    site.recordings[2].summaryUrl,
    "/surveys/x/recordings/radar-same-minute/summary.json",
  );
  assert.equal(site.recordings[3].build, null);
  assert.equal(site.speedLimitMph, 25);
  assert.equal(
    site.recordings[1].raw.path,
    "raw/lidar/20260902T1320_80858-0f4_x.pcapng",
    "the original export is the site's capture",
  );
  assert.equal(
    site.recordings[2].raw.download,
    "https://huggingface.co/datasets/banshee-data/sf-street-speeds/resolve/main/raw/radar/20260902T1321_80858-0f4_x.log?download=true",
  );
  assert.equal(
    site.recordings[3].raw,
    null,
    "a later recording without raw_path has no link",
  );
  assert.equal(site.recordings[1].raw.format, "PCAPNG");
  assert.equal(site.recordings[2].raw.format, "LOG");
  assert.deepEqual(site.sensors, ["radar", "lidar"]);
  assert.deepEqual(sensorKinds, ["radar", "lidar"]);
  assert.equal(totals.multi, 1);
  assert.equal(warnings.length, 1);
  assert.match(
    warnings[0],
    /two recordings start at 2026-09-02T2021Z; using 2026-09-02T2021Z-radar/,
  );
});

test("a recording with no measurement is left out with a warning, and a site without assets is empty", async () => {
  const root = scratch({
    "x/assets/manifest.json": { version: 1 },
    "x/assets/part-000/header.json": header(NS),
  });
  const warnings = [];
  const { sites } = await loadSurveys({
    scenesDir: root,
    index: INDEX,
    warn: (m) => warnings.push(m),
  });
  assert.deepEqual(sites[0].recordings, []);
  assert.equal(sites[0].latest, null);
  assert.match(
    warnings[0],
    /x: \/surveys\/x\/assets reports no measurement; left out/,
  );

  const empty = await loadSurveys({
    scenesDir: scratch({}),
    index: INDEX,
    warn: () => {},
  });
  assert.equal(empty.sites[0].latest, null);
  assert.equal(empty.totals.withRecordings, 0);
});

test("a broken file fails the build naming the file", async () => {
  const bad = scratch({ "x/assets/part-000/header.json": "{ not json" });
  await assert.rejects(
    loadSurveys({ scenesDir: bad, index: INDEX }),
    /x\/assets\/part-000\/header\.json: /,
  );
  const noStart = scratch({
    "x/assets/part-000/header.json": { sensor_id: "hesai-pandar40p" },
  });
  await assert.rejects(
    loadSurveys({ scenesDir: noStart, index: INDEX }),
    /x\/assets: no readable start time/,
  );
  const badStart = scratch({
    "x/recordings/r/summary.json": { start: "yesterday", vehicle_speed: SPEED },
  });
  await assert.rejects(
    loadSurveys({ scenesDir: badStart, index: INDEX }),
    /recordings\/r: no readable start time/,
  );
});
