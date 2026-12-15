import { circuitFragment, readCircuit } from "./sf-circuit.js";
import { circuitRelease as release } from "./sf-circuit-release.js";
import qrcode from "./qrcode-generator-2.0.4.js";

const releases = { 11: release };
const point = (id) => release.waypoints[id];
const el = (id) => document.getElementById("circuit" + id);
export function mountCircuit() {
  const incoming = location.hash.startsWith("#c=")
    ? readCircuit(location.hash, releases)
    : null;
  if (incoming && location.search)
    throw new Error("Open the circuit link without scenario overrides");
  const stops = [...(incoming?.course.stops || ["a", "b", "e", "f"])];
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
        rules: "1",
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
  refresh();
  if (!incoming) return null;
  const { course } = incoming;
  const points = course.stops.map(point);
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
    manifest: release.manifest,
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
      if (distance > 14 || along < -14 || along > len + 14 || car.surfaceId)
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
        ? "Off course · restart circuit"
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
