import { circuitFragment, readCircuit } from "./sf-circuit.js";
import { circuitRelease as release } from "./sf-circuit-release.js";
import {
  circuitHalfWidth,
  circuitTrack,
  drawCircuitMap,
  hitsCircuitBarrier,
} from "./sf-circuit-track.js";
import qrcode from "./qrcode-generator-2.0.4.js";

const latestRules = "2";
const releases = { 11: release, 12: { ...release, rules: latestRules } };
const defaultStops = ["a", "b", "e", "f"];
const defaultCourse = () => readCircuit("#c=12h.abef.0000", releases);
const point = (id) => release.waypoints[id];
const el = (id) => document.getElementById("circuit" + id);
export function mountCircuit() {
  const params = new URLSearchParams(location.search);
  const hasLink = location.hash.startsWith("#c=");
  if (hasLink && [...params.keys()].some((key) => key !== "modes"))
    throw new Error("Open the circuit link without scenario overrides");
  const useDefault =
    params.get("mode") === "race" ||
    !["mode", "city", "at", "district", "region", "replay"].some((key) =>
      params.has(key),
    );
  const incoming = hasLink
    ? readCircuit(location.hash, releases)
    : useDefault
      ? defaultCourse()
      : null;
  const stops = [...(incoming?.course.stops || defaultStops)];
  const select = el("Stop");
  for (const [id, p] of Object.entries(release.waypoints).sort())
    select.add(new Option(p.name, id));
  el("Car").value = incoming?.course.vehicle || "h";
  function refresh() {
    el("Legs").replaceChildren();
    stops.forEach((from, i) => {
      const to = stops[(i + 1) % stops.length];
      const item = document.createElement("li");
      const leg = release.legs[from + to];
      item.textContent =
        point(from).name +
        " → " +
        point(to).name +
        (leg
          ? " via " + release.edges[leg[0][0]].street
          : " (no supported leg)") +
        (i + 1 === stops.length ? " · closing leg" : "");
      el("Legs").append(item);
    });
    for (const opt of select.options)
      opt.disabled =
        stops.includes(opt.value) ||
        Boolean(stops.length && !release.legs[stops.at(-1) + opt.value]);
    select.selectedIndex = [...select.options].findIndex((o) => !o.disabled);
    el("Add").disabled = !select.value || stops.length >= 6;
    el("Undo").disabled = !stops.length;
    el("Start").disabled =
      stops.length < 2 || !release.legs[stops.at(-1) + stops[0]];
    const preview = el("Preview");
    preview.hidden = el("Start").disabled;
    if (!preview.hidden) drawCircuitMap(preview, stops.map(point), 0);
  }
  el("Add").onclick = () => {
    if (select.value) stops.push(select.value);
    refresh();
  };
  el("Undo").onclick = () => {
    stops.pop();
    refresh();
  };
  el("Start").onclick = () => {
    const fragment = circuitFragment(
      {
        map: "1",
        rules: latestRules,
        vehicle: el("Car").value,
        stops,
        choices: stops.map(() => "0"),
      },
      releases,
    );
    const url = new URL(location.pathname, location.href);
    url.hash = fragment;
    if (url.href === location.href) location.reload();
    else {
      location.href = url.href;
      location.reload();
    }
  };
  el("Editor").addEventListener("toggle", refresh);
  refresh();
  if (!incoming) return null;
  const { course } = incoming;
  const points = course.stops.map(point);
  const track = circuitTrack(points, course.rules === latestRules);
  const start = {
    ...points[0],
    id: "circuit",
    heading: Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x),
  };
  let ticks = 0,
    leg = 0,
    failed = false;
  function finish() {
    const url = new URL(location.pathname, location.href);
    url.hash = circuitFragment(course, releases);
    el("Result").hidden = false;
    el("Time").textContent =
      (ticks / 120).toFixed(3) +
      " s · " +
      el("Car").querySelector('[value="' + course.vehicle + '"]').textContent;
    el("Route").textContent = [...points, points[0]]
      .map((p) => p.name)
      .join(" → ");
    el("Link").value = url.href;
    el("Copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(url.href);
      } catch {
        el("Link").select();
      }
    };
    const qr = qrcode(0, "M");
    qr.addData(url.href, "Byte");
    qr.make();
    const canvas = el("QR"),
      scale = 5,
      modules = qr.getModuleCount();
    canvas.width = canvas.height = (modules + 8) * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "black";
    for (let row = 0; row < modules; row++)
      for (let col = 0; col < modules; col++)
        if (qr.isDark(row, col))
          ctx.fillRect((col + 4) * scale, (row + 4) * scale, scale, scale);
    const menu = document.getElementById("gameMenu");
    if (!menu.open) menu.showModal();
    el("Result").scrollIntoView();
  }
  return {
    start,
    vehicle: course.vehicle,
    track,
    manifest: release.manifest,
    blocks(before, after) {
      return (
        !after.surfaceId && hitsCircuitBarrier(track.barriers, before, after)
      );
    },
    drawMap(car) {
      drawCircuitMap(el("Map"), points, leg, car, failed);
      const progress = el("Progress");
      const label = failed ? "OUT OF BOUNDS" : `${leg} / ${points.length} legs`;
      if (progress.textContent !== label) progress.textContent = label;
      progress.dataset.outOfBounds = String(failed);
    },
    reset() {
      ticks = 0;
      leg = 0;
      failed = false;
      el("Result").hidden = true;
    },
    get finished() {
      return leg === points.length;
    },
    update(car) {
      if (failed || leg >= points.length || (!ticks && !car.v)) return;
      ticks++;
      const a = points[leg],
        b = points[(leg + 1) % points.length];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        len = Math.hypot(dx, dy);
      const along = ((car.x - a.x) * dx + (car.y - a.y) * dy) / len;
      const distance = Math.abs((car.x - a.x) * dy - (car.y - a.y) * dx) / len;
      if (
        distance > circuitHalfWidth ||
        along < -circuitHalfWidth ||
        along > len + circuitHalfWidth ||
        car.surfaceId
      )
        failed = true;
      else if (
        car.grounded &&
        Math.hypot(car.x - b.x, car.y - b.y) < 8 &&
        along > len - 8
      ) {
        if (++leg === points.length) finish();
      }
    },
    get status() {
      return failed
        ? "Out of bounds · Y or R to restart"
        : leg === points.length
          ? "Circuit finished"
          : "→ " +
            points[(leg + 1) % points.length].name +
            " · " +
            (ticks / 120).toFixed(1) +
            " s";
    },
  };
}
