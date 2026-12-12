import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  GOOGLE_ACK_KEY,
  GOOGLE_ACK_VERSION,
} from "../../public_html/src/js/scene-scenery.js";
import { MPS_TO_MPH } from "../../public_html/src/js/survey-model.js";
import { formatTrackSpeed } from "../../public_html/src/js/survey-track-speed.js";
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
const first = `/surveys/${site}/`;
const second = "/surveys/ashbury-downey/";
const status = "[data-scenery-status]";
const homeStatRows =
  "[data-home-track-speed], [data-home-track-minimum], [data-home-lane-minimum]";
const consoleError = (page) =>
  page.on("pageerror", (error) => {
    throw error;
  });

async function copyCameraView(page) {
  const output = page.locator("#scene-capture-out");
  await output.evaluate((node) => {
    node.hidden = true;
    node.textContent = "";
  });
  await page.locator("#scene-capture").evaluate((button) => button.click());
  await output.waitFor({ state: "visible" });
  return JSON.parse(await output.textContent());
}

async function waitStatus(page, pattern, timeout) {
  await page.waitForFunction(
    ([selector, source]) =>
      new RegExp(source).test(document.querySelector(selector)?.textContent),
    [status, pattern.source],
    { polling: 100, timeout },
  );
}

async function homeTimelinePoint(chart, elapsed) {
  return chart.evaluate((svg, time) => {
    const ticks = Array.from(svg.querySelectorAll(".stop-time-tick"));
    const first = ticks[0];
    const last = ticks.at(-1);
    const start = parseFloat(first.textContent);
    const end = parseFloat(last.textContent);
    const fraction = (time - start) / (end - start);
    const left = Number(first.getAttribute("x"));
    const right = Number(last.getAttribute("x"));
    const point = new DOMPoint(
      left + fraction * (right - left),
      60,
    ).matrixTransform(svg.getScreenCTM());
    return { x: point.x, y: point.y };
  }, elapsed);
}

test("the homepage scrolls a fixed-camera replay and opts into Google on click", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1000, height: 800 },
    serviceWorkers: "block",
  });
  const tiles = await mockTiles("marina-broderick");
  let rejectImagery = false;
  const trace = await intercept(context, server, (route, url) => {
    if (url.pathname.endsWith("root.json"))
      return route.fulfill(
        rejectImagery ? { status: 403 } : { json: tiles.root },
      );
    if (url.pathname.endsWith("site.json"))
      return route.fulfill({ json: tiles.site });
    return route.fulfill({ body: tiles.glb, contentType: "model/gltf-binary" });
  });
  await context.addInitScript(() => {
    Object.defineProperty(window, "devicePixelRatio", { value: 0.65 });
  });
  const page = await context.newPage();
  consoleError(page);
  const replayHeader = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
      "/surveys/marina-broderick/replay-source/bumper-stride-1/part-000/header.json",
  );
  const seenVideo = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith("youtube-nocookie.com"))
      seenVideo.push(request.url());
  });
  await page.goto(server.url, { waitUntil: "domcontentloaded" });
  const toggle = page.locator("[data-home-google-toggle]");
  const tracks = page.locator("[data-home-track]");
  await page.waitForFunction(
    () =>
      document.querySelector("[data-home-google-toggle]")?.disabled === false,
  );
  const header = await (await replayHeader).json();
  assert.equal(header.frame_stride, 1);
  assert.equal(header.frame_count, 12021);
  assert.equal(
    header.source_vrlog_sha256,
    "a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4",
  );
  assert.doesNotMatch(await tracks.innerText(), /Accelerated while.*crossing/i);
  assert.doesNotMatch(await tracks.innerText(), /closest gap/i);
  assert.equal(
    await tracks.locator("[data-stop-crossing-approach]").count(),
    0,
  );
  assert.equal(await tracks.locator("[data-stop-closest-approach]").count(), 0);
  const openingChart = await tracks.evaluate((node) => ({
    title: node.querySelector("[data-home-track-title]").textContent,
    duration: Array.from(node.querySelectorAll(".stop-time-tick")).at(-1)
      ?.textContent,
    maximum: node
      .querySelector("[data-stop-maximum-callout] text")
      ?.textContent.trim(),
  }));
  assert.deepEqual(
    [openingChart.duration, openingChart.maximum],
    {
      "Track 000v": ["10.3s", "Max 31.60 mph"],
      "Track 001b": ["22s", "Max 29.23 mph"],
      "Track 002r": ["23.7s", "Max 21.09 mph"],
      "Track 003a": ["15.6s", "Max 31.20 mph"],
    }[openingChart.title],
  );
  assert.equal(
    await page
      .locator("[data-track-minimum-popup]")
      .filter({ hasText: "Min —" })
      .count(),
    0,
  );
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  assert.equal(
    await page.getByRole("switch", { name: "Fly", exact: true }).count(),
    0,
  );
  assert.equal(
    await page
      .locator("[data-home-canvas]")
      .evaluate((canvas) => getComputedStyle(canvas).touchAction),
    "auto",
  );
  assert.equal(
    await page
      .getByRole("heading", { name: "Is it safe for Grandma to cross here?" })
      .count(),
    1,
  );
  assert.equal(await page.locator("[data-home-debug]").isVisible(), false);
  assert.equal(
    await page
      .locator("[data-home-survey]")
      .evaluate((node) => node.classList.contains("home-survey--scroll")),
    true,
  );
  assert.equal(trace.requests.length, 0);
  assert.equal(trace.modules.length, 0);
  assert.equal(seenVideo.length, 0);
  assert.equal(await tracks.locator(homeStatRows).count(), 0);
  const stage = page.locator("[data-home-sticky]");
  const stickyTop = await stage.evaluate((element) => {
    const top = Number.parseFloat(getComputedStyle(element).top);
    window.scrollBy({
      top: element.getBoundingClientRect().top - top + 1950,
      behavior: "instant",
    });
    return top;
  });
  await page.waitForFunction(
    (top) =>
      Math.abs(
        document.querySelector("[data-home-sticky]").getBoundingClientRect()
          .top - top,
      ) < 2,
    stickyTop,
  );
  await page.evaluate(() => window.scrollBy({ top: 150, behavior: "instant" }));
  await page.waitForFunction(
    (top) =>
      document.querySelector("[data-home-sticky]").getBoundingClientRect().top <
      top - 40,
    stickyTop,
  );
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

  await page.setViewportSize({ width: 390, height: 844 });
  const scene = page.locator(".home-survey__stage");
  const explore = scene.getByRole("link", { name: "Full survey", exact: true });
  const anchor = () =>
    explore.evaluate((link) => {
      const stage = link.closest(".home-survey__stage").getBoundingClientRect();
      const button = link.getBoundingClientRect();
      return [stage.right - button.right, stage.bottom - button.bottom];
    });
  const originalAnchor = await anchor();
  const play = page.locator("[data-home-play]");
  const timelineBox = await tracks
    .getByRole("group", { name: "Track timeline" })
    .boundingBox();
  const playBox = await play.boundingBox();
  assert.equal(playBox.width, playBox.height);
  assert.equal(playBox.x, timelineBox.x);
  assert.ok(playBox.y + playBox.height <= timelineBox.y);
  const consent = scene.locator("[data-home-google-card]");
  const disclosure = consent.locator("#home-google-disclosure");
  await consent.waitFor();
  assert.equal(await toggle.isVisible(), true);
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(
    await disclosure.getByRole("link", { name: "Terms" }).isVisible(),
    true,
  );
  assert.equal(
    await disclosure.getByRole("link", { name: "Privacy" }).isVisible(),
    true,
  );
  const offer = await consent.boundingBox();
  const consentStage = await scene.boundingBox();
  const surveyLink = await explore.boundingBox();
  assert.ok(offer.x - consentStage.x < 24);
  assert.ok(
    consentStage.y + consentStage.height - (offer.y + offer.height) < 24,
  );
  assert.ok(offer.x + offer.width <= surveyLink.x);
  assert.equal(trace.requests.length, 0);
  const dismiss = consent.getByRole("button", {
    name: "Dismiss Google imagery consent",
  });
  const close = await dismiss.boundingBox();
  assert.ok(offer.x + offer.width - (close.x + close.width) < 16);
  assert.ok(close.y - offer.y < 16);
  await dismiss.click();
  await consent.waitFor({ state: "hidden" });
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(
    await toggle.evaluate((node) => node === document.activeElement),
    true,
  );
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    null,
  );
  await toggle.click();
  await consent.waitFor();
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(trace.requests.length, 0);
  assert.equal(trace.modules.length, 0);
  await consent.getByRole("button", { name: "Add Google 3D imagery" }).click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  assert.equal(await toggle.isVisible(), true);
  assert.equal(
    await page.locator("#home-google-disclosure").isVisible(),
    false,
  );
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.locator("[data-home-credits]").waitFor();
  assert.deepEqual(await anchor(), originalAnchor);
  assert.equal(
    trace.requests.filter(({ pathname }) => pathname.endsWith("root.json"))
      .length,
    1,
  );
  assert.match(
    await page.locator("[data-home-credits]").textContent(),
    /Mock Aerial Survey/,
  );
  assert.equal(await page.locator("[data-home-google]").isVisible(), true);
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    GOOGLE_ACK_VERSION,
  );
  const loop = tracks.getByRole("button", { name: "Loop", exact: true });
  assert.equal(await loop.getAttribute("aria-pressed"), "true");
  assert.equal(await tracks.getByRole("button").count(), 5);
  assert.equal(
    await tracks
      .getByRole("button", { name: "Car", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await tracks.locator(homeStatRows).count(), 0);
  assert.equal(await tracks.locator("[data-stop-minimum-callout]").count(), 1);
  await tracks
    .getByRole("img", { name: "Selected track speed over time" })
    .waitFor();
  assert.equal(await tracks.locator("figure").count(), 0);
  await page.waitForFunction(() =>
    Boolean(
      document.querySelector(".scene-review-outline path")?.getAttribute("d"),
    ),
  );
  assert.equal(
    await page
      .locator(".scene-review-outline path")
      .first()
      .getAttribute("stroke-width"),
    "5",
  );
  const playhead = tracks.locator("[data-stop-playhead]");
  await tracks.getByRole("button", { name: "Pause", exact: true }).click();
  const pausedAt = await playhead.getAttribute("x1");
  await toggle.press("Space");
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  assert.equal(await page.locator("[data-home-credits]").isVisible(), false);
  assert.equal(await disclosure.isVisible(), false);
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    GOOGLE_ACK_VERSION,
  );
  const offRequestCount = trace.requests.length;
  await loop.click();
  assert.equal(await loop.getAttribute("aria-pressed"), "false");
  await loop.click();
  assert.equal(await loop.getAttribute("aria-pressed"), "true");
  assert.equal(await playhead.getAttribute("x1"), pausedAt);
  assert.equal(trace.requests.length, offRequestCount);
  await toggle.press("Space");
  await page.locator("[data-home-credits]").waitFor();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  assert.equal(await playhead.getAttribute("x1"), pausedAt);
  await tracks.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(
    (x) =>
      document.querySelector("[data-stop-playhead]")?.getAttribute("x1") !== x,
    pausedAt,
  );
  assert.equal(
    await tracks.locator("[data-home-lane-speed]").isVisible(),
    false,
  );
  assert.equal(await tracks.isVisible(), true);
  assert.equal(
    await tracks.evaluate((node) => node.scrollWidth <= node.clientWidth),
    true,
  );
  assert.equal(
    await explore.getAttribute("href"),
    "/surveys/marina-broderick/?track=13",
  );
  const frame = await scene.boundingBox();
  const link = await explore.boundingBox();
  const credits = await scene.locator("[data-home-credits]").boundingBox();
  const rightGap = frame.x + frame.width - (link.x + link.width);
  assert.ok(rightGap >= 0 && rightGap <= 24);
  assert.ok(credits.width < frame.width * 0.67);
  assert.ok(credits.x + credits.width <= link.x);
  assert.deepEqual(await anchor(), originalAnchor);
  assert.ok(
    await scene.evaluate((stage) => {
      const small = stage.querySelector("[data-scenery-credits]");
      const previous = small.textContent;
      const button = stage.querySelector(".home-survey__explore");
      const before = button.getBoundingClientRect();
      small.textContent = "Mock provider attribution wraps on mobile. ".repeat(
        5,
      );
      const after = button.getBoundingClientRect();
      const credits = small.parentElement.getBoundingClientRect();
      small.textContent = previous;
      return (
        before.x === after.x &&
        before.y === after.y &&
        credits.right <= after.left
      );
    }),
  );
  const grannyEnd = await page
    .locator("[data-home-config]")
    .evaluate((node) => JSON.parse(node.textContent).featuredTrack.end);
  await explore.click();
  await page.waitForURL("**/surveys/marina-broderick/?track=13");
  await waitStatus(page, /imagery is visible/, 60_000);
  await page
    .locator("[data-stop-review]")
    .getByRole("heading", { name: "Grandma’s speed", exact: true })
    .waitFor({ state: "attached" });
  assert.equal(
    await page
      .locator("[data-stop-review] .stop-time-tick")
      .first()
      .textContent(),
    "0s",
  );
  assert.equal(
    await page.locator("#scene-play").getAttribute("aria-label"),
    "Pause",
  );
  assert.equal(
    await page.locator("#scene-fly").getAttribute("aria-checked"),
    "false",
  );
  assert.equal(
    await page.locator("[data-stop-loop]").getAttribute("aria-pressed"),
    "false",
  );
  const timeline = page.locator("#scene-timeline");
  await page.locator("#scene-rate").selectOption("16");
  await page.waitForFunction(
    (end) =>
      Number(
        document.querySelector("#scene-timeline").getAttribute("aria-valuenow"),
      ) >
      end + 1,
    grannyEnd,
  );
  // Exercise the regular playback wrap using the end of the real recording.
  await timeline.press("End");
  await timeline.press("PageUp");
  await page.locator("#scene-play").press("Enter");
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector("#scene-timeline").getAttribute("aria-valuenow"),
      ) < 10,
  );

  rejectImagery = true;
  await page.goto(server.url + "/?debug=true", {
    waitUntil: "domcontentloaded",
  });
  const debug = page.locator("[data-home-debug]");
  await debug.waitFor();
  await debug
    .locator("[data-home-minimum-box]")
    .filter({ hasText: /^\(16\.85, -2\.42\).*\(-12\.35, 6\.82\)/ })
    .waitFor();
  const view = debug.getByRole("textbox", { name: "Camera view JSON" });
  await page.waitForFunction(() =>
    Boolean(document.querySelector("[data-camera-view]")?.value),
  );
  const start = JSON.parse(await view.inputValue());
  for (const [key, value] of Object.entries({
    azimuth_deg: 183.22201416831365,
    polar_deg: 71.78665471547308,
    zoom: 0.17398489422203117,
    offset_x: 5.881680961407514,
    offset_y: -17.668973865011015,
    distance_m: 31.21316598751732,
  })) {
    assert.ok(Math.abs(start[key] - value) < 1e-9, `${key}: ${start[key]}`);
  }
  assert.match(
    await debug.locator("[data-camera-distance]").textContent(),
    / m$/,
  );
  await page.locator("[data-home-canvas]").press("ArrowRight");
  await page.waitForFunction(
    (angle) =>
      JSON.parse(document.querySelector("[data-camera-view]").value)
        .azimuth_deg !== angle,
    start.azimuth_deg,
  );
  await page
    .locator("[data-home-google-status]")
    .filter({ hasText: /denied.*HTTP 403/ })
    .waitFor();
  assert.equal(seenVideo.length, 0);
  assert.equal(
    trace.requests.filter(({ pathname }) => pathname.endsWith("root.json"))
      .length,
    4,
  );
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  assert.equal(await toggle.isVisible(), true);
});

