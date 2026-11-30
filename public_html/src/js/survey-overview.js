/**
 * The 3D survey picker on /surveys/: one city overview with a pin per site
 * and the site list beside it. Choosing a site flies the camera to its pin,
 * changes the address without a reload and brings that site's page in, with
 * its 3D player. "← Surveys" (or Back) disposes of the player and flies out.
 *
 * Without WebGL, or when the reader prefers reduced motion, this does not
 * mount: the listing's 2D map and plain links stay. Every row is a real link,
 * and the site pages work on their own, so a failed fetch falls back to an
 * ordinary page load.
 */
import * as THREE from "../vendor/three/three.module.js";
import {
  cityXY,
  lerpPose,
  overviewPose,
  pageURL,
  siteIdFromPath,
  sitePose,
} from "./survey-picker-model.js";
import { initSurveyPage } from "./survey-page.js";
import { SCENE_COLOURS, SCENE_CSS_COLOURS } from "./scene-colours.js";
// Already loaded by the listing for its 2D map; one module instance.
import { readGeoJSONResponse } from "./scene-map.js";

const TONE = {
  under: SCENE_COLOURS.surveyCarSlow,
  over: SCENE_COLOURS.surveyCarFast,
  none: 0x7c8898,
};
const FLIGHT_MS = 1100;

