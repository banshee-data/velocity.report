// Browser checks for the 3D survey picker on /surveys/ (survey-overview.js):
// choosing a site flies in and swaps the site page in without a reload, the
// address follows, and Back and Forward move between the two. A reader who
// asks for reduced motion keeps the 2D map and plain links.
//
// Run after `make build-public-html`:
//   node --test --test-timeout=120000 tools/scene-capture/survey-picker-browser.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  cutaway,
  imagery,
  intercept,
  mockTiles,
  openScene,
  pauseViewer,
  root,
  testBrowser,
} from "./survey-browser-fixtures.mjs";

const site = "columbus-broadway";

/** Third-party map tiles and libraries are not needed for the picker. */
async function offline(context, server) {
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === server.url
      ? route.continue()
      : route.abort(),
  );
}

async function lightweightTransitAssets(context, server) {
  await offline(context, server);
  // These tests exercise routing and the replay frame clock. The scenery
  // suite covers surveyed geometry and imagery in the flight renderer.
  await context.route(
    (url) =>
      url.origin === server.url &&
      /\/(?:vectors\/vectors|background\/background|sf-coastline)\.(?:geo)?json\.gz$/.test(
        url.pathname,
      ),
    (route) => route.abort(),
  );
}

const loaded = "[data-picker-site-view] #scene-loading[hidden]";

test("the root address serves the product homepage", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({ javaScriptEnabled: false });
  await offline(context, server);
  const page = await context.newPage();
  const response = await page.goto(`${server.url}/`, {
    waitUntil: "domcontentloaded",
  });
  assert.equal(response.status(), 200);
  assert.equal(new URL(page.url()).pathname, "/");
  assert.ok(
    await page
      .getByRole("heading", {
        name: "Is it safe for Grandma to cross here?",
        level: 1,
      })
      .isVisible(),
  );
});

test("the Lens keeps an active speed band when switching approach charts", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({ reducedMotion: "reduce" });
  await offline(context, server);
  const page = await context.newPage();
  await page.goto(`${server.url}/surveys/${site}/`);
  const panel = page.locator("[data-approach-panel]:visible");
  const figure = page.locator("[data-speed-bands-for]").first();
  // Mount the band controls with a test player while survey playback keeps
  // them disabled pending reliable track continuity.
  const band = await figure.evaluate(async (lens) => {
    const module = performance
      .getEntriesByType("resource")
      .find(({ name }) => name.endsWith("/js/survey-page.js"));
    const { connectSpeedBands } = await import(module.name);
    const recording = JSON.parse(
      document.querySelector("#survey-data").textContent,
    ).recordings.find(({ id }) => id === lens.dataset.speedBandsFor);
    const start = recording.speed.bins.find(({ count }) => count > 0).from;
    let selected = null;
    connectSpeedBands(
      lens.closest("[data-survey-page]"),
      {
        highlight: {
          available: () => true,
          count: (from) => Number(from === start),
          selected: () => selected,
          setSpeedBand(from) {
            selected = from;
            return true;
          },
        },
      },
      recording,
    );
    return start;
  });
  const button = figure.locator(`button[data-band="${band}"]`);
  const bar = figure.locator(`rect[data-band="${band}"]`).first();
  const initialOpacity = await bar.getAttribute("opacity");
  await button.evaluate((el) => el.click());
  assert.equal(await bar.getAttribute("opacity"), "0.95");
  await panel
    .locator('button[data-approach]:not([data-approach=""])')
    .first()
    .click();
  const overall = figure
    .locator(`rect[data-band="${band}"][data-speed-series="overall"]`)
    .first();
  assert.equal(Number(await overall.getAttribute("opacity")), 0.95 * 0.48);
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  await panel.getByRole("button", { name: "All approaches" }).click();
  assert.equal(await bar.getAttribute("opacity"), "0.95");
  await button.evaluate((el) => el.click());
  assert.equal(await bar.getAttribute("opacity"), initialOpacity);
  assert.equal(await button.getAttribute("aria-pressed"), "false");
});

