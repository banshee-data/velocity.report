import { surveyPinColour } from "./scene-colours.js";
import { loadMapLines } from "./survey-city-scene.js";
import { cityXY } from "./survey-picker-model.js";

const WIDTH = 270;
const HEIGHT = 195;
const INSET = 24;

function tooltipTitle(name) {
  const [first, ...rest] = name.trim().split(/\s+/);
  return (
    rest.length === 4
      ? [first, rest.slice(0, 2).join(" "), rest.slice(2).join(" ")]
      : [first, rest.join(" ")]
  )
    .filter(Boolean)
    .join("\n");
}

function svgElement(name, attributes) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  return node;
}

export function mountSurveyFlightMap(
  host,
  { sites, coastlineURL, arterialsURL, linkFor, select, signal },
) {
  const x = sites.map((site) => site.x);
  const y = sites.map((site) => site.y);
  const east = (Math.min(...x) + Math.max(...x)) / 2;
  const north = (Math.min(...y) + Math.max(...y)) / 2;
  const scale = Math.min(
    (WIDTH - INSET * 2) / Math.max(1, Math.max(...x) - Math.min(...x)),
    (HEIGHT - INSET * 2) / Math.max(1, Math.max(...y) - Math.min(...y)),
  );
  const project = (point) => [
    WIDTH / 2 + (point.x - east) * scale,
    HEIGHT / 2 - (point.y - north) * scale,
  ];
  const root = document.createElement("aside");
  root.className = "sv-flight-map";
  root.setAttribute("aria-label", "Survey map, north up");
  const map = svgElement("svg", {
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    role: "group",
  });
  function addMapLines(url, className) {
    const path = svgElement("path", {
      class: className,
      "aria-hidden": "true",
    });
    map.append(path);
    void loadMapLines(url, signal).then((lines) => {
      if (signal.aborted) return;
      path.setAttribute(
        "d",
        lines
          .map((line) =>
            line
              .map(([lon, lat], i) => {
                const [x, y] = project(cityXY(lat, lon));
                return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
              })
              .join(""),
          )
          .join(""),
      );
    });
  }
  addMapLines(coastlineURL, "sv-flight-map__coast");
  addMapLines(arterialsURL, "sv-flight-map__arterials");
  const label = document.createElement("div");
  label.className = "sv-picker3d__label sv-flight-map__label";
  label.hidden = true;
  const title = document.createElement("strong");
  label.append(title);

  const pins = new Map();
  const heightScale = 18 / Math.max(1, ...sites.map((site) => site.height));
  for (const site of sites) {
    const href = linkFor(site);
    const [px, py] = project(site);
    const height = Math.max(3, site.height * heightScale);
    const pin = svgElement(href ? "a" : "g", {
      "data-flight-site": site.id,
      "aria-label": site.title,
      transform: `translate(${px} ${py})`,
    });
    if (href) pin.setAttribute("href", href);
    pin.style.color = `#${surveyPinColour(site.tone).toString(16).padStart(6, "0")}`;
    pin.append(
      svgElement("circle", { class: "sv-flight-map__pulse", r: 7 }),
      svgElement("path", { d: `M0 0V${-height}`, class: "sv-flight-map__bar" }),
      svgElement("circle", { class: "sv-flight-map__coin", r: 3 }),
      svgElement("circle", { r: 8, class: "sv-flight-map__hit" }),
    );
    const show = () => {
      title.textContent = tooltipTitle(site.title);
      label.style.left = `${Math.min(66, Math.max(34, (px / WIDTH) * 100))}%`;
      const below = py - height < 48;
      label.toggleAttribute("data-below", below);
      label.style.top = `${((below ? py + 10 : py - height - 5) / HEIGHT) * 100}%`;
      label.hidden = false;
    };
    pin.addEventListener("pointerenter", show);
    pin.addEventListener("pointerleave", () => {
      if (document.activeElement !== pin) label.hidden = true;
    });
    pin.addEventListener("focus", show);
    pin.addEventListener("blur", () => {
      label.hidden = true;
    });
    if (href) pin.addEventListener("click", (event) => select(site.id, event));
    map.append(pin);
    pins.set(site.id, pin);
  }
  const northLabel = svgElement("text", {
    x: 11,
    y: 16,
    class: "sv-flight-map__north",
    "aria-hidden": "true",
  });
  northLabel.textContent = "N";
  map.append(northLabel);
  root.append(map, label);
  host.append(root);
  signal.addEventListener("abort", () => root.remove(), { once: true });
  return {
    moveTo(slot) {
      if (root.parentElement !== slot) {
        label.hidden = true;
        slot.append(root);
      }
    },
    markCurrent(id) {
      for (const [site, pin] of pins) {
        if (site === id) pin.setAttribute("aria-current", "location");
        else pin.removeAttribute("aria-current");
      }
    },
  };
}
