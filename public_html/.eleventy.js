const fs = require("fs");
const { createHash } = require("node:crypto");
const { basename } = require("node:path");
const { gunzipSync } = require("node:zlib");
const syntaxHighlight = require("@11ty/eleventy-plugin-syntaxhighlight");
const markdownIt = require("markdown-it");
const markdownItAnchor = require("markdown-it-anchor");
const cheerio = require("cheerio");
const { moduleVersion } = require("./module-version.js");
const { sfDownloadAssets } = require("./sf-asset-sizes.cjs");
const { sfSurveyData } = require("./sf-survey-data.cjs");

function normalisePathPrefix(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed || trimmed === "/") return "";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

const pathPrefix = normalisePathPrefix(
  process.env.VELOCITY_PUBLIC_HTML_PATH_PREFIX,
);
const googleSceneryEnabled =
  process.env.VELOCITY_EXPERIMENTAL_GOOGLE_3D === "1";
const mapsBrowserKey = (
  process.env.VELOCITY_GOOGLE_MAPS_BROWSER_KEY ?? ""
).trim();
const OFFLINE_DOCS_REPO_PATH = /^(?:docs|data)\/.+/;
const OFFLINE_DOCS_ROOT_MARKDOWN = /^[^/]+\.md$/i;

function offlineDocsHref(href) {
  const match = href.match(
    /^https:\/\/github\.com\/banshee-data\/velocity\.report\/(blob|tree)\/main\/([^?#]+)([?#].*)?$/,
  );
  if (!match) return href;

  const [, kind, repoPath, suffix = ""] = match;
  const isOfflineDocsPath =
    OFFLINE_DOCS_REPO_PATH.test(repoPath) ||
    (kind === "blob" && OFFLINE_DOCS_ROOT_MARKDOWN.test(repoPath));
  if (!isOfflineDocsPath) return href;

  if (kind === "blob" && repoPath.toLowerCase().endsWith(".md")) {
    return `/docs/${repoPath.slice(0, -3)}/${suffix}`;
  }
  if (kind === "tree") return `/docs/${repoPath.replace(/\/+$/, "")}/${suffix}`;

  return href;
}

module.exports = async function (eleventyConfig) {
  // Survey pages render the same charts at build time and in the browser, so
  // the model and chart code are ES modules under src/js, imported here.
  const surveyModel = await import("./src/js/survey-model.js");
  const { surveyView } = await import("./src/js/survey-view.js");

  // Add syntax highlighting plugin
  eleventyConfig.addPlugin(syntaxHighlight);

  // Configure markdown-it with plugins
  const markdownLibrary = markdownIt({
    html: true,
    breaks: false,
    linkify: true,
    typographer: true,
  }).use(markdownItAnchor, {
    permalink: markdownItAnchor.permalink.ariaHidden({
      placement: "after",
      class: "header-anchor",
      symbol: "#",
      ariaHidden: false,
    }),
    level: [1, 2, 3, 4],
    slugify: eleventyConfig.getFilter("slugify"),
  });

  // Wrap images in a link that opens the full-size image in a new tab
  const defaultImageRender =
    markdownLibrary.renderer.rules.image ||
    function (tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };
  markdownLibrary.renderer.rules.image = function (
    tokens,
    idx,
    options,
    env,
    self,
  ) {
    const token = tokens[idx];
    const src = token.attrGet("src") || "";
    const escapedSrc = markdownLibrary.utils.escapeHtml(src);
    const img = defaultImageRender(tokens, idx, options, env, self);
    return `<a href="${escapedSrc}" target="_blank" rel="noopener noreferrer">${img}</a>`;
  };

  eleventyConfig.setLibrary("md", markdownLibrary);

  // The public site normally lives at the origin. The Pi image also serves it
  // under /public_html/, so rewrite root-relative HTML URLs only for that build.
  // CSS font URLs are relative (see fonts.css), and therefore work in both
  // locations without this transform.
  if (pathPrefix) {
    eleventyConfig.addTransform(
      "link-offline-repository-docs",
      function (content, outputPath) {
        if (!outputPath || !outputPath.endsWith(".html")) return content;
        return content.replace(
          /\bhref=(["'])(https:\/\/github\.com\/banshee-data\/velocity\.report\/(?:blob|tree)\/main\/[^"']+)\1/g,
          (whole, quote, href) => {
            const offlineHref = offlineDocsHref(href);
            return offlineHref === href
              ? whole
              : `href=${quote}${offlineHref}${quote}`;
          },
        );
      },
    );
    eleventyConfig.addTransform(
      "prefix-offline-root-urls",
      function (content, outputPath) {
        if (!outputPath || !outputPath.endsWith(".html")) return content;
        return content.replace(
          /\b(href|src)=(['"])\/(?!\/|docs\/)/g,
          `$1=$2${pathPrefix}`,
        );
      },
    );
  }

  // The reference graph page (/docs/reference-graph/) belongs to the public
  // site only: unlinked for now, and its 2 MB graph is nothing the Pi image
  // needs. Its data and module sit beside the page; the bibliography it reads
  // stays canonical in data/maths and is copied in.
  const referenceGraph = "src/docs/reference-graph";
  if (pathPrefix) {
    eleventyConfig.ignores.add(`${referenceGraph}/**`);
  } else {
    eleventyConfig.addPassthroughCopy(`${referenceGraph}/*.{json,mjs}`);
    eleventyConfig.addPassthroughCopy({
      "../data/maths/references.bib": "docs/reference-graph/references.bib",
    });
  }

  // Copy static files directly to output
  eleventyConfig.addPassthroughCopy({ "src/images": "img" });
  eleventyConfig.addPassthroughCopy({ "src/geo": "img/maps" });
  // The modules and three.js sit together under a directory named for their
  // content, so their relative imports need no rewriting (see module-version.js).
  const threeVersion = JSON.parse(
    fs.readFileSync("node_modules/three/package.json", "utf8"),
  ).version;
  const leaflet = "node_modules/leaflet";
  const leafletVersion = JSON.parse(
    fs.readFileSync(`${leaflet}/package.json`, "utf8"),
  ).version;
  const { outputFiles: viewerBundles } = await require("esbuild").build({
    entryPoints: [
      "scenery/track-outline.js",
      ...(googleSceneryEnabled ? ["scenery/google-tiles.js"] : []),
    ],
    outdir: "viewer",
    bundle: true,
    minify: true,
    format: "esm",
    target: ["chrome120", "firefox124", "safari17.4"],
    write: false,
    plugins: [
      {
        name: "shared-three",
        setup(build) {
          build.onResolve({ filter: /^three$/ }, () => ({
            path: "../vendor/three/three.module.js",
            external: true,
          }));
        },
      },
    ],
  });
  const digest = createHash("sha256")
    .update(threeVersion)
    .update(leafletVersion);
  for (const bundle of viewerBundles) digest.update(bundle.contents);
  const versionInput = digest.digest("hex");
  const modulesDir = `modules/${moduleVersion("src/js", versionInput)}`;
  eleventyConfig.addGlobalData("modulesBase", `/${modulesDir}`);
  eleventyConfig.addPassthroughCopy(
    { "src/js": `${modulesDir}/js` },
    { filter: (path) => !path.split(/[\\/]/).includes("__tests__") },
  );
  // Emit the comparison page, plans and controls only for Eleventy's dev
  // server. Both hosted and appliance builds ship just the lane colours.
  const laneTools = process.env.ELEVENTY_RUN_MODE === "serve" && !pathPrefix;
  eleventyConfig.addGlobalData("laneTools", laneTools);
  if (laneTools) {
    eleventyConfig.addPassthroughCopy({
      "src/lane-tools": `${modulesDir}/lane-tools`,
    });
  } else {
    eleventyConfig.ignores.add("src/scenes/lane-colours.njk");
    eleventyConfig.ignores.add("src/scenes/lane-plans.11ty.js");
  }
  for (const file of ["leaflet.js", "leaflet.css", "images"]) {
    eleventyConfig.addPassthroughCopy({
      [`${leaflet}/dist/${file}`]: `${modulesDir}/vendor/leaflet/${file}`,
    });
  }
  eleventyConfig.addPassthroughCopy({
    [`${leaflet}/LICENSE`]: `${modulesDir}/vendor/leaflet/LICENSE`,
  });
  eleventyConfig.addGlobalData("googleSceneryEnabled", googleSceneryEnabled);
  eleventyConfig.addGlobalData(
    "mapsBrowserKey",
    /^[\w-]+$/.test(mapsBrowserKey) ? mapsBrowserKey : "",
  );
  const scenery = `${modulesDir}/scenery`;
  eleventyConfig.on("eleventy.after", ({ directories, outputMode }) => {
    if (outputMode !== "fs") return;
    fs.mkdirSync(`${directories.output}/${scenery}`, { recursive: true });
    for (const bundle of viewerBundles)
      fs.writeFileSync(
        `${directories.output}/${scenery}/${basename(bundle.path)}`,
        bundle.contents,
      );
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/three/LICENSE": `${scenery}/three-LICENSE.txt`,
  });
  if (googleSceneryEnabled) {
    const libs = "node_modules/three/examples/jsm/libs";
    for (const file of [
      "draco_decoder.wasm",
      "draco_wasm_wrapper.js",
      "draco_decoder.js",
    ]) {
      eleventyConfig.addPassthroughCopy({
        [`${libs}/draco/gltf/${file}`]: `${scenery}/decoders/draco/${file}`,
      });
    }
    for (const file of ["basis_transcoder.js", "basis_transcoder.wasm"]) {
      eleventyConfig.addPassthroughCopy({
        [`${libs}/basis/${file}`]: `${scenery}/decoders/basis/${file}`,
      });
    }
    eleventyConfig.addPassthroughCopy({
      "scenery/google-maps-attribution.png": `${scenery}/google-maps-attribution.png`,
      "node_modules/3d-tiles-renderer/LICENSE": `${scenery}/3d-tiles-renderer-LICENSE.txt`,
    });
  }
  // Scene assets are exported binaries (gzipped NDJSON frames plus their
  // index), not templates, so they are copied verbatim.
  // Published under /surveys/; the source directory keeps its internal name.
  for (const entry of fs.readdirSync("src/scenes", { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (!fs.existsSync(`src/scenes/${entry.name}/assets`)) continue;
    eleventyConfig.addPassthroughCopy({
      [`src/scenes/${entry.name}/assets`]: `surveys/${entry.name}/assets`,
    });
    const replaySource = `src/scenes/${entry.name}/replay-source`;
    if (fs.existsSync(replaySource))
      eleventyConfig.addPassthroughCopy({
        [replaySource]: `surveys/${entry.name}/replay-source`,
      });
  }
  // Further recordings at a site sit beside the original one; see
  // src/_data/surveys.js for the layout.
  for (const entry of fs.readdirSync("src/scenes", { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (!fs.existsSync(`src/scenes/${entry.name}/recordings`)) continue;
    eleventyConfig.addPassthroughCopy({
      [`src/scenes/${entry.name}/recordings`]: `surveys/${entry.name}/recordings`,
    });
  }
  // The city site index (tools/s2-hilbert/generate-scene-map.mjs), read by the
  // city views; static data, copied verbatim.
  eleventyConfig.addPassthroughCopy({
    "src/city/sites.json": "city/sites.json",
  });
  // The driving view's city tiles (/sf/): one gzipped JSON per S2 level-13 cell
  // plus their manifest, baked from Gerardus's city layers; copied verbatim.
  eleventyConfig.addPassthroughCopy({ "src/sf/tiles": "sf/tiles" });
  eleventyConfig.addPassthroughCopy({
    "src/sf/coverage.json": "sf/coverage.json",
  });
  eleventyConfig.addPassthroughCopy({
    "src/sf/quest-route.json": "sf/quest-route.json",
  });
  eleventyConfig.addPassthroughCopy({
    "src/sf/gamedrives.json": "sf/gamedrives.json",
  });
  const sfManifest = fs.readFileSync("src/sf/tiles/manifest.json");
  const sfHash = (bytes) => createHash("sha256").update(bytes).digest("hex");
  eleventyConfig.addGlobalData(
    "sfTileVersion",
    sfHash(sfManifest).slice(0, 16),
  );
  eleventyConfig.addGlobalData(
    "sfTileHashes",
    JSON.stringify(
      Object.fromEntries(
        JSON.parse(sfManifest).tiles.map(({ t }) => [
          t,
          sfHash(gunzipSync(fs.readFileSync(`src/sf/tiles/${t}.json.gz`))),
        ]),
      ),
    ),
  );
  // Compressed payload estimates are replaced by actual response sizes in the browser.
  eleventyConfig.addGlobalData(
    "sfDownloadAssets",
    JSON.stringify(sfDownloadAssets()),
  );
  eleventyConfig.addPassthroughCopy({ "src/design": "design" });

  // Homepage uses a pure CSS file (not processed by Tailwind) — pass it through
  eleventyConfig.addPassthroughCopy({
    "src/css/homepage.css": "css/homepage.css",
  });
  eleventyConfig.addPassthroughCopy({ "src/css/survey.css": "css/survey.css" });
  eleventyConfig.addPassthroughCopy({
    "src/css/stop-review.css": "css/stop-review.css",
  });
  eleventyConfig.addPassthroughCopy({ "src/css/header.css": "css/header.css" });
  eleventyConfig.addPassthroughCopy({
    "src/css/site-theme.css": "css/site-theme.css",
  });
  eleventyConfig.addPassthroughCopy({ "src/css/footer.css": "css/footer.css" });
  eleventyConfig.addPassthroughCopy({ "src/css/fonts.css": "css/fonts.css" });
  // three.module.js re-exports from ./three.core.js (a sibling relative import),
  // so both files must be vendored or the browser 404s on three.core.js.
  // Modules import it by this relative path, not through an import map: the
  // Wayback Machine does not rewrite import maps, so a mapped root path reaches
  // it as a classic script and the module fails to parse. src/vendor/three is a
  // symlink into node_modules, so the same path resolves under Node's tests.
  eleventyConfig.addPassthroughCopy({
    "node_modules/three/build/three.module.js": `${modulesDir}/vendor/three/three.module.js`,
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/three/build/three.core.js": `${modulesDir}/vendor/three/three.core.js`,
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/geist/files/geist-latin-400-normal.woff2":
      "vendor/fonts/geist/geist-latin-400-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/geist/files/geist-latin-500-normal.woff2":
      "vendor/fonts/geist/geist-latin-500-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/geist/files/geist-latin-600-normal.woff2":
      "vendor/fonts/geist/geist-latin-600-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/geist/files/geist-latin-700-normal.woff2":
      "vendor/fonts/geist/geist-latin-700-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/geist/files/geist-latin-800-normal.woff2":
      "vendor/fonts/geist/geist-latin-800-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2":
      "vendor/fonts/jetbrains-mono/jetbrains-mono-latin-400-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2":
      "vendor/fonts/jetbrains-mono/jetbrains-mono-latin-500-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2":
      "vendor/fonts/jetbrains-mono/jetbrains-mono-latin-600-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/newsreader/files/newsreader-latin-400-italic.woff2":
      "vendor/fonts/newsreader/newsreader-latin-400-italic.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff2":
      "vendor/fonts/eb-garamond/eb-garamond-latin-400-normal.woff2",
  });
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/eb-garamond/files/eb-garamond-latin-500-normal.woff2":
      "vendor/fonts/eb-garamond/eb-garamond-latin-500-normal.woff2",
  });

  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource/tiny5/files/tiny5-latin-400-normal.woff2":
      "vendor/fonts/tiny5/tiny5-latin-400-normal.woff2",
    "node_modules/@fontsource/tiny5/LICENSE": "vendor/fonts/tiny5/LICENSE",
  });

  // Copy video files to output
  eleventyConfig.addPassthroughCopy("src/video");

  // Copy os-list JSON for Raspberry Pi Imager catalogue
  eleventyConfig.addPassthroughCopy({
    "../image/os-list-velocity.json": "rpi.json",
  });

  // Serve release metadata at /release.json for velocity-ctl and external consumers
  eleventyConfig.addPassthroughCopy({
    "src/_data/release.json": "release.json",
  });

  // Watch CSS source files for changes (triggers Eleventy rebuild)
  eleventyConfig.addWatchTarget("./src/css/");

  // Tell the dev server to reload when Tailwind writes compiled CSS to _site/
  eleventyConfig.setServerOptions({
    liveReload: true,
    domDiff: true,
    watch: ["_site/css/**"],
  });

  // Survey pages: figures, findings and charts for a site at its posted limit.
  eleventyConfig.addFilter("surveyView", surveyView);
  eleventyConfig.addFilter("sfSurveyData", (surveys) =>
    JSON.stringify(
      sfSurveyData(
        surveys,
        require("./src/city/sites.json"),
        require("./src/sf/tiles/manifest.json"),
      ),
    ).replaceAll("<", "\\u003c"),
  );
  // One decimal, always: "26.0" beside "22.6", and a dash for a missing value.
  eleventyConfig.addFilter("fixed1", surveyModel.mph);

  // Add collection for guides
  eleventyConfig.addCollection("guides", function (collectionApi) {
    return collectionApi.getFilteredByGlob("src/guides/**/*.md");
  });

  // Add collection for getting started pages
  eleventyConfig.addCollection("gettingStarted", function (collectionApi) {
    return collectionApi.getFilteredByGlob("src/getting-started/**/*.md");
  });

  // Add collection for reference docs
  eleventyConfig.addCollection("reference", function (collectionApi) {
    return collectionApi.getFilteredByGlob("src/reference/**/*.md");
  });

  // Add a custom filter for reading time estimation
  eleventyConfig.addFilter("readingTime", (content) => {
    const wordsPerMinute = 200;
    const numberOfWords = content.split(/\s/g).length;
    const minutes = Math.ceil(numberOfWords / wordsPerMinute);
    return minutes;
  });

  // Add a date filter for formatting dates
  eleventyConfig.addFilter("dateDisplay", (dateObj) => {
    return new Date(dateObj).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  });

  // Table of contents: extract h2 headings into a flat list
  eleventyConfig.addFilter("table_of_contents", (html) => {
    if (!html || typeof html !== "string") return [];

    const $ = cheerio.load(html, { decodeEntities: false }, false);
    const headings = $("h2").toArray();

    if (headings.length < 2) return [];

    const items = [];
    for (const heading of headings) {
      const text = $(heading).text().replace(/#$/, "").trim();
      const id = heading.attribs?.id;
      if (!text || !id) continue;
      items.push({ id, text });
    }

    return items;
  });

  // Split content at first <h2> — returns everything before it
  eleventyConfig.addFilter("content_preamble", (html) => {
    if (!html || typeof html !== "string") return html;
    const idx = html.search(/<h2[\s>]/i);
    return idx === -1 ? html : html.slice(0, idx);
  });

  // Split content at first <h2> — returns everything from it onward
  eleventyConfig.addFilter("content_body", (html) => {
    if (!html || typeof html !== "string") return "";
    const idx = html.search(/<h2[\s>]/i);
    return idx === -1 ? "" : html.slice(idx);
  });

  return {
    pathPrefix,
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      layouts: "_layouts",
      data: "_data",
    },
    templateFormats: ["md", "njk", "11ty.js"],
    htmlTemplateEngine: false,
    markdownTemplateEngine: "njk",
  };
};