test("a site opens in place and Back and Forward follow it", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  await offline(context, server);
  // Record document listeners, to check a closed site leaves none behind.
  await context.addInitScript(() => {
    Object.defineProperty(window, "devicePixelRatio", { value: 0.65 });
    window.__docListeners = [];
    const add = Document.prototype.addEventListener;
    Document.prototype.addEventListener = function (type, fn, opts) {
      window.__docListeners.push({ type, signal: opts?.signal ?? null });
      return add.call(this, type, fn, opts);
    };
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error));
  let loads = 0;
  page.on("load", () => loads++);

  await page.goto(`${server.url}/surveys/`, { waitUntil: "load" });
  await page.waitForSelector("[data-survey-picker][data-picker-ready] canvas");
  assert.equal(await page.locator("[data-picker-fallback]").count(), 0);
  assert.equal(await page.getByRole("table").count(), 1);
  const before = await page.evaluate(() => window.__docListeners.length);
  const row = page.locator(`[data-site-row][data-site="${site}"] a`);
  assert.equal(await row.getAttribute("href"), `/surveys/${site}/`);
  assert.equal(
    await page
      .locator(`[data-site-row][data-site="${site}"] .sv-picker3d__dot`)
      .getAttribute("data-speed-tone"),
    "neighbourhood",
  );
  const orange = page.locator(
    '[data-site-row][data-site="ashbury-downey"] td:nth-child(3) [data-speed-tone="over"]',
  );
  assert.equal(
    await orange.evaluate((node) => getComputedStyle(node).color),
    "rgb(249, 115, 22)",
  );
  assert.match(
    await page.locator(".sv-list__legend").textContent(),
    /Pins show P50 bands/,
  );

  await row.click();
  await page.waitForSelector(loaded, { state: "attached", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, `/surveys/${site}/`);
  assert.match(await page.title(), /Columbus at Broadway/);
  assert.equal(await page.locator("[data-survey-picker]").isHidden(), true);
  assert.equal(await page.locator(".sv-lens #scene-canvas").count(), 1);

  // An in-page link adds a history entry; the breadcrumb must still go to
  // the listing in one click.
  await page.getByRole("link", { name: "Data & methods ↓" }).first().click();
  assert.equal(new URL(page.url()).hash, "#methods");
  await page.locator("[data-survey-back]").click();
  await page.waitForFunction(
    () => !document.querySelector("[data-picker-site-view]"),
  );
  assert.equal(new URL(page.url()).pathname, "/surveys/");
  assert.equal(await page.locator("[data-survey-picker]").isVisible(), true);
  const leftover = await page.evaluate(
    (from) =>
      window.__docListeners
        .slice(from)
        .filter((l) => !l.signal?.aborted)
        .map((l) => l.type),
    before,
  );
  assert.deepEqual(leftover, [], "a closed site must not leave listeners");

  await page.goBack();
  await page.waitForSelector(loaded, { state: "attached", timeout: 60000 });
  assert.equal(new URL(page.url()).pathname, `/surveys/${site}/`);
  await page.goForward();
  await page.waitForFunction(
    () => !document.querySelector("[data-picker-site-view]"),
  );

  assert.equal(loads, 1, "the picker must not reload the page");
  assert.deepEqual(errors, []);
});

test("reduced motion keeps a single local map and the same speed table", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({ reducedMotion: "reduce" });
  await offline(context, server);
  const page = await context.newPage();
  await page.goto(`${server.url}/surveys/`, { waitUntil: "load" });
  assert.ok(await page.locator("[data-picker-fallback]").isVisible());
  assert.equal(await page.locator("[data-survey-picker] canvas").count(), 0);
  assert.equal(await page.getByRole("table").count(), 1);
  assert.deepEqual(await page.getByRole("columnheader").allTextContents(), [
    "Site",
    "Speed distribution",
    "P50",
    "P85",
    "P98",
    "Limit",
    "% >20",
    "% >30",
    "Tracks",
  ]);
  assert.ok(
    (await page.locator(".sv-picker3d__roads").getAttribute("d")).length > 100,
  );
  assert.equal(await page.getByText("Download Cycle map").count(), 0);
  const table = page.getByRole("table");
  await table.getByRole("button", { name: "% >30" }).click();
  assert.equal(
    await table
      .getByRole("columnheader", { name: "% >30" })
      .getAttribute("aria-sort"),
    "ascending",
  );
});

