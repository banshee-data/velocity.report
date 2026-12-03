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
      { azimuth_deg: 42, polar_deg: 57, distance_m: 80 },
      { azimuth_deg: 115, polar_deg: 64, distance_m: 72 },
    ],
    minimumSpeeds: [...minimumTrackSpeeds(timelineFrames(dir))],
  };
};
