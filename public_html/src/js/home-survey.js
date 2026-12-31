import { mountScenePlayer } from "./scene-player.js";
import { readLanePalette } from "./lane-palette.js";
import {
  HOME_MINIMUM_TRACK_SECONDS,
  homeCameraVantage,
  isShortHomeTrack,
} from "./home-survey-model.js";
import { mountFeaturedTrack } from "./home-survey-track.js";
import { mountMarinaCrosswalkExtents } from "./marina-crosswalk-extents.js";
import { marinaCrosswalkPaint } from "./marina-review-editor.js";
import { marinaHomepageTrackReview } from "./marina-track-review.js";
import {
  MARINA_MINIMUM_BOUNDARY_COLOUR,
  marinaMinimumBoundary,
} from "./marina-stop-lanes.js";

const video = document.querySelector("[data-home-video]");
video?.querySelector("button")?.addEventListener("click", () => {
  const player = video.querySelector("template").content.cloneNode(true);
  video.replaceChildren(player);
  video.querySelector("iframe").focus();
});

const root = document.querySelector("[data-home-survey]");
if (root) void mountHomeSurvey(root);

async function mountHomeSurvey(root) {
  const find = (name) => root.querySelector(`[data-home-${name}]`);
  const canvas = find("canvas");
  const status = find("status");
  const loading = find("loading");
  const panel = find("google");
  const params = new URLSearchParams(location.search);
  const lanePalette = readLanePalette(params);
  const debug = params.get("debug") === "true" || params.has("debug-true");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const {
    siteId,
    northAzimuthDeg,
    vantages,
    featuredTrack,
    openingTracks,
    speedMilestones,
    trackCards: cards,
  } = JSON.parse(find("config").textContent);
  const [start] = vantages;
  root.style.setProperty(
    "--home-scroll-travel",
    `${1000 * (vantages.length - 1)}px`,
  );
  const trackCards = new Map(cards);
  let minimumTrailSeconds = HOME_MINIMUM_TRACK_SECONDS;
  let previewShortTrails = false;
  let tracks;
  const { assets, replayAssets } = root.dataset;
  if (debug) {
    root.classList.add("home-survey--debug");
    canvas.tabIndex = 0;
  }

  let session;
  try {
    session = await mountScenePlayer({
      canvas,
      manifestURL: `${replayAssets}/manifest.json`,
      ui: {
        siteId,
        lanePalette,
        reviewFrameFor: marinaHomepageTrackReview,
        fullRateTrailMode: "hold",
        northAzimuthDeg,
        fixedCamera: start,
        startPaused: true,
        startSeconds: (openingTracks[0] ?? featuredTrack).start,
        wireframe: true,
        surveyTraffic: true,
        crosswalkPaint: marinaCrosswalkPaint(),
        reviewOutline: true,
        featuredTrackId: featuredTrack.id,
        speedMilestones,
        neutralNearZeroCue: true,
        trackCards,
        trackBoxYaw: (id) => trackCards.get(String(id))?.[4],
        trackDisplay(id) {
          if (isShortHomeTrack(trackCards.get(String(id)), minimumTrailSeconds))
            return previewShortTrails ? "highlight" : "hide";
        },
        onTrackCard: (id) => tracks?.select(id),
        cameraDebug: debug ? find("debug") : null,
        backgroundURL: `${assets}/background/background.json.gz`,
        vectorsURL: `${assets}/vectors/vectors.geojson.gz`,
        labelLayer: find("labels"),
        status,
        loading,
        scenery: panel
          ? {
              panel,
              toggle: find("google-toggle"),
              status: find("google-status"),
              creditBar: find("credits"),
              placementURL: `${assets}/placement.json`,
              defaultVisible: true,
            }
          : null,
      },
    });
  } catch {
    loading.hidden = true;
    status.textContent = "The 3D replay is unavailable in this browser.";
    status.hidden = false;
    return;
  }

  const controller = new AbortController();
  if (lanePalette) {
    const { mountLanePicker } = await import("./lane-picker.js");
    const template = find("palette");
    template.replaceWith(template.content.cloneNode(true));
    const drawer = root.querySelector(".lp-drawer");
    drawer.open = matchMedia("(min-width: 960px)").matches;
    mountLanePicker(drawer, lanePalette, session.setLanePalette);
  }
  const { signal } = controller;
  tracks = mountFeaturedTrack(
    find,
    session,
    featuredTrack,
    openingTracks,
    trackCards,
    signal,
  );
  connectTrackPicking(canvas, session.interaction, tracks.select, signal);
  const stage = find("sticky");
  const header = document.querySelector(".site-header");
  let redraw = 0;
  let lastProgress;

  function syncMotion() {
    root.classList.toggle(
      "home-survey--scroll",
      !debug && !reducedMotion.matches,
    );
    if (debug || redraw) return;
    redraw = requestAnimationFrame(() => {
      redraw = 0;
      const travel = root.clientHeight - stage.offsetHeight;
      const top = header?.offsetHeight ?? 0;
      const progress =
        !reducedMotion.matches && travel > 0
          ? Math.max(
              0,
              Math.min(1, (top - root.getBoundingClientRect().top) / travel),
            )
          : 0;
      if (progress !== lastProgress) {
        session.setCameraView(homeCameraVantage(vantages, progress));
        lastProgress = progress;
      }
    });
  }

  const observer = new IntersectionObserver(([entry]) => {
    tracks.setVisible(entry.isIntersecting);
  });
  observer.observe(stage);
  const bounds = stage.getBoundingClientRect();
  tracks.setVisible(bounds.bottom > 0 && bounds.top < window.innerHeight);
  window.addEventListener("scroll", syncMotion, { passive: true, signal });
  window.addEventListener("resize", syncMotion, { signal });
  reducedMotion.addEventListener("change", syncMotion, { signal });
  syncMotion();

  session.interaction.setRegions([
    { corners: marinaMinimumBoundary, colour: MARINA_MINIMUM_BOUNDARY_COLOUR },
  ]);
  if (debug) {
    mountMarinaCrosswalkExtents(
      find("crosswalk-debug"),
      session.interaction,
      signal,
    );
    const cutoff = find("trail-cutoff");
    const preview = find("trail-preview");
    const trailSummary = find("trail-summary");
    cutoff.value = minimumTrailSeconds;
    preview.checked = false;
    function syncTrailControls() {
      minimumTrailSeconds = cutoff.valueAsNumber;
      previewShortTrails = preview.checked;
      let affected = 0;
      for (const track of trackCards.values())
        if (isShortHomeTrack(track, minimumTrailSeconds)) affected++;
      const noun = affected === 1 ? "track" : "tracks";
      trailSummary.textContent = `${minimumTrailSeconds} s · ${affected.toLocaleString()} ${noun} ${previewShortTrails ? "flagged" : "filtered"}`;
      session.interaction.refreshTracks();
    }
    cutoff.addEventListener("input", syncTrailControls, { signal });
    preview.addEventListener("change", syncTrailControls, { signal });
    syncTrailControls();
    find("trail-controls").hidden = false;

    const copy = find("copy-view");
    find("minimum-box").textContent = marinaMinimumBoundary
      .map((point) => `(${point.map((m) => m.toFixed(2)).join(", ")})`)
      .join(" · ");
    copy.addEventListener(
      "click",
      async () => {
        const value = find("debug").querySelector("[data-camera-view]");
        value.select();
        try {
          await navigator.clipboard.writeText(value.value);
          copy.textContent = "Camera view copied";
        } catch {
          copy.textContent = "Copy selected camera view";
        }
      },
      { signal },
    );
  }
  window.addEventListener(
    "pagehide",
    (event) => {
      if (event.persisted) return;
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(redraw);
      tracks.dispose();
      session.dispose({ releaseContext: true });
    },
    { signal },
  );
}