test("survey controls and badges are in their final groups before JavaScript", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  await offline(context, server);
  const page = await context.newPage();
  await page.goto(`${server.url}/surveys/${site}/`);
  const tools = await page.locator("[data-scene-tools]").boundingBox();
  const recording = await page.locator(".sv-loc-controls").boundingBox();
  assert.ok(tools && recording && tools.y >= recording.y + recording.height);
  assert.ok(tools.y - recording.y - recording.height < 16);
  assert.ok(await page.locator(".scene-stage__notes .sv-preview").isVisible());
  assert.ok(
    await page
      .locator(".scene-stage__notes [data-scene-generator]")
      .isVisible(),
  );
  assert.ok(
    await page.getByRole("link", { name: "Next site" }).getAttribute("href"),
  );
});

test("the playlist warms the incoming recording before routing inside full screen", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1100, height: 750 },
  });
  await lightweightTransitAssets(context, server);
  await context.addInitScript(() => {
    // The full flight draws the city and two recordings. The test checks
    // routing and timing, so use fewer pixels on software WebGL runners.
    Object.defineProperty(window, "devicePixelRatio", { value: 0.5 });
    // Advance the waiting orbit faster on software WebGL. The clock runs at
    // normal speed once the flight starts, so the duration assertion is real.
    const frame = window.requestAnimationFrame.bind(window);
    let lastFrame = performance.now();
    let extraTime = 0;
    window.requestAnimationFrame = (callback) =>
      frame((now) => {
        if (now > lastFrame) {
          const status = document.querySelector(
            "[data-survey-route]:not([data-staged]) [data-survey-playlist-status]",
          );
          if (status?.textContent.startsWith("Waiting for Fly"))
            extraTime += (now - lastFrame) * 2;
          lastFrame = now;
        }
        callback(now + extraTime);
      });
    const push = history.pushState;
    history.pushState = function (...args) {
      const canvas = document.querySelector(".sv-survey-transit");
      if (canvas) {
        window.__surveyFlightSwap = {
          canvas,
          opacity: Number(getComputedStyle(canvas).opacity),
        };
      }
      return push.apply(this, args);
    };
  });
  const page = await context.newPage();
  const errors = [];
  const googleRequests = [];
  page.on("pageerror", (error) => errors.push(error));
  page.on("request", (request) => {
    if (new URL(request.url()).hostname === "tile.googleapis.com")
      googleRequests.push(request.url());
  });
  let loads = 0;
  page.on("load", () => loads++);

  const active = page.locator("[data-survey-route]:not([data-staged])");
  const next = active.getByRole("link", { name: "Next site" });
  const repeat = active.getByRole("button", { name: "Repeat all surveys" });
  const fullscreen = active.getByRole("button", { name: "Full screen" });
  const fly = active.locator("#scene-fly");
  const rate = active.getByRole("combobox", { name: "Playback speed" });
  // This orbit reaches its next site's tangent early in a fresh lap.
  await page.goto(`${server.url}/surveys/hyde-ofarrell/`);
  await active
    .locator("[data-survey-repeat]:enabled")
    .waitFor({ timeout: 45000 });
  const originalTitle = await active
    .getByRole("heading", { level: 1 })
    .textContent();
  assert.equal(await rate.inputValue(), "4");
  await rate.selectOption("2");
  assert.equal(await repeat.getAttribute("aria-pressed"), "false");
  const original = page.url();
  const firstNext = await next.getAttribute("href");
  assert.notEqual(new URL(firstNext).pathname, new URL(original).pathname);
  const nextId = new URL(firstNext).pathname.split("/").at(-2);

  const map = page.getByRole("complementary", { name: "Survey map, north up" });
  await map.waitFor();
  assert.equal(
    await map.evaluate((node) =>
      Boolean(
        node
          .closest("[data-flight-map-controls]")
          ?.nextElementSibling.matches(".scene-stage__tool-row"),
      ),
    ),
    true,
  );
  assert.equal(
    await page.evaluate(() => document.fullscreenElement === null),
    true,
  );
  await fullscreen.press("Enter");
  await page.waitForFunction(() =>
    document.fullscreenElement?.hasAttribute("data-survey-host"),
  );
  await page.evaluate(() => {
    window.__playlistFullscreenHost = document.fullscreenElement;
  });
  await map.waitFor();
  const currentPin = map.locator('[aria-current="location"]');
  assert.equal(
    await currentPin.getAttribute("data-flight-site"),
    "hyde-ofarrell",
  );
  const mapPose = await currentPin.getAttribute("transform");
  const targetPin = map.locator(`[data-flight-site="${nextId}"]`);
  const mapTooltip = map.locator(".sv-flight-map__label");
  await page.waitForFunction(() =>
    document
      .querySelector(".sv-flight-map__arterials")
      ?.getAttribute("d")
      ?.startsWith("M"),
  );
  for (const [name, lines] of [
    ["Marina at Broderick", "Marina\nat Broderick"],
    ["Marina between Webster and Beach", "Marina\nbetween Webster\nand Beach"],
    ["van Ness at Sacramento", "van Ness\nat Sacramento"],
  ]) {
    await map.getByRole("link", { name, exact: true }).focus();
    assert.equal(await mapTooltip.innerText(), lines);
  }
  await targetPin.focus();
  assert.equal(
    (await mapTooltip.innerText()).replace(/\n/g, " "),
    await targetPin.getAttribute("aria-label"),
  );
  assert.equal(await currentPin.getAttribute("transform"), mapPose);
  // Next site must still depart when starting from a still view.
  assert.equal(await fly.getAttribute("aria-checked"), "false");

  await active.locator("[data-survey-playlist-status]").evaluate((status) => {
    const observer = new MutationObserver(() => {
      if (status.textContent.startsWith("Waiting for Fly")) {
        window.__surveyWaitWasFlying = document
          .querySelector("#scene-fly")
          ?.getAttribute("aria-checked");
        observer.disconnect();
      }
    });
    observer.observe(status, { childList: true });
  });
  let unblock;
  let sawChunk;
  const allowChunk = new Promise((resolve) => {
    unblock = resolve;
  });
  const chunkRequested = new Promise((resolve) => {
    sawChunk = resolve;
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin === server.url &&
      url.pathname.includes(`/${nextId}/`) &&
      url.pathname.includes("/frames/")
    ) {
      sawChunk();
      await allowChunk;
    }
    await route.fallback();
  });

  const countdown = active.locator("[data-survey-countdown]");
  try {
    await next.click();
    await Promise.race([
      chunkRequested,
      page.waitForURL(firstNext, { timeout: 20000 }).then(() => {
        throw new Error("address changed before the first chunk was requested");
      }),
    ]);
    assert.equal(page.url(), original);
    await countdown.waitFor({ timeout: 5000 });
    const preview = Number(
      await countdown.locator(":scope > :first-child").textContent(),
    );
    assert.ok(
      preview >= 1 && preview <= 41,
      "the timer appears while the first chunk is still blocked",
    );
    assert.equal(
      await countdown.locator(":scope > :first-child").isVisible(),
      true,
    );
    assert.equal(await page.locator("[data-staged]").isHidden(), true);
    assert.equal(await page.locator("#scene-canvas").count(), 1);
    await next.hover();
    await next.locator("[data-survey-go]").waitFor({ state: "visible" });
  } finally {
    unblock();
  }

  await page.waitForFunction(() =>
    document
      .querySelector("[data-survey-playlist-status]")
      ?.textContent.startsWith("Waiting for Fly"),
  );
  await countdown.waitFor({ timeout: 25000 });
  const remaining = Number(
    await countdown.locator(":scope > :first-child").textContent(),
  );
  assert.ok(remaining > 0 && remaining <= 41);
  assert.equal(page.url(), original);
  await page.waitForFunction((first) => {
    const clock = document.querySelector(
      "[data-survey-route]:not([data-staged]) [data-survey-countdown]:not([hidden])",
    );
    return clock && Number(clock.firstElementChild.textContent) < first;
  }, remaining);
  const flight = page.locator(".sv-survey-transit");
  await flight.waitFor({ state: "attached", timeout: 65000 });
  const flightStarted = performance.now();
  assert.equal(await countdown.isVisible(), false);
  assert.equal(
    await flight.evaluate((canvas) => getComputedStyle(canvas).opacity),
    "1",
  );
  await flight.evaluate((canvas) => {
    window.__surveyFlightCanvas = canvas;
  });

  await page.waitForURL(firstNext, { timeout: 25000 });
  assert.equal(await fullscreen.getAttribute("aria-pressed"), "true");
  assert.equal(await rate.inputValue(), "2");
  assert.equal(await page.evaluate(() => window.__surveyWaitWasFlying), "true");
  assert.deepEqual(
    await page.evaluate(() => ({
      sameCanvas:
        window.__surveyFlightSwap?.canvas === window.__surveyFlightCanvas,
      opacity: window.__surveyFlightSwap?.opacity,
    })),
    { sameCanvas: true, opacity: 1 },
  );
  await flight.waitFor({ state: "detached" });
  assert.equal(await fly.getAttribute("aria-checked"), "true");
  assert.ok(
    performance.now() - flightStarted >= 3000,
    "the city flight must last at least three seconds",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fly.click();
  await page.goBack();
  await active
    .getByRole("heading", { name: originalTitle, level: 1 })
    .waitFor();
  await page.waitForFunction(
    () => document.fullscreenElement === window.__playlistFullscreenHost,
  );
  await targetPin.press("Enter");
  await page.waitForURL(firstNext);
  await page.waitForFunction(
    ([id]) => {
      const route = document.querySelector(
        "[data-survey-route]:not([data-staged])",
      );
      return (
        JSON.parse(route.querySelector("#survey-player-config").textContent)
          .siteId === id
      );
    },
    [nextId],
  );

  assert.equal(await fly.getAttribute("aria-checked"), "false");
  assert.equal(await flight.count(), 0, "the still view skips the city flight");
  assert.equal(await currentPin.getAttribute("data-flight-site"), nextId);
  assert.equal(loads, 1, "playlist routing should keep the original document");
  assert.deepEqual(errors, []);
  assert.deepEqual(
    googleRequests,
    [],
    "playlist warm-up only loads survey assets",
  );
});