test("the homepage plays the four selected cars continuously and loops the recording once per pass", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    reducedMotion: "reduce",
    viewport: { width: 430, height: 800 },
  });
  await intercept(context, server);
  await context.route(`${server.url}/`, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(data-home-config>)([^<]+)(<\/script>)/,
      (_, open, raw, close) => {
        const config = JSON.parse(raw);
        assert.deepEqual(
          config.openingTracks.map(({ id }) => id),
          ["v", "1b", "2r", "3a"],
        );
        const firstStart = config.openingTracks[0].start;
        for (const [index, track] of config.openingTracks.entries()) {
          // Use shorter charts with gaps to exercise the continuous clock.
          const start = firstStart + index * 2.7;
          const offset = start - track.start;
          track.samples = track.samples
            .filter(({ time }) => time <= track.start + 2)
            .map((sample) => ({ ...sample, time: sample.time + offset }));
          track.start = start;
          track.end += offset;
        }
        return open + JSON.stringify(config) + close;
      },
    );
    await route.fulfill({ response, body });
  });
  const page = await context.newPage();
  consoleError(page);
  await page.addInitScript(() => {
    const order = (window.trackSelections = []);
    const held = (window.heldTrackCharts = []);
    new MutationObserver(() => {
      const title = document.querySelector(
        "[data-home-track-title]",
      )?.textContent;
      if (title && title !== order.at(-1)) order.push(title);
      const playhead = document.querySelector(
        '[data-stop-playhead][visibility="visible"]',
      );
      if (
        playhead &&
        Math.abs(
          Number(playhead.getAttribute("x1")) -
            (playhead.ownerSVGElement.viewBox.baseVal.width - 2),
        ) < 0.1 &&
        !held.includes(title)
      )
        held.push(title);
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["x1", "visibility"],
    });
  });
  await page.goto(`${server.url}/`, { waitUntil: "domcontentloaded" });
  const loop = page.getByRole("button", { name: "Loop", exact: true });
  const cars = page.getByRole("button", { name: "Car", exact: true });
  assert.equal(await loop.getAttribute("aria-pressed"), "true");
  await page.waitForFunction(() => window.trackSelections.length >= 5, null, {
    timeout: 60_000,
  });
  assert.deepEqual(
    await page.evaluate(() => window.trackSelections.slice(0, 5)),
    ["Track 000v", "Track 001b", "Track 002r", "Track 003a", "Track 000v"],
  );
  assert.deepEqual(
    (await page.evaluate(() => window.heldTrackCharts)).slice(0, 3),
    ["Track 000v", "Track 001b", "Track 002r"],
  );
  await loop.click();
  await page.waitForFunction(
    () =>
      document
        .querySelector("[data-home-opening]")
        ?.getAttribute("aria-pressed") === "false",
  );
  assert.equal(
    await page.locator("[data-home-track-title]").textContent(),
    "Track 003a",
  );
  assert.equal(await loop.getAttribute("aria-pressed"), "false");
  await cars.click();
  assert.equal(
    await page.locator("[data-home-track-title]").textContent(),
    "Track 000v",
  );
  assert.equal(await loop.getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: "Grandma", exact: true }).click();
  assert.equal(
    await page.locator("[data-home-track-title]").textContent(),
    "Grandma",
  );
  assert.equal(await cars.getAttribute("aria-pressed"), "false");
});

test("home speed cards show the individual track and can return to Grandma", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
    hasTouch: true,
  });
  await intercept(context, server);
  await context.route(`${server.url}/`, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(data-home-config>)([^<]+)(<\/script>)/,
      (_, open, raw, close) => {
        const config = JSON.parse(raw);
        // Open on the end of this real pass, when its speed card is in view.
        config.featuredTrack.start = 50.823851;
        config.featuredTrack.samples = config.featuredTrack.samples.filter(
          ({ time }) => time >= config.featuredTrack.start,
        );
        config.openingTracks = [];
        return open + JSON.stringify(config) + close;
      },
    );
    await route.fulfill({ response, body });
  });
  const page = await context.newPage();
  consoleError(page);
  await page.goto(`${server.url}/`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const grannyBadge = page.locator("[data-track-label-below]");
  const grannySpeed = page.locator('[data-track-card="13"]');
  await grannyBadge.waitFor();
  assert.equal(await grannyBadge.textContent(), "Grandma");
  assert.match(await grannySpeed.textContent(), /^\d+(?:\.\d+)? mph$/);
  const nameSize = await grannyBadge.evaluate((badge) =>
    parseFloat(getComputedStyle(badge).fontSize),
  );
  const speedSize = await grannySpeed.evaluate((badge) =>
    parseFloat(getComputedStyle(badge).fontSize),
  );
  assert.ok(Math.abs(nameSize / speedSize - 1.6) < 0.01);
  assert.ok(
    (await grannySpeed.boundingBox()).y +
      (await grannySpeed.boundingBox()).height <
      (await grannyBadge.boundingBox()).y,
  );
  assert.ok(
    await grannyBadge.evaluate((badge) => {
      const layer = badge.parentElement;
      const focusedOutline = layer.querySelector(
        "[data-featured-track-box] path",
      );
      const corners = [
        ...focusedOutline
          .getAttribute("d")
          .matchAll(/-?\d+\.?\d*,(-?\d+\.?\d*)/g),
      ];
      const lowestCorner = Math.max(...corners.map((pair) => Number(pair[1])));
      return (
        corners.length > 0 &&
        badge.getBoundingClientRect().top - layer.getBoundingClientRect().top >=
          lowestCorner + 3
      );
    }),
  );
  const card = page.locator('[data-track-card="2a"]');
  await card.waitFor({ state: "attached" });
  assert.equal(await card.isVisible(), false);
  const hoverBox = async () => {
    const roof = await card.evaluate((element) => {
      const layer = element.parentElement.getBoundingClientRect();
      return {
        x: layer.left + parseFloat(element.style.left),
        y: layer.top + parseFloat(element.style.top),
      };
    });
    for (let offset = 6; offset <= 30; offset += 4) {
      const point = { x: roof.x, y: roof.y + offset };
      await page.mouse.move(point.x, point.y);
      try {
        await card.waitFor({ state: "visible", timeout: 400 });
        return point;
      } catch (error) {
        if (error.name !== "TimeoutError") throw error;
      }
    }
    assert.fail("The car's box did not reveal its speed on hover");
  };
  const point = await hoverBox();
  await page.mouse.move(0, 0);
  await card.waitFor({ state: "hidden" });
  await page.touchscreen.tap(point.x, point.y);
  await page
    .getByRole("heading", { name: "Track 002a", exact: true })
    .waitFor();
  const loop = page.getByRole("button", { name: "Loop", exact: true });
  assert.equal(await loop.isEnabled(), true);
  assert.equal(await loop.getAttribute("aria-pressed"), "false");
  assert.match(await card.textContent(), /^\d+(?:\.\d+)? mph$/);
  const grannyBox = page.locator("[data-featured-track-box]");
  const zIndex = (locator) =>
    locator.evaluate((node) => Number(getComputedStyle(node).zIndex));
  assert.ok(await grannyBox.locator("path").first().getAttribute("d"));
  assert.ok((await zIndex(grannyBadge)) > (await zIndex(grannyBox)));
  assert.ok((await zIndex(grannySpeed)) > (await zIndex(grannyBox)));
  const selectedBox = page.locator("[data-selected-track-box]");
  assert.ok(await selectedBox.locator("path").first().getAttribute("d"));
  assert.ok((await zIndex(selectedBox)) > (await zIndex(grannyBadge)));
  const callout = page.locator("[data-stop-minimum-callout]");
  assert.equal(await callout.locator("text").textContent(), "Min 0.02 mph");
  assert.equal(await callout.locator("line").count(), 1);
  assert.equal(await page.locator(homeStatRows).count(), 0);
  const ticks = page.locator("[data-home-track-chart] .stop-time-tick");
  assert.deepEqual(await ticks.allTextContents(), [
    "1.5s",
    "5s",
    "10s",
    "15s",
    "20s",
    "22.4s",
  ]);
  const playhead = page.locator("[data-home-track-chart] [data-stop-playhead]");
  const chart = page.locator("[data-home-track-chart] svg");
  const beforeSeek = await playhead.getAttribute("x1");
  await chart.getByText("20s", { exact: true }).click();
  await page.waitForFunction(
    (before) =>
      document.querySelector("[data-stop-playhead]").getAttribute("x1") !==
      before,
    beforeSeek,
  );
  assert.equal(
    await page.getByRole("button", { name: "Play", exact: true }).isVisible(),
    true,
  );
  await loop.click();
  assert.equal(await loop.getAttribute("aria-pressed"), "true");
  await chart.getByText("22.4s", { exact: true }).click();
  const beforeWrap = Number(await playhead.getAttribute("x1"));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(
    () =>
      document
        .querySelector("[data-stop-playhead]")
        .getAttribute("visibility") === "hidden",
  );
  await page.waitForFunction(
    (end) =>
      Number(
        document.querySelector("[data-stop-playhead]").getAttribute("x1"),
      ) <
      end - 30,
    beforeWrap,
  );
  await page
    .getByRole("button", { name: "Grandma", exact: true })
    .evaluate((button) => {
      button.click();
      // Pause on the fixture's chosen frame before the nearby car moves away.
      button
        .closest("[data-home-track]")
        .querySelector("[data-home-play]")
        .click();
    });
  await page.getByRole("heading", { name: "Grandma", exact: true }).waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Loop", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await hoverBox();
  await card.click();
  await page
    .getByRole("heading", { name: "Track 002a", exact: true })
    .waitFor();
});

test("the 31.60 mph homepage track keeps its warning while its caption and effects follow observed speed", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    serviceWorkers: "block",
  });
  await intercept(context, server);
  await context.route(server.url + "/", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(data-home-config>)([^<]+)(<\/script>)/,
      (_, open, raw, close) => {
        const config = JSON.parse(raw);
        for (const view of config.vantages) view.distance_m = 115;
        return open + JSON.stringify(config) + close;
      },
    );
    await route.fulfill({ response, body });
  });
  await context.route("**/js/scene-player.js", async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const anchor = "const visuals = new Map();";
    assert.ok(source.includes(anchor));
    const body = source.replace(
      anchor,
      `${anchor}
      window.inspectReplayTrack = (id) => ({ visual: visuals.get(id), time: state.seconds });
      window.seekReplayWithoutTrails = (seconds) => {
        state.trailsVisible = false;
        seekPlayback(seconds, { fromTrackReview: true });
      };
    `,
    );
    await route.fulfill({ response, body });
  });
  const page = await context.newPage();
  consoleError(page);
  await page.goto(server.url, { waitUntil: "domcontentloaded" });
  const plot = page.locator("[data-home-track-chart]");
  const label = page.locator("[data-home-track-title]");
  await page.getByRole("button", { name: "Pause", exact: true }).press("Enter");
  assert.equal(await label.textContent(), "Track 000v");
  assert.equal(
    await plot.locator("[data-stop-maximum-callout] text").textContent(),
    "Max 31.60 mph",
  );
  const { start, samples } = await page
    .locator("[data-home-config]")
    .evaluate((node) => JSON.parse(node.textContent).openingTracks[0]);
  const check = async (seconds, band, boxColour, active = false, held) => {
    const chart = plot.locator("svg");
    const point = await homeTimelinePoint(chart, seconds - start);
    await chart.dispatchEvent("click", { clientX: point.x, clientY: point.y });
    await page.waitForFunction(
      ({ seconds, band, active }) => {
        const { visual, time } = window.inspectReplayTrack("v");
        const warning = document.querySelector(
          '[data-track-speed-milestones="v"]',
        );
        if (
          !visual ||
          !warning ||
          warning.hidden ||
          Math.abs(time - seconds) > 0.04
        )
          return false;
        const ribbon = visual.ribbon;
        const rgb = ribbon?.geometry.getAttribute("color");
        let red = false;
        if (ribbon?.visible && rgb) {
          for (let i = 0; i < ribbon.geometry.drawRange.count; i++) {
            if (rgb.getX(i) > 0.84 && rgb.getY(i) < 0.08 && rgb.getZ(i) < 0.08)
              red = true;
          }
        }
        return (
          warning.dataset.speedMark === "⚠️" &&
          (visual.harmBand?.key ?? null) === band &&
          Boolean(visual.speedBeam?.visible) === active &&
          Boolean(visual.halo?.visible) === active &&
          red === active
        );
      },
      { seconds, band, active },
    );
    const colours = await page.evaluate(() => {
      const { visual } = window.inspectReplayTrack("v");
      const badge = document.querySelector(".scene-label[data-track-card='v']");
      return {
        outline: visual.edges.material.color.getHex(),
        fill: visual.fill.material.color.getHex(),
        badgeBand: badge.dataset.speedTone ?? null,
        badgeBorder: getComputedStyle(badge).borderTopColor,
        readout: badge.textContent,
        description: badge.getAttribute("aria-description"),
      };
    });
    const sample = samples.findLast(({ time }) => time <= seconds);
    assert.deepEqual(colours, {
      outline: boxColour,
      fill: boxColour,
      badgeBand: band,
      badgeBorder: `rgb(${boxColour >> 16}, ${(boxColour >> 8) & 255}, ${boxColour & 255})`,
      readout: held ?? formatTrackSpeed(sample.speed * MPS_TO_MPH),
      description: held ? "Last observed speed" : null,
    });
    assert.equal(await page.locator("[data-track-maximum-popup]").count(), 0);
  };
  await check(16.05, "human", 0x06b6d4);
  await check(21.66, null, 0x8899a6, false, "30.26 mph");
  await check(18.65, "neighbourhood", 0xf59e0b);
  await check(19.45, "over", 0xf97316);
  await check(21.55, "high", 0xef4444, true);
  await check(16.05, "human", 0x06b6d4);
  await page.evaluate(() => window.seekReplayWithoutTrails(21.66));
  const badge = page.locator(".scene-label[data-track-card='v']");
  await badge.filter({ hasText: "30.26 mph" }).waitFor({ state: "attached" });
  await page.evaluate(() => window.seekReplayWithoutTrails(22.65));
  await page.waitForFunction(() => {
    const { visual, time } = window.inspectReplayTrack("v");
    const badge = document.querySelector(".scene-label[data-track-card='v']");
    return time === 22.65 && visual?.edges.visible && !badge?.textContent;
  });
});

