/**
 * The survey picker's model: where each site sits in the city overview, what
 * its pin shows, and which site an address names. No DOM and no three.js, so
 * the Eleventy build and the tests use it as the browser does.
 */

import {
  SURVEY_HIGH_SPEED_MPH,
  SURVEY_SPEED_THRESHOLD_MPH,
} from "./survey-model.js";

/**
 * The overview's origin, the city frame of the Google 3D scenery work: 37.76° N,
 * 122.44° W. Positions are neighbourhood-level field-map readings, so a local
 * equirectangular projection is ample for placing pins.
 */
export const CITY_ORIGIN = Object.freeze({ lat: 37.76, lon: -122.44 });
const M_PER_DEG_LAT = 110_574;
const M_PER_DEG_LON_EQ = 111_320;

/** East and north metres from the city origin. */
export function cityXY(lat, lon, origin = CITY_ORIGIN) {
  const k = Math.cos((origin.lat * Math.PI) / 180);
  return {
    x: (lon - origin.lon) * M_PER_DEG_LON_EQ * k,
    y: (lat - origin.lat) * M_PER_DEG_LAT,
  };
}

/** Flatten the locally published coast and road geometry into polylines. */
export function cityLines(geo) {
  return (geo.features ?? []).flatMap(({ geometry }) => {
    const coordinates = geometry?.coordinates ?? [];
    switch (geometry?.type) {
      case "LineString":
        return [coordinates];
      case "MultiLineString":
      case "Polygon":
        return coordinates;
      case "MultiPolygon":
        return coordinates.flat();
      default:
        return [];
    }
  });
}

/** A north-up SVG in the same local coordinates as the interactive city. */
export function surveyMapOverview(sites, coastline, arterials) {
  const xs = sites.map(({ x }) => x);
  const ys = sites.map(({ y }) => -y);
  const left = Math.min(0, ...xs) - 650;
  const top = Math.min(0, ...ys) - 650;
  const width = Math.max(0, ...xs) - left + 650;
  const height = Math.max(0, ...ys) - top + 650;
  const paths = (geo) =>
    cityLines(geo)
      .map((line) =>
        line
          .map(([lon, lat], i) => {
            const { x, y } = cityXY(lat, lon);
            return `${i ? "L" : "M"}${Math.round(x)} ${Math.round(-y)}`;
          })
          .join(""),
      )
      .join("");
  return {
    viewBox: `${left} ${top} ${width} ${height}`,
    coastline: paths(coastline),
    arterials: paths(arterials),
  };
}

/** Pin stem height in metres: P50 above 15 mph, so differences read. */
export function pinHeight(p50) {
  if (!Number.isFinite(p50)) return 0;
  return 120 + Math.max(0, p50 - 15) * 60;
}

/** A site's upper tail takes precedence over its median. */
export function pinTone(p50, p98Exceeds30 = false) {
  if (p98Exceeds30) return "high";
  if (p98Exceeds30 === null || !Number.isFinite(p50)) return "none";
  return p50 < SURVEY_SPEED_THRESHOLD_MPH ? "under" : "over";
}

export function pickerSiteLabel(site) {
  const measures = [
    site.p50 == null ? null : `P50 ${site.p50.toFixed(1)} mph`,
    site.p98 == null ? null : `P98 ${site.p98.toFixed(1)} mph`,
  ].filter(Boolean);
  return [...(measures.length ? measures : ["Speed unavailable"]), site.date]
    .filter(Boolean)
    .join(" · ");
}

/**
 * One entry per listed site, from surveys.js's sites: its overview position,
 * the latest recording's P50 and label, and whether it can be opened. A site
 * with no position is left out of the overview (it stays in the table).
 */