test("Repeat all ignores an end scrub, cancels on landing Fly and accepts one mobile Go tap", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 540, height: 650 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await lightweightTransitAssets(context, server);
  await context.addInitScript(() => {
    Object.defineProperty(window, "devicePixelRatio", { value: 0.35 });
    // The manual test checks real flight duration. Advance the camera clock
    // here so the automatic test can exercise departure even on slow GPUs.
    const requestFrame = window.requestAnimationFrame.bind(window);
    const start = performance.now();
    window.requestAnimationFrame = (callback) =>
      requestFrame((now) => callback(start + (now - start) * 8));
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error));

  await page.goto(`${server.url}/surveys/hyde-ofarrell/`);
  const active = page.locator("[data-survey-route]:not([data-staged])");
  const next = active.getByRole("link", { name: "Next site" });
  await active
    .locator("[data-survey-repeat]:enabled")
    .waitFor({ timeout: 45000 });
  const original = page.url();
  const destination = await next.getAttribute("href");
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  assert.equal(
    await page.evaluate(() => matchMedia("(hover: none)").matches),
    true,
  );
  const repeat = active.getByRole("button", { name: "Repeat all surveys" });
  const timeline = active.locator("#scene-timeline");
  const play = active.locator("#scene-play");
  const fly = active.locator("#scene-fly");
  let releaseDestination;
  let requestedDestination;
  const destinationReady = new Promise((resolve) => {
    releaseDestination = resolve;
  });
  const destinationRequested = new Promise((resolve) => {
    requestedDestination = resolve;
  });
  let destinationRequests = 0;
  await page.route(destination, async (route) => {
    destinationRequests++;
    requestedDestination();
    await destinationReady;
    await route.fallback();
  });
  assert.equal(await fly.getAttribute("aria-checked"), "false");
  await fly.tap();
  await repeat.tap();
  if ((await play.getAttribute("aria-label")) === "Pause")
    await play.press("Enter");
  const countdown = active.locator("[data-survey-countdown]");
  const duration = Number(await timeline.getAttribute("aria-valuemax"));
  const awaitWrap = () =>
    page.waitForFunction((half) => {
      const timeline = document.querySelector("#scene-timeline");
      return Number(timeline.getAttribute("aria-valuenow")) < half;
    }, duration / 2);
  const startOutsideWindow = async () => {
    if ((await play.getAttribute("aria-label")) === "Pause")
      await play.press("Enter");
    await timeline.press("End");
    await timeline.press("PageUp");
    await timeline.press("PageUp");
    await play.press("Enter");
  };
  try {
    await timeline.press("End");
    await play.press("Enter");
    await awaitWrap();
    assert.equal(await countdown.isVisible(), false);
    assert.equal(destinationRequests, 0);
    assert.equal(page.url(), original);

    await startOutsideWindow();
    await countdown.waitFor();
    await destinationRequested;
    await fly.tap();
    await countdown.waitFor({ state: "hidden" });
    assert.equal(await fly.getAttribute("aria-checked"), "false");
    assert.equal(page.url(), original);

    if ((await play.getAttribute("aria-label")) === "Pause")
      await play.press("Enter");
    await fly.tap();
    await startOutsideWindow();
    await countdown.waitFor();
    assert.ok(
      Number(await countdown.locator(":scope > :first-child").textContent()) <=
        41,
    );
    assert.ok(
      Number(await timeline.getAttribute("aria-valuenow")) > duration / 2,
    );
    await next.tap();
    await countdown.waitFor({ state: "hidden" });
    assert.match(
      await active.locator("[data-survey-playlist-status]").textContent(),
      /^Preparing flight to /,
    );
    await awaitWrap();
    assert.equal(page.url(), original, "traffic wraps while the site loads");
    assert.equal(await play.getAttribute("aria-label"), "Pause");
  } finally {
    releaseDestination();
  }
  const flight = page.locator(".sv-survey-transit");
  await flight.waitFor({ state: "attached", timeout: 65000 });
  assert.equal(page.url(), original, "the route changes only on landing");
  await page.waitForURL(destination, { timeout: 25000 });
  await flight.waitFor({ state: "detached" });
  assert.equal(await repeat.getAttribute("aria-pressed"), "true");
  assert.equal(await play.getAttribute("aria-label"), "Pause");
  assert.equal(await fly.getAttribute("aria-checked"), "true");
  const needle = active.locator("[data-compass-bearing]");
  const landedBearing = await needle.getAttribute("transform");
  await page.waitForFunction((landed) => {
    const needle = document.querySelector(
      "#scene-compass [data-compass-bearing]",
    );
    return needle && needle.getAttribute("transform") !== landed;
  }, landedBearing);
  assert.deepEqual(errors, []);
});

