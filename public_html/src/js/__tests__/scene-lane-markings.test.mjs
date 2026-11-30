import assert from "node:assert/strict";
import test from "node:test";
import { ashburyLaneStrokes } from "../scene-lane-markings.js";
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
  const [line, arrows] = ashburyLaneStrokes(collection([lane(), lane()]));
  assert.equal(line.colour, 0x5ee2cf);
  assert.equal(line.positions.length, 18, "coincident duplicates draw once");
  assert.equal(arrows.colour, 0xaeb7c2);
  assert.equal(arrows.positions.length, 3 * 2 * 6 * 3);
  // The first stroke's third vertex is its tip end. Travel is towards scene -Z.
  const p = arrows.positions;
  assert.ok(p[8] < p[2]);
  assert.ok(p[7] > p[1], "chevron rises with its lane segment");
});

test("neutral fallback omits arrows when bearing metadata is absent or sideways", () => {
  for (const bearing_deg of [null, "", false, 541, "north", 180]) {
    const marks = ashburyLaneStrokes(collection([lane({ bearing_deg })]));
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
  const [stitched] = ashburyLaneStrokes(collection([first, next, beyond]));
  const bridge = stitched.positions.slice(-18);
  assert.equal(stitched.positions.length, 4 * 18);
  assert.equal(bridge[0], 0);
  assert.equal(bridge[6], Math.fround(0.55));

  const separate = segment(0.55, 10, { street: "DOWNEY ST" });
  const [unstitched] = ashburyLaneStrokes(collection([first, separate]));
  assert.equal(unstitched.positions.length, 2 * 18);
});

test("the rotating vector group uses only the enhanced saved lane marks at Ashbury", () => {
  const features = [
    lane(),
    lane({ bound: "SW", bearing_deg: 270 }),
    lane({ bound: "S", bearing_deg: 90, street: "DOWNEY ST" }),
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
    ],
  );
  assert.deepEqual(
    group.children.slice(1).map((mesh) => mesh.material.color.getHex()),
    [0x5ee2cf, 0xffb879, 0xb8a8ff, 0xaeb7c2],
  );
  assert.ok(group.children.slice(1).every((mesh) => !mesh.material.map));
  for (const overrides of [{ site: "another-site" }, { placement: {} }]) {
    const names = createVectorGroup(
      collection(features, overrides),
    ).children.map((child) => child.name);
    assert.deepEqual(names, ["street_use:lines", "lane_proposals:lines"]);
  }
});
