// A small plan for each replay. Keep the full ground meshes, recordings
// and building surfaces out of the comparison page.
const fs = require("node:fs");
const path = require("node:path");
const { gunzipSync } = require("node:zlib");

module.exports = class {
  data() {
    return {
      permalink: "/surveys/lane-colours/plans.json",
      eleventyExcludeFromCollections: true,
    };
  }

  async render({ surveys }) {
    const { lanePlan } = await import("../lane-tools/lane-plan.mjs");
    const plans = {};
    for (const { id } of surveys.playbackSites) {
      const file = path.join(
        __dirname,
        id,
        "assets",
        "vectors",
        "vectors.geojson.gz",
      );
      if (fs.existsSync(file))
        plans[id] = lanePlan(JSON.parse(gunzipSync(fs.readFileSync(file))));
    }
    return JSON.stringify(plans);
  }
};