/** Whether the picker should run here at all. */
export function pickerSupported(win = window) {
  if (win.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    return false;
  try {
    const c = win.document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Camera position for a pose: target on the ground, x east, z south. */
function applyPose(camera, pose) {
  const tilt = (pose.tiltDeg * Math.PI) / 180;
  const az = (pose.azimuthDeg * Math.PI) / 180;
  const tx = pose.x;
  const tz = -pose.y;
  camera.position.set(
    tx + pose.distance * Math.sin(tilt) * Math.sin(az),
    pose.distance * Math.cos(tilt),
    tz + pose.distance * Math.sin(tilt) * Math.cos(az),
  );
  camera.lookAt(tx, 0, tz);
}

async function loadCoastline(url) {
  if (!url) return [];
  try {
    const geo = await readGeoJSONResponse(await fetch(url));
    const rings = [];
    for (const f of geo.features ?? []) {
      const g = f.geometry;
      if (!g) continue;
      const polys =
        g.type === "Polygon"
          ? [g.coordinates]
          : g.type === "MultiPolygon"
            ? g.coordinates
            : g.type === "LineString"
              ? [[g.coordinates]]
              : g.type === "MultiLineString"
                ? [g.coordinates]
                : [];
      for (const poly of polys) for (const ring of poly) rings.push(ring);
    }
    return rings;
  } catch {
    return [];
  }
}

export async function mountSurveyPicker(root, options) {
  const { sites, prefix = "/", coastlineURL } = options;
  const canvas = root.querySelector("canvas");
  const labels = root.querySelector("[data-picker-labels]");
  const list = root.querySelector("[data-picker-list]");
  const search = root.querySelector("[data-picker-search]");
  const main = root.closest("main") ?? document.body;
  const listing = document.querySelector("[data-survey-list]");
  const pageTitle = document.title;
  const byId = new Map(sites.map((s) => [s.id, s]));
  const listingURL = pageURL(prefix, "/surveys/");

  root.hidden = false;
  document.documentElement.classList.add("sv-picker-on");

  // --- scene ---------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_CSS_COLOURS.canvas ?? "#07090c");
  scene.fog = new THREE.Fog(scene.background, 9000, 24000);
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 60000);

  const grid = new THREE.GridHelper(24000, 48, 0x1a2f3b, 0x122029);
  scene.add(grid);

  const coast = new THREE.Group();
  scene.add(coast);
  void loadCoastline(coastlineURL).then((rings) => {
    const material = new THREE.LineBasicMaterial({ color: 0x3a5a6a });
    for (const ring of rings) {
      const pts = ring.map(([lon, lat]) => {
        const { x, y } = cityXY(lat, lon);
        return new THREE.Vector3(x, 1, -y);
      });
      coast.add(
        new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material),
      );
    }
    render();
  });

  const pins = new THREE.Group();
  scene.add(pins);
  const pinMeshes = [];
  const headGeometry = new THREE.SphereGeometry(42, 16, 12);
  const ringGeometry = new THREE.RingGeometry(70, 86, 32);
  for (const site of sites) {
    const colour = TONE[site.tone] ?? TONE.none;
    const group = new THREE.Group();
    group.position.set(site.x, 0, -site.y);
    const h = Math.max(site.height, 60);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 6, h, 8),
      new THREE.MeshBasicMaterial({
        color: colour,
        transparent: true,
        opacity: 0.55,
      }),
    );
    stem.position.y = h / 2;
    const head = new THREE.Mesh(
      headGeometry,
      new THREE.MeshBasicMaterial({ color: colour }),
    );
    head.position.y = h;
    const ring = new THREE.Mesh(
      ringGeometry,
      new THREE.MeshBasicMaterial({
        color: colour,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 2;
    group.add(stem, head, ring);
    for (const m of [stem, head]) {
      m.userData.site = site;
      pinMeshes.push(m);
    }
    group.userData = { site, head, ring };
    pins.add(group);
  }

  // The overview frames every pin; a narrow screen pulls the camera back
  // so the city's width still fits.
  const frame = overviewPose(sites);
  let home = { ...frame };
  let pose = { ...home };
  function fitHome(aspect) {
    home = {
      ...frame,
      distance: frame.distance * Math.max(1, 1.25 / Math.max(aspect, 0.1)),
    };
  }
  let hovered = null;

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitHome(camera.aspect);
    if (view === "overview" && !flight) pose = { ...home };
    render();
  }

  const projected = new THREE.Vector3();
  function render() {
    applyPose(camera, pose);
    // Centre the view on the part the list does not cover: right of it on a
    // wide screen, above it where it is a bottom sheet.
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const panel = list?.closest(".sv-picker3d__list");
    const k = (pose.shift ?? 0) * 0.5;
    const side = panel && panel.offsetHeight >= h * 0.8;
    const dx = panel && side ? -k * (panel.offsetWidth + 20) : 0;
    const dy = panel && !side ? k * (panel.offsetHeight + 8) : 0;
    if (dx || dy) camera.setViewOffset(w, h, dx, dy, w, h);
    else camera.clearViewOffset();
    for (const g of pins.children) {
      const on = g.userData.site.id === hovered;
      g.userData.head.scale.setScalar(on ? 1.5 : 1);
      g.userData.ring.material.opacity = on ? 0.9 : 0.45;
    }
    renderer.render(scene, camera);
    placeLabel();
  }

  function placeLabel() {
    if (!labels) return;
    const site = hovered ? byId.get(hovered) : null;
    if (!site) {
      labels.hidden = true;
      return;
    }
    projected.set(site.x, Math.max(site.height, 60) + 60, -site.y);
    projected.project(camera);
    labels.hidden = false;
    labels.style.left = `${((projected.x + 1) / 2) * canvas.clientWidth}px`;
    labels.style.top = `${((1 - projected.y) / 2) * canvas.clientHeight}px`;
    labels.querySelector("[data-label-title]").textContent = site.title;
    labels.querySelector("[data-label-meta]").textContent =
      site.p50 == null
        ? "Median speed unavailable"
        : `P50 ${site.p50.toFixed(1)} mph${site.date ? ` · ${site.date}` : ""}`;
  }

  function setHover(id) {
    if (hovered === id) return;
    hovered = id;
    for (const row of list?.querySelectorAll("[data-picker-site]") ?? [])
      row.toggleAttribute("data-hover", row.dataset.pickerSite === id);
    canvas.style.cursor = id && byId.get(id)?.opens ? "pointer" : "";
    render();
  }

  // --- flight --------------------------------------------------------------
  let flight = null;
  function fly(to, ms = FLIGHT_MS) {
    const from = { ...pose };
    const start = performance.now();
    if (flight) cancelAnimationFrame(flight.raf);
    return new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - start) / ms);
        pose = lerpPose(from, to, t);
        render();
        if (t < 1) flight = { raf: requestAnimationFrame(step) };
        else {
          flight = null;
          resolve();
        }
      };
      flight = { raf: requestAnimationFrame(step) };
    });
  }

  // --- pointer -------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function siteAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(
      ((clientX - r.left) / r.width) * 2 - 1,
      -((clientY - r.top) / r.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(pinMeshes, false)[0];
    return hit?.object.userData.site ?? null;
  }
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, az: pose.azimuthDeg, moved: false };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (drag && view === "overview" && !flight) {
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 3) drag.moved = true;
      if (drag.moved) {
        pose = { ...pose, azimuthDeg: drag.az - dx * 0.25 };
        render();
        return;
      }
    }
    if (view === "overview") setHover(siteAt(e.clientX, e.clientY)?.id ?? null);
  });
  canvas.addEventListener("pointerup", (e) => {
    const wasDrag = drag?.moved;
    drag = null;
    if (wasDrag || view !== "overview") return;
    const site = siteAt(e.clientX, e.clientY);
    if (site?.opens) void open(site).then(settle);
  });
  canvas.addEventListener("pointerleave", () => {
    drag = null;
    setHover(null);
  });

  // --- list ----------------------------------------------------------------
  for (const row of list?.querySelectorAll("[data-picker-site]") ?? []) {
    const id = row.dataset.pickerSite;
    row.addEventListener("pointerenter", () => setHover(id));
    row.addEventListener("pointerleave", () => setHover(null));
    row.addEventListener("focusin", () => setHover(id));
    const link = row.querySelector("a");
    link?.addEventListener("click", (e) => {
      const site = byId.get(id);
      if (!site?.opens || e.metaKey || e.ctrlKey || e.shiftKey || e.button)
        return;
      e.preventDefault();
      void open(site).then(settle);
    });
  }
  search?.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    for (const row of list?.querySelectorAll("[data-picker-site]") ?? []) {
      const site = byId.get(row.dataset.pickerSite);
      row.hidden = Boolean(
        q &&
        !`${site?.title ?? ""} ${site?.cell ?? ""}`.toLowerCase().includes(q),
      );
    }
  });

  // --- site view -----------------------------------------------------------
  let view = "overview";
  let current = null; // { site, container, handle }
  let opening = 0;

  async function open(site, { push = true } = {}) {
    if (view !== "overview") return;
    view = "flying";
    const token = ++opening;
    setHover(null);
    const url = pageURL(prefix, site.page);
    if (push) history.pushState({ surveySite: site.id }, "", url);
    root.classList.add("sv-picker3d--leaving");
    const page = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.text();
    });
    const [html] = await Promise.all([
      page.catch(() => null),
      fly(sitePose(site)),
    ]);
    if (token !== opening) return;
    if (html === null) {
      location.assign(url);
      return;
    }
    const doc = new DOMParser().parseFromString(html, "text/html");
    const pageEl = doc.querySelector("[data-survey-page]");
    if (!pageEl) {
      location.assign(url);
      return;
    }
    const container = document.createElement("div");
    container.className = "sv-picker-site";
    container.dataset.pickerSiteView = site.id;
    // The site template's own styles sit beside its markup, not in it; they
    // leave with the container on the way back out.
    for (const style of doc.querySelectorAll("main style"))
      container.append(document.adoptNode(style));
    container.append(document.adoptNode(pageEl));
    for (const id of ["survey-data", "survey-player-config"]) {
      const el = doc.getElementById(id);
      if (el) container.append(document.adoptNode(el));
    }
    root.hidden = true;
    if (listing) listing.hidden = true;
    main.prepend(container);
    document.title = doc.title || pageTitle;
    window.scrollTo(0, 0);
    // The breadcrumb flies back out instead of loading the listing again. It
    // goes to the listing's address rather than back one step: in-page links
    // (Distribution, Data & methods) add history entries of their own.
    container.querySelector(".sv-crumb a")?.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      history.pushState({ surveySite: null }, "", listingURL);
      follow();
    });
    const teardownPage = initSurveyPage(
      container.querySelector("[data-survey-page]"),
    );
    const { mountSurveySite } = await import("./survey-site.js");
    const handle = await mountSurveySite(document, undefined, "");
    current = { site, container, handle, teardownPage };
    view = "site";
    container.querySelector("h1")?.focus?.({ preventScroll: true });
  }

  async function close() {
    if (view !== "site" || !current) return;
    view = "flying";
    const { site, container, handle, teardownPage } = current;
    current = null;
    handle?.dispose?.();
    teardownPage?.();
    container.remove();
    if (listing) listing.hidden = false;
    root.hidden = false;
    root.classList.remove("sv-picker3d--leaving");
    document.title = pageTitle;
    window.scrollTo(0, 0);
    resize();
    pose = sitePose(site);
    await fly(home);
    view = "overview";
    list
      ?.querySelector(`[data-picker-site="${CSS.escape(site.id)}"] a`)
      ?.focus({ preventScroll: true });
  }

  // Follow the address. Back or Forward pressed mid-flight waits for the
  // flight to end, then catches up with wherever the address has got to.
  let behind = false;
  function follow() {
    if (view === "flying") {
      behind = true;
      return;
    }
    const id = siteIdFromPath(location.pathname, prefix);
    if (!id && view === "site") void close().then(settle);
    else if (id && view === "overview") {
      const site = byId.get(id);
      if (site?.opens) void open(site, { push: false }).then(settle);
      else location.reload();
    } else if (id && view === "site" && current?.site.id !== id)
      void close().then(follow);
  }
  function settle() {
    if (!behind) return;
    behind = false;
    follow();
  }
  window.addEventListener("popstate", follow);
  history.replaceState({ surveySite: null }, "");

  window.addEventListener("resize", resize);
  resize();
  return {
    open: (id) => open(byId.get(id)),
    close,
    state: () => view,
  };
}
