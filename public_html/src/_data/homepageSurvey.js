const path = require("node:path");
const fs = require("node:fs");
const { sites } = require("./scenes.json");
const { timelineFrames } = require("./surveys.js");

module.exports = async () => {
  const { analyseStopFrames, captureCadence } =
    await import("../js/survey-stop-metrics.js");
  const { marinaTrackReview } = await import("../js/marina-track-review.js");
  const site = sites.find(({ id }) => id === "marina-broderick");
  if (!site)
    throw new Error(
      "The homepage requires the Marina–Broderick survey in scenes.json.",
    );
  const dir = path.join(__dirname, "../scenes", site.id, "assets");
  const part = path.join(dir, "part-000");
  const readPart = (name) =>
    JSON.parse(fs.readFileSync(path.join(part, name), "utf8"));
  const header = readPart("header.json");
  const reviewFrame = marinaTrackReview(header);
  const frames = timelineFrames(part, readPart("index.json").chunks);
  function* reviewedFrames() {
    for (const frame of frames) yield reviewFrame ? reviewFrame(frame) : frame;
  }
  const tracks = analyseStopFrames(reviewedFrames(), captureCadence(header), {
    joinFragments: false,
  });
  const granny = tracks.find(
    ({ id, classification }) => id === "13" && classification === "pedestrian",
  );
  if (!granny)
    throw new Error(
      "The Marina–Broderick replay is missing Granny’s pedestrian track (13).",
    );
  const { id, samples, start, end, classification } = granny;
  return {
    siteId: site.id,
    surveyPage: site.page,
    assets: `${site.page}assets`,
    northAzimuthDeg: site.north_azimuth_deg,
    vantages: [
      {
        azimuth_deg: 169.47079977647843,
        polar_deg: 70.7084628717822,
        zoom: 0.23698385792002744,
        offset_x: 7.060168622274734,
        offset_y: -7.123401935607509,
        distance_m: 42.515280000000004,
      },
      {
        azimuth_deg: 90.88941436264719,
        polar_deg: 65.02140913183145,
        zoom: 0.23698385792002744,
        offset_x: 2.672044228790863,
        offset_y: -16.148413410871765,
        distance_m: 42.515280000000004,
      },
    ],
    featuredTrack: {
      id,
      classification,
      start,
      end,
      samples: samples.map(
        ({ time, x, y, speed, usable, gap, lane, inMinimumBox }) => ({
          time,
          x,
          y,
          speed,
          usable,
          gap,
          lane,
          inMinimumBox,
        }),
      ),
    },
    trackCards: tracks.map(({ id, start, end, trackMinimum }) => {
      const minimum = id === granny.id ? null : trackMinimum;
      return [
        id,
        [
          start,
          end,
          minimum?.speed ?? null,
          minimum && {
            time: minimum.time,
            x: minimum.bx ?? minimum.x,
            y: minimum.by ?? minimum.y,
            z: minimum.z,
          },
        ],
      ];
    }),
  };
};
