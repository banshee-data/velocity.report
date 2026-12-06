import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { sceneGeography } from "../../public_html/src/js/scene-geography.js";
import { startServer } from "./server.mjs";

export const root = path.resolve(
  process.env.SCENERY_TEST_SITE || "public_html/_site",
);
const site = "columbus-broadway";
export const imagery = "#scene-google-imagery";
export const cutaway = "#scene-google-cutaway";

export async function mockTiles(siteId = site) {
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

export async function testBrowser(t) {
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

export async function intercept(context, server, handleGoogle) {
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

export async function openScene(page, url) {
  page.setDefaultTimeout(12_000);
  await page.goto(`${url}#evidence`, { waitUntil: "domcontentloaded" });
  const controls = page.locator("details.sv-lens__layers");
  if (!(await controls.evaluate((element) => element.open))) {
    await controls.locator("summary").press("Enter");
  }
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.disabled === false,
    imagery,
  );
}

export async function pauseViewer(page) {
  const fly = page.locator("#scene-fly");
  if ((await fly.getAttribute("aria-checked")) === "true")
    await fly.press("Enter");
  const pause = page.getByRole("button", { name: "Pause", exact: true });
  if (await pause.count()) await pause.press("Enter");
}