export function pickerSites(sites, origin = CITY_ORIGIN) {
  return (sites ?? [])
    .filter(
      (s) =>
        Number.isFinite(s?.position?.lat) && Number.isFinite(s?.position?.lon),
    )
    .map((s) => {
      const latest = s.latest ?? s.recordings?.at(-1) ?? null;
      const speed = latest?.speed;
      const p50 = speed?.p50 ?? null;
      const p98 = speed?.p98 ?? null;
      const { x, y } = cityXY(s.position.lat, s.position.lon, origin);
      const opens = Boolean(
        s.published && s.page && latest?.hasPlayback === true,
      );
      return {
        id: s.id,
        title: s.title,
        page: s.page ?? null,
        cell: s.cell ?? null,
        x: Math.round(x),
        y: Math.round(y),
        p50,
        p98,
        date: latest?.label ?? null,
        opens,
        tone: pinTone(
          p50,
          speed?.p98Above30 ??
            (Number.isFinite(p98) ? p98 > SURVEY_HIGH_SPEED_MPH : null),
        ),
        height: Math.round(pinHeight(p50)),
      };
    });
}

/**
 * The site id an address names under the surveys prefix, or null for the
 * listing itself or anything else. `/surveys/1st-mission/` → "1st-mission".
 */
export function siteIdFromPath(pathname, prefix = "/") {
  const base = `${prefix.replace(/\/$/, "")}/surveys/`;
  if (!pathname.startsWith(base)) return null;
  const rest = pathname.slice(base.length).replace(/\/(index\.html)?$/, "");
  return /^[a-z0-9-]+$/.test(rest) ? rest : null;
}

/** Ease in and out, for the camera flight. */
export function easeInOut(t) {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

/** A camera pose part way between two: target, distance, azimuth, tilt. */
export function lerpPose(a, b, t) {
  const k = easeInOut(t);
  const mix = (p, q) => p + (q - p) * k;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    distance: Math.exp(mix(Math.log(a.distance), Math.log(b.distance))),
    azimuthDeg: mix(a.azimuthDeg, b.azimuthDeg),
    tiltDeg: mix(a.tiltDeg, b.tiltDeg),
    shift: mix(a.shift ?? 0, b.shift ?? 0),
  };
}

/**
 * The overview pose that frames every pin, looking north-west. `shift` is how
 * far to move the view centre right, as a share of half the list width.
 */
export function overviewPose(sites) {
  if (!sites.length)
    return {
      x: 0,
      y: 0,
      distance: 9000,
      azimuthDeg: -16,
      tiltDeg: 50,
      shift: 1,
    };
  const xs = sites.map((s) => s.x);
  const ys = sites.map((s) => s.y);
  const span = Math.max(
    Math.max(...xs) - Math.min(...xs),
    Math.max(...ys) - Math.min(...ys),
    1000,
  );
  return {
    x: (Math.max(...xs) + Math.min(...xs)) / 2,
    y: (Math.max(...ys) + Math.min(...ys)) / 2,
    distance: span * 1.15,
    azimuthDeg: -16,
    tiltDeg: 50,
    // Centre the view right of the list panel, which covers the left edge.
    shift: 1,
  };
}

/** The close pose over one site, as the site page takes over. */
export function sitePose(site) {
  return {
    x: site.x,
    y: site.y,
    distance: 420,
    azimuthDeg: -38,
    tiltDeg: 66,
    shift: 0,
  };
}

/** A site page's address under the site prefix (`/public_html/` in images). */
export function pageURL(prefix, page) {
  return `${(prefix ?? "/").replace(/\/$/, "")}/${String(page ?? "").replace(/^\//, "")}`;
}

function cellOrder(token) {
  // S2 tokens omit trailing zeroes. Compare the full unsigned cell IDs as hex
  // strings so no bits are lost to JavaScript's 53-bit integer precision.
  return /^[0-9a-f]{1,16}$/i.test(token ?? "")
    ? token.toLowerCase().padEnd(16, "0")
    : "~";
}

export function orderedSurveyPlaylist(sites) {
  return [...sites].sort((a, b) => {
    const aCell = cellOrder(a.cell);
    const bCell = cellOrder(b.cell);
    if (aCell !== bCell) return aCell < bCell ? -1 : 1;
    return (
      a.title.localeCompare(b.title, "en", { sensitivity: "base" }) ||
      a.id.localeCompare(b.id, "en")
    );
  });
}

export function nextSurvey(playlist, id) {
  const index = playlist.findIndex((site) => site.id === id);
  return index >= 0 && playlist.length > 1
    ? playlist[(index + 1) % playlist.length]
    : null;
}
