/**
 * Mounts a survey site page's 3D player from the page's own markup and its
 * player config (`#survey-player-config`). The site page calls it once at
 * load; the survey picker calls it after swapping a site page in without a
 * reload, and disposes of it on the way back out.
 */
import legacyMarinaGeometry from "./marina-review-geometry.js";
import { mountScenePlayer } from "./scene-player.js";
import { sceneDevRequested } from "./scene-dev.js";
import {
  mountReplaySource,
  surveyReplaySource,
} from "./scene-replay-source.js";
import { marinaTrackReview } from "./marina-track-review.js";
import {
  marinaReviewRegions,
  mountMarinaReviewEditor,
} from "./marina-review-editor.js";
import { mountStopReview } from "./survey-stop-review.js";
import { parseCaptureParams } from "./scene-capture.js";
import { lensWheelHint, readSurveyState } from "./survey-page.js";

function surveyElement(root, id) {
  return root.querySelector(`#${id}, [data-survey-staged-id="${id}"]`);
}

/** The player config embedded by scene.njk, or null. */
export function readPlayerConfig(doc = document) {
  const el = surveyElement(doc, "survey-player-config");
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "null");
  } catch {
    return null;
  }
}

/**
 * Asset base for a recording: the site prefix joined to the recording's
 * assets path, without doubling the slash between them.
 */
export function assetsBase(prefix, assetsUrl) {
  return `${prefix ?? "/"}${String(assetsUrl ?? "").replace(/^\//, "")}`;
}

export function cameraDebugRequested(params) {
  return params.get("debug") === "true" || params.has("debug-true");
}

/**
 * Mounts the player for the recording the address names. Resolves to a
 * handle whose dispose() stops playback and releases the renderer, or to
 * null when nothing is mounted (no playback, or recordings being compared).
 */
