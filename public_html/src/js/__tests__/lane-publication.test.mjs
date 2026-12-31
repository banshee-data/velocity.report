import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Eleventy } from "@11ty/eleventy";

// Load the real config without writing or duplicating the replay corpus.
test("only Eleventy's local server includes the lane comparison tool", async (t) => {
  const previous = process.cwd();
  process.chdir(fileURLToPath(new URL("../../../", import.meta.url)));
  t.after(() => process.chdir(previous));
  for (const runMode of ["build", "serve", "watch"]) {
    const project = new Eleventy(undefined, undefined, {
      runMode,
      quietMode: true,
    });
    await project.init();
    const { globalData, ignores, passthroughCopies } =
      project.eleventyConfig.userConfig;
    const enabled =
      runMode === "serve" && !process.env.VELOCITY_PUBLIC_HTML_PATH_PREFIX;
    assert.equal(globalData.laneTools, enabled, runMode);
    for (const page of ["lane-colours.njk", "lane-plans.11ty.js"])
      assert.equal(ignores.has("src/scenes/" + page), !enabled, page);
    assert.equal(Boolean(passthroughCopies["src/lane-tools"]), enabled);
    assert.equal(passthroughCopies["src/css/lane-palette.css"], undefined);
    const { filter } = passthroughCopies["src/js"].copyOptions;
    assert.equal(filter("lane-palette.js"), true);
    assert.equal(filter("__tests__/lane-palette.test.mjs"), false);
  }
});
