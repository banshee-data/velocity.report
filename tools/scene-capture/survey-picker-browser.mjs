// Browser checks for the 3D survey picker on /surveys/ (survey-overview.js):
// choosing a site flies in and swaps the site page in without a reload, the
// address follows, and Back and Forward move between the two. A reader who
// asks for reduced motion keeps the 2D map and plain links.
//
// Run after `make build-public-html`:
//   node --test --test-timeout=120000 tools/scene-capture/survey-picker-browser.mjs
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { startServer } from "./server.mjs";

const root = path.resolve(process.env.SCENERY_TEST_SITE || "public_html/_site");
const site = "columbus-broadway";

async function testBrowser(t) {
  const server = await startServer([{ prefix: "/", root }]);
  let browser;
  t.after(async () => {
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  });
  browser = await chromium.launch({
    channel: "chromium",
    executablePath: process.env.SCENERY_TEST_CHROMIUM || undefined,
    args: [
      "--enable-unsafe-swiftshader",
      ...(process.platform === "linux" ? ["--use-angle=swiftshader"] : []),
    ],
  });
  return { server, browser };
}

/** Third-party map tiles and libraries are not needed for the picker. */
async function offline(context, server) {
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === server.url
      ? route.continue()
      : route.abort(),
  );
}

const loaded = "[data-picker-site-view] #scene-loading[hidden]";

test("a site opens in place and Back and Forward follow it", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  await offline(context, server);
  // Record document listeners, to check a closed site leaves none behind.
  await context.addInitScript(() => {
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
  await page.waitForSelector("[data-survey-picker]:not([hidden])");
  const before = await page.evaluate(() => window.__docListeners.length);
  const row = page.locator(`[data-picker-site="${site}"] a`);
  assert.equal(await row.getAttribute("href"), `/surveys/${site}/`);
  assert.ok(await row.locator('[data-median-tone="under"]').isVisible());
  const orange = page.locator(
    '[data-picker-site="ashbury-downey"] [data-median-tone="over"]',
  );
  assert.equal(
    await orange.evaluate((node) => getComputedStyle(node).color),
    "rgb(220, 120, 64)",
  );
  assert.match(
    await page.locator(".sv-picker3d__legend").textContent(),
    /P50 below 20 mph/,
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
  await page.locator(".sv-crumb a").click();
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

test("reduced motion keeps the 2D listing", async (t) => {
  const { server, browser } = await testBrowser(t);
  const context = await browser.newContext({ reducedMotion: "reduce" });
  await offline(context, server);
  const page = await context.newPage();
  await page.goto(`${server.url}/surveys/`, { waitUntil: "load" });
  await page.waitForTimeout(500);
  assert.equal(await page.locator("[data-survey-picker]").isHidden(), true);
  assert.ok(
    await page.getByRole("button", { name: "P50 / limit" }).isVisible(),
  );
  assert.equal(
    await page
      .locator(
        '[data-site-row][data-site="columbus-broadway"] [data-median-tone="under"]',
      )
      .evaluate((node) => getComputedStyle(node).color),
    "rgb(56, 189, 248)",
  );
  assert.equal(
    await page
      .locator(
        '[data-site-row][data-site="ashbury-downey"] [data-median-tone="over"]',
      )
      .evaluate((node) => getComputedStyle(node).color),
    "rgb(220, 120, 64)",
  );
  assert.equal(
    await page
      .locator(".sv-list__map")
      .evaluate((el) => getComputedStyle(el).display),
    "block",
  );
});
