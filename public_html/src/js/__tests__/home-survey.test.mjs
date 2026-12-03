import assert from "node:assert/strict";
import { test } from "node:test";
import { homeCameraVantage, minimumTrackSpeeds } from "../home-survey-model.js";

test("homepage track minima ignore initial zeros and unsupported speeds", () => {
  const frames = [
    {
      tr: [
        { id: "A", spd: 0 },
        { id: "B", spd: 5 },
      ],
    },
    {
      tr: [
        { id: "A", spd: 5 },
        { id: "B", spd: 0, support: "predicted" },
      ],
    },
    {
      tr: [
        { id: "A", spd: 2 },
        { id: "B", spd: 0, mspd: 5 },
      ],
    },
    {
      tr: [
        { id: "C", spd: 0, support: "observed" },
        { id: "D", spd: -1 },
      ],
    },
  ];
  assert.deepEqual(
    [...minimumTrackSpeeds(frames)],
    [
      ["B", 0],
      ["A", 2],
      ["C", 0],
    ],
  );
});

test("homepage scroll clamps at both ends and takes the shortest turn", () => {
  const a = { azimuth_deg: 350, polar_deg: 50, distance_m: 80 };
  const b = { azimuth_deg: 10, polar_deg: 62, distance_m: 60, offset_x: 4 };
  assert.deepEqual(homeCameraVantage(a, b, 0.5), {
    azimuth_deg: 0,
    polar_deg: 56,
    distance_m: 70,
    offset_x: 2,
    offset_y: 0,
  });
  assert.equal(homeCameraVantage(a, b, -1).azimuth_deg, 350);
  assert.equal(homeCameraVantage(a, b, 2).azimuth_deg, 10);
});
