import {
  LANE_DEFAULTS,
  LANE_WHEELS,
  readLanePalette,
  writeLanePalette,
} from "./lane-palette.js";
import { mountLanePicker, swatch } from "./lane-picker.js";

const root = document.querySelector(".lp-page");
const grid = root.querySelector(".lp-grid");
const compare = root.querySelector("[data-compare]");
const columns = root.querySelectorAll("[data-columns]");
const status = root.querySelector("[data-load]");
let palette =
  readLanePalette(new URLSearchParams(location.search)) ?? LANE_DEFAULTS;
const cards = [...grid.querySelectorAll("article")];
const plans = new Map();
const visible = new Set();
const nearScreen = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        visible.add(target);
        paintCard(target);
      } else visible.delete(target);
    }
  },
  { rootMargin: "320px" },
);

function trace(points) {
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x, y);
  return path;
}

// Larger arrows than the 3D view so that direction survives at thumbnail size.
function chevrons(path) {
  const result = new Path2D();
  let next = 4;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1];
    const dx = path[i][0] - x,
      dy = path[i][1] - y;
    const length = Math.hypot(dx, dy);
    while (next < length) {
      const a = dx / length,
        b = dy / length;
      const u = x + next * a,
        v = y + next * b;
      result.moveTo(u - 2.3 * a + 1.35 * b, v - 2.3 * b - 1.35 * a);
      result.lineTo(u, v);
      result.lineTo(u - 2.3 * a - 1.35 * b, v - 2.3 * b + 1.35 * a);
      next += 12;
    }
    next -= length;
  }
  return result;
}

function prepare({ buildings, lanes, frame = { x: 0, y: 0, width: 120 } }) {
  const blocks = new Path2D();
  for (const ring of buildings) blocks.addPath(trace(ring));
  return {
    blocks,
    frame,
    routes: lanes.map(({ bearing, path, arrows }) => ({
      bearing,
      path: trace(path),
      heads: arrows && chevrons(path),
    })),
  };
}

function paint(canvas, { blocks, routes, frame }, settings) {
  const ctx = canvas.getContext("2d");
  const scale = canvas.width / frame.width;
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(
    scale,
    0,
    0,
    scale,
    canvas.width / 2 - frame.x * scale,
    canvas.height / 2 - frame.y * scale,
  );
  ctx.fillStyle = "#1e2b35";
  ctx.strokeStyle = "#394958";
  ctx.lineWidth = 0.32;
  ctx.fill(blocks);
  ctx.stroke(blocks);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const { path } of routes) {
    ctx.lineWidth = 3.1;
    ctx.strokeStyle = "#19232c";
    ctx.stroke(path);
  }
  for (const { bearing, path, heads } of routes) {
    ctx.strokeStyle = swatch(bearing, settings);
    ctx.lineWidth = 0.68;
    ctx.stroke(path);
    ctx.lineWidth = 0.78;
    if (heads) ctx.stroke(heads);
  }
}

function refresh() {
  root.classList.toggle("lp-compare", compare.checked);
  for (const button of columns) button.disabled = compare.checked;
  for (const card of cards) {
    const plan = plans.get(card);
    if (!plan) continue;
    const maps = card.querySelector(".lp-maps");
    const models = compare.checked ? LANE_WHEELS : [palette.wheel];
    if (maps.childElementCount !== models.length) {
      maps.replaceChildren();
      for (const wheel of models) {
        const link = card.querySelector("a").cloneNode(false);
        const canvas = document.createElement("canvas");
        canvas.width = window.innerWidth < 760 ? 360 : 600;
        canvas.height = canvas.width * 0.6;
        link.append(canvas);
        if (compare.checked) {
          const badge = document.createElement("span");
          badge.textContent = wheel === "lab" ? "CIELAB" : wheel.toUpperCase();
          link.append(badge);
        }
        maps.append(link);
      }
    }
    const updateLink = (link, settings) => {
      const url = new URL(link.href);
      writeLanePalette(url.searchParams, settings);
      link.href = url;
    };
    updateLink(card.querySelector("a"), palette);
    models.forEach((wheel, index) => {
      const link = maps.children[index];
      const settings = { ...palette, wheel };
      updateLink(link, settings);
      link.setAttribute(
        "aria-label",
        card.querySelector("h3").textContent +
          " · " +
          (wheel === "lab" ? "CIELAB" : wheel.toUpperCase()),
      );
    });
    if (visible.has(card)) paintCard(card);
  }
}

function paintCard(card) {
  card.querySelectorAll("canvas").forEach((canvas, index) => {
    const wheel = compare.checked ? LANE_WHEELS[index] : palette.wheel;
    paint(canvas, plans.get(card), { ...palette, wheel });
  });
}

function setColumns(count) {
  grid.style.setProperty("--cols", count);
  for (const button of columns)
    button.setAttribute("aria-pressed", button.dataset.columns === count);
}
setColumns("4");
for (const button of columns)
  button.addEventListener("click", () => setColumns(button.dataset.columns));
compare.addEventListener("change", refresh);
root
  .querySelector("[data-copy]")
  .addEventListener("click", async ({ currentTarget: button }) => {
    try {
      await navigator.clipboard.writeText(location.href);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Copy address bar";
    }
    setTimeout(() => (button.textContent = "Copy link"), 2000);
  });
mountLanePicker(root, palette, (value) => {
  palette = value;
  refresh();
});

async function loadPlans() {
  const response = await fetch(root.dataset.plans);
  if (!response.ok) throw new Error("Lane plans unavailable");
  const sites = await response.json();
  for (const card of cards) {
    const site = sites[card.dataset.site];
    if (!site?.lanes.length) {
      card.querySelector(".lp-maps").textContent = "No registered lanes";
      continue;
    }
    plans.set(card, prepare(site));
    nearScreen.observe(card);
    card.title = [
      ...new Set(
        site.lanes.map(
          ({ street, bearing }) =>
            street + " · " + (bearing === null ? "Unknown" : bearing + "°"),
        ),
      ),
    ].join("\n");
  }
  status.hidden = true;
  refresh();
}
loadPlans().catch(() => {
  status.textContent = "Lane plans could not load. Reload to try again.";
});
