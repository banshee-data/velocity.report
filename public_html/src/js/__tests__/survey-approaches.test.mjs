import assert from "node:assert/strict";
import test from "node:test";
import {
  createApproachProfiler,
  pointSegmentDistance,
} from "../survey-approaches.js";
import { renderApproachComparison } from "../survey-page.js";

function lane(street, x, bearing = 180, bound = "S") {
  return {
    properties: {
      layer: "street_use",
      kind: "travel_lane",
      street,
      bound,
      bearing_deg: bearing,
      width_m: 3,
    },
    geometry: {
      type: "LineString",
      coordinates: [
        [x, -30, 0],
        [x, 10, 0],
      ],
    },
  };
}
const road = {
  placement: { heading_deg: 0 },
  features: [
    lane("VAN NESS AVE", 0),
    lane("VAN NESS AVE", 3),
    lane("VAN NESS AVE", -3, 0, "N"),
  ],
};
const raw = {
  minimum_speed: 5,
  bucket_size: 5,
  track_count: 2,
  histogram: [
    { start_mph: 30, count: 1 },
    { start_mph: 20, count: 1 },
  ],
  track_peaks: [
    { id: "turning", mph: 32, start_mph: 30 },
    { id: "outside", mph: 22, start_mph: 20 },
  ],
};
const track = (id, x, y, c, vy = -10) => ({
  id,
  x,
  y,
  vx: 0,
  vy,
  spd: Math.abs(vy),
  c,
});

test("a mapped street centreline cannot supply an approach even with lane-like tags", () => {
  const reference = lane("VAN NESS AVE", 0);
  reference.properties.layer = "city_streets";
  assert.equal(
    createApproachProfiler({ ...road, features: [reference] }, raw, 25),
    null,
  );
});

test("an early supported origin survives later lane changes, with unresolved and unclassified tracks counted separately", () => {
  const profiler = createApproachProfiler(road, raw, 25);
  for (let i = 0; i < 10; i++)
    profiler.observe({
      t: i * 250000,
      tr: [
        track("turning", i < 3 ? 0 : i < 6 ? 3 : 30, 8 - i * 2.5, "car"),
        track("outside", 45, 8 - i * 2.5, "car"),
        track("unknown", 0, 8 - i * 2.5, undefined),
        track("truck", 3, 8 - i * 2.5, "truck"),
        track("walking", 0, 8 - i * 2.5, "pedestrian"),
      ],
    });
  const profile = profiler.finish();
  const south = profile.groups.find((group) => group.key === "VAN NESS AVE|S");
  assert.equal(south.speed.count, 1);
  assert.equal(south.speed.p85, 32);
  assert.equal(south.unclassified, 1);
  assert.equal(south.otherMotor, 1);
  assert.equal(profile.unassigned, 1);
  assert.deepEqual(profile.overall, { aboveLimit: 1, atLeast30: 1 });
  const summary = renderApproachComparison(
    { speed: { ...south.speed, count: 2 }, approachProfile: profile },
    south,
    25,
  );
  assert.match(summary, /\+50\.0 percentage points/);
  assert.match(summary, /Small directional sample/);
  assert.doesNotMatch(summary, /<svg/);
});

test("approach percentiles use the same observed ranks as the overall survey", () => {
  const profiler = createApproachProfiler(
    road,
    {
      ...raw,
      histogram: [
        { start_mph: 10, count: 1 },
        { start_mph: 40, count: 1 },
      ],
      track_peaks: [
        { id: "turning", mph: 40, start_mph: 40 },
        { id: "outside", mph: 10, start_mph: 10 },
      ],
    },
    25,
  );
  for (let i = 0; i < 3; i++)
    profiler.observe({
      t: i * 250000,
      tr: [
        track("turning", 0, 8 - i * 2.5, "car"),
        track("outside", 3, 8 - i * 2.5, "car"),
      ],
    });
  const south = profiler
    .finish()
    .groups.find(({ key }) => key === "VAN NESS AVE|S");
  const { p50, p85, p98, count } = south.speed;
  assert.deepEqual(
    { p50, p85, p98, count },
    {
      p50: 10,
      p85: 40,
      p98: 40,
      count: 2,
    },
  );
});

test("late, opposite-direction and ambiguous matches fail closed; a missing export suppresses the comparison", () => {
  const ambiguous = {
    ...road,
    features: [...road.features, lane("COMPETING ROAD", 0)],
  };
  const profiler = createApproachProfiler(ambiguous, raw, 25);
  for (let i = 0; i < 24; i++)
    profiler.observe({
      t: i * 250000,
      tr: [
        track("turning", i < 21 ? 0 : 3, 8 - i * 1.2, "car"),
        track("outside", 3, 8 - i * 1.2, "car", 10),
      ],
    });
  assert.equal(profiler.finish().unassigned, 2);
  assert.equal(
    createApproachProfiler(road, { ...raw, track_count: 3 }, 25),
    null,
  );
  assert.equal(createApproachProfiler(road, raw, 25).finish(), null);
  assert.equal(pointSegmentDistance(5, 2, { x: 0, y: 0 }, { x: 10, y: 0 }), 2);
});

test("origin matching follows the local segment instead of the road's overall bearing", () => {
  const feature = lane("VAN NESS AVE", 0);
  feature.geometry.coordinates = [
    [12, -12, 0],
    [0, 0, 0],
    [0, 40, 0],
  ];
  const profiler = createApproachProfiler(
    { ...road, features: [feature] },
    raw,
    25,
  );
  for (let i = 0; i < 3; i++) {
    profiler.observe({
      t: i * 250000,
      tr: [
        { ...track("turning", 4 + 2 * i, -4 - 2 * i, "car"), vx: 10 },
        track("outside", 6, -4 - 2 * i, "car"),
      ],
    });
  }
  const profile = profiler.finish();
  assert.equal(profile.unassigned, 1);
  assert.equal(profile.groups[0].speed.count, 1);
  assert.equal(profile.groups[0].speed.max, 32);
});

test("approach matching only uses windows from the current recording part", () => {
  const header = {
    start_ns: "1000000000",
    source_vrlog_sha256: "a".repeat(64),
  };
  const feature = lane("VAN NESS AVE", 0);
  feature.properties.reviewed_lane_windows = [
    {
      part_start_ns: header.start_ns,
      source_vrlog_sha256: header.source_vrlog_sha256,
      start_ns: "3000000000",
      end_ns: "4000000000",
    },
  ];
  const scoped = { ...road, features: [feature] };
  assert.equal(
    createApproachProfiler(scoped, raw, 25, {
      ...header,
      start_ns: "999999999",
    }),
    null,
  );
  const profiler = createApproachProfiler(scoped, raw, 25, header);
  for (let i = 0; i < 3; i++) {
    profiler.observe({
      t: i * 250000,
      tr: [track("outside", 0, 8 - i * 2.5, "car")],
    });
    profiler.observe({
      t: 2000000 + i * 250000,
      tr: [track("turning", 0, 8 - i * 2.5, "car")],
    });
  }
  const result = profiler.finish();
  assert.equal(result.unassigned, 1);
  assert.equal(result.groups[0].speed.count, 1);
  assert.equal(result.groups[0].speed.max, 32);
});