function connectTrackPicking(canvas, interaction, select, signal) {
  const scene = canvas.parentElement;
  const pick = (x, y) =>
    interaction.trackAt(x, y, { includeOutlineBoxes: true });
  const moved = (event, point) =>
    Math.hypot(event.clientX - point.x, event.clientY - point.y) > 6;
  let press;
  let hoverPoint;
  let hoverFrame = 0;
  let lastSample = -Infinity;
  let lastHit = -Infinity;

  function clearHover() {
    hoverPoint = undefined;
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    lastSample = lastHit = -Infinity;
    interaction.setHoverTrack(null);
  }

  function sampleHover(now) {
    if (now - lastSample >= 65) {
      lastSample = now;
      const { x, y } = hoverPoint;
      const target = document.elementFromPoint(x, y);
      const id =
        target?.closest(".scene-label")?.dataset.trackId ??
        (target === canvas ? pick(x, y) : null);
      if (id != null) {
        lastHit = now;
        interaction.setHoverTrack(id);
      } else if (now - lastHit >= 110) {
        // Bridge the few pixels between the box and its speed button.
        interaction.setHoverTrack(null);
      }
    }
    hoverFrame = requestAnimationFrame(sampleHover);
  }

  canvas.addEventListener(
    "pointerdown",
    (event) => {
      press =
        event.isPrimary && event.button === 0
          ? { id: event.pointerId, x: event.clientX, y: event.clientY }
          : null;
    },
    { signal },
  );
  scene.addEventListener(
    "pointermove",
    (event) => {
      if (press?.id === event.pointerId && moved(event, press)) press = null;
      if (event.pointerType === "touch" || event.buttons) {
        clearHover();
        return;
      }
      hoverPoint = { x: event.clientX, y: event.clientY };
      if (!hoverFrame) hoverFrame = requestAnimationFrame(sampleHover);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (event) => {
      const tap = press?.id === event.pointerId && !moved(event, press);
      press = null;
      if (!tap) return;
      const id = pick(event.clientX, event.clientY);
      if (id != null) void select(String(id));
    },
    { signal },
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      press = null;
      clearHover();
    },
    { signal },
  );
  scene.addEventListener("pointerleave", clearHover, { signal });
  signal.addEventListener("abort", clearHover, { once: true });
}
