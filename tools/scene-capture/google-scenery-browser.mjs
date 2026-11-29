import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { sceneGeography } from "../../public_html/src/js/scene-geography.js";
import {
  GOOGLE_ACK_KEY,
  GOOGLE_ACK_VERSION,
} from "../../public_html/src/js/scene-scenery.js";
import { startServer } from "./server.mjs";

const root = path.resolve(process.env.SCENERY_TEST_SITE || "public_html/_site");
const site = "columbus-broadway";
const first = `/surveys/${site}/`;
const second = "/surveys/ashbury-downey/";
const imagery = "#scene-google-imagery";
const status = "[data-scenery-status]";
const consoleError = (page) =>
  page.on("pageerror", (error) => {
    throw error;
  });

async function mockTiles(siteId = site) {
  // Use a real survey's own placed origin for culling. All streamed content
  // is generated here, including the GLB and its fictitious provider credit.
  const placement = JSON.parse(
    await readFile(path.join(root, "surveys", siteId, "assets/placement.json")),
  );
  const matrix = sceneGeography(placement, placement.record, siteId).sceneToEcef
    .elements;
  const localSphere = [0, 0, 0, 60];
  const rootSphere = [...matrix.slice(12, 15), 60];
  const tileset = (sphere, uri, transform) => ({
    asset: { version: "1.1" },
    geometricError: 100,
    root: {
      boundingVolume: { sphere },
      geometricError: 0,
      refine: "REPLACE",
      content: { uri },
      transform,
    },
  });
  const positions = Buffer.alloc(36);
  [-12, -4, 0, 12, -4, 0, 0, 9, 0].forEach((value, index) =>
    positions.writeFloatLE(value, 4 * index),
  );
  const gltf = JSON.stringify({
    asset: { version: "2.0", copyright: "Mock Aerial Survey;Mock Geodata" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [-12, -4, 0],
        max: [12, 9, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positions.length }],
    buffers: [{ byteLength: positions.length }],
  });
  const json = Buffer.from(gltf.padEnd(Math.ceil(gltf.length / 4) * 4));
  const glb = Buffer.alloc(28 + json.length + positions.length);
  glb.write("glTF", 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(json.length, 12);
  glb.write("JSON", 16);
  json.copy(glb, 20);
  glb.writeUInt32LE(positions.length, 20 + json.length);
  glb.write("BIN\0", 24 + json.length);
  positions.copy(glb, 28 + json.length);
  return {
    root: tileset(
      rootSphere,
      "/v1/3dtiles/datasets/mock/site.json?session=mock-session",
    ),
    site: tileset(localSphere, "leaf.glb", matrix),
    glb,
  };
}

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

async function intercept(context, server, handleGoogle) {
  const requests = [];
  const modules = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === server.url) {
      if (url.pathname.endsWith("/scenery/google-tiles.js"))
        modules.push(url.pathname);
      return route.continue();
    }
    if (
      !/(^|\.)(googleapis\.com|google\.com|gstatic\.com|googleusercontent\.com)$/.test(
        url.hostname,
      )
    ) {
      return route.abort();
    }
    requests.push(url);
    if (url.origin === "https://tile.googleapis.com" && handleGoogle)
      return handleGoogle(route, url);
    return route.abort();
  });
  return { requests, modules };
}

async function openScene(page, url) {
  page.setDefaultTimeout(12_000);
  await page.goto(`${url}#evidence`, { waitUntil: "domcontentloaded" });
  const controls = page.locator(".scene-stage__controls");
  if (!(await controls.evaluate((element) => element.open))) {
    await controls.locator("summary").press("Enter");
  }
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.disabled === false,
    imagery,
  );
}

async function openScenerySettings(page) {
  const settings = page.locator("[data-scenery-details]");
  if (!(await settings.evaluate((element) => element.open))) {
    await settings.locator(":scope > summary").press("Enter");
  }
}

