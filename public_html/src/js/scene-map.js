import { readGeoJSONResponse } from "./scene-geojson.js";
import { pageURL, pickerSiteLabel } from "./survey-picker-model.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const HIT_RADIUS_PX = 22;
const MIN_ZOOM = 12;
const SITE_ZOOM = 17;
const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export function clipVoronoiCell(point, others, bounds) {
  let polygon = [
    [bounds.min.x, bounds.min.y],
    [bounds.max.x, bounds.min.y],
    [bounds.max.x, bounds.max.y],
    [bounds.min.x, bounds.max.y],
  ];
  for (const other of others) {
    if (other === point || (other.x === point.x && other.y === point.y))
      continue;
    const nx = other.x - point.x;
    const ny = other.y - point.y;
    const c = (other.x ** 2 + other.y ** 2 - point.x ** 2 - point.y ** 2) / 2;
    const inside = ([x, y]) => x * nx + y * ny <= c + 1e-7;
    const clipped = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      const aInside = inside(a);
      const bInside = inside(b);
      if (aInside) clipped.push(a);
      if (aInside !== bInside) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const t = (c - a[0] * nx - a[1] * ny) / (dx * nx + dy * ny);
        clipped.push([a[0] + t * dx, a[1] + t * dy]);
      }
    }
    polygon = clipped;
    if (!polygon.length) break;
  }
  return polygon;
}

function mapBackdrop(L, map, url, className) {
  return fetch(url)
    .then(readGeoJSONResponse)
    .then((data) =>
      L.geoJSON(data, {
        pane: "localBackdrop",
        interactive: false,
        style: { className, fill: false },
      }).addTo(map),
    )
    .catch(() => {});
}

/** One north-up viewport. Only the basemap changes when OSM is enabled. */
export function mountSceneMap(
  root,
  { sites, prefix, coastlineURL, arterialsURL, open, highlight },
) {
  const L = window.L;
  const viewport = root.querySelector("[data-survey-map-viewport]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const position = (site) => [site.lat, site.lon];
  viewport.hidden = false;
  const map = L.map(viewport, {
    scrollWheelZoom: false,
    zoomAnimation: !reducedMotion.matches,
    minZoom: MIN_ZOOM,
    maxZoom: SITE_ZOOM,
  });
  map.attributionControl.setPrefix(false);
  const frame = () =>
    map.fitBounds(sites.map(position), {
      padding: [28, 28],
      maxZoom: 15,
      animate: false,
    });
  frame();
  map.createPane("localBackdrop").style.zIndex = "190";
  void mapBackdrop(L, map, arterialsURL, "sv-survey-map__roads");
  void mapBackdrop(L, map, coastlineURL, "sv-survey-map__coast");

  const osmButton = root.querySelector("[data-map-osm]");
  const tileLayer = L.tileLayer(OSM_TILES, {
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    referrerPolicy: "strict-origin-when-cross-origin",
    maxZoom: SITE_ZOOM,
    noWrap: true,
  });
  let osmEnabled = false;
  osmButton.addEventListener("click", () => {
    osmEnabled = !osmEnabled;
    osmButton.setAttribute("aria-pressed", String(osmEnabled));
    if (osmEnabled) tileLayer.addTo(map);
    else tileLayer.remove();
  });
  root.querySelector("[data-map-reset]").addEventListener("click", frame);

  const pins = new Map();
  for (const site of sites) {
    const pin = L.circleMarker(position(site), {
      interactive: false,
      radius: 5,
      weight: 1.25,
      fillOpacity: 1,
      className: "sv-survey-map__pin",
    }).addTo(map);
    pin.getElement().setAttribute("data-speed-tone", site.tone);
    pins.set(site.id, pin);
  }

  const regions = L.layerGroup().addTo(map);
  function rebuildRegions() {
    if (!viewport.clientWidth) return;
    const focused = document.activeElement?.dataset.mapSite;
    regions.clearLayers();
    const zoom = map.getZoom();
    const points = sites.map((site) => ({
      site,
      ...map.project(position(site), zoom),
    }));
    for (const point of points) {
      const { site, x, y } = point;
      if (!site.page) continue;
      const polygon = clipVoronoiCell(point, points, {
        min: { x: x - HIT_RADIUS_PX, y: y - HIT_RADIUS_PX },
        max: { x: x + HIT_RADIUS_PX, y: y + HIT_RADIUS_PX },
      });
      if (polygon.length < 3) continue;
      const region = L.polygon(
        polygon.map((xy) => map.unproject(xy, zoom)),
        {
          className: "sv-survey-map__hit",
          stroke: false,
          fillOpacity: 0.001,
        },
      ).addTo(regions);
      const label = document.createElement("span");
      label.textContent = `${site.title} · ${pickerSiteLabel(site)}`;
      region.bindTooltip(label, { direction: "top", opacity: 1 });
      const path = region.getElement();
      const link = document.createElementNS(SVG_NS, "a");
      link.setAttribute("href", pageURL(prefix, site.page));
      link.setAttribute("aria-label", site.title);
      link.dataset.mapSite = site.id;
      path.before(link);
      link.append(path);
      const show = () => {
        highlight(site.id);
        pins.get(site.id).setRadius(8);
      };
      const hide = () => {
        highlight(null);
        pins.get(site.id).setRadius(5);
      };
      region.on("mouseover", show).on("mouseout", hide);
      link.addEventListener("focus", () => {
        show();
        region.openTooltip(position(site));
      });
      link.addEventListener("blur", () => {
        hide();
        region.closeTooltip();
      });
      link.addEventListener("click", (event) => {
        if (event.detail && map.dragging.moved()) {
          event.preventDefault();
          return;
        }
        open(site, event);
      });
      region.on("remove", () => link.remove());
      if (focused === site.id) link.focus({ preventScroll: true });
    }
  }
  map.on("moveend", rebuildRegions);
  rebuildRegions();
  root.querySelector("[data-picker-fallback]").remove();
  root.querySelector("[data-survey-map-tools]").hidden = false;

  return {
    zoomTo(site) {
      if (
        reducedMotion.matches ||
        (map.getZoom() === SITE_ZOOM && map.getCenter().equals(position(site)))
      ) {
        map.setView(position(site), SITE_ZOOM, { animate: false });
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        map.once("moveend", resolve);
        map.flyTo(position(site), SITE_ZOOM, { duration: 0.65 });
      });
    },
    pause() {
      map.keyboard.disable();
      tileLayer.remove();
    },
    resume() {
      map.keyboard.enable();
      map.invalidateSize({ pan: false });
      frame();
      if (osmEnabled) tileLayer.addTo(map);
    },
  };
}
