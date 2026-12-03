const path = require("node:path");
const { sites } = require("./scenes.json");
const { timelineFrames } = require("./surveys.js");

module.exports = async () => {
  const { minimumTrackSpeeds } = await import("../js/home-survey-model.js");
  const site = sites.find(({ id }) => id === "marina-broderick");
  const dir = path.join(__dirname, "../scenes", site.id, "assets");
  return {
    siteId: site.id,
    assets: `${site.page}assets`,
    northAzimuthDeg: site.north_azimuth_deg,
    vantages: [
      {
        azimuth_deg: 164.45182377811557,
        polar_deg: 67.88619810748558,
        zoom: 0.23698385792002744,
        offset_x: 2.4670879639129155,
        offset_y: -18.867837758227914,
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
    minimumSpeeds: [...minimumTrackSpeeds(timelineFrames(dir))],
  };
};
