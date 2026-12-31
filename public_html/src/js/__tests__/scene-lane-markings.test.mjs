import assert from "node:assert/strict";
import test from "node:test";
import { savedLaneStrokes } from "../scene-lane-markings.js";
import { laneColour } from "../lane-palette.js";
import { createVectorGroup } from "../scene-vectors.js";

const lane = (overrides = {}) => ({
  properties: {
    layer: "street_use",
    kind: "travel_lane",
    street: "ASHBURY ST",
    bound: "NE",
    bearing_deg: "90",
    ...overrides,
  },
  geometry: {
    type: "LineString",
    coordinates: [
      [0, 20, -1],
      [0, 0, -3],
    ],
  },
});

const collection = (features, overrides = {}) => ({
  site: "ashbury-downey",
  // Sensor +Y is facing east; the source line runs west and uphill.
  placement: { heading_deg: 90, up_sensor: [0, 0, 1] },
  features,
  ...overrides,
});

test("saved lane chevrons use travel bearing, not the order of the coordinates", () => {
  const [line, arrows] = savedLaneStrokes(collection([lane(), lane()]));
  assert.equal(line.colour, laneColour(90));
  assert.equal(line.positions.length, 18, "coincident duplicates draw once");
  assert.ok(
    Math.abs(Math.abs(line.positions[0] - line.positions[3]) - 0.092) < 1e-6,
  );
  assert.equal(arrows.colour, line.colour);
  assert.equal(arrows.positions.length, 3 * 2 * 6 * 3);
  // The first stroke's third vertex is its tip end. Travel is towards scene -Z.
  const p = arrows.positions;
  assert.ok(p[8] < p[2]);
  assert.ok(p[7] > p[1], "chevron rises with its lane segment");
});

test("chevron tips stay on the lane centreline through a sloped corner", () => {
  const feature = lane({ bearing_deg: 35 });
  feature.geometry.coordinates = [
    [0, 0, 0],
    [4.2, 0, 0],
    [4.2, 6, 2],
  ];
  const [, arrows] = savedLaneStrokes(
    collection([feature], { placement: { heading_deg: 0 } }),
  );
  const tip = [0, 1, 2].map(
    (axis) => (arrows.positions[6 + axis] + arrows.positions[15 + axis]) / 2,
  );
  for (const [axis, expected] of [4.2, 0.195, -0.18].entries())
    assert.ok(Math.abs(tip[axis] - expected) < 1e-6);
});

test("lane colour follows the geographic bearing across camera and sensor headings", () => {
  const east = lane({ bearing_deg: "80.8" });
  const west = lane({ bearing_deg: "260.9" });
  for (const heading_deg of [80, 260]) {
    const marks = savedLaneStrokes(
      collection([east, west], { placement: { heading_deg } }),
    );
    assert.deepEqual(
      marks.map((mark) => mark.colour),
      [0x069900, 0xb755f2, 0x069900, 0xb755f2],
    );
  }
});

test("neutral fallback omits arrows when bearing metadata is absent or sideways", () => {
  for (const bearing_deg of [null, "", false, 541, "north", 180]) {
    const marks = savedLaneStrokes(collection([lane({ bearing_deg })]));
    assert.equal(
      marks[0].colour,
      bearing_deg === 180 ? laneColour(180) : 0xaeb7c2,
    );
    assert.deepEqual(
      marks.map((mark) => mark.kind),
      ["lines"],
    );
  }
});

test("short seams between facing ends of the same lane draw a continuous stroke", () => {
  const segment = (start, end, properties) => {
    const feature = lane(properties);
    feature.geometry.coordinates = [
      [start, 0, 0],
      [end, 0, 0],
    ];
    return feature;
  };
  const first = segment(-10, 0);
  const next = segment(0.55, 10);
  const beyond = segment(11, 20);
  const [stitched] = savedLaneStrokes(collection([first, next, beyond]));
  const bridge = stitched.positions.slice(-18);
  assert.equal(stitched.positions.length, 4 * 18);
  assert.equal(bridge[0], 0);
  assert.equal(bridge[6], Math.fround(0.55));

  const separate = segment(0.55, 10, { street: "DOWNEY ST" });
  const [unstitched] = savedLaneStrokes(collection([first, separate]));
  assert.equal(unstitched.positions.length, 2 * 18);
});

test("placed surveys use the same saved lane strokes as Ashbury", () => {
  const features = [
    lane(),
    lane({ bound: "SW", bearing_deg: 270 }),
    lane({ bound: "S", bearing_deg: 180, street: "DOWNEY ST" }),
    lane({ layer: "lane_proposals" }),
  ];
  const group = createVectorGroup(collection(features));
  assert.deepEqual(
    group.children.map((child) => child.name),
    [
      "lane_proposals:lines",
      "street_use:lines",
      "street_use:lines",
      "street_use:lines",
      "street_use:chevrons",
      "street_use:chevrons",
    ],
  );
  assert.deepEqual(
    group.children.slice(1).map((mesh) => mesh.material.color.getHex()),
    [90, 270, 180, 90, 270].map((bearing) => laneColour(bearing)),
  );
  assert.ok(group.children.slice(1).every((mesh) => !mesh.material.map));
  const otherSite = createVectorGroup(
    collection(features, { site: "lombard-broderick" }),
  );
  assert.deepEqual(
    otherSite.children.map((child) => child.name),
    group.children.map((child) => child.name),
  );
  assert.deepEqual(
    otherSite.children.slice(1).map((mesh) => mesh.material.color.getHex()),
    group.children.slice(1).map((mesh) => mesh.material.color.getHex()),
  );
  const unplaced = createVectorGroup(collection(features, { placement: {} }));
  assert.deepEqual(
    unplaced.children.map((child) => child.name),
    ["street_use:lines", "lane_proposals:lines"],
  );
});
