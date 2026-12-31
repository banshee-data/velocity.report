import assert from "node:assert/strict";
import test from "node:test";
import { LANE_DEFAULTS, laneColour, laneHue } from "../lane-palette.js";
import {
  LANE_WHEELS,
  LANE_SNAPS,
  previewColour,
  readLanePalette,
  writeLanePalette,
} from "../../lane-tools/wheels.mjs";
import { lanePlan } from "../../lane-tools/lane-plan.mjs";
import { createVectorGroup, recolourLanes } from "../scene-vectors.js";

test("the shipped palette matches the selected continuous CIELAB wheel", () => {
  const selected = readLanePalette(
    new URLSearchParams(
      "lane-wheel=lab&lane-snap=0&lane-rotation=55&lane-lightness=40&lane-strength=80",
    ),
  );
  assert.deepEqual(LANE_DEFAULTS, selected);
  const axes = [0x9e4300, 0x006e2a, 0x006781, 0x9e20ab];
  axes.forEach((value, i) => assert.equal(laneColour(i * 90), value));
  assert.equal(laneColour(80.8), 0x036e00);
  assert.equal(laneColour(260.9), 0x8834bb);
  for (let bearing = 0; bearing < 360; bearing++)
    assert.equal(laneColour(bearing), previewColour(bearing, selected));
});
test("geographic opposites stay half a turn apart across every snap setting", () => {
  for (const wheel of LANE_WHEELS)
    for (const snap of LANE_SNAPS) {
      const options = { ...LANE_DEFAULTS, wheel, snap, rotation: 327 };
      for (const d of [0, 2.5, 5, 22.5, 81, 90, 119, 150, 352, 359]) {
        assert.equal(
          (laneHue(d, options) + 180) % 360,
          laneHue(d + 180, options),
        );
        assert.notEqual(
          previewColour(d, options),
          previewColour(d + 180, options),
        );
        assert.equal(
          previewColour(d, options),
          previewColour(d - 360, options),
        );
      }
    }
});
test("grid alignment is optional and applied before rotating the wheel", () => {
  const options = { ...LANE_DEFAULTS, snap: 10, rotation: 29 };
  assert.equal(laneHue(81.3, options), 109);
  assert.equal(laneColour(81.3, options), laneColour(79.6, options));
  assert.notEqual(
    laneColour(81.3, LANE_DEFAULTS),
    laneColour(79.6, LANE_DEFAULTS),
  );
  assert.equal(laneColour(null, options), 0xaeb7c2);
});
test("saturated wheel axes and CIELAB lightness match their definitions", () => {
  const sample = (wheel, angle) =>
    previewColour(angle, {
      ...LANE_DEFAULTS,
      wheel,
      rotation: 0,
      lightness: 50,
      strength: 100,
    });
  assert.equal(sample("rgb", 0), 0xff0000);
  assert.equal(sample("rgb", 180), 0x00ffff);
  assert.equal(sample("byb", 0), 0x0000ff);
  assert.equal(sample("byb", 180), 0xffff00);
  assert.equal(sample("ryb", 120), 0xffff00);
  assert.equal(sample("ryb", 240), 0x0000ff);
  for (let angle = 0; angle < 360; angle += 5) {
    const hex = sample("lab", angle);
    const [r, g, b] = [16, 8, 0]
      .map((shift) => ((hex >> shift) & 255) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const l =
      116 * Math.cbrt(0.2126729 * r + 0.7151522 * g + 0.072175 * b) - 16;
    assert.ok(Math.abs(l - 50) < 0.25, "L* at " + angle);
  }
});
test("preview links round-trip settings and ignore unrecognised input", () => {
  const params = new URLSearchParams("track=a");
  assert.equal(readLanePalette(params), null);
  const palette = {
    wheel: "rgb",
    lightness: 42,
    strength: 56,
    snap: 15,
    rotation: 301,
  };
  writeLanePalette(params, palette);
  assert.deepEqual(readLanePalette(params), palette);
  assert.equal(params.get("track"), "a");
  assert.deepEqual(
    readLanePalette(
      new URLSearchParams(
        "lane-wheel=lab&lane-lightness=-12&lane-strength=xyz&lane-snap=7&lane-rotation=721",
      ),
    ),
    LANE_DEFAULTS,
  );
  assert.equal(readLanePalette(new URLSearchParams("lane-wheel=bogus")), null);
});

const lane = (bearing_deg, x) => ({
  properties: {
    layer: "street_use",
    kind: "travel_lane",
    street: "Main",
    bearing_deg,
  },
  geometry: {
    type: "LineString",
    coordinates: [
      [x, 20, 0],
      [x, 0, 0],
    ],
  },
});
const site = {
  placement: { heading_deg: 90, up_sensor: [0, 0, 1] },
  features: [lane("90", 0), lane("270", 3), lane("90", 0)],
};
test("north-up previews respect sensor heading, reversed digitisation and deduplication", () => {
  const plan = lanePlan(site);
  assert.deepEqual(
    plan.lanes.map((l) => l.path),
    [
      [
        [0, 0],
        [20, 0],
      ],
      [
        [20, 3],
        [0, 3],
      ],
    ],
  );
  assert.ok(plan.lanes.every((l) => l.arrows));
  assert.equal(lanePlan({}), null);
});
test("off-centre approaches fit without changing their bearings", () => {
  const plan = lanePlan({
    ...site,
    features: [lane(90, 0), lane(270, 55), lane(270, -39)],
  });
  const { x, y, width } = plan.frame;
  assert.ok(width > 120);
  for (const { path } of plan.lanes)
    assert.ok(
      path.some(
        ([a, b]) =>
          Math.abs(a - x) < width / 2 && Math.abs(b - y) < width * 0.3,
      ),
    );
});
test("live recolouring of both stroke kinds preserves geometry", () => {
  const palette = { ...LANE_DEFAULTS, snap: 45 };
  const group = createVectorGroup(
    { ...site, features: [lane(90, 0), lane(92, 3), lane(270, 6)] },
    {
      laneColour: (bearing) => previewColour(bearing, palette),
      wireframe: true,
      publicSurvey: true,
    },
  );
  const marks = group.children;
  const original = marks.map((mark) => mark.geometry);
  assert.equal(marks.length, 6);
  assert.equal(
    marks[0].material.color.getHex(),
    marks[1].material.color.getHex(),
  );
  recolourLanes(marks, laneColour);
  assert.notEqual(
    marks[0].material.color.getHex(),
    marks[1].material.color.getHex(),
  );
  for (const [i, mark] of marks.entries()) {
    assert.equal(
      mark.material.color.getHex(),
      laneColour([90, 92, 270][i % 3], LANE_DEFAULTS),
    );
    assert.equal(mark.geometry, original[i]);
  }
});