test("home minimum popups follow their box while maximum labels stay on the chart", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    serviceWorkers: "block",
  });
  await intercept(context, server);
  await context.route(server.url + "/", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(data-home-config>)([^<]+)(<\/script>)/,
      (_, open, raw, close) => {
        const config = JSON.parse(raw);
        // Keep the car in view after it has accelerated away from its minimum.
        for (const view of config.vantages) view.distance_m = 115;
        config.openingTracks = [];
        return open + JSON.stringify(config) + close;
      },
    );
    await route.fulfill({ response, body });
  });
  const page = await context.newPage();
  consoleError(page);
  await page.goto(server.url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelector("[data-home-play]")?.disabled === false,
  );
  const config = await page
    .locator("[data-home-config]")
    .evaluate((node) => JSON.parse(node.textContent));
  const { start } = config.featuredTrack;
  const cards = new Map(config.trackCards);
  const [carStart, , , minimumTime] = cards.get("3e");
  for (const id of ["t", "1j", "3b", "3g", "1z", "2v", "32"])
    assert.equal(cards.has(id), false, `unexpected replay card for ${id}`);
  const plot = page.locator("[data-home-track-chart]");
  const seek = async (seconds, rangeStart) => {
    const chart = plot.locator("svg");
    const point = await homeTimelinePoint(chart, seconds - rangeStart);
    // Exercise the chart's seek handler without scrolling away from the view
    // where the popup is measured.
    await chart.dispatchEvent("click", { clientX: point.x, clientY: point.y });
  };
  const minimum = page.locator('[data-track-minimum-popup="3e"]');
  const speed = page.locator('[data-track-card="3e"]');
  await seek(minimumTime + 0.8, start);
  assert.equal(await speed.isVisible(), false);
  // Grandma's label can cover the badge at this point in the replay.
  await minimum.press("Enter", { timeout: 6000 });
  await page
    .getByRole("heading", { name: "Track 003e", exact: true })
    .waitFor();
  await seek(minimumTime - 0.5, carStart);
  assert.equal(await minimum.count(), 0);
  const nearZeroMark = page.locator(
    '[data-track-speed-milestones="3e"][data-near-zero-mark="≈0"]',
  );
  await nearZeroMark.waitFor();
  assert.match(
    await nearZeroMark.getAttribute("aria-label"),
    /^Measured near-zero speed, not a verified stop/,
  );
  assert.equal(await nearZeroMark.getAttribute("role"), "img");
  assert.deepEqual(
    await nearZeroMark.evaluate((mark) => {
      const cue = getComputedStyle(mark, "::before");
      return [cue.content, cue.color, cue.backgroundColor];
    }),
    ['"≈0"', "rgb(245, 247, 250)", "rgb(39, 45, 54)"],
  );
  assert.equal(await page.locator('[data-near-zero-mark="✅"]').count(), 0);
  assert.equal(
    await nearZeroMark.evaluate(
      (mark) => getComputedStyle(mark, "::before").scale,
    ),
    "1",
  );
  await seek(minimumTime + 0.5, carStart);
  await minimum.waitFor();
  assert.ok(
    (await nearZeroMark.evaluate((mark) =>
      parseFloat(getComputedStyle(mark, "::before").scale),
    )) > 1,
  );
  assert.equal(await minimum.innerText(), "MIN MPH\n0");
  assert.equal(await minimum.getAttribute("aria-label"), "Minimum speed 0 mph");
  const [underTen, overTen] = await minimum.evaluate(async (badge) => {
    const { fonts } = document;
    const loaded = await fonts.load('8px "Tiny5"', "MIN MPH");
    if (!loaded.length) throw new Error("The Tiny5 badge font did not load");
    const caption = badge.querySelector(".scene-label__speed-caption > span");
    const value = badge.querySelector(".scene-label__speed-value");
    const original = value.textContent;
    const range = document.createRange();
    range.selectNodeContents(caption);
    const measures = ["9.99", "10.01"].map((speed) => {
      value.textContent = speed;
      const box = badge.getBoundingClientRect();
      const label = range.getBoundingClientRect();
      return {
        width: box.width,
        caption: parseFloat(getComputedStyle(caption).fontSize),
        number: getComputedStyle(value).fontSize,
        font: getComputedStyle(caption).fontFamily,
        fits: label.left >= box.left && label.right <= box.right,
      };
    });
    value.textContent = original;
    return measures;
  });
  assert.ok(overTen.width > underTen.width);
  assert.ok(overTen.caption > underTen.caption);
  assert.equal(overTen.number, underTen.number);
  assert.match(overTen.font, /Tiny5/);
  assert.ok(underTen.fits && overTen.fits);
  const style = (locator) =>
    locator.evaluate((node) => {
      const computed = getComputedStyle(node);
      return {
        size: parseFloat(computed.fontSize),
        colour: computed.color,
        border: computed.borderTopColor,
        opacity: Number(computed.opacity),
      };
    });
  const popup = await minimum.boundingBox();
  const top = await speed.boundingBox();
  assert.ok(Math.abs(popup.x + popup.width / 2 - top.x - top.width / 2) < 1);
  assert.ok(popup.y > top.y + top.height);
  const popupStyle = await style(minimum);
  assert.equal(popupStyle.colour, "rgb(255, 255, 255)");
  assert.equal(popupStyle.border, "rgb(16, 185, 129)");
  assert.ok(
    Math.abs(popupStyle.size / (await style(speed)).size - 1.12) < 0.01,
  );
  await seek(minimumTime + 4.6, carStart);
  await minimum.waitFor();
  assert.deepEqual(await style(minimum), popupStyle);
  await seek(minimumTime + 5.3, carStart);
  await minimum.waitFor();
  const faded = await style(minimum);
  assert.equal(faded.colour, popupStyle.colour);
  assert.ok(faded.opacity > 0 && faded.opacity < 1);
  await seek(minimumTime + 5.9, carStart);
  await minimum.waitFor({ state: "detached" });
  assert.equal(await nearZeroMark.isVisible(), true);
  await page.getByRole("button", { name: "Grandma", exact: true }).click();
  const grandmaPeak = config.featuredTrack.samples
    .filter(({ usable }) => usable)
    .reduce((peak, sample) => (sample.speed > peak.speed ? sample : peak));
  await seek(grandmaPeak.time + 0.5, start);
  assert.equal(
    await page
      .locator('[data-track-minimum-popup="13"], [data-track-maximum-popup]')
      .count(),
    0,
  );
  assert.equal(await plot.locator("[data-stop-maximum-callout]").count(), 1);
  assert.equal(await plot.locator("[data-stop-minimum-callout]").count(), 1);
});

test("Marina replay shows the two reviewed fragments as one selectable track", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await intercept(context, server);
  const page = await context.newPage();
  consoleError(page);
  await page.goto(server.url, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Grandma", exact: true }).click();
  const chart = page.locator("[data-home-track-chart] svg");
  await chart.getByText("10s", { exact: true }).click();
  const merged = page.locator('[data-track-card="10"]');
  await merged.waitFor({ state: "attached" });
  assert.equal(await page.locator('[data-track-card="1s"]').count(), 0);
  await page.locator('[data-track-minimum-popup="10"]').click();
  await page
    .getByRole("heading", { name: "Track 0010", exact: true })
    .waitFor();
  assert.equal(await chart.getByText("18.1s", { exact: true }).count(), 1);
  assert.equal(
    await page
      .getByRole("button", { name: "Loop", exact: true })
      .getAttribute("aria-pressed"),
    "false",
  );
});

test("touch seeks the home timeline and debug controls compare trail cutoffs", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  const trace = await intercept(context, server);
  await context.route(server.url + "/?debug=true", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(data-home-config>)([^<]+)(<\/script>)/,
      (_, open, raw, close) => {
        const config = JSON.parse(raw);
        // Keep the chart containing the known short-track observation selected.
        config.openingTracks = config.openingTracks.filter(
          ({ id }) => id === "2r",
        );
        return open + JSON.stringify(config) + close;
      },
    );
    await route.fulfill({ response, body });
  });
  const page = await context.newPage();
  consoleError(page);
  await page.goto(server.url + "/?debug=true", {
    waitUntil: "domcontentloaded",
  });
  const controls = page.getByRole("group", { name: "Track filter debug" });
  const cutoff = controls.getByRole("slider", {
    name: "Minimum track duration",
  });
  const summary = controls.locator("output");
  assert.equal(await cutoff.inputValue(), "3");
  assert.match(await summary.textContent(), /3 s · 1,283 tracks filtered/);
  const chart = page.locator("[data-home-track-chart] svg");
  await chart.scrollIntoViewIfNeeded();
  const shortTrackPoint = await homeTimelinePoint(chart, 14.3);
  await page.touchscreen.tap(shortTrackPoint.x, shortTrackPoint.y);
  const glitch = page.locator('[data-track-card="31"]');
  assert.equal(await glitch.count(), 0);
  const preview = controls.getByRole("checkbox", {
    name: "Show filtered tracks in violet",
  });
  await preview.tap();
  await glitch.waitFor({ state: "attached" });
  await preview.tap();
  await glitch.waitFor({ state: "detached" });
  await cutoff.press("Home");
  assert.match(await summary.textContent(), /0 s · 0 tracks filtered/);
  await cutoff.press("End");
  assert.match(await summary.textContent(), /20 s · 1,694 tracks filtered/);
  await preview.tap();
  assert.match(await summary.textContent(), /20 s · 1,694 tracks flagged/);

  const tick = chart.locator(".stop-time-tick").nth(1);
  const x = Number(await tick.getAttribute("x"));
  await tick.tap();
  await page.waitForFunction(
    (expected) =>
      Math.abs(
        Number(
          document.querySelector("[data-stop-playhead]").getAttribute("x1"),
        ) - expected,
      ) < 2,
    x,
  );
  assert.equal(
    await page.getByRole("button", { name: "Play", exact: true }).isVisible(),
    true,
  );
  assert.equal(trace.requests.length, 0);
});

test("the survey flight keeps the active imagery and one Google root", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 640, height: 650 },
    serviceWorkers: "block",
  });
  const tiles = await mockTiles("hyde-ofarrell");
  // A synthetic coarse tile spans the entire leg, including both orbits.
  tiles.root.root.boundingVolume.sphere[3] = 2500;
  tiles.site.root.boundingVolume.sphere[3] = 2500;
  const trace = await intercept(context, server, (route, url) => {
    if (url.pathname.endsWith("root.json"))
      return route.fulfill({ json: tiles.root });
    if (url.pathname.endsWith("site.json"))
      return route.fulfill({ json: tiles.site });
    assert.equal(url.searchParams.get("session"), "mock-session");
    return route.fulfill({ body: tiles.glb, contentType: "model/gltf-binary" });
  });
  // Keep the checked placement while making this a renderer handoff test on
  // software WebGL. The other checks exercise the full surveyed geometry.
  await context.route("**/vectors/vectors.geojson.gz", async (route) => {
    const url = route
      .request()
      .url()
      .replace(/\/vectors\/vectors\.geojson\.gz$/, "/placement.json");
    const { record } = await (await route.fetch({ url })).json();
    await route.fulfill({
      json: {
        type: "FeatureCollection",
        placement: record,
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [0, 0, 0] },
            properties: {},
          },
        ],
      },
    });
  });
  await context.route("**/background/background.json.gz", (route) =>
    route.abort(),
  );
  await context.route("**/sf-coastline.geojson.gz", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }),
  );
  await context.addInitScript(() => {
    Object.defineProperty(window, "devicePixelRatio", { value: 0.35 });
    const frame = window.requestAnimationFrame.bind(window);
    const start = performance.now();
    window.requestAnimationFrame = (callback) =>
      frame((now) => callback(start + (now - start) * 3));
  });
  const page = await context.newPage();
  consoleError(page);
  await openScene(page, `${server.url}/surveys/hyde-ofarrell/`);
  const play = page.locator("#scene-play");
  if ((await play.getAttribute("aria-label")) === "Pause")
    await play.press("Enter");
  assert.equal(trace.requests.length, 0);
  await page.locator(imagery).press("Space");
  await page.locator("[data-scenery-allow]").press("Enter");
  await waitStatus(page, /imagery is visible/);
  const next = page.getByRole("link", { name: "Next site" });
  const destination = await next.getAttribute("href");
  await next.click();
  const flight = page.locator(".sv-survey-transit");
  await flight.waitFor({ timeout: 45000 });
  assert.match(
    await page.locator("#scene-scenery-credits").textContent(),
    /Mock Aerial Survey/,
  );
  assert.equal(await page.locator("#scene-scenery-credits").isVisible(), true);
  await page.waitForURL(destination, { timeout: 25000 });
  await waitStatus(page, /imagery is visible/);
  assert.equal(await page.locator(imagery).isChecked(), true);
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    GOOGLE_ACK_VERSION,
  );
  assert.equal(
    trace.requests.filter(({ pathname }) => pathname.endsWith("root.json"))
      .length,
    1,
  );
});

test("static survey response has no speculative Google resource hints", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    serviceWorkers: "block",
  });
  const trace = await intercept(context, server);
  const page = await context.newPage();
  await page.goto(server.url + first, { waitUntil: "networkidle" });
  assert.equal(await page.locator(imagery).isEnabled(), false);
  assert.equal(await page.locator(imagery).isChecked(), false);
  assert.deepEqual(
    await page
      .locator("[src], link[href], iframe, [srcset]")
      .evaluateAll((nodes) =>
        nodes
          .map((node) =>
            [
              node.getAttribute("src"),
              node.getAttribute("href"),
              node.getAttribute("srcset"),
            ].join(" "),
          )
          .filter((value) =>
            /google(?:apis|usercontent)?\.com|gstatic\.com/i.test(value),
          ),
      ),
    [],
  );
  assert.equal(trace.requests.length, 0);
});

test("affirmative opt-in, active session, disable, reload, stale version and revocation", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1280, height: 720 },
  });
  const tiles = await mockTiles();
  const trace = await intercept(context, server, (route, url) => {
    assert.equal(url.searchParams.get("key"), "mock-browser-key");
    assert.deepEqual(
      [...url.searchParams.keys()].sort(),
      url.pathname.endsWith("root.json") ? ["key"] : ["key", "session"],
    );
    assert.equal(route.request().method(), "GET");
    if (url.pathname.endsWith("root.json"))
      return route.fulfill({ json: tiles.root });
    assert.equal(url.searchParams.get("session"), "mock-session");
    if (url.pathname.endsWith("site.json"))
      return route.fulfill({ json: tiles.site });
    assert.ok(url.pathname.endsWith("leaf.glb"));
    return route.fulfill({ body: tiles.glb, contentType: "model/gltf-binary" });
  });
  const page = await context.newPage();
  consoleError(page);
  await page.addInitScript(() => {
    // This checks consent and attribution, so a smaller framebuffer is enough
    // and keeps repeated renders within the software WebGL CI budget.
    Object.defineProperty(window, "devicePixelRatio", { value: 0.35 });
    localStorage.setItem("velocity.scene-map.tile-consent", "accepted");
    localStorage.setItem("velocity.report.osmConsent", "allowed");
  });
  await openScene(page, server.url + first);
  await pauseViewer(page);
  assert.equal(trace.requests.length, 0);
  assert.equal(trace.modules.length, 0);
  assert.equal(await page.locator(cutaway).isEnabled(), false);
  assert.equal(await page.locator(cutaway).isChecked(), false);
  await page.locator(imagery).press("Space");
  assert.ok(
    await page.getByRole("dialog", { name: /enable google/i }).isVisible(),
  );
  await page
    .getByRole("button", { name: "Cancel", exact: true })
    .press("Enter");
  assert.equal(trace.requests.length, 0);
  assert.equal(trace.modules.length, 0);
  await page.locator(imagery).press("Space");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(imagery).isChecked(), false);
  const clock = await page.locator("#scene-clock").textContent();
  const speedCard = await page
    .locator("[data-family=speed]")
    .first()
    .textContent();
  await page.locator(imagery).press("Space");
  await page
    .getByRole("button", { name: "Enable Google 3D imagery" })
    .press("Enter");
  await waitStatus(page, /imagery is visible/);
  assert.equal(await page.locator(cutaway).isEnabled(), true);
  assert.equal(await page.locator(cutaway).isChecked(), false);
  await page.locator(cutaway).press("Space");
  assert.equal(await page.locator(cutaway).isChecked(), true);
  assert.ok(
    await page.getByAltText("Google Maps", { exact: true }).isVisible(),
  );
  assert.match(
    await page.locator("[data-scenery-credits]").textContent(),
    /Mock Aerial Survey; Mock Geodata/,
  );
  await page.locator("[data-flight-map-controls] .sv-flight-map").waitFor();
  const desktopHud = await page.evaluate(() => {
    const box = (selector) =>
      document.querySelector(selector).getBoundingClientRect();
    const card = box(".sv-lens__card");
    const credit = box("#scene-scenery-credits");
    const labels = box(".scene-stage__notes");
    const research = box(".scene-stage__notes .sv-preview");
    const pipeline = box(".scene-stage__notes [data-scene-generator]");
    const review = box("[data-stop-review]");
    const transport = box(".scene-transport");
    const controls = box(".scene-stage__tool-row");
    const map = box(".sv-flight-map");
    const legend = box("#scene-timeline-key");
    const compass = box("#scene-compass");
    return {
      aligned:
        Math.abs(pipeline.left - credit.left) < 1 &&
        Math.abs(research.right - credit.right) < 1 &&
        Math.abs(credit.left - review.left) < 1,
      mapAboveControls:
        map.bottom <= controls.top &&
        Math.abs(map.left - controls.left) < 1 &&
        Math.abs(map.width - controls.width) < 1,
      legendBelowHistogram:
        legend.top >= card.bottom && Math.abs(legend.right - card.right) < 1,
      compassAloneOnRight:
        compass.top > labels.bottom &&
        compass.bottom <= transport.top + 1 &&
        Math.abs(compass.right - review.right) < 1,
      creditFirst: credit.bottom <= labels.top,
      equalGaps:
        Math.abs(
          review.top -
            Math.max(research.bottom, pipeline.bottom) -
            (research.left - pipeline.right),
        ) < 1,
      reviewBeforeTransport: review.bottom <= transport.top,
      sharedRow:
        Math.abs(
          research.top + research.bottom - pipeline.top - pipeline.bottom,
        ) < 2,
      duplicateDate: Boolean(document.querySelector(".sv-loc-meta")),
    };
  });
  assert.deepEqual(desktopHud, {
    aligned: true,
    mapAboveControls: true,
    legendBelowHistogram: true,
    compassAloneOnRight: true,
    creditFirst: true,
    equalGaps: true,
    reviewBeforeTransport: true,
    sharedRow: true,
    duplicateDate: false,
  });
  assert.equal(trace.modules.length, 1);
  const camera = page.getByRole("combobox", { name: "Camera", exact: true });
  const stage = page.locator(".scene-stage");
  const timeline = page.locator(".scene-transport");
  assert.equal(
    await page.locator("[data-scene-tools] [data-scenery-camera]").count(),
    1,
  );
  assert.ok(
    (await stage.boundingBox()).y <
      (await page.locator("[data-family=speed]").first().boundingBox()).y,
  );
  // The Lens layout puts the timeline over the bottom of the scene.
  assert.equal(await stage.locator(".scene-transport").count(), 1);
  assert.ok(await timeline.isVisible());
  for (const mode of ["ortho", "chase", "street"])
    await camera.selectOption(mode);
  const spin = page.getByRole("switch", { name: "Spin", exact: true });
  assert.equal(await spin.getAttribute("aria-checked"), "false");
  const initial = await copyCameraView(page);
  await spin.press("Enter");
  assert.equal(await spin.getAttribute("aria-checked"), "true");
  assert.equal(
    await spin.evaluate(
      (button) => getComputedStyle(button, "::before").content,
    ),
    "none",
  );
  await page.evaluate(async () => {
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
  });
  const rotated = await copyCameraView(page);
  assert.notEqual(rotated.azimuth_deg, initial.azimuth_deg);
  for (const key of ["polar_deg", "zoom", "offset_x", "offset_y"])
    assert.equal(rotated[key], initial[key]);
  assert.equal(await camera.inputValue(), "street");
  await spin.press("Enter");
  assert.equal(await spin.getAttribute("aria-checked"), "false");

  await camera.selectOption("ortho");
  const fly = page.getByRole("switch", { name: "Fly", exact: true });
  await fly.press("Enter");
  assert.equal(await camera.inputValue(), "aerial");
  await fly.press("Enter");
  assert.equal(
    trace.requests.filter((url) => url.pathname.endsWith("root.json")).length,
    1,
  );
  await page.locator(imagery).press("Space");
  assert.equal(await page.locator(cutaway).isEnabled(), false);
  assert.equal(await page.locator(cutaway).isChecked(), false);
  assert.equal(await page.locator("#scene-scenery-credits").isVisible(), false);
  assert.equal(await page.locator("#scene-clock").textContent(), clock);
  assert.equal(
    await page.locator("[data-family=speed]").first().textContent(),
    speedCard,
  );
  const afterDisable = trace.requests.length;
  const nextRoot = page.waitForRequest((request) =>
    request.url().includes("/3dtiles/root.json"),
  );
  await openScene(page, server.url + second);
  await nextRoot;
  assert.equal(await page.locator(imagery).isChecked(), true);
  assert.equal(await page.locator(cutaway).isChecked(), false);
  await openScene(page, server.url + first);
  await pauseViewer(page);
  await waitStatus(page, /imagery is visible/);
  assert.ok(trace.requests.length > afterDisable);
  assert.equal(trace.modules.length, 3);
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    GOOGLE_ACK_VERSION,
  );
  assert.equal(await page.locator(imagery).isChecked(), true);
  assert.equal(await page.locator(cutaway).isChecked(), false);
  // A recorded settings change in another tab revokes the running layer too.
  const settingsTab = await context.newPage();
  const settingsURL = server.url + "/test-settings";
  // The storage event only needs a second same-origin document. Loading a
  // second survey would also start another WebGL player on this worker.
  await settingsTab.route(settingsURL, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>Test settings</title>",
    }),
  );
  await settingsTab.goto(settingsURL);
  await settingsTab.evaluate(
    (key) => localStorage.removeItem(key),
    GOOGLE_ACK_KEY,
  );
  await settingsTab.close();
  await page.bringToFront();
  await waitStatus(page, /imagery is off/);
  assert.equal(await page.locator(imagery).isChecked(), false);
  await page.locator(imagery).press("Space");
  await page
    .getByRole("button", { name: "Enable Google 3D imagery" })
    .press("Enter");
  await waitStatus(page, /imagery is visible/);
  await page
    .getByRole("button", { name: "Reset imagery permission" })
    .press("Enter");
  await waitStatus(page, /acknowledgment removed/);
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    null,
  );
  await page.evaluate(
    (key) => localStorage.setItem(key, "obsolete"),
    GOOGLE_ACK_KEY,
  );
  const beforeReload = trace.requests.length;
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.disabled === false,
    imagery,
  );
  await page.locator("details.sv-lens__layers summary").press("Enter");
  assert.equal(trace.requests.length, beforeReload);
  await page.locator(imagery).press("Space");
  assert.ok(
    await page.getByRole("dialog", { name: /enable google/i }).isVisible(),
  );
  assert.equal(trace.requests.length, beforeReload);
});