test("Fly retains the framed angle and distance and camera debug collapses", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1100, height: 760 },
  });
  const trace = await intercept(context, server);
  await context.addInitScript(() => {
    Object.defineProperty(window, "devicePixelRatio", { value: 0.4 });
  });
  await context.route("**/background/background.json.gz", (route) =>
    route.abort(),
  );
  const page = await context.newPage();
  await page.goto(`${server.url}/surveys/${site}/?debug-true#evidence`, {
    waitUntil: "domcontentloaded",
  });
  const panel = page.locator("#scene-camera-debug");
  await panel.waitFor();
  await page.waitForFunction(
    () => document.querySelector("[data-camera-distance]")?.textContent,
  );
  await pauseViewer(page);
  const elevation = panel.locator("[data-camera-elevation]");
  const distance = panel.locator("[data-camera-distance]");
  const canvas = page.locator("#scene-canvas");
  const prior = [await elevation.textContent(), await distance.textContent()];
  await canvas.press("ArrowDown");
  await canvas.press("Equal");
  await page.waitForFunction(([angle, range]) => {
    return (
      document.querySelector("[data-camera-elevation]").textContent !== angle &&
      document.querySelector("[data-camera-distance]").textContent !== range
    );
  }, prior);
  const custom = [await elevation.textContent(), await distance.textContent()];
  const before = await page
    .locator("[data-compass-bearing]")
    .getAttribute("transform");
  await page.getByRole("switch", { name: "Fly", exact: true }).press("Enter");
  await page.waitForFunction((bearing) => {
    return (
      document
        .querySelector("[data-compass-bearing]")
        .getAttribute("transform") !== bearing
    );
  }, before);
  await page.waitForTimeout(1400);
  assert.deepEqual(
    [await elevation.textContent(), await distance.textContent()],
    custom,
  );

  const toggle = panel.locator("summary");
  await toggle.press("Enter");
  assert.equal(await elevation.isVisible(), false);
  assert.equal(await toggle.isVisible(), true);
  await toggle.press("Enter");
  assert.ok(await elevation.isVisible());
  assert.equal(trace.requests.length, 0);
  assert.ok(
    new URL(
      await page.getByRole("link", { name: "Next site" }).getAttribute("href"),
    ).searchParams.has("debug"),
  );
});