async function waitStatus(page, pattern) {
  await page.waitForFunction(
    ([selector, source]) =>
      new RegExp(source).test(document.querySelector(selector)?.textContent),
    [status, pattern.source],
    { polling: 100 },
  );
}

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
    viewport: { width: 1280, height: 800 },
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
    localStorage.setItem("velocity.scene-map.tile-consent", "accepted");
    localStorage.setItem("velocity.report.osmConsent", "allowed");
  });
  await openScene(page, server.url + first);
  assert.equal(trace.requests.length, 0);
  assert.equal(trace.modules.length, 0);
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
  await openScenerySettings(page);
  await page
    .getByRole("button", { name: "Pause for comparison" })
    .press("Enter");
  const clock = await page.locator("#scene-clock").textContent();
  const speedCard = await page
    .locator("[data-family=speed]")
    .first()
    .textContent();
  await page.locator(imagery).press("Space");
  await page.getByLabel("Remember my preference on this device").press("Space");
  await page
    .getByRole("button", { name: "Enable Google 3D imagery" })
    .press("Enter");
  await waitStatus(page, /imagery is visible/);
  assert.ok(
    await page.getByAltText("Google Maps", { exact: true }).isVisible(),
  );
  assert.match(
    await page.locator("[data-scenery-credits]").textContent(),
    /Mock Aerial Survey; Mock Geodata/,
  );
  assert.equal(trace.modules.length, 1);
  const camera = page.getByRole("combobox", { name: "Camera", exact: true });
  const stage = page.locator(".scene-stage");
  const timeline = page.locator(".scene-transport");
  assert.equal(await stage.locator("[data-scenery-camera]").count(), 1);
  assert.ok(
    (await stage.boundingBox()).y <
      (await page.locator("[data-family=speed]").first().boundingBox()).y,
  );
  // The Lens layout puts the timeline over the bottom of the scene.
  assert.equal(await stage.locator(".scene-transport").count(), 1);
  assert.ok(await timeline.isVisible());
  for (const mode of ["ortho", "chase", "street"])
    await camera.selectOption(mode);
  const fly = stage.getByRole("switch", { name: "Fly", exact: true });
  assert.equal(await fly.getAttribute("aria-checked"), "false");
  await fly.press("Enter");
  assert.equal(await camera.inputValue(), "aerial");
  await fly.press("Enter");
  assert.equal(
    trace.requests.filter((url) => url.pathname.endsWith("root.json")).length,
    1,
  );
  await page.locator(imagery).press("Space");
  assert.equal(await page.locator("#scene-scenery-credits").isVisible(), false);
  assert.equal(await page.locator("#scene-clock").textContent(), clock);
  assert.equal(
    await page.locator("[data-family=speed]").first().textContent(),
    speedCard,
  );
  const afterDisable = trace.requests.length;
  await openScene(page, server.url + second);
  await openScene(page, server.url + first);
  assert.equal(trace.requests.length, afterDisable);
  assert.equal(trace.modules.length, 1);
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    GOOGLE_ACK_VERSION,
  );
  await page.locator(imagery).press("Space");
  await waitStatus(page, /imagery is visible/);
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
  await page.getByLabel("Remember my preference on this device").press("Space");
  await page
    .getByRole("button", { name: "Enable Google 3D imagery" })
    .press("Enter");
  await waitStatus(page, /imagery is visible/);
  await openScenerySettings(page);
  await page
    .getByRole("button", { name: "Forget Google acknowledgment" })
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
  await page.locator(".scene-stage__controls summary").press("Enter");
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
  await openScene(page, server.url + first);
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
    [403, /denied/],
    ["offline", /could not load imagery/],
  ]) {
    failure = response;
    await layerSwitch.press("Space");
    await waitStatus(page, message);
  }
  assert.equal(trace.requests.length, 4);
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), GOOGLE_ACK_KEY),
    null,
  );
  assert.equal(await page.locator(imagery).isChecked(), false);
  assert.equal(await page.locator("#scene-loading").isVisible(), false);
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
        await openScene(page, `${server.url}/surveys/${siteId}/`);
        await openScenerySettings(page);
        await page
          .getByRole("button", { name: "Pause for comparison" })
          .press("Enter");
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
