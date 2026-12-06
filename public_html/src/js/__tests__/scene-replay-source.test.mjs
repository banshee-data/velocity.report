import assert from "node:assert/strict";
import { test } from "node:test";

import { replaySourceURL, surveyReplaySource } from "../scene-replay-source.js";

test("the two full-rate modes share the same published track source", () => {
  for (const [mode, path] of [
    ["stride-2", "replay-source/stride-2"],
    ["stride-1", "replay-source/stride-1"],
    ["interpolated", "replay-source/stride-1"],
  ]) {
    assert.deepEqual(
      surveyReplaySource(new URLSearchParams({ "replay-source": mode }), true),
      { mode, path },
    );
  }
});

test("a recording without a comparison pair or an unknown choice uses its published source", () => {
  for (const [mode, hasPair] of [
    ["stride-1", false],
    ["unknown", true],
  ]) {
    assert.deepEqual(
      surveyReplaySource(
        new URLSearchParams({ "replay-source": mode }),
        hasPair,
      ),
      { mode: "published", path: null },
    );
  }
});

test("switching sources retains the survey, playhead and debug mode", () => {
  const href =
    "https://example.test/surveys/marina-broderick/?dev=true#evidence";
  const switched = replaySourceURL(href, "interpolated", {
    seconds: 24.274085,
    playing: false,
    rate: 2,
  });
  assert.equal(switched.pathname, "/surveys/marina-broderick/");
  assert.equal(switched.hash, "#evidence");
  assert.equal(switched.searchParams.get("replay-time"), "24.274085");
  assert.equal(switched.searchParams.get("debug"), "true");
  assert.equal(switched.searchParams.get("replay-paused"), "1");
  assert.equal(switched.searchParams.get("replay-rate"), "2");
  assert.equal(switched.searchParams.get("replay-source"), "interpolated");
  assert.equal(
    replaySourceURL(switched, "published", { seconds: 25 }).searchParams.get(
      "replay-source",
    ),
    "published",
  );
});

test("recovering from a source that could not open keeps the previous playhead", () => {
  const href =
    "https://example.test/surveys/marina-broderick/?replay-source=stride-1&replay-time=14.2";
  const recovery = replaySourceURL(href, "published");
  assert.equal(recovery.searchParams.get("replay-time"), "14.2");
  assert.equal(recovery.searchParams.get("replay-source"), "published");
});

test("the Debug default uses recorded stride 1 and honours explicit choices", () => {
  const recorded = { mode: "stride-1", path: "replay-source/stride-1" };
  assert.deepEqual(
    surveyReplaySource(new URLSearchParams(), true, "stride-1"),
    recorded,
  );
  for (const choice of ["interpolated", "published"]) {
    const params = new URLSearchParams({ "replay-source": choice });
    assert.deepEqual(surveyReplaySource(params, true, "stride-1"), {
      mode: choice,
      path: choice === "published" ? null : recorded.path,
    });
  }
});
