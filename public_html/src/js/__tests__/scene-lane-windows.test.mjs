import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import {
  laneWindowContains,
  laneWindowsForPart,
} from "../scene-lane-windows.js";

const header = {
  start_ns: "1788371880000012345",
  source_vrlog_sha256: "a".repeat(64),
};
const firstWindow = {
  part_start_ns: header.start_ns,
  source_vrlog_sha256: header.source_vrlog_sha256,
  start_ns: "1788371880000012346",
  end_ns: "1788372095000012345",
};

test("a reviewed lane matches its recording part and exact half-open window", () => {
  const properties = { reviewed_lane_windows: [firstWindow] };
  const windows = laneWindowsForPart(properties, header);
  assert.equal(laneWindowContains(windows, 0), false);
  assert.equal(laneWindowContains(windows, 1), true);
  assert.equal(laneWindowContains(windows, 214999999), true);
  assert.equal(laneWindowContains(windows, 215000000), false);
  assert.deepEqual(
    laneWindowsForPart(properties, {
      ...header,
      source_vrlog_sha256: "b".repeat(64),
    }),
    [],
  );
  assert.deepEqual(
    laneWindowsForPart(properties, {
      ...header,
      start_ns: firstWindow.start_ns,
    }),
    [],
  );
  assert.deepEqual(
    laneWindowsForPart(
      {
        reviewed_lane_windows: [
          { ...firstWindow, end_ns: firstWindow.start_ns },
        ],
      },
      header,
    ),
    [],
  );
});

test("known missing review scope wins over preview data and preview data stays on the first part", () => {
  const properties = { direction_preview_window_us: [0, 5] };
  assert.deepEqual(
    laneWindowsForPart(properties, header, { allowPreview: true }),
    [[0, 5]],
  );
  assert.deepEqual(laneWindowsForPart(properties, header), []);
  assert.deepEqual(
    laneWindowsForPart({ ...properties, reviewed_lane_windows: [] }, header, {
      allowPreview: true,
    }),
    [],
  );
  assert.deepEqual(
    laneWindowsForPart({ reviewed_lane_windows: null }, header),
    [],
  );
  assert.equal(
    laneWindowContains(laneWindowsForPart({}, header), 215000000),
    true,
  );
});

test("the Lombard–Laguna replay publishes measured through guides at 03:35", () => {
  const assets = new URL(
    "../../scenes/lombard-laguna/assets/",
    import.meta.url,
  );
  const partHeader = JSON.parse(
    readFileSync(new URL("part-000/header.json", assets)),
  );
  const { features } = JSON.parse(
    gunzipSync(readFileSync(new URL("vectors/vectors.geojson.gz", assets))),
  );
  assert.ok(
    features.every(({ properties }) => properties.layer !== "city_streets"),
  );
  const lanes = features.filter(
    ({ properties }) => properties.layer === "street_use",
  );
  const present = lanes.filter(({ properties }) =>
    laneWindowContains(laneWindowsForPart(properties, partHeader), 215_000_000),
  );
  assert.equal(present.length, 4);

  for (const lane of lanes) {
    const { coordinates } = lane.geometry;
    assert.deepEqual(lane.properties.source_ids, ["survey-repeat-passes"]);
    assert.ok(laneWindowsForPart(lane.properties, partHeader).length);
    for (let i = 1; i < coordinates.length; i++) {
      const [x, y] = coordinates[i];
      const [previousX, previousY] = coordinates[i - 1];
      const dy = y - previousY;
      // Observed through headings at this site run nearly along sensor Y.
      assert.ok(
        Math.abs(x - previousX) <= Math.abs(dy) * Math.tan(Math.PI / 18),
      );
      assert.equal(Math.sign(dy), lane.properties.bound === "E" ? -1 : 1);
    }
  }
  for (const bound of ["E", "W"]) {
    const [inbound, outbound] = present
      .filter(({ properties }) => properties.bound === bound)
      .map(({ geometry }) => geometry.coordinates);
    assert.ok(
      [inbound[0], inbound.at(-1)].some((point) =>
        [outbound[0], outbound.at(-1)].some((other) =>
          point.every((value, i) => value === other[i]),
        ),
      ),
    );
  }
});