test("survey presets use physical metres and opt-in cutaway defaults", async (t) => {
  const pageSource = await readFile(
    path.join(root, "surveys", site, "index.html"),
    "utf8",
  );
  if (!pageSource.includes(`id="${imagery.slice(1)}"`)) {
    t.skip("Build with the experimental scenery flag to test cutaway defaults");
    return;
  }
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 400, height: 800 },
  });
  await context.addInitScript(() => {
    Object.defineProperty(window, "devicePixelRatio", { value: 0.4 });
  });
  let tiles;
  const trace = await intercept(context, server, (route, url) => {
    if (url.pathname.endsWith("root.json"))
      return route.fulfill({ json: tiles.root });
    if (url.pathname.endsWith("site.json"))
      return route.fulfill({ json: tiles.site });
    return route.fulfill({ body: tiles.glb, contentType: "model/gltf-binary" });
  });
  await context.route("**/background/background.json.gz", (route) =>
    route.abort(),
  );
  const presets = [
    ["columbus-broadway", 25, 50, false],
    ["1st-mission", 25, 50, true],
    ["3rd-folsom", 25, 50, true],
    ["bush-powell", 12, 50, false],
    ["embarcadero-folsom", 15, 50, true],
  ];
  for (const [id, elevation, distance, cutawayOn] of presets) {
    tiles = await mockTiles(id);
    const page = await context.newPage();
    try {
      const requestsBefore = trace.requests.length;
      await openScene(page, `${server.url}/surveys/${id}/?debug=true`);
      assert.equal(
        await page.locator("[data-camera-elevation]").textContent(),
        `${elevation.toFixed(1)}°`,
        id,
      );
      assert.equal(
        await page.locator("[data-camera-distance]").textContent(),
        `${distance.toFixed(1)} m`,
        id,
      );
      assert.equal(trace.requests.length, requestsBefore, id);
      await pauseViewer(page);
      const cutawayControl = page.locator(cutaway);
      assert.equal(await cutawayControl.isChecked(), false, id);
      assert.equal(await cutawayControl.isDisabled(), true, id);
      await page.locator(imagery).press("Space");
      await page.locator("[data-scenery-allow]").press("Enter");
      await page.waitForFunction(
        (selector) => !document.querySelector(selector).disabled,
        cutaway,
      );
      assert.equal(await cutawayControl.isChecked(), cutawayOn, id);
      await cutawayControl.press("Space");
      assert.equal(await cutawayControl.isChecked(), !cutawayOn, id);
      await page.locator("#scene-scenery-revoke").press("Enter");
    } finally {
      await page.close();
    }
  }
});
