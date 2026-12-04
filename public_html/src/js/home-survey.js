import { mountScenePlayer } from "./scene-player.js";
import { homeCameraVantage } from "./home-survey-model.js";
import { mountFeaturedTrack } from "./home-survey-track.js";

const video = document.querySelector("[data-home-video]");
video?.querySelector("button").addEventListener("click", () => {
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
  const { siteId, northAzimuthDeg, vantages, featuredTrack, minimumSpeeds } =
    JSON.parse(find("config").textContent);
  const [start, end] = vantages;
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
        northAzimuthDeg,
        fixedCamera: start,
        startPaused: true,
        startSeconds: featuredTrack.start,
        wireframe: true,
        surveyTraffic: true,
        trackSpeedReview: true,
        reviewOutline: true,
        featuredTrackId: featuredTrack.id,
        minimumSpeeds: new Map(minimumSpeeds),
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
  const disposeTracks = mountFeaturedTrack(
    find,
    session,
    featuredTrack,
    signal,
  );
  const stage = find("sticky");
  const header = document.querySelector(".site-header");
  let visible = false;
  let resumePlayback = !debug && !reducedMotion.matches;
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
    if (visible === entry.isIntersecting) return;
    visible = entry.isIntersecting;
    if (visible) {
      if (resumePlayback && !reducedMotion.matches)
        session.playback.setPlaying(true);
    } else {
      resumePlayback = session.playback.snapshot().playing;
      session.playback.setPlaying(false);
    }
  });
  observer.observe(stage);
  window.addEventListener("scroll", syncMotion, { passive: true, signal });
  window.addEventListener("resize", syncMotion, { signal });
  reducedMotion.addEventListener(
    "change",
    () => {
      if (reducedMotion.matches && session.playback.snapshot().playing) {
        resumePlayback = true;
        session.playback.setPlaying(false);
      } else if (!reducedMotion.matches && visible && resumePlayback) {
        session.playback.setPlaying(true);
      }
      syncMotion();
    },
    { signal },
  );
  syncMotion();

  const copy = find("copy-view");
  if (debug) {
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
      disposeTracks();
      session.dispose({ releaseContext: true });
    },
    { signal },
  );
}