test("disable aborts a pending root and service failures leave playback available", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  let failure;
  let resume;
  const pending = new Promise((resolve) => {
    resume = resolve;
  });
  const trace = await intercept(context, server, async (route) => {
    if (failure === "offline") return route.abort("internetdisconnected");
    if (failure) return route.fulfill({ status: failure });
    await pending;
    await route.abort().catch(() => {});
  });
  const page = await context.newPage();
  consoleError(page);
  const vantageRequests = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/vantages.json"))
      vantageRequests.push(request.url());
  });
  await openScene(page, server.url + "/surveys/1st-mission/");
  assert.deepEqual(vantageRequests, []);
  const layerSwitch = page.locator(imagery);
  await layerSwitch.press("Space");
  const rootRequest = page.waitForRequest((request) =>
    request.url().includes("/3dtiles/root.json"),
  );
  await page
    .getByRole("button", { name: "Enable Google 3D imagery" })
    .press("Enter");
  await rootRequest;
  const cancelled = page.waitForEvent("requestfailed", {
    predicate: (request) => request.url().includes("/3dtiles/root.json"),
  });
  await layerSwitch.press("Space");
  await cancelled;
  resume();
  for (const [response, message] of [
    [429, /quota or rate limit/],
    [403, /denied.*HTTP 403/],
    ["offline", /could not load imagery/],
  ]) {
    failure = response;
    await layerSwitch.press("Space");
    await waitStatus(page, message);
    assert.equal(await page.locator(status).isVisible(), true);
  }
  assert.equal(trace.requests.length, 4);
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    GOOGLE_ACK_VERSION,
  );
  assert.equal(await page.locator(imagery).isChecked(), false);
  assert.equal(await page.locator("#scene-loading").isVisible(), false);
});

test("Corner view clips only imagery to the lower right and keeps the active session", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: "block",
  });
  const tiles = await mockTiles();
  const trace = await intercept(context, server, (route, url) => {
    if (url.pathname.endsWith("root.json"))
      return route.fulfill({ json: tiles.root });
    if (url.pathname.endsWith("site.json"))
      return route.fulfill({ json: tiles.site });
    return route.fulfill({ body: tiles.glb, contentType: "model/gltf-binary" });
  });
  const page = await context.newPage();
  consoleError(page);
  await openScene(page, server.url + first);
  await pauseViewer(page);
  const corner = page.getByRole("switch", { name: "Corner view" });
  const divider = page.locator("#scene-google-corner-divider");
  assert.equal(await corner.isEnabled(), false);
  assert.equal(await divider.isVisible(), false);
  assert.equal(trace.requests.length, 0);
  await page.locator(imagery).press("Space");
  await page
    .getByRole("button", { name: "Enable Google 3D imagery" })
    .press("Enter");
  await waitStatus(page, /imagery is visible/);
  assert.equal(await corner.isChecked(), false);
  await corner.press("Space");
  await divider.waitFor();
  const checkDivider = async () => {
    await page.waitForFunction(() => {
      const path = document.querySelector("#scene-google-corner-divider path");
      const coords = path
        .getAttribute("d")
        ?.match(/[\d.e+-]+/g)
        ?.map(Number);
      if (!coords) return false;
      const [x0, y0, x1, y1] = coords;
      const canvas = document
        .querySelector("#scene-canvas")
        .getBoundingClientRect();
      const button = document
        .querySelector("#scene-play")
        .getBoundingClientRect();
      return (
        Math.abs(canvas.left + x0 - button.right - 6) < 0.5 &&
        Math.abs(canvas.top + y0 - button.top - button.height / 2) < 0.5 &&
        x1 > x0 &&
        Math.abs(x1 - x0 - (y0 - y1)) < 0.5 &&
        (Math.abs(x1 - canvas.width) < 0.5 || Math.abs(y1) < 0.5)
      );
    });
    assert.deepEqual(
      await divider.boundingBox(),
      await page.locator("#scene-canvas").boundingBox(),
    );
  };
  await checkDivider();
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkDivider();
  assert.match(
    await page.locator("#scene-scenery-credits").textContent(),
    /Mock Aerial Survey/,
  );
  assert.equal(
    trace.requests.filter((url) => url.pathname.endsWith("root.json")).length,
    1,
  );

  const pixels = await page.evaluate(async (bundle) => {
    const { clipSceneryToCorner } = await import(bundle);
    const THREE = await import(
      new URL("../vendor/three/three.module.js", bundle).href
    );
    const renderer = new THREE.WebGLRenderer();
    renderer.setPixelRatio(2);
    renderer.setSize(120, 90);
    const cornerClip = { value: new THREE.Vector4(32, 12, 0.5, 0.5) };
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("red");
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    camera.position.z = 1;
    const plane = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.MeshBasicMaterial({ color: "lime" });
    material.onBeforeCompile = (shader) =>
      clipSceneryToCorner(shader, cornerClip);
    scene.add(new THREE.Mesh(plane, material));
    const gl = renderer.getContext();
    const green = (x, y) => {
      const value = new Uint8Array(4);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, value);
      return value[1] === 255;
    };
    renderer.render(scene, camera);
    const clipped = [
      green(63, 4),
      green(65, 4),
      green(129, 90),
      green(131, 90),
      green(195, 156),
      green(197, 156),
    ];
    cornerClip.value.x = -1;
    renderer.render(scene, camera);
    const restored = green(63, 4) && green(195, 156);
    plane.dispose();
    material.dispose();
    renderer.dispose();
    return { clipped, restored };
  }, server.url + trace.modules[0]);
  assert.deepEqual(pixels, {
    clipped: [false, true, false, true, false, true],
    restored: true,
  });
  await corner.press("Space");
  await divider.waitFor({ state: "hidden" });
  assert.equal(await page.locator(imagery).isChecked(), true);
  await corner.press("Space");
  await divider.waitFor();
  await page.locator(imagery).press("Space");
  await divider.waitFor({ state: "hidden" });
  assert.equal(await corner.isEnabled(), false);
  assert.equal(await corner.isChecked(), false);
});

