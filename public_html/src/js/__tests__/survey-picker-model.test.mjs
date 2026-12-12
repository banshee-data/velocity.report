import test from "node:test";
import assert from "node:assert/strict";

import {
  CITY_ORIGIN,
  cityXY,
  nextSurvey,
  orderedSurveyPlaylist,
  pageURL,
  pickerSites,
  pinHeight,
  pinTone,
  siteIdFromPath,
} from "../survey-picker-model.js";

test("positions are metres east and north of the city origin", () => {
  assert.deepEqual(cityXY(CITY_ORIGIN.lat, CITY_ORIGIN.lon), { x: 0, y: 0 });
  const north = cityXY(CITY_ORIGIN.lat + 0.01, CITY_ORIGIN.lon);
  assert.ok(Math.abs(north.y - 1105.7) < 1 && north.x === 0);
  const east = cityXY(CITY_ORIGIN.lat, CITY_ORIGIN.lon + 0.01);
  // Longitude shrinks by cos(latitude): about 880 m per 0.01° here.
  assert.ok(Math.abs(east.x - 879.8) < 1, `east ${east.x}`);
});

test("a P98 above 30 takes precedence over the P50 colour", () => {
  assert.equal(pinTone(19.99), "neighbourhood");
  assert.equal(pinTone(20), "over");
  assert.equal(pinTone(22.6), "over");
  assert.equal(pinTone(19.99, true), "high");
  assert.equal(pinTone(22.6, true), "high");
  assert.equal(pinTone(null), "none");
  assert.equal(pinTone(19.9, null), "neighbourhood");
  assert.equal(pinTone(22.6, null), "over");
  assert.ok(pinHeight(26) > pinHeight(20));
  assert.equal(pinHeight(null), 0);
});

test("picker sites need a position; only published playback opens", () => {
  const rec = (p50, hasPlayback = true) => ({
    label: "Sep 2026",
    hasPlayback,
    speed: { p50, p98: 29 },
  });
  const sites = pickerSites([
    {
      id: "a",
      title: "A",
      page: "/surveys/a/",
      published: true,
      speedLimitMph: 25,
      position: { lat: 37.79, lon: -122.4 },
      latest: rec(26.1),
    },
    {
      id: "b",
      title: "B",
      page: "/surveys/b/",
      published: false,
      position: { lat: 37.77, lon: -122.42 },
      latest: null,
    },
    { id: "c", title: "C", position: null, latest: rec(20) },
    {
      id: "d",
      title: "D",
      page: "/surveys/d/",
      published: true,
      speedLimitMph: 25,
      position: { lat: 37.78, lon: -122.41 },
      latest: rec(19, false),
    },
  ]);
  assert.deepEqual([sites[0].lat, sites[0].lon], [37.79, -122.4]);
  assert.deepEqual(
    sites.map((s) => [s.id, s.opens, s.tone, s.date]),
    [
      ["a", true, "over", "Sep 2026"],
      ["b", false, "none", null],
      ["d", false, "neighbourhood", "Sep 2026"],
    ],
  );
});

test("an address names a site only under /surveys/", () => {
  assert.equal(siteIdFromPath("/surveys/1st-mission/"), "1st-mission");
  assert.equal(
    siteIdFromPath("/surveys/1st-mission/index.html"),
    "1st-mission",
  );
  assert.equal(siteIdFromPath("/surveys/"), null);
  assert.equal(siteIdFromPath("/surveys/a/archive/"), null);
  assert.equal(siteIdFromPath("/sf/"), null);
  assert.equal(
    siteIdFromPath("/public_html/surveys/bush-powell/", "/public_html/"),
    "bush-powell",
  );
});

test("site page addresses take the site prefix once", () => {
  assert.equal(pageURL("/", "/surveys/a/"), "/surveys/a/");
  assert.equal(
    pageURL("/public_html/", "/surveys/a/"),
    "/public_html/surveys/a/",
  );
});

test("playback visits S2 cells first and uses site names for ties and missing cells", () => {
  const playlist = orderedSurveyPlaylist([
    { id: "unplaced", title: "A street", cell: null },
    { id: "same-later", title: "Z street", cell: "80858001" },
    { id: "later", title: "B street", cell: "808581" },
    { id: "same-first", title: "A street", cell: "80858001" },
    { id: "first", title: "C street", cell: "80858" },
  ]);
  assert.deepEqual(
    playlist.map(({ id }) => id),
    ["first", "same-first", "same-later", "later", "unplaced"],
  );
  assert.equal(nextSurvey(playlist, "same-first").id, "same-later");
  assert.equal(nextSurvey(playlist, "unplaced").id, "first");
  assert.equal(nextSurvey(playlist, "unknown"), null);
  assert.equal(nextSurvey(playlist.slice(0, 1), "first"), null);
});