export async function mountSurveySite(
  doc = document,
  config = readPlayerConfig(doc),
  search = location.search,
  { staged = false, onEnd } = {},
) {
  if (!config) return null;
  const byId = (id) => surveyElement(doc, id);
  // The player shows the selected recording, and stays unloaded while
  // recordings are being compared (the evidence section is hidden then).
  const survey = readSurveyState(byId("survey-data"), search);
  if (!survey.recording) return null;
  const base = assetsBase(config.prefix, survey.recording.assetsUrl);
  const status = byId("scene-status");
  const params = new URLSearchParams(search);
  const captureView = parseCaptureParams(params);
  const anglePreview =
    params.get("angle-preview") === "1" && window.parent !== window;
  const cameraDebug = !anglePreview && cameraDebugRequested(params);
  const isMarina = config.siteId === "marina-broderick";
  const replayDebug =
    !captureView && !anglePreview && (cameraDebug || sceneDevRequested(search));
  const featured = config.featuredTrack;
  const hasPair = isMarina && base.endsWith("/assets");
  const source = surveyReplaySource(
    params,
    replayDebug && hasPair,
    cameraDebug ? "stride-1" : "published",
  );
  const sourcePanel = replayDebug ? byId("scene-replay-source") : null;
  const debugBase = source.path
    ? new URL("../", new URL(`${base}/`, location.href)).href
    : null;
  const tracksBase = debugBase ? `${debugBase}${source.path}` : base;
  const reviewedRecording =
    !source.path && featured?.assets === survey.recording.assetsUrl;
  const granny =
    !captureView &&
    !anglePreview &&
    reviewedRecording &&
    featured?.id === params.get("track")
      ? featured
      : null;
  const reviewedBoxYaws = reviewedRecording
    ? new Map(config.marinaBoxYaws)
    : null;
  if (anglePreview)
    document.documentElement.classList.add("scene-angle-preview");

  // The point-cloud switches belong to recordings that have a clip.
  const hasClip = !source.path && Boolean(survey.recording.hasPointCloud);
  for (const id of ["scene-lidar", "scene-loop-opening"]) {
    const label = byId(id)?.closest("label");
    if (label) label.hidden = !hasClip;
  }

  if (survey.compare || !survey.recording.hasPlayback) return null;
  const startPaused = replayDebug && params.get("replay-paused") === "1";
  const rate = byId("scene-rate");
  const savedRate = replayDebug ? params.get("replay-rate") : null;
  const fullRateSource =
    source.mode === "stride-1" || source.mode === "interpolated";
  const replayRate = savedRate ?? (fullRateSource ? "1" : null);
  if (
    rate &&
    Array.from(rate.options).some((option) => option.value === replayRate)
  )
    rate.value = replayRate;
  try {
    const canvas = byId("scene-canvas");
    const preview = canvas?.dataset?.laneTools
      ? (await import(canvas.dataset.laneTools)).lanePreview(params)
      : null;
    const session = await mountScenePlayer({
      canvas,
      manifestURL: `${tracksBase}/manifest.json`,
      pointCloudManifestURL: hasClip ? `${base}/clip/manifest.json` : null,
      ui: {
        siteId: config.siteId,
        laneColour: preview?.colour,
        fullRateTrailMode: source.path
          ? source.mode === "interpolated"
            ? "linear"
            : "hold"
          : !captureView && !anglePreview
            ? params.get("trail")
            : null,
        showSourceDiagnostics: replayDebug,
        reviewFrameFor: marinaTrackReview,
        trackBoxYaw: reviewedBoxYaws
          ? (id) => reviewedBoxYaws.get(String(id))
          : undefined,
        orbitPreview: anglePreview,
        startPaused,
        startSeconds:
          replayDebug && params.has("replay-time")
            ? Number(params.get("replay-time"))
            : granny?.start,
        featuredTrackId: granny?.id,
        orbitCircuitSeconds: config.orbitCircuitSeconds,
        orbitDistanceM: captureView ? null : config.orbitDistanceM,
        compass: byId("scene-compass"),
        cameraDebug: cameraDebug ? byId("scene-camera-debug") : null,
        devPanel: byId("scene-dev"),
        backgroundURL: `${base}/background/background.json.gz`,
        // The scene's named viewpoints and its reviewed flight elevation.
        vantagesURL: survey.recording.hasVantages
          ? `${base}/vantages.json`
          : null,
        orbitElevationDeg: config.orbitElevationDeg ?? null,
        // Two angles the operator measured, either of which may be absent.
        // gridAzimuthDeg turns the ground grid onto this junction's street
        // grid; northAzimuthDeg says where true north lies. They are separate
        // measurements: one is a property of the street, the other of how the
        // tripod was set down, and neither follows from the other.
        gridAzimuthDeg: config.gridAzimuthDeg ?? null,
        northAzimuthDeg: config.northAzimuthDeg ?? null,
        labelLayer: anglePreview ? null : byId("scene-labels"),
        // The scene fills the first screen, so a plain wheel scrolls the
        // page and Ctrl/⌘ + wheel zooms, except in full screen.
        wheelZoomNeedsModifier: () => !document.fullscreenElement,
        onWheelPassed: lensWheelHint(doc),
        timelineURL: anglePreview
          ? null
          : `${tracksBase}/part-000/timeline.json`,
        timelineCanvas: byId("scene-timeline"),
        timelineDarkTheme: true,
        surveyTraffic: true,
        vehicleTimelineBands: source.path
          ? undefined
          : survey.recording.vehicleTimelineBands,
        reviewOutline: !anglePreview,
        trackTimelineBands: source.path
          ? undefined
          : survey.recording.trackTimelineBands,
        timelineKey: byId("scene-timeline-key"),
        followingStats: byId("scene-following-metrics"),
        lidarToggle: hasClip ? byId("scene-lidar") : null,
        boxesToggle: byId("scene-boxes"),
        trailsToggle: byId("scene-trails"),
        backgroundToggle: byId("scene-background"),
        gridToggle: byId("scene-grid"),
        // Present only where the site's pose is accepted; the player hides
        // the switch again if the file cannot be read.
        vectorsURL: survey.recording.hasVectors
          ? `${base}/vectors/vectors.geojson.gz`
          : null,
        vectorsToggle: byId("scene-vectors"),
        lanesToggle: byId("scene-lanes"),
        fallbackCrosswalks: isMarina
          ? legacyMarinaGeometry.crosswalks
          : undefined,
        allowCrosswalkPreview: cameraDebug && !source.path && !isMarina,
        requestedCrosswalk: replayDebug ? params.get("crosswalk") : null,
        requestedCrosswalkView: params.get("crosswalk-view"),
        crosswalkToggle: byId("scene-crosswalks"),
        approachKeys: survey.recording.approachProfile?.groups.map(
          ({ key }) => key,
        ),
        scenery:
          config.googleScenery && !captureView
            ? {
                useLocalHeight:
                  cameraDebug &&
                  !source.path &&
                  params.get("scenery-height") === "geoid18",
                placementURL: `${base}/placement.json`,
                panel: byId("scene-scenery"),
                cameraSelect: byId("scene-scenery-camera"),
                toggle: byId("scene-google-imagery"),
                cornerToggle: byId("scene-google-corner"),
                cornerDivider: byId("scene-google-corner-divider"),
                cutawayToggle: byId("scene-google-cutaway"),
                cutawayDefaultOn: config.cutawayDefaultOn === true,
                revoke: byId("scene-scenery-revoke"),
                creditBar: byId("scene-scenery-credits"),
                status: byId("scene-scenery-status"),
                controlPointsToggle: byId("scene-control-points"),
              }
            : undefined,
        openingLoopToggle: hasClip ? byId("scene-loop-opening") : null,
        flyToggle: anglePreview ? null : byId("scene-fly"),
        flyTip: byId("scene-fly-tip"),
        captureView: byId("scene-capture"),
        captureOutput: byId("scene-capture-out"),
        playToggle: byId("scene-play"),
        chaseLimitNotice: byId("scene-chase-limit"),
        clock: byId("scene-clock"),
        duration: byId("scene-duration"),
        rate,
        stats: byId("scene-stats"),
        speedStats: byId("scene-speed"),
        generatorVersions: doc.querySelectorAll(
          "[data-scene-generator-version]",
        ),
        gapWarning: byId("scene-gap-warning"),
        status,
        loading: byId("scene-loading"),
      },
      capture: captureView != null || anglePreview,
      staged,
      onEnd,
    });
    if (anglePreview) {
      window.sceneAnglePreview = {
        elevationDeg: session.orbitPreview.elevationDeg,
        setElevation: session.orbitPreview.setElevation,
        setScenerySession(scenerySession) {
          document.documentElement.classList.toggle(
            "scene-angle-imagery",
            Boolean(scenerySession),
          );
          session.orbitPreview.setScenerySession(scenerySession);
        },
      };
      window.parent.postMessage("scene-angle-ready", location.origin);
    } else if (captureView) await session.capture.applyView(captureView);
    // Speed-band highlighting (connectSpeedBands in survey-page.js) stays off
    // until the tracker splits fewer tracks: a highlight would single out
    // fragments as if they were whole vehicles.
    const marinaReview = isMarina && !captureView && !anglePreview;
    if (marinaReview)
      session.interaction.setRegions(
        marinaReviewRegions(undefined, { showCrosswalks: false }),
      );
    const marinaEditor = byId("scene-marina-review");
    let disposeMarinaEditor;
    if (
      marinaEditor &&
      marinaReview &&
      reviewedRecording &&
      (cameraDebug || !byId("scene-dev").hidden)
    ) {
      marinaEditor.hidden = false;
      disposeMarinaEditor = mountMarinaReviewEditor(
        marinaEditor,
        `${base}/review-intensity.png`,
        session.interaction,
      );
    }
    const disposeSource = sourcePanel
      ? mountReplaySource(sourcePanel, {
          mode: source.mode,
          hasPair,
          playback: session.playback,
        })
      : null;
    const disposeStopReview =
      !captureView && !anglePreview
        ? mountStopReview(doc, session, {
            initialTrackId: granny?.id,
            featuredTrackId: reviewedRecording ? featured.id : undefined,
            scoredSite: isMarina && reviewedRecording,
            reviewedEncounter: reviewedRecording
              ? config.reviewedEncounter
              : null,
          })
        : null;
    if (granny && !staged && !startPaused) session.playback.setPlaying(true);
    return {
      session,
      dispose() {
        disposeSource?.();
        disposeMarinaEditor?.();
        if (marinaEditor) marinaEditor.hidden = true;
        disposeStopReview?.();
        session.dispose?.({ releaseContext: true });
      },
    };
  } catch (err) {
    const loading = byId("scene-loading");
    if (loading) loading.hidden = true;
    const message = err?.message ?? "The survey could not be loaded.";
    if (status) {
      status.textContent = message;
      status.hidden = false;
    }
    if (sourcePanel) {
      mountReplaySource(sourcePanel, {
        mode: source.mode,
        hasPair,
        loadError: message,
      });
    }
    return null;
  }
}