test("the aerial cutaway tapers to the origin and preserves surrounding geometry", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext();
  await intercept(context, server);
  const page = await context.newPage();
  const html = await readFile(path.join(root, first, "index.html"), "utf8");
  const [, modules] = html.match(/(\/modules\/[^/]+)\/js\/survey-playlist\.js/);
  await page.route(server.url + "/window-test", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<title>Scenery window</title><script type="importmap">${JSON.stringify({ imports: { three: modules + "/vendor/three/three.module.js" } })}</script>`,
    }),
  );
  const source = await readFile(
    new URL("../../public_html/scenery/foreground-window.js", import.meta.url),
  );
  await page.route(server.url + "/foreground-window.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: source,
    }),
  );
  await page.goto(server.url + "/window-test");
  const result = await page.evaluate(async (modulesBase) => {
    const THREE = await import(modulesBase + "/vendor/three/three.module.js");
    const { horizonBasis } = await import(modulesBase + "/js/scene-horizon.js");
    const { createForegroundWindow } = await import("/foreground-window.js");
    const renderer = new THREE.WebGLRenderer();
    renderer.setSize(400, 500);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const scene = new THREE.Scene();
    const plane = new THREE.PlaneGeometry(10, 10);
    const addPlane = (depth, color) => {
      const mesh = new THREE.Mesh(
        plane,
        new THREE.MeshBasicMaterial({ color }),
      );
      mesh.position.z = -depth;
      scene.add(mesh);
      return mesh;
    };
    const walls = [
      addPlane(12, 0xffffff),
      addPlane(23, 0xff0000),
      addPlane(31.25, 0xff00ff),
      addPlane(40, 0xff6600),
      addPlane(47, 0xff00ff),
    ];
    for (const wall of walls.slice(2)) wall.scale.setScalar(0.02);
    const street = addPlane(51, 0x00ff00);
    const distantWall = addPlane(54, 0x0000ff);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    const rectangle = (minX, minY, maxX, maxY) => [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
    ];
    const groundGeometry = new THREE.PlaneGeometry(10, 4)
      .rotateX(-Math.PI / 2)
      .translate(0, -1.4, -12);
    const slab = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffcc00, side: THREE.DoubleSide }),
    );
    scene.add(slab);
    slab.position.set(0, 2, -12);
    slab.visible = false;
    const foreground = createForegroundWindow({
      basis: horizonBasis(null),
      footprints: [
        [rectangle(-1.1, 11, 1.1, 13), rectangle(0.35, 11.3, 0.65, 12.7)],
        [rectangle(-1.1, 22, 1.1, 24), rectangle(0.35, 22.3, 0.65, 23.7)],
        [rectangle(-1.1, 28, 1.1, 30)],
        [rectangle(-1.1, 39, 1.1, 41)],
        [rectangle(-1.1, 46, 1.1, 48)],
        [rectangle(-1.1, 53, 1.1, 55)],
      ],
      groundHeightAt: (east) => (east > 0.63 && east < 0.92 ? null : -1.4),
      groundGeometry,
    });
    foreground.apply(scene);
    scene.add(foreground.floor);
    const gl = renderer.getContext();
    const read = (x, y, width = 1, height = 1) => {
      const rgba = new Uint8Array(width * height * 4);
      gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      return rgba;
    };
    const pixel = (x, y) => [...read(x, y).slice(0, 3)];
    const render = (depth, inset = 8, activeCamera = camera, origin) => {
      activeCamera.updateMatrixWorld();
      const focus = depth
        ? (origin ??
          activeCamera
            .getWorldDirection(new THREE.Vector3())
            .multiplyScalar(depth)
            .add(activeCamera.position))
        : null;
      foreground.update(size, activeCamera, focus, inset, 14, 1);
      renderer.render(scene, activeCamera);
    };
    render(0);
    const disabled = pixel(200, 250);
    render(50);
    const enabled = {
      centre: pixel(200, 250),
      insideSide: pixel(12, 250),
      frame: pixel(8, 250),
      outsideSide: pixel(6, 250),
      insideTop: pixel(200, 353),
      outsideTop: pixel(200, 365),
      roundedCorner: pixel(9, 356),
      courtyard: pixel(298, 250),
      wallBase: pixel(200, 165),
      unsurveyedGround: pixel(355, 250),
    };
    render(50, size.x * 0.1);
    const desktop = { inside: pixel(44, 250), outside: pixel(35, 250) };
    render(0);
    const restored = pixel(200, 250);

    for (const wall of walls) wall.visible = false;
    const nearOrigin = walls.at(-1);
    nearOrigin.visible = true;
    nearOrigin.scale.setScalar(1);
    render(50);
    const taperedSide = pixel(250, 250);
    const taperedCentre = pixel(200, 250);
    render(50, 8, camera, new THREE.Vector3(-0.3, 0, -50));
    const pannedOrigin = pixel(140, 250);
    const pannedCentre = pixel(200, 250);
    nearOrigin.visible = false;
    street.position.z = -18;
    street.rotation.x = -Math.PI / 3;
    render(0);
    const clearStreet = read(0, 0, 400, 500);
    render(32);
    const cutawayStreet = read(0, 0, 400, 500);
    const streetUnchanged = clearStreet.every(
      (value, i) => value === cutawayStreet[i],
    );

    street.visible = false;
    // This wall is across the street, just four metres past the origin.
    render(50);
    const distantBuilding = pixel(200, 250);
    const perspective = new THREE.PerspectiveCamera(50, 0.8, 0.1, 100);
    nearOrigin.visible = true;
    render(50, 8, perspective);
    const perspectiveCentre = pixel(200, 250);
    nearOrigin.visible = false;
    distantWall.visible = false;
    slab.visible = true;
    camera.position.set(0, 5, -8);
    camera.lookAt(slab.position);
    render(0);
    const originalFloor = pixel(200, 250);
    render(32);
    const interiorFloor = pixel(200, 250);
    slab.rotation.x = Math.PI / 6;
    render(32);
    const ramp = pixel(200, 250);
    slab.rotation.x = 0;
    camera.position.set(0, 0, -8);
    camera.lookAt(slab.position);
    render(0);
    const originalCeiling = pixel(200, 250);
    render(32);
    const clippedCeiling = pixel(200, 250);
    slab.visible = false;
    foreground.floor.visible = true;
    camera.position.set(0, 4, -2);
    camera.lookAt(0, -1.4, -12);
    render(32);
    const backing = pixel(200, 250);
    foreground.floor.visible = false;
    render(32);
    const voidPixel = pixel(200, 250);
    foreground.dispose();
    groundGeometry.dispose();
    return {
      disabled,
      enabled,
      desktop,
      restored,
      taperedSide,
      taperedCentre,
      pannedOrigin,
      pannedCentre,
      streetUnchanged,
      distantBuilding,
      perspectiveCentre,
      originalFloor,
      interiorFloor,
      ramp,
      originalCeiling,
      clippedCeiling,
      backing,
      voidPixel,
    };
  }, modules);
  assert.deepEqual(result.disabled, [255, 255, 255]);
  for (const key of ["centre", "insideSide", "insideTop"])
    assert.deepEqual(result.enabled[key], [0, 255, 0]);
  for (const key of [
    "outsideSide",
    "outsideTop",
    "roundedCorner",
    "courtyard",
    "wallBase",
    "unsurveyedGround",
  ])
    assert.deepEqual(result.enabled[key], result.disabled);
  assert.notDeepEqual(result.enabled.frame, result.disabled);
  assert.notDeepEqual(result.enabled.frame, result.enabled.centre);
  assert.deepEqual(result.desktop.inside, result.enabled.centre);
  assert.deepEqual(result.desktop.outside, result.disabled);
  assert.deepEqual(result.restored, result.disabled);
  assert.deepEqual(result.taperedSide, [255, 0, 255]);
  assert.deepEqual(result.taperedCentre, [0, 255, 0]);
  assert.deepEqual(result.pannedOrigin, result.taperedCentre);
  assert.deepEqual(result.pannedCentre, result.taperedSide);
  assert.equal(result.streetUnchanged, true);
  assert.deepEqual(result.distantBuilding, [0, 0, 255]);
  assert.deepEqual(result.perspectiveCentre, result.distantBuilding);
  assert.deepEqual(result.originalFloor, [255, 204, 0]);
  assert.deepEqual(result.interiorFloor, result.originalFloor);
  assert.deepEqual(result.ramp, result.originalFloor);
  assert.deepEqual(result.originalCeiling, result.originalFloor);
  assert.deepEqual(result.clippedCeiling, [0, 0, 0]);
  assert.deepEqual(result.backing, [28, 43, 50]);
  assert.deepEqual(result.voidPixel, [0, 0, 0]);
});

test("phone controls and attribution stay in place when Vehicle chase pauses", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
  });
  const tiles = await mockTiles();
  const trace = await intercept(context, server, (route, url) => {
    if (url.pathname.endsWith("root.json"))
      return route.fulfill({ json: tiles.root });
    if (url.pathname.endsWith("site.json"))
      return route.fulfill({ json: tiles.site });
    return route.fulfill({ body: tiles.glb, contentType: "model/gltf-binary" });
  });
  const page = await context.newPage();
  consoleError(page);
  await openScene(page, server.url + first);
  await pauseViewer(page);
  const openingCamera = await copyCameraView(page);
  await page.locator(imagery).press("Space");
  await page
    .getByRole("button", { name: "Enable Google 3D imagery" })
    .press("Enter");
  await waitStatus(page, /imagery is visible/);
  assert.equal(
    await page.getByRole("switch", { name: "Sensor axes" }).count(),
    0,
  );
  assert.doesNotMatch(
    await page.locator("#scene-timeline-key").textContent(),
    /Max speed/,
  );

  const measure = () =>
    page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect().toJSON();
      return {
        research: box(".sv-preview"),
        layers: box("details.sv-lens__layers summary"),
        fly: box("#scene-fly"),
        camera: box("#scene-scenery-camera"),
        switches: box(".scene-stage__switches"),
        transport: box(".scene-transport"),
        play: box("#scene-play"),
        chevron: box("[data-lens-collapse]"),
        clock: box("#scene-clock"),
        timeline: box("#scene-timeline"),
        panel: box("[data-lens-panel]"),
        rate: box("#scene-rate"),
        summary: box("#lens-summary"),
        recording: box("[data-lens-recording]"),
        backArrow: box(".sv-crumb a span"),
        share: box("[data-share]"),
        pipeline: box("[data-scene-generator]"),
        creditBand: box(".scene-stage__credit-band"),
        credits: box("#scene-scenery-credits"),
        compass: box("#scene-compass"),
        frame: box(".scene-stage"),
      };
    });
  const verticalCentre = (box) => (box.top + box.bottom) / 2;
  const collapse = page.locator("[data-lens-collapse]");
  const layers = page.locator("details.sv-lens__layers summary");
  assert.match(await layers.textContent(), /Layers\s*$/);
  const fly = page.getByRole("switch", { name: "Fly", exact: true });
  const radius = (button) =>
    button.evaluate((element) => getComputedStyle(element).borderRadius);
  assert.equal(await radius(layers), await radius(fly));
  assert.equal(
    await fly.evaluate(
      (button) => getComputedStyle(button, "::before").content,
    ),
    "none",
  );
  assert.match(
    await page
      .getByRole("button", { name: "Share", exact: true })
      .textContent(),
    /^Share ↗$/,
  );

  const miniChart = page.locator(".sv-lens__chart-narrow svg:visible");
  for (const label of ["P50", "P85", "P98"])
    assert.ok(await miniChart.getByText(label, { exact: true }).isVisible());
  assert.ok(await miniChart.getByText(/^LIMIT: \d+$/).isVisible());
  assert.equal(
    await miniChart.getByText("P98", { exact: true }).getAttribute("fill"),
    "#F97316",
  );
  assert.ok(
    await page
      .locator('.sv-finding__text [data-speed-tone="high"]:visible')
      .isVisible(),
  );
  const above30 = page.locator(".sv-lens__stats .sv-lens__over:visible");
  assert.equal(await above30.locator("dt").textContent(), "> 30 mph");
  assert.equal(
    await above30.evaluate((node) => getComputedStyle(node).color),
    "rgb(239, 68, 68)",
  );
  assert.equal(
    await page.locator(".sv-lens__eyebrow:visible").textContent(),
    "Median · P50",
  );
  const medianPoint = page.locator(".sv-lens__big:visible [data-speed-tone]");
  assert.equal(await medianPoint.textContent(), "18.9");
  assert.equal(
    await medianPoint.evaluate((node) => getComputedStyle(node).color),
    "rgb(245, 158, 11)",
  );
  for (const role of ["over", "p85", "p98"]) {
    const stat = page.locator(`.sv-lens__stats .sv-lens__${role}:visible`);
    assert.ok(
      await stat.evaluate(
        (node) =>
          getComputedStyle(node.querySelector("dt")).color ===
          getComputedStyle(node.querySelector("dd")).color,
      ),
    );
  }
  assert.deepEqual(
    await page
      .locator(".sv-keynums__cell--max:visible")
      .evaluate((node) => [
        node.dataset.speedTone,
        getComputedStyle(node.querySelector("dd")).color,
      ]),
    ["high", "rgb(239, 68, 68)"],
  );
  assert.equal(
    await page
      .locator('#scene-scenery-camera option[value="chase"]')
      .textContent(),
    "Chase",
  );
  assert.doesNotMatch(
    await miniChart.getAttribute("aria-label"),
    /vehicle tracks/,
  );
  const wideChart = page.locator(".sv-lens__chart-wide svg").last();
  const cutoff = wideChart.getByText("20", { exact: true });
  assert.equal(await cutoff.getAttribute("font-weight"), "700");
  assert.match(await cutoff.getAttribute("fill"), /^var\(--site-text,/);
  assert.equal(await miniChart.getByText("20", { exact: true }).count(), 0);
  assert.equal(await wideChart.getByText(/^\d+%$/).count(), 0);
  assert.doesNotMatch(
    await page
      .locator("[data-family=speed] .sv-card__head:visible")
      .textContent(),
    /% exceeded/,
  );

  const rate = page.getByRole("combobox", { name: "Playback speed" });
  assert.ok(await rate.isVisible());
  assert.deepEqual(await rate.locator("option").allTextContents(), [
    "1×",
    "2×",
    "4×",
    "8×",
    "16×",
  ]);
  await rate.selectOption("2");
  assert.equal(await rate.inputValue(), "2");
  await rate.selectOption("8");
  const timelineCanvas = page.locator("#scene-timeline");
  await timelineCanvas.press("Home");
  assert.deepEqual(
    await timelineCanvas.evaluate((canvas) => [
      ...canvas.getContext("2d").getImageData(0, 2, 1, 1).data,
    ]),
    [255, 255, 255, 255],
  );
  assert.equal(
    await timelineCanvas.evaluate(
      (canvas) => getComputedStyle(canvas).backgroundColor,
    ),
    "rgba(0, 0, 0, 0)",
  );
  for (const button of [page.locator("#scene-play"), collapse]) {
    assert.equal((await button.textContent()).trim(), "");
    assert.equal(
      await button.evaluate((node) => getComputedStyle(node).borderRadius),
      "50%",
    );
  }

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const expanded = await measure();
    assert.equal(
      await page
        .locator("#lens-summary")
        .evaluate((node) => getComputedStyle(node).borderBottomWidth),
      "1px",
    );
    assert.ok(expanded.summary.height > 0);
    const mphUnit = await page
      .locator(".sv-lens__big:visible .sv-lens__unit")
      .boundingBox();
    const chart = await miniChart.boundingBox();
    assert.ok(mphUnit && chart && mphUnit.x + mphUnit.width <= chart.x);
    const lead = await page.locator(".sv-lens__lead:visible").boundingBox();
    const chartSection = page.locator(".sv-lens__chart:visible");
    const chartBounds = await chartSection.boundingBox();
    assert.ok(lead && chartBounds);
    assert.ok(Math.abs(lead.width - chartBounds.width) < 1);
    assert.ok(
      Math.abs(
        lead.x +
          lead.width -
          (expanded.summary.left + expanded.summary.right) / 2,
      ) < 1,
    );
    assert.equal(
      await chartSection.evaluate(
        (node) => getComputedStyle(node).borderInlineStartWidth,
      ),
      "1px",
    );
    for (const key of ["research", "pipeline", "credits", "compass"])
      assert.ok(expanded[key].bottom <= expanded.panel.top);
    await collapse.press("Enter");
    const layout = await measure();
    assert.equal(layout.summary.height, 0);
    for (const key of ["play", "clock", "timeline", "rate", "chevron"]) {
      assert.deepEqual(
        layout[key],
        expanded[key],
        `${key} stays fixed at ${width}px`,
      );
    }
    assert.equal(layout.play.width, layout.play.height);
    assert.equal(layout.chevron.width, layout.chevron.height);
    assert.ok(layout.clock.right <= layout.timeline.left);
    assert.ok(layout.timeline.left - layout.clock.right <= 6);
    assert.ok(layout.rate.left > layout.timeline.right);
    assert.ok(layout.chevron.left > layout.rate.right);
    assert.ok(layout.chevron.right < layout.frame.right);
    assert.ok(
      Math.abs(
        verticalCentre(layout.recording) - verticalCentre(layout.share),
      ) < 2,
    );
    assert.ok(layout.recording.right <= layout.share.left);
    assert.ok(layout.backArrow.width > 0);
    assert.ok(layout.layers.top >= layout.share.bottom);
    assert.ok(
      layout.layers.right < layout.fly.left &&
        layout.fly.right < layout.camera.left,
    );
    for (const control of [layout.fly, layout.camera]) {
      assert.ok(
        Math.abs(verticalCentre(control) - verticalCentre(layout.layers)) < 2,
      );
      assert.ok(control.height > 0 && control.right < layout.frame.right);
    }
    assert.ok(
      layout.switches.height > 0 && layout.switches.top >= layout.camera.bottom,
    );
    assert.ok(layout.switches.right <= layout.frame.right);
    for (const item of [layout.research, layout.pipeline]) {
      assert.ok(item.height > 0 && layout.credits.bottom <= item.top);
    }
    const labelGap = layout.research.left - layout.pipeline.right;
    assert.equal(labelGap, 4);
    assert.equal(layout.credits.left, layout.pipeline.left);
    assert.ok(Math.abs(layout.credits.right - layout.research.right) < 1);
    assert.equal(layout.credits.width, layout.creditBand.width);
    const wrapped = await page
      .locator("[data-scenery-credits]")
      .evaluate((node) => {
        const original = node.textContent;
        node.textContent =
          "Mock Aerial Survey; Mock Coastal Observations; Mock Building Data; Mock Geographic Institute";
        const lines = document.createRange();
        lines.selectNodeContents(node);
        const layout = {
          lines: lines.getClientRects().length,
          credits: node.parentElement.getBoundingClientRect().toJSON(),
          notes: document
            .querySelector(".scene-stage__notes")
            .getBoundingClientRect()
            .toJSON(),
          panel: document
            .querySelector("[data-lens-panel]")
            .getBoundingClientRect()
            .toJSON(),
        };
        node.textContent = original;
        return layout;
      });
    assert.ok(wrapped.lines >= 2);
    assert.equal(wrapped.credits.width, layout.credits.width);
    assert.equal(wrapped.credits.bottom, layout.credits.bottom);
    assert.ok(wrapped.credits.top < layout.credits.top);
    assert.equal(wrapped.notes.bottom, layout.creditBand.bottom);
    assert.deepEqual(wrapped.panel, layout.panel);
    assert.equal(
      layout.panel.top -
        Math.max(layout.research.bottom, layout.pipeline.bottom),
      labelGap,
    );
    assert.ok(
      Math.abs(
        verticalCentre(layout.pipeline) - verticalCentre(layout.research),
      ) < 2,
    );
    assert.ok(
      layout.credits.height > 0 && layout.credits.bottom <= layout.panel.top,
    );
    assert.ok(layout.compass.left > layout.credits.right);
    assert.ok(layout.compass.right >= layout.frame.right - 16);
    assert.ok(layout.compass.bottom <= layout.panel.top);
    assert.ok(layout.compass.bottom >= layout.panel.top - 14);
    assert.ok(layout.panel.bottom >= layout.frame.bottom - 16);
    const sceneryInset = await page
      .locator("#scene-canvas")
      .evaluate((canvas) =>
        Number.parseFloat(
          getComputedStyle(canvas).getPropertyValue("--lens-cutaway-inset"),
        ),
      );
    assert.equal(layout.panel.left - layout.frame.left, sceneryInset);
    assert.equal(layout.frame.right - layout.panel.right, sceneryInset);
    assert.ok(layout.panel.height <= layout.transport.height + 16);
    assert.ok(
      Math.abs(verticalCentre(layout.timeline) - verticalCentre(layout.panel)) <
        2,
    );
    await collapse.press("Enter");
  }
  await collapse.press("Enter");
  await page.locator("details.sv-lens__layers summary").press("Enter");

  const research = page.locator(".sv-preview summary");
  await research.press("Enter");
  const note = await page.locator(".sv-preview p").boundingBox();
  assert.ok(note && note.x >= 0 && note.x + note.width <= 320);
  await research.press("Enter");

  const compass = page.locator("#scene-compass");
  await compass.scrollIntoViewIfNeeded();
  assert.ok(
    await compass.evaluate((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return button.contains(
        document.elementFromPoint(x + width / 2, y + height / 2),
      );
    }),
  );

  const camera = page.getByRole("combobox", { name: "Camera", exact: true });
  const play = page.locator("#scene-play");
  const timeline = page.locator("#scene-timeline");
  const notice = page.locator("#scene-chase-limit");
  const startNearEnd = async () => {
    await timeline.press("End");
    await timeline.press("ArrowLeft");
    const end = Number(await timeline.getAttribute("aria-valuemax"));
    assert.equal(Number(await timeline.getAttribute("aria-valuenow")), end - 1);
    await play.press("Enter");
  };

  await camera.selectOption("street");
  await camera.selectOption("aerial");
  const returnedCamera = await copyCameraView(page);
  assert.equal(returnedCamera.zoom, openingCamera.zoom);
  assert.equal(returnedCamera.polar_deg, openingCamera.polar_deg);

  await camera.selectOption("chase");
  await startNearEnd();
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector("#scene-timeline").getAttribute("aria-valuenow"),
      ) < 8,
    undefined,
    { polling: 100 },
  );
  assert.equal(await play.getAttribute("aria-label"), "Pause");
  assert.equal(await notice.isVisible(), false);
  await play.press("Enter");
  await startNearEnd();
  await notice.waitFor({ state: "visible" });
  assert.match(await notice.textContent(), /two playthroughs/);
  assert.equal(await play.getAttribute("aria-label"), "Play");
  assert.equal(
    await timeline.getAttribute("aria-valuenow"),
    await timeline.getAttribute("aria-valuemax"),
  );
  await play.press("Enter");
  assert.equal(await notice.isVisible(), false);
  assert.equal(await play.getAttribute("aria-label"), "Pause");
  assert.equal(
    trace.requests.filter((url) => url.pathname.endsWith("/root.json")).length,
    1,
  );
});

test("Marina track review uses mph and trail colours and filters playback by track type", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
  });
  await intercept(context, server);
  const track = (id, c, spd) => ({ id, c, spd, x: 6.16, y: 14.08, z: 0 });
  const frames = [12, 0, 2, 7, 12, 25, 35, 45, 8, 6].map((mph, i) => ({
    t: i === 9 ? 5_000_000 : i * 200_000,
    tr: [
      {
        ...track("car-a", "car", mph / MPS_TO_MPH),
        x: 12,
        l: 5,
        w: 2.2,
        h: 1.6,
        support: i === 8 ? "coasted" : "observed",
      },
      track("bike-a", "motorcyclist", 2),
      track("walker-a", "pedestrian", 0.3),
    ],
  }));
  await context.route("**/assets/part-000/header.json", async (route) => {
    const header = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...header,
        duration_sec: frames.at(-1).t / 1e6,
        frame_count: frames.length,
      },
    });
  });
  await context.route("**/assets/part-000/index.json", (route) =>
    route.fulfill({
      json: {
        chunks: [{ c: 0, n: frames.length, t0: 0, t1: frames.at(-1).t }],
      },
    }),
  );
  await context.route("**/assets/part-000/timeline.json", async (route) => {
    const summary = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...summary,
        replay_vehicle_peaks_mps: { "car-a": 45 / MPS_TO_MPH },
      },
    });
  });
  await context.route(
    "**/assets/part-000/frames/chunk_0000.ndjson.gz",
    (route) =>
      route.fulfill({
        body: frames.map((frame) => JSON.stringify(frame)).join("\n"),
      }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  consoleError(page);
  await page.goto(server.url + "/surveys/marina-broderick/", {
    waitUntil: "domcontentloaded",
  });
  await page.setViewportSize({ width: 850, height: 900 });
  await page
    .getByRole("button", { name: "Full screen", exact: true })
    .press("Enter");
  const mode = page.getByRole("combobox", { name: "Review panel" });
  await mode.selectOption("tracks");
  const car = page.locator('[data-stop-candidate="car-a"]');
  const filter = page.getByText("Types", { exact: true });
  const sort = page.getByRole("combobox", { name: "Track list order" });
  assert.equal(await sort.isVisible(), false);
  await filter.press("Enter");
  await sort.selectOption("minimum");
  await sort.press("Escape");
  await car.waitFor({ state: "visible" });
  await pauseViewer(page);
  await page.locator("#scene-timeline").press("Home");
  const chart = page.getByRole("img", {
    name: "Selected track speed over time",
  });
  const checkSpeedGrid = async (upper) => {
    const ticks = Array.from({ length: upper / 5 + 1 }, (_, i) =>
      String(i * 5),
    );
    assert.equal(await chart.locator(".stop-grid").count(), ticks.length);
    assert.deepEqual(
      await chart.locator(".stop-speed-tick").allTextContents(),
      ticks,
    );
  };
  const walker = page.locator('[data-stop-candidate="walker-a"]');
  await walker.press("Enter");
  assert.equal(await walker.getAttribute("aria-pressed"), "true");
  await checkSpeedGrid(20);
  const carSpeed = page.locator(
    ".scene-label[data-track-id='car-a']:not(.scene-label--speed-event)",
  );
  await carSpeed.waitFor({ state: "attached" });
  assert.equal(await carSpeed.isVisible(), false);
  assert.equal(await carSpeed.textContent(), "12.00 mph");
  assert.equal(await carSpeed.getAttribute("data-speed-tone"), "human");
  const roof = await carSpeed.evaluate((label) =>
    label.getBoundingClientRect().toJSON(),
  );
  const boxX = roof.x + roof.width / 2;
  const boxY = roof.y + roof.height + 3;
  await page.mouse.move(boxX, boxY);
  await page.getByRole("heading", { name: "Car speed", exact: true }).waitFor();
  assert.equal(await walker.getAttribute("aria-pressed"), "true");
  await page.waitForFunction(() => {
    const hovered = document.querySelector(
      ".scene-label[data-track-id='car-a']:not(.scene-label--speed-event)",
    );
    const pinned = document.querySelector(
      ".scene-label[data-track-id='walker-a']:not(.scene-label--speed-event)",
    );
    return (
      hovered?.style.visibility === "visible" &&
      Number(hovered.style.opacity) >= 0.95 &&
      Number(pinned?.style.opacity) >= 0.95
    );
  });
  assert.equal(
    await page.locator("#scene-timeline").getAttribute("aria-valuenow"),
    "0",
  );
  await page.locator("[data-stop-filter] summary").hover();
  await page
    .getByRole("heading", { name: "Pedestrian speed", exact: true })
    .waitFor();
  await page.mouse.click(boxX, boxY);
  assert.equal(await car.getAttribute("aria-pressed"), "true");
  assert.equal(
    await page.locator("#scene-timeline").getAttribute("aria-valuenow"),
    "0",
  );
  const marks = page.locator('[data-track-speed-milestones="car-a"]');
  const [checkmarkFilter, warningFilter] = await marks.evaluate((mark) => [
    getComputedStyle(mark, "::before").filter,
    getComputedStyle(mark, "::after").filter,
  ]);
  assert.match(warningFilter, /drop-shadow\(rgb\(255, 255, 255\)/);
  assert.equal(checkmarkFilter, warningFilter);
  const seekTrack = async (seconds) => {
    const point = await homeTimelinePoint(chart, seconds);
    await chart.dispatchEvent("pointerdown", {
      clientX: point.x,
      clientY: point.y,
      buttons: 1,
    });
  };
  const expectMarks = (
    nearZeroActive,
    speedActive,
    minimumNearZeroScale = 1.01,
  ) =>
    page.waitForFunction(
      ([nearZeroActive, speedActive, minimumNearZeroScale]) => {
        const marks = document.querySelector(
          '[data-track-speed-milestones="car-a"]',
        );
        if (!marks || marks.hidden) return false;
        const nearZeroScale = parseFloat(
          getComputedStyle(marks, "::before").scale,
        );
        const speedScale = parseFloat(getComputedStyle(marks, "::after").scale);
        const nearZeroPulses = nearZeroScale > minimumNearZeroScale;
        const speedPulses = speedScale > 1.01;
        return (
          marks.dataset.nearZeroMark === "✅" &&
          marks.dataset.speedMark === "⚠️" &&
          nearZeroPulses === nearZeroActive &&
          speedPulses === speedActive
        );
      },
      [nearZeroActive, speedActive, minimumNearZeroScale],
    );
  await expectMarks(false, false);
  await seekTrack(0.3);
  await expectMarks(true, false);
  assert.equal(await carSpeed.getAttribute("data-speed-tone"), "yield");
  await seekTrack(1.3);
  await expectMarks(true, false, 1.4);
  await page.waitForFunction(
    () =>
      document.querySelector(".scene-label[data-track-id='car-a']")?.dataset
        .speedTone === "high",
  );
  await seekTrack(1.55);
  await expectMarks(true, true);
  assert.equal(await carSpeed.getAttribute("data-speed-tone"), "extreme");
  assert.equal(await carSpeed.textContent(), "45.00 mph");
  const anchors = await marks.evaluate((element) => {
    const outline = element.parentElement.querySelector(
      ".scene-review-outline path",
    );
    const points = [
      ...outline.getAttribute("d").matchAll(/(-?[\d.]+),(-?[\d.]+)/g),
    ];
    const style = getComputedStyle(element);
    const left = parseFloat(style.left);
    const top = parseFloat(style.top);
    const width = parseFloat(style.width);
    const rightOffset = parseFloat(
      style.getPropertyValue("--right-roof-offset"),
    );
    const distanceToVertex = (x, y) =>
      Math.min(
        ...points.map(([, vx, vy]) =>
          Math.hypot(Number(vx) - x, Number(vy) - y),
        ),
      );
    return {
      left: distanceToVertex(left, top),
      right: distanceToVertex(left + width, top + rightOffset),
      pointerEvents: style.pointerEvents,
      scale:
        parseFloat(style.fontSize) /
        parseFloat(getComputedStyle(document.documentElement).fontSize),
      warningStroke: getComputedStyle(element, "::after").filter,
      nearZero: getComputedStyle(element, "::before").content,
      warning: getComputedStyle(element, "::after").content,
    };
  });
  for (const edge of ["left", "right"])
    assert.ok(Math.abs(anchors[edge]) < 0.1, `${edge}: ${anchors[edge]}`);
  assert.equal(anchors.pointerEvents, "none");
  assert.ok(Math.abs(anchors.scale - 0.85) < 0.01);
  assert.match(anchors.warningStroke, /drop-shadow\(rgb\(255, 255, 255\)/);
  assert.equal(anchors.nearZero, '"✅"');
  assert.equal(anchors.warning, '"⚠️"');
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectMarks(false, false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expectMarks(true, true);
  await seekTrack(0.1);
  await expectMarks(false, false);
  await page.locator("#scene-timeline").press("Home");
  const viewport = page.locator("#scene-canvas");
  const viewBounds = await viewport.boundingBox();
  const panX = viewBounds.x + viewBounds.width / 2;
  const panY = viewBounds.y + viewBounds.height / 2;
  await page.mouse.move(panX, panY);
  await page.keyboard.down("Shift");
  await page.mouse.down();
  await page.mouse.move(panX + 24, panY + 8);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  assert.equal(
    await viewport.evaluate((canvas) => canvas === document.activeElement),
    true,
  );
  const timeline = page.locator("#scene-timeline");
  const time = async () => Number(await timeline.getAttribute("aria-valuenow"));
  await page.keyboard.press("ArrowRight");
  assert.equal(await time(), 2);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await time(), 0);
  assert.equal(await car.getAttribute("aria-pressed"), "true");
  await page.getByLabel("Playback speed").selectOption("1");
  await viewport.press("Space");
  const transport = page.locator("#scene-play");
  assert.equal(await transport.getAttribute("aria-label"), "Pause");
  await viewport.press("Space");
  assert.equal(await transport.getAttribute("aria-label"), "Play");
  await mode.selectOption("tracks");
  await car.press("Enter");
  const camera = page.getByRole("combobox", { name: "Camera", exact: true });
  await camera.selectOption("chase");
  const selectedCarInCentre = () => {
    const label = document.querySelector(
      ".scene-label[data-track-id='car-a']:not(.scene-label--speed-event)",
    );
    if (!label || label.style.visibility === "hidden") return false;
    const canvas = document.querySelector("#scene-canvas");
    return (
      Math.abs(Number.parseFloat(label.style.left) - canvas.clientWidth / 2) <
      20
    );
  };
  await page.waitForFunction(selectedCarInCentre);
  await page.getByRole("heading", { name: "Following Car car-a" }).waitFor();
  const loopTrack = page.getByRole("button", { name: "Loop", exact: true });
  await loopTrack.press("Enter");
  await page.waitForFunction(selectedCarInCentre);
  await loopTrack.press("Enter");
  await camera.selectOption("aerial");
  await mode.selectOption("tracks");
  assert.match(await car.innerText(), /^car-a Car\s+0$/);
  await mode.selectOption("trace");
  await page.evaluate(() => document.exitFullscreen());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-survey-review-view="desktop"]').waitFor();
  await checkSpeedGrid(50);
  assert.ok(await chart.getByText("mph", { exact: true }).isVisible());
  const panel = page.getByRole("region", { name: "Tracks", exact: true });
  assert.equal(
    await panel
      .getByRole("img", { name: "Selected track speed over time" })
      .count(),
    1,
  );
  const legend = page.locator("#scene-timeline-key");
  assert.ok(await legend.locator('[data-speed-tone="human"]').isVisible());
  assert.ok(
    await page
      .getByRole("slider", { name: /Track counts by speed/ })
      .isVisible(),
  );
  assert.equal(
    await panel.evaluate((el) =>
      Boolean(
        el.closest(".sv-lens__timeline")?.querySelector("#scene-timeline"),
      ),
    ),
    true,
  );
  const survey = page.locator("[data-lens-recording] .sv-recchip");
  const share = page.locator("[data-share]");
  const layers = page.locator("details.sv-lens__layers summary");
  const fly = page.getByRole("switch", { name: "Fly", exact: true });
  const checkLayout = async () => {
    const [plot, list, key] = await Promise.all([
      panel.locator(".stop-review__plot").boundingBox(),
      panel.locator(".stop-review__list").boundingBox(),
      legend.boundingBox(),
    ]);
    assert.equal(list, null);
    assert.ok(plot.x + plot.width <= key.x);
    const viewportWidth = page.viewportSize().width;
    if (viewportWidth >= 1024) {
      const left = await panel.locator(".stop-review__trace").boundingBox();
      const right = key;
      const transport = page.locator(".scene-transport");
      assert.ok(right.x - (left.x + left.width) > viewportWidth / 4);
      const overall = await page.locator(".sv-lens__card").boundingBox();
      assert.ok(right.y >= overall.y + overall.height);
      assert.ok(
        Math.abs(right.x + right.width - overall.x - overall.width) < 2,
      );
      assert.ok(right.width < 145);
      const bands = await legend
        .locator("[data-speed-tone]")
        .evaluateAll((spans) =>
          spans.map((span) => span.getBoundingClientRect().toJSON()),
        );
      assert.equal(bands.length, 6);
      assert.ok(
        bands
          .slice(1)
          .every(
            (band, index) =>
              band.top >= bands[index].bottom &&
              Math.abs(band.x - bands[0].x) < 1,
          ),
      );
      assert.ok((await transport.boundingBox()).height < 60);
      assert.ok(
        await transport.evaluate((node) => {
          const y = node.getBoundingClientRect().top - 30;
          const hit = document.elementFromPoint(innerWidth / 2, y);
          return (
            hit?.closest(".scene-stage") && !hit.closest(".sv-lens__timeline")
          );
        }),
      );
    } else {
      assert.ok(Math.abs(plot.y - key.y) < 2);
      const bands = await legend
        .locator("[data-speed-tone]")
        .evaluateAll((spans) =>
          spans.map((span) => span.getBoundingClientRect().toJSON()),
        );
      assert.equal(bands.length, 6);
      assert.ok(
        bands
          .slice(1)
          .every(
            (band, i) =>
              band.top >= bands[i].bottom && Math.abs(band.x - bands[0].x) < 1,
          ),
      );
    }

    const toolbar = panel.locator(".stop-review__toolbar");
    const toolbarLabels = await toolbar
      .locator("summary, [data-stop-loop], [data-stop-play]")
      .allTextContents();
    assert.deepEqual(toolbarLabels, ["Types", "Loop", "Playlist"]);
    const buttons = await toolbar
      .locator(":is(select, summary, button):visible")
      .evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().toJSON()),
      );
    assert.ok(
      buttons
        .slice(1)
        .every(
          (button) =>
            Math.abs(
              button.top + button.bottom - buttons[0].top - buttons[0].bottom,
            ) < 2,
        ),
    );
    const [layersBounds, flyBounds, cameraBounds] = await Promise.all([
      layers.boundingBox(),
      fly.boundingBox(),
      camera.boundingBox(),
    ]);
    assert.ok(layersBounds.x + layersBounds.width <= flyBounds.x);
    assert.ok(flyBounds.x + flyBounds.width <= cameraBounds.x);
    for (const bounds of [flyBounds, cameraBounds]) {
      assert.ok(
        Math.abs(
          bounds.y +
            bounds.height / 2 -
            layersBounds.y -
            layersBounds.height / 2,
        ) < 2,
      );
    }
    assert.ok(layersBounds.width < 100);
    assert.ok(cameraBounds.width < 85);
  };
  await checkLayout();
  assert.equal(await survey.isVisible(), false);
  assert.equal(await share.isVisible(), false);
  const map = page.locator(".sv-flight-map");
  await map.waitFor({ state: "visible" });
  const [mapBounds, layersBounds] = await Promise.all([
    map.boundingBox(),
    layers.boundingBox(),
  ]);
  assert.ok(Math.abs(mapBounds.x - layersBounds.x) < 1);
  assert.ok(mapBounds.y + mapBounds.height <= layersBounds.y);
  assert.equal(
    await page
      .locator("#scene-fly-tip")
      .evaluate((tip) => getComputedStyle(tip).textAlign),
    "left",
  );
  assert.equal(
    await page.locator("[data-survey-repeat] + [data-survey-next]").count(),
    1,
  );
  const gradient = chart.locator("linearGradient");
  assert.equal(await gradient.getAttribute("x1"), "34");
  assert.equal(
    await gradient.getAttribute("y1"),
    await gradient.getAttribute("y2"),
  );
  const stops = await chart
    .locator("linearGradient stop")
    .evaluateAll((nodes) => [
      ...new Set(nodes.map((stop) => stop.getAttribute("stop-color"))),
    ]);
  assert.deepEqual(stops, [
    "#06B6D4",
    "#10B981",
    "#F59E0B",
    "#F97316",
    "#EF4444",
  ]);
  const series = chart.locator(".stop-series");
  for (const path of await series.all()) {
    assert.match(await path.getAttribute("stroke"), /^url\(#stop-speed-scale-/);
  }
  const segments = await series.evaluateAll((paths) =>
    paths.reduce(
      (count, path) => count + path.getAttribute("d").split("L").length - 1,
      0,
    ),
  );
  assert.equal(segments, 7);
  assert.equal(await chart.locator("[data-stop-harm-threshold]").count(), 1);
  assert.equal(await legend.locator("[data-speed-tone]").count(), 6);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-survey-review-view="compact"]').waitFor();
  await chart.waitFor({ state: "visible" });
  await checkSpeedGrid(50);
  await legend.locator('[data-speed-tone="human"]').waitFor();
  await checkLayout();
  assert.ok(await survey.getByText("SURVEY", { exact: true }).isVisible());
  assert.ok(await share.isVisible());
  await filter.click();
  assert.equal(await sort.inputValue(), "minimum");
  const cars = page.getByRole("checkbox", { name: "Cars" });
  const bikes = page.getByRole("checkbox", { name: "Bikes" });
  const other = page.getByRole("checkbox", { name: "Other tracks" });
  assert.ok(
    (await cars.isChecked()) &&
      (await bikes.isChecked()) &&
      (await other.isChecked()),
  );
  const rows = page.locator("[data-stop-candidate]");
  const ids = () =>
    rows.evaluateAll((buttons) =>
      buttons.map((button) => button.dataset.stopCandidate),
    );
  assert.deepEqual(await ids(), ["car-a", "walker-a", "bike-a"]);
  await bikes.uncheck();
  assert.deepEqual(await ids(), ["car-a", "walker-a"]);
  await other.uncheck();
  assert.deepEqual(await ids(), ["car-a"]);
  await filter.press("Escape");
  assert.equal(await cars.isVisible(), false);
  await page.getByLabel("Playback speed").selectOption("1");
  const list = page.getByRole("button", { name: "Playlist", exact: true });
  await list.press("Enter");
  assert.equal(await list.getAttribute("aria-pressed"), "true");
  await filter.press("Enter");
  await cars.uncheck();
  assert.deepEqual(await ids(), []);
  assert.ok(
    await page.getByText("No tracks match the selected types.").isVisible(),
  );
  assert.equal(await list.getAttribute("aria-pressed"), "false");
  assert.equal(await list.isEnabled(), false);
  assert.equal(await chart.isVisible(), false);
  await bikes.check();
  assert.deepEqual(await ids(), ["bike-a"]);
  assert.equal(await rows.first().getAttribute("aria-pressed"), "true");
  assert.equal(await list.isEnabled(), true);
});

test("Marina playback moves linearly and highlights a higher minimum when its car passes", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    reducedMotion: "reduce",
    viewport: { width: 850, height: 900 },
  });
  await intercept(context, server);
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  consoleError(page);
  await page.goto(server.url + "/surveys/marina-broderick/", {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("button", { name: "Full screen", exact: true })
    .press("Enter");
  await page
    .getByRole("combobox", { name: "Review panel" })
    .selectOption("tracks");
  const rows = page.locator("[data-stop-candidate]");
  await rows.first().waitFor({ state: "visible" });
  await pauseViewer(page);
  const timeline = page.locator("#scene-timeline");
  const firstTrack = () => rows.first().getAttribute("data-stop-candidate");
  await timeline.press("Home");
  const early = await firstTrack();
  await timeline.press("End");
  assert.notEqual(await firstTrack(), early);
  await timeline.press("Home");
  assert.equal(await firstTrack(), early);
  const play = page.locator("#scene-play");
  const rate = page.getByLabel("Playback speed");
  const now = async () => Number(await timeline.getAttribute("aria-valuenow"));
  await rate.selectOption("1");
  const duration = Number(await timeline.getAttribute("aria-valuemax"));
  const width = await timeline.evaluate((canvas) => canvas.clientWidth);
  // Seek into the passage and allow any overlapping highlight to finish.
  const seek = 175.5;
  await timeline.click({ position: { x: (width * seek) / duration, y: 16 } });
  const fromTimeline = await now();
  assert.ok(Math.abs(fromTimeline - seek) <= 1);
  await play.press("Enter");
  assert.ok(Math.abs((await now()) - fromTimeline) <= 1);
  const selected = page.locator("[data-stop-candidate][aria-pressed=true]");
  await page
    .locator('[data-stop-candidate="7m"][data-stop-highlight]')
    .waitFor();
  const highlightedAt = await now();
  assert.ok(highlightedAt >= 167 && highlightedAt < 181);
  const list = page.getByRole("button", { name: "Playlist", exact: true });
  assert.equal(await list.getAttribute("aria-pressed"), "false");

  // Explicit selection and chart scrubbing can seek. Playing again stays linear.
  await selected.press("Enter");
  const chart = page.getByRole("img", {
    name: "Selected track speed over time",
  });
  const chartPoint = await chart.evaluate((svg) => {
    const { x, y } = new DOMPoint(
      svg.viewBox.baseVal.width / 2,
      54,
    ).matrixTransform(svg.getScreenCTM());
    return { x, y };
  });
  await page.mouse.click(chartPoint.x, chartPoint.y);
  const fromChart = await now();
  await play.press("Enter");
  assert.equal(await selected.getAttribute("data-stop-candidate"), "7m");
  assert.ok(Math.abs((await now()) - fromChart) <= 1);
  await rate.selectOption("4");
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector("#scene-timeline").getAttribute("aria-valuenow"),
      ) >= 184,
  );
  assert.equal(await play.getAttribute("aria-label"), "Pause");
  assert.ok((await now()) < 195);
});

test("the angle review shares one opted-in imagery session across visible previews", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1280, height: 900 },
  });
  const ids = ["1st-mission", "3rd-folsom"];
  const fixtures = new Map(
    await Promise.all(ids.map(async (id) => [id, await mockTiles(id)])),
  );
  const firstRoot = fixtures.get(ids[0]).root.root;
  const trace = await intercept(context, server, (route, url) => {
    if (url.pathname.endsWith("/root.json")) {
      return route.fulfill({
        json: {
          asset: { version: "1.1" },
          geometricError: 1000,
          root: {
            boundingVolume: {
              sphere: [...firstRoot.boundingVolume.sphere.slice(0, 3), 15000],
            },
            geometricError: 1000,
            refine: "ADD",
            children: ids.map((id) => ({
              ...fixtures.get(id).root.root,
              content: {
                uri: `/v1/3dtiles/datasets/mock/${id}/site.json?session=mock-session`,
              },
            })),
          },
        },
      });
    }
    const [id, file] = url.pathname.split("/").slice(-2);
    const fixture = fixtures.get(id);
    assert.ok(fixture);
    return file === "site.json"
      ? route.fulfill({ json: fixture.site })
      : route.fulfill({ body: fixture.glb, contentType: "model/gltf-binary" });
  });
  // Shared session and credit checks do not need a full-resolution framebuffer
  // or background point clouds in every open preview.
  await context.addInitScript(() => {
    Object.defineProperty(window, "devicePixelRatio", { value: 0.35 });
  });
  await context.route("**/background/background.json.gz", (route) =>
    route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  consoleError(page);
  await page.goto(server.url + "/surveys/camera-angles/", {
    waitUntil: "domcontentloaded",
  });
  const frames = ids.map((id) => page.locator(`[data-angle-site="${id}"]`));
  for (const card of frames)
    await card
      .locator("[data-angle-verified]:enabled")
      .waitFor({ state: "visible" });
  const toggle = page.locator("#angle-google-imagery");
  assert.equal(trace.requests.length, 0);
  await toggle.press("Space");
  await page
    .getByRole("button", { name: "Cancel", exact: true })
    .press("Enter");
  assert.equal(trace.requests.length, 0);
  await toggle.press("Space");
  await page.locator("[data-scenery-allow]").press("Enter");
  for (const card of frames) {
    const credits = card
      .locator("iframe")
      .contentFrame()
      .locator("#scene-scenery-credits");
    await credits.waitFor({ state: "visible" });
    assert.match(await credits.textContent(), /Mock Aerial Survey/);
  }
  assert.equal(
    trace.requests.filter((url) => url.pathname.endsWith("/root.json")).length,
    1,
  );
  const slider = frames[0].getByRole("slider", {
    name: "Orbit elevation for 1st at Mission",
  });
  assert.equal(await slider.getAttribute("max"), "90");
  await slider.press("Home");
  await slider.press("ArrowUp");
  assert.equal(await slider.inputValue(), "5");
  assert.equal(
    await page.getByRole("button", { name: "Download JSON" }).isEnabled(),
    false,
  );
  await toggle.press("Space");
  for (const card of frames)
    await card
      .locator("iframe")
      .contentFrame()
      .locator("#scene-scenery-credits")
      .waitFor({ state: "hidden" });
});

test(
  "mock render timing across the five sites",
  { skip: !process.env.SCENERY_TEST_MEASURE },
  async (t) => {
    const { server, browser } = await testBrowser(t);
    const scenarios = {
      desktop: { viewport: { width: 1280, height: 800 } },
      mobile: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    };
    for (const [name, options] of Object.entries(scenarios)) {
      const context = await browser.newContext({
        ...options,
        serviceWorkers: "block",
      });
      let tiles;
      let bytes;
      const trace = await intercept(context, server, (route, url) => {
        if (url.pathname.endsWith("leaf.glb")) {
          bytes += tiles.glb.length;
          return route.fulfill({
            body: tiles.glb,
            contentType: "model/gltf-binary",
          });
        }
        const body = JSON.stringify(
          url.pathname.endsWith("root.json") ? tiles.root : tiles.site,
        );
        bytes += Buffer.byteLength(body);
        return route.fulfill({ body, contentType: "application/json" });
      });
      const page = await context.newPage();
      await page.addInitScript(() => {
        const loading = document.getElementById("scene-loading");
        if (loading) return;
        document.addEventListener("DOMContentLoaded", () => {
          const node = document.getElementById("scene-loading");
          const observer = new MutationObserver(() => {
            if (node.hidden) {
              performance.mark("independent-render");
              observer.disconnect();
            }
          });
          observer.observe(node, { attributeFilter: ["hidden"] });
        });
      });
      for (const siteId of [
        site,
        "lombard-broderick",
        "ashbury-downey",
        "embarcadero-bryant",
        "bush-powell",
      ]) {
        tiles = await mockTiles(siteId);
        bytes = 0;
        trace.requests.length = 0;
        await openScene(page, `${server.url}/surveys/${siteId}/?dev=true`);
        await pauseViewer(page);
        await page.locator(imagery).press("Space");
        await page
          .getByRole("button", { name: "Enable Google 3D imagery" })
          .press("Enter");
        await waitStatus(page, /imagery is visible/);
        const frame = await page.evaluate(async () => {
          const durations = [];
          let previous = await new Promise(requestAnimationFrame);
          for (let i = 0; i < 45; i++) {
            const now = await new Promise(requestAnimationFrame);
            durations.push(now - previous);
            previous = now;
          }
          durations.sort((a, b) => a - b);
          return {
            independentMs: Math.round(
              performance.getEntriesByName("independent-render")[0].startTime,
            ),
            fps: Math.round(45000 / durations.reduce((sum, dt) => sum + dt, 0)),
            p50: durations[22].toFixed(1),
            p95: durations[42].toFixed(1),
            max: durations.at(-1).toFixed(1),
          };
        });
        t.diagnostic(
          JSON.stringify({
            name,
            siteId,
            ...frame,
            requests: trace.requests.length,
            bytes,
            stats: await page.locator("[data-scenery-stats]").textContent(),
          }),
        );
      }
      await context.close();
    }
  },
);

test("listed surveys keep the recording histogram below the viewer", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  await intercept(context, server);
  const page = await context.newPage();
  consoleError(page);
  await page.goto(server.url + "/surveys/", { waitUntil: "domcontentloaded" });
  assert.equal(await page.locator('a[href*="/soma1/"]').count(), 0);
  for (const site of ["ashbury-downey", "marina-broderick"]) {
    await page.goto(server.url + `/surveys/${site}/`, {
      waitUntil: "domcontentloaded",
    });
    const panel = page.getByRole("region", { name: "Tracks", exact: true });
    assert.equal(
      await panel.getByRole("link", { name: /Speed histogram/ }).count(),
      0,
    );
    const histogram = page
      .locator("[data-family=speed] .sv-chart--histogram")
      .first();
    await histogram.waitFor({ state: "visible" });
  }
});

test("system themes and the responsive replay controls work at phone and desktop widths", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    colorScheme: "dark",
    serviceWorkers: "block",
    viewport: { width: 390, height: 640 },
  });
  const fixture = await mockTiles("marina-broderick");
  const trace = await intercept(context, server, (route, url) => {
    if (url.pathname.endsWith("root.json"))
      return route.fulfill({ json: fixture.root });
    if (url.pathname.endsWith("site.json"))
      return route.fulfill({ json: fixture.site });
    return route.fulfill({
      body: fixture.glb,
      contentType: "model/gltf-binary",
    });
  });
  const page = await context.newPage();
  consoleError(page);
  await page.goto(server.url, { waitUntil: "domcontentloaded" });
  await page.locator("[data-stop-speed-area]").first().waitFor();
  const row = page.getByRole("group", { name: "Replay controls" });
  const timeline = page.getByRole("group", { name: "Track timeline" });
  const assertPhoneFit = async () => {
    const layout = await page.evaluate(() => {
      const rect = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      return {
        controlsTop: rect(".home-track__controls").top,
        stageBottom: rect(".home-survey__stage").bottom,
        chartBottom: rect("[data-home-track-chart] svg").bottom,
        viewportBottom: visualViewport.offsetTop + visualViewport.height,
        scrollY,
      };
    });
    const gap = layout.controlsTop - layout.stageBottom;
    assert.ok(gap >= 8 && gap <= 12, `gap above replay controls: ${gap}px`);
    assert.ok(
      layout.chartBottom <= layout.viewportBottom - 8,
      "the whole chart fits above the browser controls",
    );
    assert.equal(
      layout.scrollY,
      0,
      "the replay stays at the top of the viewport",
    );
  };
  await assertPhoneFit();
  const canvasPalette = () =>
    page
      .locator(".home-survey__stage")
      .evaluate((node) => getComputedStyle(node).colorScheme);
  const palette = () =>
    page.evaluate(() => {
      const style = (selector) =>
        getComputedStyle(document.querySelector(selector));
      return {
        scheme: style("html").colorScheme,
        page: style("body").backgroundColor,
        toolbar: style(".site-header").backgroundColor,
        codeButton: style(".site-header .nav-code").backgroundColor,
        chart: style(".home-survey__tracks").backgroundColor,
        fill: Number(style("[data-stop-speed-area]").fillOpacity),
      };
    });
  const dark = await palette();
  assert.equal(dark.scheme, "dark");
  assert.equal(dark.toolbar, "rgb(16, 61, 50)");
  assert.equal(dark.codeButton, "rgb(0, 0, 0)");
  assert.equal(dark.fill, 0.78);

  // Keep Google traffic mocked and confirm consent using the visible offer.
  await page.locator("[data-home-google-accept]").click();
  const tiles = row.getByRole("button", { name: "Google 3D tiles" });
  await tiles.waitFor();
  await page.locator("[data-home-credits]").waitFor();
  await assertPhoneFit();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    const play = await row.locator("[data-home-play]").boundingBox();
    const loop = await row
      .getByRole("button", { name: "Loop", exact: true })
      .boundingBox();
    const imagery = await tiles.boundingBox();
    const car = await row
      .getByRole("button", { name: "Car", exact: true })
      .boundingBox();
    const grandma = await row
      .getByRole("button", { name: "Grandma", exact: true })
      .boundingBox();
    const plot = await timeline.boundingBox();
    assert.ok(play.x + play.width < loop.x && loop.x + loop.width < imagery.x);
    assert.ok(
      imagery.x + imagery.width < car.x && car.x + car.width < grandma.x,
    );
    assert.equal(play.y, grandma.y);
    assert.equal(play.height, 36);
    assert.equal(grandma.height, 36);
    if (width < 768) {
      assert.ok(Math.abs(imagery.x + imagery.width / 2 - width / 2) < 1);
      assert.equal(play.x, plot.x);
      assert.ok(Math.abs(plot.x + plot.width - grandma.x - grandma.width) < 1);
      assert.ok(plot.y > play.y + play.height);
      assert.ok(plot.width >= width - 48);
    } else {
      assert.ok(grandma.x + grandma.width < plot.x);
      assert.ok(plot.y < play.y && plot.y + plot.height > play.y + play.height);
      await page.waitForFunction(
        () =>
          document.querySelector("[data-home-track-chart] svg")?.viewBox.baseVal
            .height === 96,
      );
      const layout = await timeline.evaluate((node) => {
        const bar = node.closest(".home-survey__tracks");
        const { right, height } = bar.getBoundingClientRect();
        return {
          height,
          innerRight: right - parseFloat(getComputedStyle(bar).paddingRight),
          chartHeight: node.firstElementChild.viewBox.baseVal.height,
          stageHeight: document.querySelector(".home-survey__stage")
            .offsetHeight,
        };
      });
      assert.ok(Math.abs(plot.x + plot.width - layout.innerRight) < 1);
      assert.ok(layout.height >= 100 && layout.height <= 108);
      assert.equal(layout.chartHeight, 96);
      assert.ok(layout.stageHeight >= 630);
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 390, height: 844 });
  const light = await palette();
  assert.equal(light.scheme, "light");
  assert.equal(light.toolbar, dark.toolbar);
  assert.equal(light.codeButton, dark.codeButton);
  assert.notEqual(light.page, dark.page);
  assert.notEqual(light.chart, dark.chart);
  assert.equal(light.fill, 0.5);
  assert.equal(await canvasPalette(), "dark");
  assert.ok(
    trace.requests.every((url) => url.origin === "https://tile.googleapis.com"),
  );
  await page.goto(server.url + "/surveys/", { waitUntil: "domcontentloaded" });
  assert.equal(
    await page
      .locator(".sv-shell")
      .evaluate((node) => getComputedStyle(node).backgroundColor),
    light.page,
  );
  await page.emulateMedia({ colorScheme: "dark" });
  assert.equal(
    await page
      .locator(".sv-shell")
      .evaluate((node) => getComputedStyle(node).backgroundColor),
    dark.page,
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(server.url + "/surveys/ashbury-downey/", {
    waitUntil: "domcontentloaded",
  });
  const speedCard = page.locator('[data-family="speed"]:visible').first();
  const axis = speedCard
    .locator('svg text[fill^="var(--site-text"]:visible')
    .first();
  await axis.waitFor();
  assert.match(
    await axis.evaluate((node) => getComputedStyle(node).fill),
    /^rgb\(/,
  );
  const downloaded = page.waitForEvent("download");
  await speedCard.getByRole("button", { name: /Chart PNG/ }).click();
  const png = await readFile(await (await downloaded).path());
  const rgb = await page.evaluate(async (base64) => {
    const image = await createImageBitmap(
      new Blob([
        Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)),
      ]),
    );
    const context = new OffscreenCanvas(1, 1).getContext("2d");
    context.drawImage(image, 0, 0);
    image.close();
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  }, png.toString("base64"));
  assert.deepEqual(rgb, [245, 248, 246, 255]);
});

test("Marina Debug defaults to recorded stride 1 at 1× and can switch to interpolation", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1040, height: 800 },
  });
  await intercept(context, server);
  const page = await context.newPage();
  consoleError(page);
  await page.goto(
    server.url +
      "/surveys/marina-broderick/?debug=true&replay-time=24.25&replay-paused=1",
    { waitUntil: "domcontentloaded" },
  );
  const source = page.locator("#scene-replay-source");
  await source.waitFor();
  const mode = source.locator("select");
  const rate = page.locator("#scene-rate");
  assert.equal(await mode.inputValue(), "stride-1");
  assert.equal(await rate.inputValue(), "1");
  assert.equal(await source.locator("[data-source-stride]").textContent(), "1");
  assert.equal(
    await source.locator("[data-source-interpolated]").textContent(),
    "0",
  );

  await mode.selectOption("interpolated");
  await page.waitForURL(/replay-source=interpolated/);
  await source.waitFor();
  assert.equal(await mode.inputValue(), "interpolated");
  assert.equal(await rate.inputValue(), "1");
});

test("Marina debug geometry supports dragging, segment JSON and Gerardus draft export", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1280, height: 1000 },
  });
  const trace = await intercept(context, server);
  const page = await context.newPage();
  consoleError(page);
  // The geometry editor is only available on the published recording.
  await page.goto(
    server.url +
      "/surveys/marina-broderick/?debug=true&replay-source=published",
    { waitUntil: "domcontentloaded" },
  );
  const editor = page.locator("#scene-marina-review");
  await editor.locator("summary").click();
  const map = editor.locator("[data-marina-map]");
  const json = editor.getByRole("textbox", { name: /Segment JSON/ });
  const read = async () => JSON.parse(await json.inputValue());
  const before = await read();
  const dragEdge = async (edge, dx, dy) => {
    await map.scrollIntoViewIfNeeded();
    const { x, y } = await map
      .locator(`[data-segment="${edge}"]`)
      .evaluate((node) => {
        const middle = [
          (node.x1.baseVal.value + node.x2.baseVal.value) / 2,
          (node.y1.baseVal.value + node.y2.baseVal.value) / 2,
        ];
        return new DOMPoint(...middle)
          .matrixTransform(node.getScreenCTM())
          .toJSON();
      });
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  await dragEdge(0, 12, 0);
  const moved = await read();
  assert.ok(moved[0].from[0] > before[0].from[0]);
  assert.equal(moved[0].from[1], before[0].from[1]);
  assert.deepEqual(moved.at(-1).to, moved[0].from);
  await editor.getByLabel("Drag tool").selectOption("curve");
  await dragEdge(0, 10, 0);
  const bent = await read();
  assert.equal(bent.length, moved.length + 5);
  assert.deepEqual(bent[0].from, moved[0].from);
  assert.deepEqual(bent[5].to, moved[0].to);

  await editor.locator("[data-marina-feature]").selectOption({
    label: "Broderick approach paint",
  });
  const paint = await read();
  paint[0].width = 0.7;
  await json.fill(JSON.stringify(paint));
  await editor.getByRole("button", { name: "Apply segment JSON" }).click();
  const downloaded = page.waitForEvent("download");
  await editor.getByRole("button", { name: "Download geometry" }).click();
  const download = await downloaded;
  const draft = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(draft.site, "marina-broderick");
  assert.equal(draft.scoring.length, bent.length);
  assert.equal(draft.scoring_source.feature_id, draft.crosswalks[0].id);
  assert.match(draft.crosswalks[0].source_row, /^gms:/);
  assert.equal(draft.crosswalks[0].paint[0][4], 0.7);
  assert.deepEqual(trace.requests, []);
});

test("track metrics and looping are shared across desktop, compact and fullscreen", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 900 },
  });
  await intercept(context, server);
  const page = await context.newPage();
  consoleError(page);
  await page.goto(server.url + "/surveys/marina-broderick/", {
    waitUntil: "domcontentloaded",
  });
  const panel = page.locator("[data-stop-review]");
  const chart = panel.getByRole("img", {
    name: "Selected track speed over time",
  });
  const metric = panel.getByRole("combobox", { name: "Track metric" });
  const histogram = panel.locator("[data-stop-distribution]");
  const trackList = panel.locator(".stop-review__list");
  const distribution = panel.getByRole("button", { name: "Distribution" });
  const loop = panel.getByRole("button", { name: "Loop", exact: true });
  const filter = panel.getByText("Types", { exact: true });
  const sort = panel.getByRole("combobox", { name: "Track list order" });
  await histogram.locator("svg").waitFor({ state: "attached" });
  assert.equal(await panel.getAttribute("data-survey-review-view"), "desktop");
  assert.equal(await trackList.isVisible(), false);
  assert.equal(await histogram.isVisible(), false);
  const overall = page.locator(".sv-lens__card").getByRole("heading", {
    name: "Recorded vehicle peaks",
  });
  assert.ok(await overall.isVisible());
  assert.deepEqual(
    await page.locator(".sv-lens__card .sv-lens__stats dt").allTextContents(),
    ["P85", "P98", "> 30 mph"],
  );
  assert.match(await histogram.textContent(), /Counted junction lanes/);
  assert.match(await histogram.textContent(), /peak ≥5 mph/);
  const bandOrder = (legend) =>
    legend
      .locator("[data-speed-tone]")
      .evaluateAll((bands) => bands.map((band) => band.dataset.speedTone));
  const fastestFirst = [
    "extreme",
    "high",
    "over",
    "neighbourhood",
    "human",
    "yield",
  ];
  const legend = page.locator("#scene-timeline-key");
  const histogramLegend = page
    .locator("[data-family=speed] .speed-harm-legend")
    .first();
  assert.deepEqual(await bandOrder(legend), fastestFirst);
  assert.deepEqual(await bandOrder(histogramLegend), fastestFirst.toReversed());
  assert.deepEqual(
    await legend.locator(".speed-harm-legend__mark").allTextContents(),
    ["⚠️", "⚠️", "✅"],
  );
  assert.equal(
    await legend
      .locator('[data-speed-tone="extreme"] .speed-harm-legend__mark')
      .textContent(),
    "⚠️",
  );
  assert.equal(
    await legend
      .locator('[data-speed-tone="high"] .speed-harm-legend__mark')
      .textContent(),
    "⚠️",
  );
  const nearZeroRow = legend.locator(".speed-harm-legend > span").last();
  assert.equal(
    await nearZeroRow.getAttribute("title"),
    "Measured speed below 0.01 mph",
  );
  assert.match(
    await nearZeroRow.textContent(),
    /✅\s*<0\.01 mph, measured speed/,
  );
  assert.equal(
    await histogramLegend.locator(".speed-harm-legend__mark").count(),
    0,
  );
  const below = await page
    .locator("[data-family=speed] .sv-chart--histogram")
    .first()
    .innerHTML();
  await metric.selectOption("maximum");
  assert.equal(await chart.locator("[data-stop-minimum-callout]").count(), 1);
  assert.equal(await chart.locator("[data-stop-maximum-callout]").count(), 1);
  assert.match(await histogram.textContent(), /Maximum speed distribution/);
  assert.match(await histogram.textContent(), /Whole track/);
  assert.match(await histogram.textContent(), /peak ≥5 mph/);
  assert.equal(
    await page
      .locator("[data-family=speed] .sv-chart--histogram")
      .first()
      .innerHTML(),
    below,
  );
  await distribution.press("Enter");
  assert.ok(await histogram.isVisible());
  assert.equal(await chart.isVisible(), false);
  await distribution.press("Enter");
  await chart.waitFor();

  await pauseViewer(page);
  await page.getByRole("button", { name: "Full screen" }).press("Enter");
  await page.locator('[data-survey-review-view="fullscreen"]').waitFor();
  assert.equal(await trackList.isVisible(), false);
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#scene-canvas");
    return (
      Math.abs(
        canvas.width / canvas.clientWidth - canvas.height / canvas.clientHeight,
      ) < 0.002
    );
  });
  await page.setViewportSize({ width: 850, height: 900 });
  const reviewPanel = panel.getByRole("combobox", { name: "Review panel" });
  await reviewPanel.selectOption("tracks");
  await trackList.waitFor({ state: "visible" });
  await filter.press("Enter");
  await sort.selectOption("minimum");
  await sort.press("Escape");
  const reviewed = panel.locator('[data-stop-candidate="2s"]');
  const more = panel.getByRole("button", { name: "Show more tracks" });
  while (!(await reviewed.count()) && (await more.isVisible()))
    await more.press("Enter");
  assert.equal(await reviewed.count(), 1, "Reviewed car is in the track list");
  await reviewed.press("Enter");
  assert.match(
    await reviewed.getAttribute("aria-label"),
    /maximum speed .*track 002s/,
  );
  await page.evaluate(() => document.exitFullscreen());
  await page.locator('[data-survey-review-view="compact"]').waitFor();
  assert.equal(await chart.locator("[data-stop-crossing-approach]").count(), 0);
  assert.equal(await chart.locator("[data-stop-closest-approach]").count(), 0);
  await chart.waitFor();
  assert.equal(await panel.locator("[data-stop-chart-summary]").count(), 0);
  assert.equal(await chart.locator(".stop-harm-threshold-label").count(), 0);
  await loop.press("Enter");

  await panel.locator("[data-stop-distribution-toggle]").waitFor();
  assert.equal(await panel.getAttribute("data-survey-review-view"), "compact");
  assert.equal(await overall.isVisible(), false);
  assert.equal(await trackList.isVisible(), false);
  assert.equal(await histogram.isVisible(), false);
  assert.ok(await nearZeroRow.isVisible());
  await panel.locator("[data-stop-distribution-toggle]").press("Enter");
  assert.ok(await histogram.getByRole("img").isVisible());
  assert.equal(await chart.isVisible(), false);
  assert.equal(await metric.inputValue(), "maximum");

  await page.getByRole("button", { name: "Full screen" }).press("Enter");
  await panel
    .locator("[data-stop-crossing-approach]")
    .waitFor({ state: "attached" });
  assert.equal(
    await panel.getAttribute("data-survey-review-view"),
    "fullscreen",
  );
  assert.equal(await histogram.isVisible(), false);
  assert.equal(await trackList.isVisible(), false);
  assert.equal(await chart.locator("[data-stop-closest-approach]").count(), 1);
  assert.equal(await loop.getAttribute("aria-pressed"), "true");

  await reviewPanel.selectOption("distribution");
  assert.ok(await histogram.isVisible());
  assert.equal(await chart.isVisible(), false);
  await reviewPanel.selectOption("tracks");
  assert.ok(await trackList.isVisible());
  assert.equal(await histogram.isVisible(), false);
  assert.equal(await reviewed.getAttribute("aria-pressed"), "true");

  const other = panel
    .locator('[data-stop-candidate]:not([data-stop-candidate="2s"])')
    .first();
  await other.press("Enter");
  assert.equal(await other.getAttribute("aria-pressed"), "true");
  assert.equal(await loop.getAttribute("aria-pressed"), "true");
  assert.equal(await reviewPanel.inputValue(), "trace");
  assert.ok(await chart.isVisible());
  assert.equal(await chart.locator("[data-stop-closest-approach]").count(), 0);

  await page.setViewportSize({ width: 390, height: 844 });
  const dock = page.locator(".sv-lens__timeline");
  assert.ok((await dock.boundingBox()).height < 260);
  assert.match(
    await dock.evaluate((node) => getComputedStyle(node).backgroundColor),
    /^rgb\(/,
  );
  await page
    .getByRole("button", { name: "Collapse to the timeline" })
    .press("Enter");
  assert.equal(await panel.isVisible(), false);
  assert.ok(await page.locator("#scene-timeline").isVisible());
});
