import { mountScenePlayer } from "./scene-player.js";
import {
  HOME_MINIMUM_TRAIL_SECONDS,
  homeCameraVantage,
  isShortHomeTrail,
} from "./home-survey-model.js";
import { mountFeaturedTrack } from "./home-survey-track.js";
import { marinaTrackReview } from "./marina-track-review.js";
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
  const debug = params.get("debug") === "true" || params.has("debug-true");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const {
    siteId,
    northAzimuthDeg,
    vantages,
    featuredTrack,
    trackCards: cards,
  } = JSON.parse(find("config").textContent);
  const [start, end] = vantages;
  const trackCards = new Map(cards);
  let minimumTrailSeconds = HOME_MINIMUM_TRAIL_SECONDS;
  let previewShortTrails = false;
  let tracks;
  const { assets } = root.dataset;
  if (debug) {
    root.classList.add("home-survey--debug");
    canvas.tabIndex = 0;
  }

  let session;
  try {
    session = await mountScenePlayer({
      canvas,
      manifestURL: `${assets}/manifest.json`,
      ui: {
        siteId,
        reviewFrameFor: marinaTrackReview,
        northAzimuthDeg,
        fixedCamera: start,
        startPaused: true,
        startSeconds: featuredTrack.start,
        wireframe: true,
        surveyTraffic: true,
        trackSpeedReview: true,
        reviewOutline: true,
        featuredTrackId: featuredTrack.id,
        trackCards,
        trailDisplay(id) {
          if (isShortHomeTrail(trackCards.get(String(id)), minimumTrailSeconds))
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
              clickThrough: true,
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
  const { signal } = controller;
  tracks = mountFeaturedTrack(find, session, featuredTrack, trackCards, signal);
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
        session.setCameraView(homeCameraVantage(start, end, progress));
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
        if (isShortHomeTrail(track, minimumTrailSeconds)) affected++;
      const noun = affected === 1 ? "track" : "tracks";
      trailSummary.textContent = `${minimumTrailSeconds} s · ${affected.toLocaleString()} ${noun} ${previewShortTrails ? "flagged" : "filtered"}`;
      session.interaction.refreshTrails();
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
