import assert from "node:assert/strict";
import test from "node:test";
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
