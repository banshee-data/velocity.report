import { sceneFade, sceneRangeOpacity } from "./scene-fade.js";
import { minimumPopupOpacity } from "./home-survey-model.js";
import {
  sceneTrackLabel,
  followingLabel,
  gapBand,
  followingRelationships,
  renderFollowingStats,
  followingScopeAt,
  followingScopePeriods,
} from "./scene-following.js";
// Three.js player for velocity.report scene exports.
//
// Renders tracked road users as oriented boxes with client-side trails, and
// drives playback from the recorded frame timestamps. It owns rendering only;
// fetching, decoding and seeking live in scene-reader.js.

import { northOverhead, updateCompass } from "./scene-compass.js";
import { mountSceneDev } from "./scene-dev.js";
import * as THREE from "../vendor/three/three.module.js";
import {
  ChunkUnavailableError,
  SceneSession,
  SceneError,
} from "./scene-reader.js";
import {
  mountCrosswalkPreview,
  previewMesh,
  vectorsHash,
} from "./scene-crosswalk-preview.js";
import { crossingView, mountCrosswalkView } from "./scene-crosswalk-view.js";
import { createSceneCamera } from "./scene-camera.js";
import { renderSceneSpeedStats } from "./scene-speed-stats.js";
import { createTimelineStrip } from "./scene-timeline.js";
import { createSceneFlight, isOrbitElevation } from "./scene-flight.js";
import {
  orbitSpeed,
  orbitTimeToPhase,
  surveyBearingOffset,
  surveyOrbitAzimuth,
} from "./survey-transit-model.js";
import {
  advanceSceneClock,
  createPlaybackWallClock,
  autoplayScene,
  pointCloudOverlayOpacity,
  sceneGeneratorVersions,
  sceneLoopDuration,
  sceneSkipTarget,
  sceneSourcesAlign,
} from "./scene-playback.js";
import {
  SCENE_COLOURS,
  SCENE_CSS_COLOURS,
  sceneTrackColour,
} from "./scene-colours.js";
import { MPS_TO_MPH, formatSurveyTrackId } from "./survey-model.js";
import { SPEED_HARM_HIGH_MPH } from "./speed-harm.js";
import {
  TRACK_SPEED_MARKS,
  formatTrackSpeed,
  observedTrackSpeed,
  replaySampleSpeedBand,
  trackSpeedBand,
} from "./survey-track-speed.js";
import {
  EXTREME_SPEED_PULSE_SECONDS,
  extremeSpeedPulse,
  updateVehicleRibbon,
  vehicleRibbonMaterial,
  groundRibbonSection,
  alignRibbonSection,
  sampleGroundRibbon,
} from "./scene-vehicle-ribbon.js";
import {
  createTrackGrounding,
  createTrackBoxGeometry,
  createTrackBoxMaterials,
  createTrackSpeedBeam,
  placeTrackBox,
  trackBoxAnchor,
  trackBoxSize,
  SPEED_BEAM_STRIPE_SPACING_M,
  TRACK_FILL_OPACITY,
  TRACK_OUTLINE_OPACITY,
} from "./scene-track-box.js";
import {
  SPEED_CAPTION_HOLD_US,
  canJoinNativeTracks,
  consecutiveRotations,
  heldTrackSpeeds,
  interpolateTrackPositions,
  isPredictedSupport,
  trailContinuityKey,
} from "./scene-trail-motion.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";
import {
  createCrosswalkHeight,
  createCrosswalkPaint,
  createGroundGroup,
  createVectorGroup,
  recolourLanes,
  setRoadMarkingsOverImagery,
  loadVectors,
} from "./scene-vectors.js";
import {
  resolveFrameSelector,
  validateView,
  validateCaptureCoordinateFrame,
  applyCapturePose,
} from "./scene-capture.js";

import { createBuildingMask } from "./scene-buildings.js";
import { horizonBasis } from "./scene-horizon.js";
import { marinaDisplayLanes } from "./marina-travel-lanes.js";
import {
  fitReviewedRoad,
  isSavedTravelLane,
  LANE_CLEARANCE_M,
} from "./scene-road-alignment.js";
import { approachKey, pointSegmentDistance } from "./survey-approaches.js";
import {
  laneWindowContains,
  laneWindowsForPart,
} from "./scene-lane-windows.js";

const VEHICLE_RIBBON_OPACITY = 0.9;
const MIN_TRAIL_SPEED_MPS = 1 / MPS_TO_MPH;
// Keep the legacy downward animation at two red stripes per second.
const SPEED_BEAM_DRIFT_MPS = 2 * SPEED_BEAM_STRIPE_SPACING_M;
const EXTREME_BEAM_GREY = 0x8a8a8a;

function belowTrailSpeed(track) {
  return Number.isFinite(track.spd) && track.spd < MIN_TRAIL_SPEED_MPS;
}

// Opacity of boxes outside a highlighted speed band. Low enough that the band
// reads at a glance, high enough that the rest of the traffic stays legible
// as context rather than vanishing.
export const SPEED_BAND_DIM_OPACITY = 0.18;
const TRACK_REVIEW_CONTEXT_OPACITY = 0.7;

/**
 * Track ids per histogram bucket start, from timeline.json's
 * `vehicle_speed.track_peaks`. Each counted car track appears once, in the
 * bucket of its whole-track peak, so a bucket's set is exactly the tracks the
 * histogram counts there. Null when the export predates `track_peaks`: frames
 * carry only the peak so far, which would place a track in a lower bucket
 * until it reached its peak, so there is no honest fallback.
 */
export function speedBandTracks(summary) {
  const peaks = summary?.vehicle_speed?.track_peaks;
  if (!Array.isArray(peaks) || peaks.length === 0) return null;
  const bands = new Map();
  for (const p of peaks) {
    if (typeof p?.id !== "string" || !Number.isFinite(p.start_mph)) continue;
    if (!bands.has(p.start_mph)) bands.set(p.start_mph, new Set());
    bands.get(p.start_mph).add(p.id);
  }
  return bands.size ? bands : null;
}

async function fetchOptionalJSON(url) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Box opacity for one track under the current band selection. */
export function speedBandOpacity(id, members) {
  if (!members) return 1;
  return members.has(id) ? 1 : SPEED_BAND_DIM_OPACITY;
}

// A safety bound on trail buffer growth, not a normal operating size. Five
// seconds of history at typical rotation rates is far under this; it exists
// only so a very long recipe-supplied history window cannot grow a buffer
// unboundedly.
const TRAIL_MAX_POINTS = 2000;

/**
 * One track's position in scene coordinates, lifted just clear of the box base.
 * Survey history and the current box use the same independent ground pose.
 * In other views the recorded z remains the base.
 */
export function sceneTrailPoint(t, pose = null) {
  if (pose) return pose.base.map((v, i) => v + pose.up[i] * 0.05);
  const [x, y] = trackBoxAnchor(t);
  return [toSceneX(x), toSceneY(t.z) + 0.05, toSceneZ(y)];
}

/**
 * Pointer position in normalised device coordinates, given the canvas rect.
 *
 * Exported and pure because the vertical flip is the easy thing to get
 * backwards, and getting it backwards silently picks the wrong object rather
 * than failing.
 */
export function pointerToNDC(clientX, clientY, rect) {
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: -((clientY - rect.top) / rect.height) * 2 + 1,
  };
}

/**
 * A scene-space ground hit back in ENU metres.
 *
 * The inverse of the toScene* mapping for the ground plane: scene x is east,
 * and north is -z, so north comes back as the negated z.
 */
export function sceneGroundToENU(hit) {
  return { x: hit.x, y: -hit.z };
}

/**
 * An open ring marking a reviewed region on the ground.
 *
 * Open rather than filled: a disc would read as something the sensor saw,
 * and a region is a review annotation about what it missed.
 */
export function buildRegionRing(region, groundY) {
  const radius = Math.max(0.25, Number(region.radius_m) || 1);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.92, radius, 48),
    sceneFade(
      new THREE.MeshBasicMaterial({
        color: SCENE_COLOURS.missedRegion ?? 0xc084fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    ),
  );
  // Flat on the ground, lifted clear of it so it is not z-fighting the grid.
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(
    toSceneX(Number(region.center_x) || 0),
    groundY + 0.03,
    toSceneZ(Number(region.center_y) || 0),
  );
  return ring;
}

/**
 * Distributes a window of historical frames into per-track point lists, one
 * pass over the frames rather than one pass per track. Only the given track
 * ids are collected — trails are drawn only for tracks visible in the
 * currently-shown frame, not for ones that have since disappeared.
 */
export function buildTrailHistories(frames, trackIds, buildingMask = null) {
  const byTrack = new Map();
  for (const id of trackIds) byTrack.set(id, []);
  for (const f of frames) {
    for (const t of f.tr ?? []) {
      const pts = byTrack.get(t.id);
      if (!pts) continue;
      const last = pts.at(-1);
      if (buildingMask?.hides(t)) {
        pts.length = 0;
        continue;
      }
      // Scene north is -Z: convert the prior trail point back to sensor XY.
      if (last && buildingMask?.crosses([last[0], -last[2]], trackBoxAnchor(t)))
        pts.length = 0;
      pts.push(sceneTrailPoint(t));
    }
  }
  return byTrack;
}

export function trailStyle(a, b) {
  if (
    a.coasted ||
    b.coasted ||
    isPredictedSupport(a.support) ||
    isPredictedSupport(b.support)
  )
    return "predicted";
  if (a.support !== "observed" || b.support !== "observed") return "unknown";
  if (b.estimate_stage === "final") return "final";
  if (b.estimate_stage === "provisional") return "provisional";
  return "observed";
}

/**
 * Reconstruct edges from capture time on every seek. Missing samples, capture
 * gaps, estimate revisions, source changes and anchor changes never get joined.
 * A new estimate replaces older revisions rather than splicing their geometry.
 */
export function buildTrailSegments(
  frames,
  trackIds,
  buildingMask = null,
  maxGapUs = 500000,
  groundRibbons = false,
  grounding = null,
  reviewTracks = null,
  trackSpeedReview = false,
  { fullRate = false } = {},
) {
  const histories = new Map(trackIds.map((id) => [id, []]));
  const previous = new Map();
  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index];
    const seen = new Set();
    for (const t of frame.tr ?? []) {
      const segments = histories.get(t.id);
      if (!segments) continue;
      // Conflicting duplicate IDs cannot identify a unique sample.
      if (seen.has(t.id)) {
        segments.length = 0;
        previous.delete(t.id);
        continue;
      }
      seen.add(t.id);
      const prior = previous.get(t.id);
      const pose = grounding?.pose(t);
      const point = sceneTrailPoint(t, pose);
      const underReview = reviewTracks?.has(t.id);
      const speedBand =
        groundRibbons || trackSpeedReview
          ? replaySampleSpeedBand(t.spd, MPS_TO_MPH)
          : null;
      if (
        !Number.isFinite(frame.t) ||
        !point.every(Number.isFinite) ||
        (trackSpeedReview && !speedBand) ||
        (underReview
          ? t.support != null && t.support !== "observed"
          : buildingMask?.hides(t))
      ) {
        segments.length = 0;
        previous.delete(t.id);
        continue;
      }
      const key = trailContinuityKey(t);
      if (prior && (prior.key !== key || frame.t <= prior.time))
        segments.length = 0;
      const joined =
        prior &&
        prior.key === key &&
        prior.index === index - 1 &&
        frame.t > prior.time &&
        (fullRate
          ? consecutiveRotations(frames[index - 1], frame) &&
            canJoinNativeTracks(prior.track, t, buildingMask)
          : frame.t - prior.time <= maxGapUs &&
            !buildingMask?.crosses(
              trackBoxAnchor(prior.track),
              trackBoxAnchor(t),
            ));
      const slow = belowTrailSpeed(t);
      const retainLowSpeed = trackSpeedReview || underReview;
      if (slow && !groundRibbons && !retainLowSpeed) {
        segments.length = 0;
        previous.delete(t.id);
        continue;
      }
      const heading = slow && joined ? (prior.heading ?? t.hdg) : t.hdg;
      let section =
        groundRibbons && speedBand
          ? groundRibbonSection(t, frame.t, pose, grounding, heading)
          : null;
      if (fullRate && joined && section && prior.section)
        section = alignRibbonSection(prior.section, section);
      const hasMoved = retainLowSpeed || !slow || (joined && prior.hasMoved);
      if (joined && hasMoved) {
        const style = trailStyle(prior.track, t);
        segments.push({
          style,
          points: [prior.point, point],
          ...(fullRate && { toUs: frame.t }),
          ...(style !== "predicted" &&
            prior.colour != null && { colour: prior.colour }),
          section:
            section && prior.section && style !== "predicted"
              ? [prior.section, section]
              : null,
        });
      }
      // Bound memory even for imported histories with unreasonable sample rates.
      if (segments.length > TRAIL_MAX_POINTS)
        segments.splice(0, segments.length - TRAIL_MAX_POINTS);
      previous.set(t.id, {
        track: t,
        point,
        section,
        time: frame.t,
        index,
        key,
        heading,
        hasMoved,
        colour: speedBand?.colour,
      });
    }
  }
  return histories;
}

/** Boxes and ribbon surfaces use the scene ray. Thin trails get a 6 px tolerance. */
export function pickTrackAt(
  visuals,
  camera,
  rect,
  clientX,
  clientY,
  includeTrails = false,
  includeOutlineBoxes = includeTrails,
) {
  if (!(rect.width > 0 && rect.height > 0)) return null;
  const ndc = pointerToNDC(clientX, clientY, rect);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
  const boxes = new Map();
  const ribbons = new Map();
  for (const [id, visual] of visuals) {
    if (visual.fill.visible || (includeOutlineBoxes && visual.edges.visible))
      boxes.set(visual.fill, id);
    if (includeTrails && visual.ribbon?.visible) ribbons.set(visual.ribbon, id);
  }
  const hits = ray.intersectObjects([...boxes.keys()], false);
  const hit =
    hits.find(({ object }) => visuals.get(boxes.get(object)).foreground) ??
    hits[0];
  if (hit) return boxes.get(hit.object);
  if (!includeTrails) return null;
  const ribbon = ray.intersectObjects([...ribbons.keys()], false)[0];
  if (ribbon) return ribbons.get(ribbon.object);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let best = null;
  let distance = 6;
  let depth = Infinity;
  for (const [id, visual] of visuals) {
    for (const line of [visual.trail, ...visual.segmentLines.values()]) {
      if (!line.visible) continue;
      const points = line.geometry.getAttribute("position");
      if (!points) continue;
      const end = Math.min(points.count, line.geometry.drawRange.count);
      for (let i = 1; i < end; i += line.isLineSegments ? 2 : 1) {
        a.fromBufferAttribute(points, i - 1)
          .applyMatrix4(line.matrixWorld)
          .project(camera);
        b.fromBufferAttribute(points, i)
          .applyMatrix4(line.matrixWorld)
          .project(camera);
        if (a.z < -1 || b.z < -1 || (a.z > 1 && b.z > 1)) continue;
        const dx = ((b.x - a.x) * rect.width) / 2;
        const dy = ((b.y - a.y) * rect.height) / 2;
        const px = ((ndc.x - a.x) * rect.width) / 2;
        const py = ((ndc.y - a.y) * rect.height) / 2;
        const lengthSquared = dx * dx + dy * dy;
        const f = lengthSquared
          ? THREE.MathUtils.clamp((px * dx + py * dy) / lengthSquared, 0, 1)
          : 0;
        const error = Math.hypot(px - f * dx, py - f * dy);
        const z = THREE.MathUtils.lerp(a.z, b.z, f);
        if (error < distance || (error === distance && z < depth)) {
          distance = error;
          depth = z;
          best = id;
        }
      }
    }
  }
  return best;
}

const TRAIL_STYLES = {
  observed: null,
  provisional: 0x38bdf8,
  final: 0xc084fc,
  predicted: 0xf59e0b,
  unknown: 0x94a3b8,
  interpolated: null,
};

const ZERO_MINIMUM_OUTLINE = trackSpeedBand(0).css;
const FOREGROUND_BOX_ORDER = 1000;
const NEAR_ZERO_MARK_BREATH = { rise: 0.8, fall: 2.8, peak: 1.6 };
const SPEED_MARK_PULSE = { rise: 0.25, fall: 0.95, peak: 1.5 };
const labelCorner = new THREE.Vector3();

function milestonePulse(time, start, end, { rise, fall, peak }) {
  const releaseAt = Math.max(start + rise, end);
  const phase = Math.max(
    0,
    Math.min((time - start) / rise, 1 - (time - releaseAt) / fall, 1),
  );
  return 1 + (peak - 1) * Math.sin((phase * Math.PI) / 2) ** 2;
}

/** Keep the marks for the full pass and scale them from the replay clock. */
export function speedMilestoneMarks(hit, time, reducedMotion) {
  const warningAt = hit.extremeAt ?? hit.highAt;
  const nearZero = hit.nearZeroIntervals?.length
    ? TRACK_SPEED_MARKS.nearZero
    : "";
  const warning = warningAt == null ? "" : TRACK_SPEED_MARKS.warning;
  let nearZeroScale = 1;
  if (!reducedMotion) {
    for (const [start, end] of hit.nearZeroIntervals ?? []) {
      if (start > time) break;
      nearZeroScale = Math.max(
        nearZeroScale,
        milestonePulse(time, start, end, NEAR_ZERO_MARK_BREATH),
      );
    }
  }
  const warningScale =
    !reducedMotion && warningAt != null
      ? milestonePulse(time, warningAt, warningAt, SPEED_MARK_PULSE)
      : 1;
  return { nearZero, warning, nearZeroScale, warningScale };
}

/** Anchors a badge to the roof or a projected box edge. */
export function projectTrackLabel(projected, box, camera, edge = "roof") {
  const below = edge === "bottom";
  projected
    .set(0, below ? 0 : box.scale.y / 2, 0)
    .applyQuaternion(box.quaternion)
    .add(box.position)
    .project(camera);
  if (edge !== "roof") {
    const edges = box.geometry.getAttribute("position");
    for (let i = 0; i < edges.count; i++) {
      labelCorner
        .fromBufferAttribute(edges, i)
        .multiply(box.scale)
        .applyQuaternion(box.quaternion)
        .add(box.position)
        .project(camera);
      projected.y = below
        ? Math.min(projected.y, labelCorner.y)
        : Math.max(projected.y, labelCorner.y);
    }
  }
  return (
    Math.abs(projected.x) <= 1 &&
    Math.abs(projected.y) <= 1 &&
    Math.abs(projected.z) <= 1
  );
}

/** The screen-left and screen-right vertices of the drawn box roof. */
export function projectTrackRoofCorners(box, camera) {
  let left;
  let right;
  for (const x of [-0.5, 0.5]) {
    for (const z of [-0.5, 0.5]) {
      labelCorner.set(x, 0.5, z).applyMatrix4(box.matrixWorld).project(camera);
      if (Math.abs(labelCorner.z) > 1) return null;
      const corner = { x: labelCorner.x, y: labelCorner.y };
      if (
        !left ||
        corner.x < left.x ||
        (corner.x === left.x && corner.y > left.y)
      )
        left = corner;
      if (
        !right ||
        corner.x > right.x ||
        (corner.x === right.x && corner.y > right.y)
      )
        right = corner;
    }
  }
  return { left, right };
}

// Dampen small projected roof movements while keeping the label close
// through quick camera moves and changes in the track's measured dimensions.
export function dampTrackLabel(anchor, x, y, now) {
  const dx = anchor.x - x;
  const dy = anchor.y - y;
  const distance = Math.hypot(dx, dy);
  const elapsed = Math.max(0, now - anchor.time);
  const lag = Math.min(8, distance * Math.exp(-elapsed / 85));
  const moving = lag > 0.25;
  const fraction = moving ? lag / distance : 0;
  anchor.x = x + dx * fraction;
  // Limit upward lag more tightly so the badge stays just above the roof.
  anchor.y = y + Math.max(-3, dy * fraction);
  anchor.time = now;
  return moving;
}

/** One rendered track: a box, its edges, and a trail line. */
export class TrackVisual {
  constructor(
    scene,
    colour,
    {
      foreground = false,
      emphasiseTrails = false,
      createOutline,
      speedBeamHeight = 0,
      speedBeamPhase,
    } = {},
  ) {
    this.colour = colour;
    this.foreground = foreground;
    this.opacity = 1;
    this.emphasiseTrails = emphasiseTrails;
    this.sceneryTrails = false;
    this.trailHighlighted = false;
    this.harmBand = null;
    this.pulse = 1;
    const geometry = createTrackBoxGeometry();
    const materials = createTrackBoxMaterials(colour);
    this.edges = new THREE.LineSegments(
      geometry.edges,
      sceneFade(materials.edges),
    );
    this.fill = new THREE.Mesh(geometry.fill, sceneFade(materials.fill));
    this.outline = createOutline?.(geometry.edges, colour, 1.25, foreground);
    if (this.outline) {
      this.edges.add(this.outline.group);
      this.edges.material.visible = false;
    }
    if (foreground) {
      this.fill.renderOrder = FOREGROUND_BOX_ORDER;
      this.edges.renderOrder = FOREGROUND_BOX_ORDER + 1;
      this.fill.material.depthTest = this.edges.material.depthTest = false;
    }
    scene.add(this.edges);
    scene.add(this.fill);

    this.segmentLines = new Map();
    this.ribbon = null;
    this.halo = null;
    this.speedBeam = null;
    this.speedBeamHeight = speedBeamHeight;
    this.speedBeamPhase = speedBeamPhase;
    this.segmentMode = false;
    this.trailPoints = [];
    this.trailCapacity = 0;
    this.boxesVisible = true;
    this.outlineOnly = false;
    this.trailsVisible = true;
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setDrawRange(0, 0);
    this.trail = new THREE.Line(
      this.trailGeo,
      sceneFade(
        new THREE.LineBasicMaterial({
          color: colour,
          transparent: true,
          opacity: 0.7,
        }),
      ),
    );
    scene.add(this.trail);
  }

  /**
   * Repaints the box, its fill and its trail together.
   *
   * The classifier refines a track as observations accumulate, so an object
   * often starts unclassified and only later becomes a car. Colouring once at
   * creation left those vehicles grey for their whole life, which is most of
   * them at a site where unclassified returns outnumber cars five to one.
   */
  setColour(colour) {
    if (colour === this.colour) return;
    this.colour = colour;
    this.edges.material.color.setHex(colour);
    this.outline?.setColour(colour);
    if (!this.trailHighlighted)
      this.fill.material.color.setHex(this.harmBand?.fill ?? colour);
    this.trail.material.color.setHex(colour);
    const observed = this.segmentLines.get("observed")?.material;
    if (observed && !observed.vertexColors) observed.color.setHex(colour);
  }

  /** Positions the box and its edges. Trail placement is separate: see setTrail. */
  update(t, pose = null) {
    const anchor = [...trackBoxAnchor(t), t.z];
    const size = trackBoxSize(t);
    for (const obj of [this.edges, this.fill]) {
      obj.visible = true;
      placeTrackBox(obj, anchor, size, t.bh ?? t.hdg ?? 0, pose);
    }
    if (this.halo) {
      this.halo.quaternion.copy(this.fill.quaternion);
      this.halo.position
        .set(0, 0.06 - size[1] / 2, 0)
        .applyQuaternion(this.fill.quaternion)
        .add(this.fill.position);
      this.halo.scale.set(size[0] / 2 + 0.75, 1, size[2] / 2 + 0.75);
    }
    this._sizeSpeedBeam();
  }

  _ensureTrailCapacity(count) {
    // A brand-new track, or one with no samples in the history window yet,
    // calls setTrail([]) — the position attribute must still exist so the
    // empty-buffer path below has something to write zero points into.
    if (this.trailGeo.attributes.position && count <= this.trailCapacity) {
      return;
    }
    this.trailCapacity = Math.max(count, this.trailCapacity, 1);
    this.trailGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(this.trailCapacity * 3), 3),
    );
  }

  /**
   * Replaces the trail wholesale with a freshly reconstructed set of points,
   * one per recorded sample in the requested history window. Called on every
   * shown frame — direct seek, sequential playback and capture all take this
   * same path, so none of them can drift from the others.
   */
  setTrail(points) {
    this.segmentMode = false;
    this.ribbon?.geometry.setDrawRange(0, 0);
    const capped =
      points.length > TRAIL_MAX_POINTS
        ? points.slice(points.length - TRAIL_MAX_POINTS)
        : points;
    this.trailPoints = capped;
    this._ensureTrailCapacity(capped.length);
    const arr = this.trailGeo.attributes.position.array;
    for (let i = 0; i < capped.length; i++) {
      arr[i * 3] = capped[i][0];
      arr[i * 3 + 1] = capped[i][1];
      arr[i * 3 + 2] = capped[i][2];
    }
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.setDrawRange(0, capped.length);
    this._syncTrailVisibility();
  }

  /** Batch disconnected edges by support; line pairs cannot bridge a gap. */
  setTrailSegments(segments, highlightColour) {
    this.segmentMode = true;
    this.ribbon?.geometry.setDrawRange(0, 0);
    for (const [style, colour] of Object.entries(TRAIL_STYLES)) {
      const edges = segments.filter((s) => s.style === style);
      const points = edges.flatMap((s) => s.points);
      let line = this.segmentLines.get(style);
      if (!line && points.length) {
        const dashed = ["predicted", "unknown", "interpolated"].includes(style);
        const material = dashed
          ? new THREE.LineDashedMaterial({ dashSize: 0.35, gapSize: 0.2 })
          : new THREE.LineBasicMaterial();
        material.transparent = true;
        material.opacity = 0.7;
        line = new THREE.LineSegments(
          new THREE.BufferGeometry(),
          sceneFade(material),
        );
        this._styleTrail(line);
        this.segmentLines.set(style, line);
        this.trail.parent?.add(line);
      }
      if (!line) continue;
      if (!points.length) {
        line.geometry.setDrawRange(0, 0);
        continue;
      }
      const vertexColours = highlightColour == null && edges[0].colour != null;
      if (line.material.vertexColors !== vertexColours) {
        line.material.vertexColors = vertexColours;
        line.material.needsUpdate = true;
      }
      line.material.color.setHex(
        vertexColours ? 0xffffff : (highlightColour ?? colour ?? this.colour),
      );
      const capacity = line.geometry.attributes.position?.count ?? 0;
      if (capacity < points.length) {
        line.geometry.setAttribute(
          "position",
          new THREE.BufferAttribute(new Float32Array(points.length * 3), 3),
        );
      }
      const attr = line.geometry.attributes.position;
      points.forEach((p, i) => attr.setXYZ(i, ...p));
      attr.needsUpdate = true;
      if (vertexColours) {
        if ((line.geometry.getAttribute("color")?.count ?? 0) < points.length) {
          line.geometry.setAttribute(
            "color",
            new THREE.BufferAttribute(new Float32Array(attr.count * 3), 3),
          );
        }
        const colours = line.geometry.getAttribute("color");
        const ink = new THREE.Color();
        edges.forEach(({ colour }, i) => {
          ink.setHex(colour);
          colours.setXYZ(2 * i, ink.r, ink.g, ink.b);
          colours.setXYZ(2 * i + 1, ink.r, ink.g, ink.b);
        });
        colours.needsUpdate = true;
      }
      line.geometry.setDrawRange(0, points.length);
      if (line.material.isLineDashedMaterial && points.length)
        line.computeLineDistances();
    }
    this._syncTrailVisibility();
  }

  setVehicleRibbon(segments, headTime, highlightColour, now = headTime) {
    this.setTrailSegments([]);
    if (!segments.at(-1)?.section) return;
    if (!this.ribbon) {
      this.ribbonFadeExponent = { value: 1 };
      this.ribbon = new THREE.Mesh(
        new THREE.BufferGeometry(),
        vehicleRibbonMaterial(this.ribbonFadeExponent),
      );
      this.ribbon.frustumCulled = false;
      this.trail.parent?.add(this.ribbon);
      this._styleRibbon();
      this.setOpacity(this.opacity);
    }
    updateVehicleRibbon(
      this.ribbon.geometry,
      segments,
      headTime,
      highlightColour,
      now,
    );
    this._syncTrailVisibility();
  }

  /** Apply one observed speed band to the box and its active accents. */
  setSpeedHarmBand(band) {
    if (this.harmBand === band) return;
    this.harmBand = band;
    this.pulse = 1;
    this.outline?.setWidth(band?.strokeWidth ?? 1.25);
    if (!this.trailHighlighted)
      this.fill.material.color.setHex(band?.fill ?? this.colour);
    this._syncFillOpacity();
    if (band?.key === "high" && !this.halo) {
      const geometry = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
      const colours = new Float32Array(geometry.attributes.position.count * 4);
      colours.fill(1, 0, 4);
      for (let i = 4; i < colours.length; i += 4) colours.fill(1, i, i + 3);
      geometry.setAttribute("color", new THREE.BufferAttribute(colours, 4));
      this.halo = new THREE.Mesh(
        geometry,
        sceneFade(
          new THREE.MeshBasicMaterial({
            color: band.colour,
            opacity: 0.42,
            vertexColors: true,
            depthWrite: false,
            depthTest: !this.sceneryTrails,
            side: THREE.DoubleSide,
          }),
        ),
      );
      this.halo.renderOrder = 0.5;
      this.edges.parent?.add(this.halo);
    }
    if (this.speedBeamHeight > 0 && band?.from >= SPEED_HARM_HIGH_MPH) {
      if (!this.speedBeam) {
        this.speedBeam = createTrackSpeedBeam(
          this.fill.geometry,
          this.speedBeamHeight,
          this.speedBeamPhase,
        );
        this.edges.add(this.speedBeam);
        this._sizeSpeedBeam();
      }
      const uniforms = this.speedBeam.material.uniforms;
      const extreme = band.key === "extreme";
      uniforms.colour.value.setHex(band.colour);
      if (extreme) uniforms.baseColour.value.setHex(EXTREME_BEAM_GREY);
      else
        uniforms.baseColour.value
          .copy(uniforms.colour.value)
          .multiplyScalar(0.45);
      uniforms.drift.value = extreme ? 0 : 1;
    }
    this._syncSpeedBeamVisibility();
    this._syncHaloVisibility();
  }

  _sizeSpeedBeam() {
    if (!this.speedBeam) return;
    // The parent's local Y already carries the box height and its up axis.
    const height = this.speedBeamHeight / this.edges.scale.y;
    this.speedBeam.scale.y = height;
    this.speedBeam.position.y = (1 + height) / 2;
  }

  _syncSpeedBeamVisibility() {
    if (this.speedBeam)
      this.speedBeam.visible =
        this.boxesVisible &&
        this.harmBand?.from >= SPEED_HARM_HIGH_MPH &&
        !this.trailHighlighted;
  }

  setSpeedPulse(pulse) {
    if (this.harmBand?.key !== "extreme" || pulse === this.pulse) return;
    this.pulse = pulse;
    this._syncFillOpacity();
  }

  _syncFillOpacity() {
    this.fill.material.opacity = this.trailHighlighted
      ? 0.78
      : (this.harmBand?.opacity ?? TRACK_FILL_OPACITY) *
        this.opacity *
        this.pulse;
  }

  _syncHaloVisibility() {
    if (this.halo)
      this.halo.visible =
        this.boxesVisible &&
        this.harmBand?.key === "high" &&
        !this.trailHighlighted;
  }

  hide() {
    this.edges.visible = false;
    this.fill.visible = false;
    this.trail.visible = false;
    if (this.ribbon) this.ribbon.visible = false;
    if (this.halo) this.halo.visible = false;
    if (this.speedBeam) this.speedBeam.visible = false;
    for (const line of this.segmentLines.values()) line.visible = false;
  }

  /** Keep overlays legible over the optional imagery pass. */
  setSceneryVisible(visible) {
    if (visible === this.sceneryTrails) return;
    this.sceneryTrails = visible;
    this.outline?.setOverImagery(visible);
    this.fill.material.depthTest = !(
      visible ||
      this.foreground ||
      this.trailHighlighted
    );
    this.fill.renderOrder = this.foreground
      ? FOREGROUND_BOX_ORDER
      : visible
        ? 2
        : 0;
    if (this.halo) this.halo.material.depthTest = !visible;
    this._styleTrail(this.trail);
    for (const line of this.segmentLines.values()) this._styleTrail(line);
    this._styleRibbon();
    this.setOpacity(this.opacity);
  }

  _styleTrail(line) {
    line.material.depthTest = !this.sceneryTrails;
    line.material.depthWrite = !this.sceneryTrails;
    line.renderOrder = this.sceneryTrails ? 3 : 0;
    line.material.opacity = this._trailOpacity(0.7);
  }

  _styleRibbon() {
    if (!this.ribbon) return;
    this.ribbonFadeExponent.value = this.sceneryTrails
      ? this.emphasiseTrails
        ? 0.2
        : 0.5
      : 1;
    this.ribbon.material.depthTest = !this.sceneryTrails;
    this.ribbon.renderOrder = this.sceneryTrails ? 1 : 0;
  }

  _trailOpacity(vectorOpacity) {
    if (!this.sceneryTrails) return vectorOpacity * this.opacity;
    return this.emphasiseTrails ? 1 : this.opacity;
  }

  setTrailHighlight(highlighted) {
    if (this.trailHighlighted === highlighted) return;
    this.trailHighlighted = highlighted;
    this.fill.material.color.setHex(
      highlighted
        ? SCENE_COLOURS.shortTrailReview
        : (this.harmBand?.fill ?? this.colour),
    );
    this.fill.material.depthTest = !(
      this.foreground ||
      highlighted ||
      this.sceneryTrails
    );
    this._syncSpeedBeamVisibility();
  }

  setOpacity(opacity) {
    this.opacity = opacity;
    this.edges.material.opacity = TRACK_OUTLINE_OPACITY * opacity;
    this._syncFillOpacity();
    if (this.halo) this.halo.material.opacity = 0.42 * opacity;
    if (this.speedBeam)
      this.speedBeam.material.uniforms.opacity.value = opacity;
    if (this.ribbon)
      this.ribbon.material.opacity = this._trailOpacity(VEHICLE_RIBBON_OPACITY);
    this.outline?.setOpacity(
      opacity * sceneRangeOpacity(this.edges.position.length()),
    );
    const trailOpacity = this._trailOpacity(0.7);
    this.trail.material.opacity = trailOpacity;
    for (const line of this.segmentLines.values())
      line.material.opacity = trailOpacity;
  }

  /** Boxes off hides the trail too, without discarding the trails preference. */
  setVisible(visible, outlineOnly = this.outlineOnly) {
    this.outlineOnly = outlineOnly;
    this.edges.visible = visible;
    this.fill.visible = visible && (!outlineOnly || this.trailHighlighted);
    this.boxesVisible = visible;
    this._syncHaloVisibility();
    this._syncSpeedBeamVisibility();
    this._syncTrailVisibility();
  }

  /** The trails preference. Independent of setVisible so re-enabling boxes restores it. */
  setTrailVisible(visible) {
    this.trailsVisible = visible;
    this._syncTrailVisibility();
  }

  _syncTrailVisibility() {
    this.trail.visible =
      !this.segmentMode &&
      this.boxesVisible &&
      this.trailsVisible &&
      this.trailPoints.length > 1;
    if (this.ribbon)
      this.ribbon.visible =
        this.boxesVisible &&
        this.trailsVisible &&
        this.ribbon.geometry.drawRange.count > 0;
    for (const line of this.segmentLines.values()) {
      line.visible =
        this.segmentMode &&
        this.boxesVisible &&
        this.trailsVisible &&
        line.geometry.drawRange.count > 1;
    }
  }

  dispose(scene) {
    this.outline?.dispose();
    this.speedBeam?.removeFromParent();
    // The beam borrows the fill's cube geometry.
    this.speedBeam?.material.dispose();
    for (const o of [
      this.edges,
      this.fill,
      this.trail,
      ...this.segmentLines.values(),
      ...(this.ribbon ? [this.ribbon] : []),
      ...(this.halo ? [this.halo] : []),
    ]) {
      scene.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    }
  }
}

/** One reusable geometry for the recorded foreground returns in clip exports. */
class PointCloudVisual {
  constructor(scene) {
    this.geometry = new THREE.BufferGeometry();
    this.capacity = 0;
    this.material = sceneFade(
      new THREE.PointsMaterial({
        size: 0.11,
        vertexColors: true,
        sizeAttenuation: true,
        transparent: true,
        opacity: 1,
      }),
    );
    this.baseColour = new THREE.Color(SCENE_COLOURS.primary);
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.visible = false;
    scene.add(this.points);
  }

  ensureCapacity(count) {
    if (count <= this.capacity) return;
    this.capacity = count;
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(count * 3), 3),
    );
    this.geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(count * 3), 3),
    );
  }

  update(points, opacity) {
    if (!points?.length) {
      this.points.visible = false;
      this.geometry.setDrawRange(0, 0);
      return;
    }
    this.ensureCapacity(points.length);
    const positions = this.geometry.attributes.position.array;
    const colours = this.geometry.attributes.color.array;
    points.forEach((point, i) => {
      positions[i * 3] = toSceneX(point[0]);
      positions[i * 3 + 1] = toSceneY(point[2]);
      positions[i * 3 + 2] = toSceneZ(point[1]);
      const light = 0.42 + 0.58 * Math.min(1, (point[3] ?? 0) / 255);
      colours[i * 3] = this.baseColour.r * light;
      colours[i * 3 + 1] = this.baseColour.g * light;
      colours[i * 3 + 2] = this.baseColour.b * light;
    });
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.setDrawRange(0, points.length);
    this.material.opacity = opacity;
    this.points.visible = true;
  }
}

/**
 * A player's teardown: one AbortSignal that every listener it adds is bound
 * to, and the cleanups it registers, run in reverse order of registration.
 * dispose() runs them once; a second call does nothing, so a caller need not
 * track whether it already tore a player down.
 */
export function createTeardown() {
  const controller = new AbortController();
  const cleanups = [];
  return {
    signal: controller.signal,
    onDispose(cleanup) {
      cleanups.push(cleanup);
    },
    dispose() {
      if (controller.signal.aborted) return;
      controller.abort();
      for (const cleanup of cleanups.splice(0).reverse()) {
        try {
          cleanup();
        } catch (error) {
          console.warn("scene player: a cleanup failed during dispose", error);
        }
      }
    },
  };
}

/**
 * Mounts a scene player on a canvas.
 *
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {string} opts.manifestURL relative or absolute; kept configurable so
 *   assets can later move to object storage without touching this code.
 * @param {string} [opts.pointCloudManifestURL] optional point overlay aligned
 *   to the beginning of the primary recording
 * @param {object} opts.ui element references for the transport controls
 */
export async function mountScenePlayer({
  canvas,
  manifestURL,
  pointCloudManifestURL,
  ui,
  // True for the deterministic capture harness: suppresses autoplay and the
  // drone, and the returned session gains a `capture.applyView` for freezing
  // an exact frame, camera and layer set. Absent for the production page.
  capture = false,
  staged = false,
  onEnd,
  // An already-open session, for frames that do not come from a published
  // export directory. The operator tools read live runs from the database
  // and inject a session over them, so playback, seeking and trail
  // reconstruction stay this one implementation rather than a second one
  // written against a different clock.
  session: injectedSession = null,
}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor(SCENE_COLOURS.canvas, 1);

  // A player can be mounted again over the same canvas and controls: the
  // operator tools remount whenever the data under it changes. Every listener
  // is bound to this teardown and the frame loop checks it, so dispose()
  // removes the last player instead of leaving it drawing and answering
  // clicks beside the new one.
  const teardown = createTeardown();
  const { signal } = teardown;
  const on = (target, type, handler, options = {}) =>
    target?.addEventListener(type, handler, { ...options, signal });
  teardown.onDispose(() => renderer.dispose());

  const scene = new THREE.Scene();
  const followingGroup = new THREE.Group();
  scene.add(followingGroup);
  function clearFollowing() {
    for (const item of [...followingGroup.children]) {
      item.geometry.dispose();
      item.material.dispose();
      followingGroup.remove(item);
    }
  }
  teardown.onDispose(clearFollowing);
  // Materials fade by sensor range (150–170 m), independent of camera depth.

  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 2000);
  // Captured once, before anything can change it, so a capture view that
  // omits fov_deg always resolves to the renderer's true default — not
  // "whatever an earlier view in this recipe happened to set it to."
  const DEFAULT_FOV_DEG = camera.fov;

  // No synthetic flat fallback: absent ground means an unobserved surface.
  let groundGroup = new THREE.Group();
  let groundY = 0;
  let buildingMask = createBuildingMask(null);

  // A ring at the sensor origin gives the viewer a fixed reference point. The
  // sensor is the coordinate origin, mounted above the carriageway.
  const origin = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.9, 32),
    sceneFade(
      new THREE.MeshBasicMaterial({
        color: SCENE_COLOURS.primary,
        side: THREE.DoubleSide,
      }),
    ),
  );
  origin.rotation.x = -Math.PI / 2;
  scene.add(origin);

  let backgroundCloud = null;

  /**
   * Loads the static background: one settled snapshot of the street with
   * nothing moving in it.
   *
   * Boxes floating in empty space are hard to read as a place. The background
   * is what makes a trajectory legible as "along the kerb" rather than "over
   * there somewhere". It is optional: a scene without one still plays.
   *
   * It holds the surfaces the sensor saw from one position, thinned to a grid.
   * A gap in it means unobserved, not empty.
   */
  async function loadBackground(url) {
    const res = await fetch(url);
    if (!res.ok) return null;

    const raw = new Uint8Array(await res.arrayBuffer());
    const isGzip = raw.length > 1 && raw[0] === 0x1f && raw[1] === 0x8b;
    const text = isGzip
      ? await new Response(
          new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip")),
        ).text()
      : new TextDecoder().decode(raw);
    const bg = JSON.parse(text);
    if (!Array.isArray(bg.points) || bg.points.length === 0) return null;

    const positions = new Float32Array(bg.points.length * 3);
    const colours = new Float32Array(bg.points.length * 3);
    let maxConf = 1;
    for (const p of bg.points) if (p[3] > maxConf) maxConf = p[3];

    bg.points.forEach((p, i) => {
      positions[i * 3] = toSceneX(p[0]);
      positions[i * 3 + 1] = toSceneY(p[2]);
      positions[i * 3 + 2] = toSceneZ(p[1]);
      // Confidence is how often the cell was seen. Fading the least certain
      // returns keeps transient clutter from reading as solid structure.
      // Dim and near-neutral. Dim because the background should lose every
      // contrast fight with the coloured boxes; neutral because it used to be
      // blue, which is now the colour of a pedestrian - a tinted background
      // would have people disappearing into the street they walk on.
      const c = 0.1 + 0.26 * Math.min(1, (p[3] || 0) / maxConf);
      colours[i * 3] = c * 0.94;
      colours[i * 3 + 1] = c * 0.96;
      colours[i * 3 + 2] = c;
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    const cloud = new THREE.Points(
      geo,
      sceneFade(
        new THREE.PointsMaterial({
          size: 0.11,
          vertexColors: true,
          sizeAttenuation: true,
        }),
      ),
    );
    scene.add(cloud);
    backgroundCloud = cloud;
    return bg;
  }

  /**
   * Frames the view from the background where there is one, and from the
   * tracks otherwise. Sensor height, mounting angle and the span of the
   * observed area differ per site, so hard-coded values only ever suit one
   * recording.
   */
  function boundsFromBackground(bg) {
    const span = Math.max(bg.max_x - bg.min_x, bg.max_y - bg.min_y, 20);
    return {
      centerX: toSceneX((bg.min_x + bg.max_x) / 2),
      centerZ: toSceneZ((bg.min_y + bg.max_y) / 2),
      groundY: toSceneY(bg.ground_z ?? bg.min_z),
      span: Math.min(span, 140),
    };
  }

  function boundsFromFrames(frames) {
    const xs = [];
    const zs = [];
    const bases = [];
    for (const f of frames) {
      for (const t of f.tr ?? []) {
        xs.push(toSceneX(t.x));
        zs.push(toSceneZ(t.y));
        // z is already the box's base; see TrackVisual.update.
        bases.push(toSceneY(t.z));
      }
    }
    if (!bases.length) return { centerX: 0, centerZ: 0, groundY: 0, span: 60 };

    // Percentiles, not extremes. A stray bird or a distant noise cluster would
    // otherwise pull the camera so far back that the street itself is a few
    // pixels across.
    const pct = (arr, p) => {
      const sorted = [...arr].sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    };
    const x0 = pct(xs, 0.05);
    const x1 = pct(xs, 0.95);
    const z0 = pct(zs, 0.05);
    const z1 = pct(zs, 0.95);
    return {
      centerX: (x0 + x1) / 2,
      centerZ: (z0 + z1) / 2,
      groundY: pct(bases, 0.05),
      span: Math.max(x1 - x0, z1 - z0, 20),
    };
  }

  function applyBounds(b) {
    groundY = b.groundY;
    sceneCamera.frame({ ...b, orbitDistanceM: ui.orbitDistanceM });
    const anchor = sceneCamera.groundPoint,
      up = sceneCamera.upSensor;
    const normal = new THREE.Vector3(up[0], up[2], -up[1]);
    origin.position.set(
      anchor[0] + normal.x * 0.02,
      anchor[1] + normal.y * 0.02,
      anchor[2] + normal.z * 0.02,
    );
    origin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  }

  // Drone state. Declared up here because the camera's own input callback
  // lands the drone, and that callback is wired before the flight is built.
  let flight = null;
  let flying = false;
  let flightSeconds = 0;
  let setFlying = () => {};

  // The scene is drawn on demand, not every animation frame, so anything that
  // changes what the view should look like has to say so. Camera moves are the
  // main one: without this a drag on a paused scene would move the camera and
  // never be seen.
  let viewDirty = false;
  let scenery = null;
  let sceneryCamera = null;
  let previewScenerySession = null;
  let renderedCamera = camera;
  const sceneryFrame = { inset: 0, radius: 0 };
  const markDirty = () => {
    viewDirty = true;
  };
  const rendererSize = new THREE.Vector2();

  function resize() {
    const w = canvas.clientWidth || 960;
    const h = canvas.clientHeight || 540;
    const style = getComputedStyle(canvas);
    const inset = style.getPropertyValue("--lens-cutaway-inset").trim();
    const insetValue = Number.parseFloat(inset) || 0;
    sceneryFrame.inset = inset.endsWith("%")
      ? (w * insetValue) / 100
      : insetValue;
    sceneryFrame.radius =
      Number.parseFloat(style.getPropertyValue("--lens-card-radius")) || 0;
    renderer.getSize(rendererSize);
    const aspect = w / h;
    if (
      rendererSize.x !== w ||
      rendererSize.y !== h ||
      camera.aspect !== aspect
    ) {
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      markDirty();
    }
  }
  // Fullscreen can change the canvas layout without resizing the window.
  const canvasResize = new ResizeObserver(resize);
  canvasResize.observe(canvas);
  teardown.onDispose(() => canvasResize.disconnect());
  on(window, "resize", resize);
  resize();

  let northAzimuthDeg = ui.northAzimuthDeg;
  let viewportKeyHandler;
  const sceneCamera = createSceneCamera({
    camera,
    element: canvas,
    THREE,
    onChange: markDirty,
    // Touching the camera lands the drone. Anything else means a drag is
    // undone by the next animation frame.
    onUserInput: () => setFlying(false),
    onPlaybackKey:
      ui.surveyTraffic && !ui.fixedCamera
        ? (event) => viewportKeyHandler?.(event)
        : null,
    wheelZoomNeedsModifier: ui.wheelZoomNeedsModifier,
    onWheelPassed: ui.onWheelPassed,
    inputEnabled: !ui.fixedCamera || Boolean(ui.cameraDebug),
  });
  teardown.onDispose(() => sceneCamera.dispose());

  let session;
  try {
    session =
      injectedSession ??
      (await new SceneSession(manifestURL).open({
        reviewFrameFor: ui.reviewFrameFor,
      }));
  } catch (error) {
    teardown.dispose();
    if (staged) renderer.forceContextLoss();
    throw error;
  }

  const generatorVersions = sceneGeneratorVersions(session.parts);
  const surveyTraffic = ui.surveyTraffic === true;
  const followingReview =
    !surveyTraffic && Boolean(session.parts[0]?.header?.following?.summary);
  const speedHarm = !followingReview && (surveyTraffic || ui.speedHarm);
  const outlineURL = "../scenery/track-outline.js";
  const createOutline = surveyTraffic
    ? (await import(/* @vite-ignore */ outlineURL).catch(() => null))
        ?.createTrackOutline
    : null;
  const timelineRequest =
    ui.timelineCanvas && ui.timelineURL
      ? fetchOptionalJSON(ui.timelineURL)
      : null;
  renderFollowingStats(ui.followingStats, session.parts[0]?.header?.following);
  if (ui.timelineKey) ui.timelineKey.hidden = followingReview;
  if (ui.generatorVersions && generatorVersions.length) {
    const generatorVersion = generatorVersions.join(", ");
    for (const node of ui.generatorVersions) {
      node.textContent = generatorVersion;
      node.closest("[data-scene-generator]")?.removeAttribute("hidden");
    }
  }
  let pointCloudSession = null;
  if (pointCloudManifestURL) {
    try {
      const candidate = await new SceneSession(pointCloudManifestURL).open();
      if (
        sceneSourcesAlign(session.parts[0]?.header, candidate.parts[0]?.header)
      ) {
        pointCloudSession = candidate;
      } else {
        console.warn(
          "Point-cloud overlay does not align with the tracked scene; hiding it.",
        );
      }
    } catch (err) {
      console.warn(
        "Point-cloud overlay could not be loaded; continuing with tracks.",
        err,
      );
    }
  }

  /**
   * Reads the scene's vantages.json.
   *
   * This one file is where a scene's viewpoints live — not the part header,
   * not the recording, not the scene index. One writable copy means there is
   * never a question of which one the publisher meant, and an edit here is the
   * whole of the change. Accepts a bare array or an object with a "vantages"
   * key, matching `velocity scene vantages`.
   *
   * A scene that ships no file, or a file that cannot be read, falls back to
   * compass bearings: worth less than "Eastbound Howard", but still true.
   */
  async function loadVantages(url) {
    try {
      // no-cache, because this is the file someone edits to adjust an angle.
      // A cached copy would make every edit look like it did nothing.
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) return null;
      const body = await res.json();
      const list = Array.isArray(body) ? body : body?.vantages;
      return Array.isArray(list) && list.length ? list : null;
    } catch {
      return null;
    }
  }

  // A scene's own vantages win; the camera falls back to its compass views,
  // labelled truthfully where the operator measured where north is.
  const authoredVantages = ui.vantagesURL
    ? await loadVantages(ui.vantagesURL)
    : null;
  const vantages = sceneCamera.setVantages(
    authoredVantages,
    ui.northAzimuthDeg,
  );

  const background = ui.backgroundURL
    ? await loadBackground(ui.backgroundURL).catch(() => null)
    : null;

  // Gerardus's street geometry, where the site has an accepted pose: kerbs,
  // streets, walls, and ground, already in the sensor's frame. A
  // scene without the file, or with one that cannot be read, plays as it did,
  // and its switch stays hidden.
  let authoritativeCrosswalks;
  let crosswalkHeight;
  let vectorGroup = null;
  let previewHash;
  let vectorsPlacement = null;
  let roadAlignment = null;
  let surveyLaneCollection;
  let surveyLanes = [];
  let activeSurveyLanes = [];
  let surveyLaneGroup;
  if (ui.vectorsURL) {
    const collection = await loadVectors(
      ui.vectorsURL,
      ui.allowCrosswalkPreview
        ? async (source) => {
            previewHash = await vectorsHash(source).catch(() => null);
          }
        : undefined,
    ).catch((err) => {
      console.warn(
        "Street geometry could not be loaded; continuing without it.",
        err,
      );
      return null;
    });
    if (collection) {
      if (collection.site !== ui.siteId) previewHash = null;
      authoritativeCrosswalks = collection.crosswalks;
      if (surveyTraffic)
        crosswalkHeight = createCrosswalkHeight(collection.ground);
      vectorsPlacement = collection.placement;
      sceneCamera.setGeometry(collection);
      buildingMask = createBuildingMask(collection);
      groundGroup = createGroundGroup(collection);
      scene.add(groundGroup);
      teardown.onDispose(() =>
        groundGroup.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        }),
      );
      const laneSource =
        ui.siteId === "marina-broderick"
          ? marinaDisplayLanes(collection)
          : collection;
      const fit = (source) =>
        fitReviewedRoad(
          source,
          horizonBasis(vectorsPlacement?.up_sensor),
          sceneCamera.groundHeightAt,
        );
      const fitted =
        surveyTraffic && (ui.lanesToggle || ui.wireframe)
          ? fit(laneSource)
          : null;
      if (ui.lanesToggle)
        roadAlignment = (laneSource === collection ? fitted : fit(collection))
          ?.imagery;
      const display = fitted?.collection ?? laneSource;
      if (surveyTraffic && ui.lanesToggle) {
        surveyLaneCollection = display;
        const keys = new Set(ui.approachKeys ?? []);
        const { up } = horizonBasis(vectorsPlacement?.up_sensor);
        const clearance = new THREE.Vector3(...up).multiplyScalar(
          LANE_CLEARANCE_M,
        );
        surveyLanes = display.features
          .filter(isSavedTravelLane)
          .flatMap((feature) => {
            const windows = session.parts.map(({ header }, partIndex) =>
              laneWindowsForPart(feature.properties, header, {
                allowPreview: partIndex === 0,
              }),
            );
            if (windows.every((part) => part?.length === 0)) return [];
            const key = approachKey(feature);
            const points = keys.has(key)
              ? feature.geometry.coordinates.map(([x, y, z = 0]) =>
                  new THREE.Vector3(toSceneX(x), toSceneY(z), toSceneZ(y)).add(
                    clearance,
                  ),
                )
              : null;
            return [{ feature, key, points, windows }];
          });
      }
      vectorGroup = createVectorGroup(
        surveyLaneCollection
          ? {
              ...display,
              features: display.features.filter(
                (feature) => !isSavedTravelLane(feature),
              ),
            }
          : display,
        {
          publicSurvey: Boolean(ui.surveyTraffic),
          wireframe: ui.wireframe,
          lanePalette: ui.lanePalette,
        },
      );
      scene.add(vectorGroup);
      teardown.onDispose(() =>
        vectorGroup.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        }),
      );
    }
  }
  const groundLabel = ui.gridToggle?.closest("label");
  if (groundLabel) groundLabel.hidden = groundGroup.children.length === 0;
  const vectorsLabel = ui.vectorsToggle?.closest("label");
  if (vectorsLabel) vectorsLabel.hidden = !vectorGroup;
  const lanesToggle = ui.lanesToggle;
  const lanes =
    lanesToggle || ui.wireframe
      ? (vectorGroup?.children.filter((object) =>
          /^(?:street_use|lane_proposals):/.test(object.name),
        ) ?? [])
      : [];
  for (const lane of lanes) scene.add(lane);
  const hasLanes = lanes.length > 0 || surveyLanes.length > 0;
  if (lanesToggle) lanesToggle.closest("label").hidden = !hasLanes;
  if (vectorsLabel && hasLanes)
    vectorsLabel.lastElementChild.textContent = "Buildings and streets";

  function updateSurveyLanes(partIndex, offsetUs) {
    const active = surveyLanes.filter(({ windows }) =>
      laneWindowContains(windows[partIndex], offsetUs),
    );
    if (
      active.length === activeSurveyLanes.length &&
      active.every((lane, i) => lane === activeSurveyLanes[i])
    )
      return;
    activeSurveyLanes = active;
    if (surveyLaneGroup) {
      surveyLaneGroup.removeFromParent();
      surveyLaneGroup.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    }
    // Build each stroke and join from the same features available to picking.
    surveyLaneGroup = active.length
      ? createVectorGroup(
          {
            ...surveyLaneCollection,
            features: active.map(({ feature }) => feature),
          },
          { lanePalette: ui.lanePalette },
        )
      : null;
    if (surveyLaneGroup) scene.add(surveyLaneGroup);
  }

  function updateLaneVisibility() {
    const visible = (lanesToggle?.checked ?? true) && contextAvailable;
    for (const lane of lanes) lane.visible = visible;
    if (surveyLaneGroup) surveyLaneGroup.visible = visible;
  }

  let bounds;
  try {
    const first = session.parts[0];
    bounds = background
      ? boundsFromBackground(background)
      : boundsFromFrames(await first.loadChunk(first.chunks[0].c));
  } catch {
    bounds = { centerX: 0, centerZ: 0, groundY: 0, span: 60 };
  }
  applyBounds(bounds);

  // One constant-speed orbit fitted to the scene's vantages, on its own clock
  // so it keeps turning while playback is paused. A scene with fewer than two
  // eligible vantages gets a still view and no switch: one point does not
  // describe a circuit anybody asked for.
  const hasReviewedElevation = isOrbitElevation(ui.orbitElevationDeg);
  const useLevelOrbit = hasReviewedElevation || ui.orbitPreview;
  flight = createSceneFlight({
    vantages,
    circuitSeconds: ui.orbitCircuitSeconds,
  });
  if (useLevelOrbit && !flight.path.length)
    flight = createSceneFlight({
      vantages: [{ ...vantages[0], fly: true }],
      circuitSeconds: ui.orbitCircuitSeconds,
    });
  const canFly = !ui.fixedCamera && (flight.path.length > 1 || useLevelOrbit);
  let orbitElevationDeg = hasReviewedElevation
    ? ui.orbitElevationDeg
    : undefined;
  if (ui.orbitPreview && orbitElevationDeg === undefined) {
    // Start the review with an elevation suggested by the existing orbit.
    orbitElevationDeg = Math.max(0, Math.min(90, 90 - flight.orbit.polar_deg));
  }

  // Open directly on the flight path so the first frame matches the orbit.
  const openingView =
    ui.fixedCamera ??
    (canFly ? flight.sample(0, orbitElevationDeg) : vantages[0]);
  const setCameraView = (view) =>
    sceneCamera.applyVantage(view, {
      distanceM: view.distance_m ?? ui.orbitDistanceM,
    });
  if (openingView) {
    setCameraView(openingView);
  }

  const surveyBasis = horizonBasis(vectorsPlacement?.up_sensor);
  const surveyGrounding = surveyTraffic
    ? createTrackGrounding(
        surveyBasis,
        sceneCamera.groundHeightAt,
        ui.trackBoxYaw,
      )
    : null;
  function buildCrosswalks(strokes) {
    if (!strokes?.length) return null;
    return createCrosswalkPaint(
      strokes,
      (x, y) => crosswalkHeight?.(x, y) ?? groundY,
    );
  }
  const savedCrosswalks = authoritativeCrosswalks ?? ui.fallbackCrosswalks;
  let crosswalkPaint = buildCrosswalks(
    savedCrosswalks?.flatMap(({ paint = [] }) => paint) ?? ui.crosswalkPaint,
  );
  if (crosswalkPaint) scene.add(crosswalkPaint);
  const crosswalkLabel = ui.crosswalkToggle?.closest("label");
  if (crosswalkLabel) crosswalkLabel.hidden = !crosswalkPaint;
  function updateCrosswalkVisibility() {
    if (crosswalkPaint)
      crosswalkPaint.visible =
        contextAvailable && (ui.crosswalkToggle?.checked ?? true);
  }
  const beamUp = new THREE.Vector3(...surveyBasis.up);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  on(reducedMotion, "change", markDirty);
  const speedBeamPhase = { value: 0 };
  let speedPulse = 1;
  let speedPulseTime = 0;
  let hasExtremeBox = false;
  let hasRedBeam = false;
  let viewRevision = 0;
  const visuals = new Map();
  const pointCloud = new PointCloudVisual(scene);
  let currentPart = -1;
  let reviewTracks = new Set();
  let focusedReviewTracks = null;
  let hoveredReviewIds = null;
  let reviewRange = null;
  let reviewControls = null;
  let contextAvailable = true;
  let strip = null;
  teardown.onDispose(() => strip?.dispose());
  // Speed-band highlight: bucket start (mph) → track ids, once timeline.json
  // has loaded, and the bucket the page has selected.
  let bandTracks = null;
  let selectedBand = null;

  let hadSceneryOutline = false;
  let transitOwnsDrawing = false;
  const cameraDebug = ui.cameraDebug;
  let crossingInspection;
  const debugElevation = cameraDebug?.querySelector("[data-camera-elevation]");
  const debugDistance = cameraDebug?.querySelector("[data-camera-distance]");
  const debugPosition = cameraDebug?.querySelector("[data-camera-position]");
  const debugTarget = cameraDebug?.querySelector("[data-camera-target]");
  const debugBearing = cameraDebug?.querySelector("[data-camera-bearing]");
  const debugView = cameraDebug?.querySelector("[data-camera-view]");
  const debugCentre = debugView
    ? new THREE.Vector3(...sceneCamera.groundPoint)
    : null;
  const debugDirection = cameraDebug ? new THREE.Vector3() : null;

  function updateCameraDebug(active, target) {
    if (!cameraDebug?.open) return;
    active.getWorldDirection(debugDirection);
    const angle = THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(-debugDirection.dot(beamUp), -1, 1)),
    );
    const elevation = `${angle.toFixed(1)}°`;
    const distance = `${active.position.distanceTo(debugCentre ?? target).toFixed(1)} m`;
    if (debugElevation.textContent !== elevation)
      debugElevation.textContent = elevation;
    if (debugDistance.textContent !== distance)
      debugDistance.textContent = distance;
    if (debugView) {
      const coordinates = (vector) =>
        vector
          .toArray()
          .map((value) => value.toFixed(2))
          .join(", ");
      const vantage = sceneCamera.currentVantage({ precise: true });
      debugPosition.textContent = coordinates(active.position);
      debugTarget.textContent = coordinates(target);
      debugBearing.textContent = `${vantage.azimuth_deg.toFixed(1)}° · (${coordinates(debugDirection)})`;
      const text = JSON.stringify(
        {
          ...vantage,
          distance_m: sceneCamera.orbitDistanceM,
        },
        null,
        2,
      );
      if (debugView.value !== text) debugView.value = text;
    }
  }

  if (cameraDebug) {
    cameraDebug.hidden = false;
    on(cameraDebug, "toggle", markDirty);
  }

  function render() {
    // The shared flight renderer draws both local scenes while playback
    // continues decoding and applying its recording frames.
    if (transitOwnsDrawing) return;
    updateCompass(ui.compass, sceneCamera.currentVantage(), northAzimuthDeg);
    renderedCamera = sceneryCamera?.current(scenery?.active) ?? camera;
    const foregroundOrigin =
      !capture && sceneryCamera?.mode === "aerial" ? origin.position : null;
    const sceneryVisible = Boolean(
      scenery?.update(renderedCamera, foregroundOrigin, sceneryFrame),
    );
    if (ui.wireframe) {
      groundGroup.visible = !sceneryVisible && state.gridVisible;
      if (vectorGroup)
        vectorGroup.visible =
          !sceneryVisible && state.vectorsVisible && contextAvailable;
    }
    if (sceneryVisible || hadSceneryOutline)
      for (const visual of visuals.values())
        visual.setSceneryVisible(sceneryVisible);
    hadSceneryOutline = sceneryVisible;
    setRoadMarkingsOverImagery(lanes, hadSceneryOutline);
    if (surveyLaneGroup)
      setRoadMarkingsOverImagery(surveyLaneGroup.children, hadSceneryOutline);
    setRoadMarkingsOverImagery(
      [crosswalkPaint],
      crossingInspection?.overImagery(
        sceneryVisible,
        crosswalkPaint?.visible,
      ) ?? sceneryVisible,
    );
    renderer.render(scene, renderedCamera);
    if (cameraDebug?.open)
      updateCameraDebug(
        renderedCamera,
        sceneryCamera?.target ?? sceneCamera.target,
      );
    positionLabels(renderedCamera, sceneryCamera?.mode === "chase");
  }

  // Speed labels are HTML positioned over the canvas rather than sprites: text
  // stays crisp at any zoom, and no texture is allocated per track.
  const labels = new Map();
  let labelAnchors = new WeakMap();
  let labelWidth;
  let labelHeight;
  let speedMinima = new Map();
  let speedMilestones = new Map(ui.speedMilestones);
  const milestoneLabels = new Map();
  function setSpeedMinima(samples) {
    speedMinima = new Map(samples.map((sample) => [sample.id, sample]));
    markDirty();
  }
  if (ui.trackCards)
    setSpeedMinima(
      [...ui.trackCards].flatMap(([id, [, , speed, time]]) =>
        time == null ? [] : [{ id, speed, time }],
      ),
    );
  let onTrackSelection = ui.onTrackCard;
  const speedEventLabels = new Map();
  let featuredName;
  let featuredVisual;
  let hoveredTrackId = null;

  function trackLabelButton(id) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.trackId = id;
    button.addEventListener("click", (event) => {
      const hit =
        event.detail && featuredVisual?.edges.visible
          ? trackAt(event.clientX, event.clientY, { includeOutlineBoxes: true })
          : null;
      onTrackSelection?.(String(visuals.get(hit)?.foreground ? hit : id));
    });
    return button;
  }

  function labelFor(id) {
    let el = labels.get(id);
    if (!el) {
      el = surveyTraffic
        ? trackLabelButton(id)
        : document.createElement("span");
      if (ui.onTrackCard) el.dataset.trackCard = id;
      if (String(id) === ui.featuredTrackId) el.dataset.trackFeatured = "";
      el.className = "scene-label";
      el.dataset.trackId = id;
      el.style.visibility = "hidden";
      ui.labelLayer.appendChild(el);
      labels.set(id, el);
    }
    return el;
  }

  const projected = new THREE.Vector3();
  function makeBoxOutline(widths, marker) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "scene-review-outline");
    svg.setAttribute("aria-hidden", "true");
    if (marker) svg.setAttribute(marker, "");
    const paths = widths.map((width) => {
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("stroke-width", width);
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("fill", "none");
      svg.appendChild(path);
      return path;
    });
    paths[0].setAttribute("stroke", "#fff");
    ui.labelLayer.prepend(svg);
    teardown.onDispose(() => svg.remove());
    return paths;
  }

  const outlinePaths =
    ui.reviewOutline && ui.labelLayer ? makeBoxOutline([5, 1, 3]) : null;
  const featuredOutlinePaths =
    ui.featuredTrackId && outlinePaths
      ? makeBoxOutline([5, 3], "data-featured-track-box")
      : null;
  const selectedOutlinePaths = featuredOutlinePaths
    ? makeBoxOutline([5, 3], "data-selected-track-box")
    : null;
  if (outlinePaths) {
    outlinePaths[2].setAttribute("stroke", ZERO_MINIMUM_OUTLINE);
    outlinePaths[2].setAttribute("data-zero-minimum-outline", "");
  }

  function positionTrackAnnotations(camera, width, height) {
    if (featuredVisual && !featuredName) {
      featuredName = trackLabelButton(ui.featuredTrackId);
      featuredName.className = "scene-label scene-label--name";
      featuredName.dataset.trackLabelBelow = "";
      featuredName.textContent = "Grandma";
      featuredName.setAttribute("aria-label", "View Grandma’s speed graph");
      ui.labelLayer.appendChild(featuredName);
    }
    if (featuredName) {
      const box = featuredVisual?.edges;
      featuredName.toggleAttribute(
        "data-track-focused",
        focusedReviewTracks?.has(ui.featuredTrackId) ?? false,
      );
      featuredName.hidden =
        !box?.visible || !projectTrackLabel(projected, box, camera, "bottom");
      if (!featuredName.hidden) {
        const x = ((projected.x + 1) / 2) * width;
        const y = ((1 - projected.y) / 2) * height + 4;
        featuredName.style.left = `${x}px`;
        featuredName.style.top = `${y}px`;
      }
    }

    const active = new Set();
    if (state.boxesVisible) {
      for (const [id, visual] of visuals) {
        const minimum = speedMinima.get(id);
        if (!minimum || !visual.edges.visible) continue;
        const opacity = minimumPopupOpacity(
          state.seconds,
          minimum.time,
          reducedMotion.matches,
        );
        if (
          !opacity ||
          !projectTrackLabel(projected, visual.edges, camera, "bottom")
        )
          continue;
        active.add(minimum);
        let badge = speedEventLabels.get(minimum);
        if (!badge) {
          badge = trackLabelButton(id);
          badge.className = "scene-label scene-label--speed-event";
          badge.title = `View the speed graph for track ${formatSurveyTrackId(id)}`;
          const speed = formatTrackSpeed(minimum.speed * MPS_TO_MPH);
          badge.dataset.trackMinimumPopup = id;
          const caption = document.createElement("span");
          caption.className = "scene-label__speed-caption";
          const unit = document.createElement("span");
          unit.textContent = "MIN MPH";
          caption.appendChild(unit);
          const value = document.createElement("span");
          value.className = "scene-label__speed-value";
          value.textContent = speed.replace(/ mph$/, "");
          badge.setAttribute("aria-label", `Minimum speed ${speed}`);
          badge.append(caption, value);
          badge.setAttribute("data-speed-badge", "");
          badge.style.borderColor = trackSpeedBand(
            minimum.speed,
            MPS_TO_MPH,
          ).css;
          if (id === ui.featuredTrackId) badge.dataset.trackFeatured = "";
          ui.labelLayer.appendChild(badge);
          speedEventLabels.set(minimum, badge);
        }
        badge.style.left = `${((projected.x + 1) * width) / 2}px`;
        badge.style.top = `${((1 - projected.y) * height) / 2 + 4}px`;
        badge.style.opacity = String(opacity);
      }
    }
    for (const [event, el] of speedEventLabels) {
      if (active.has(event)) continue;
      el.remove();
      speedEventLabels.delete(event);
    }
  }

  function positionSpeedMilestones(camera, width, height) {
    const time = state.seconds;
    for (const [id, visual] of visuals) {
      const box = visual.edges;
      const hit = currentPart === 0 ? speedMilestones.get(String(id)) : null;
      let label = milestoneLabels.get(id);
      const opacity =
        box.visible && hit
          ? sceneRangeOpacity(box.position.length()) * visual.opacity
          : 0;
      const corners = opacity ? projectTrackRoofCorners(box, camera) : null;
      if (!corners || corners.left.x > 1 || corners.right.x < -1) {
        if (label) label.hidden = true;
        continue;
      }
      if (!label) {
        label = document.createElement("span");
        label.className = "scene-speed-milestones";
        label.dataset.trackSpeedMilestones = id;
        ui.labelLayer.appendChild(label);
        milestoneLabels.set(id, label);
      }
      const { nearZero, warning, nearZeroScale, warningScale } =
        speedMilestoneMarks(hit, time, reducedMotion.matches);
      label.hidden = false;
      const neutralNearZero = ui.neutralNearZeroCue && Boolean(nearZero);
      label.toggleAttribute("data-neutral-near-zero", neutralNearZero);
      label.dataset.nearZeroMark = neutralNearZero ? "≈0" : nearZero;
      label.dataset.speedMark = warning;
      if (neutralNearZero) {
        const description =
          "Measured near-zero speed, not a verified stop" +
          (warning ? "; this track also reached at least 30 mph" : "");
        if (label.getAttribute("aria-label") !== description) {
          label.setAttribute("role", "img");
          label.setAttribute("aria-label", description);
        }
      } else if (ui.neutralNearZeroCue && label.hasAttribute("aria-label")) {
        label.removeAttribute("role");
        label.removeAttribute("aria-label");
      }
      label.style.setProperty("--near-zero-mark-scale", nearZeroScale);
      label.style.setProperty("--speed-mark-scale", warningScale);
      const { left, right } = corners;
      label.style.left = `${((left.x + 1) * width) / 2}px`;
      label.style.top = `${((1 - left.y) * height) / 2}px`;
      label.style.width = `${((right.x - left.x) * width) / 2}px`;
      label.style.setProperty(
        "--right-roof-offset",
        `${((left.y - right.y) * height) / 2}px`,
      );
      label.style.opacity = String(opacity);
    }
  }

  function boxOutlinePath(box, camera, width, height) {
    if (!box?.visible) return "";
    let path = "";
    const position = box.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i += 2) {
      const points = [i, i + 1].map((index) => {
        projected
          .fromBufferAttribute(position, index)
          .applyMatrix4(box.matrixWorld)
          .project(camera);
        return Math.abs(projected.z) <= 1
          ? `${(((projected.x + 1) * width) / 2).toFixed(1)},${(((1 - projected.y) * height) / 2).toFixed(1)}`
          : null;
      });
      if (points.every(Boolean)) path += `M${points[0]}L${points[1]}`;
    }
    return path;
  }

  function positionReviewOutline(camera, width, height) {
    if (!outlinePaths) return;
    if (featuredOutlinePaths) {
      const path = boxOutlinePath(featuredVisual?.edges, camera, width, height);
      for (const stroke of featuredOutlinePaths) stroke.setAttribute("d", path);
      if (featuredVisual)
        featuredOutlinePaths[1].setAttribute(
          "stroke",
          `#${featuredVisual.colour.toString(16).padStart(6, "0")}`,
        );
    }

    let focusedLines = "";
    let zeroLines = "";
    let colour = "#fff";
    for (const id of visuals.keys()) {
      const visual = visuals.get(id);
      if (visual?.foreground) continue;
      const minimum = speedMinima.get(id);
      const zeroMinimum =
        minimum?.speed === 0 &&
        minimumPopupOpacity(state.seconds, minimum.time, reducedMotion.matches);
      const focused = focusedReviewTracks?.has(id);
      if (!zeroMinimum && !focused) continue;
      const path = boxOutlinePath(visual?.edges, camera, width, height);
      if (!path) continue;
      if (zeroMinimum) zeroLines += path;
      if (focused) {
        colour = zeroMinimum
          ? ZERO_MINIMUM_OUTLINE
          : `#${visual.colour.toString(16).padStart(6, "0")}`;
        focusedLines += path;
      }
    }
    const focus = selectedOutlinePaths ?? outlinePaths;
    focus[0].setAttribute("d", focusedLines);
    focus[1].setAttribute("d", focusedLines);
    focus[1].setAttribute("stroke", colour);
    outlinePaths[2].setAttribute("d", zeroLines);
  }

  function positionLabels(camera, damp = false) {
    if (!ui.labelLayer) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    positionReviewOutline(camera, w, h);
    if (w !== labelWidth || h !== labelHeight) {
      labelAnchors = new WeakMap();
      labelWidth = w;
      labelHeight = h;
    }
    const now = damp ? performance.now() : 0;
    for (const [id, el] of labels) {
      const visual = visuals.get(id);
      const box = visual?.edges;
      // Range fade, times the box's own opacity so a label dims with a box
      // outside a highlighted speed band.
      const opacity =
        box?.visible && el.textContent
          ? sceneRangeOpacity(box.position.length()) * (visual.opacity ?? 1)
          : 0;
      if (
        opacity === 0 ||
        !projectTrackLabel(
          projected,
          box,
          camera,
          surveyTraffic ? "top" : "roof",
        )
      ) {
        el.style.visibility = "hidden";
        labelAnchors.delete(el);
        continue;
      }
      let x = ((projected.x + 1) / 2) * w;
      let y = ((1 - projected.y) / 2) * h - 2;
      if (damp) {
        const anchor = labelAnchors.get(el);
        if (anchor) {
          if (dampTrackLabel(anchor, x, y, now)) markDirty();
          ({ x, y } = anchor);
        } else {
          labelAnchors.set(el, { x, y, time: now });
        }
      }
      const showSpeed =
        !surveyTraffic ||
        focusedReviewTracks?.has(id) ||
        hoveredReviewIds?.includes(id) ||
        hoveredTrackId === String(id);
      el.style.visibility = showSpeed ? "visible" : "hidden";
      el.style.opacity = String(opacity);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }
    positionTrackAnnotations(camera, w, h);
    if (milestoneLabels.size || speedMilestones.size)
      positionSpeedMilestones(camera, w, h);
  }

  /** Drops every box, trail and label. Used at a part change and at a wrap. */
  function resetVisuals({ invalidatePending = true } = {}) {
    clearFollowing();
    sceneryCamera?.reset();
    if (invalidatePending) viewRevision++;
    hasExtremeBox = false;
    hasRedBeam = false;
    for (const v of visuals.values()) v.dispose(scene);
    visuals.clear();
    for (const el of labels.values()) el.remove();
    labels.clear();
    for (const el of speedEventLabels.values()) el.remove();
    speedEventLabels.clear();
    for (const el of milestoneLabels.values()) el.remove();
    milestoneLabels.clear();
    featuredName?.remove();
    featuredName = featuredVisual = undefined;
    for (const path of outlinePaths ?? []) path.removeAttribute("d");
    for (const path of featuredOutlinePaths ?? []) path.removeAttribute("d");
    pointCloud.update([], 0);
  }

  let interpolatedFrames = 0;

  function needsCaptionHistory(frame, header) {
    return (
      surveyTraffic &&
      ui.labelLayer &&
      followingScopeAt(header, frame.t).available &&
      frame.tr?.some((track) => observedTrackSpeed(track) === undefined)
    );
  }

  function heldCaptions(frame, history, us, header) {
    const frames = followingScopePeriods(header)
      ? history.filter(({ t }) => followingScopeAt(header, t).available)
      : history;
    return heldTrackSpeeds(frame, frames, us, header?.frame_stride || 1);
  }

  function renderFrame(
    frame,
    partIndex,
    pointFrame = null,
    pointOpacity = 0,
    trailsByTrack = null,
    chaseHistory = [],
    motion = null,
    heldSpeeds = null,
  ) {
    // Track identifiers are export-local, so they carry no meaning across a
    // part boundary. Drop all visuals rather than let a trail jump sites.
    if (partIndex !== currentPart) {
      resetVisuals({ invalidatePending: false });
      currentPart = partIndex;
    }

    const coverage = followingScopeAt(
      session.parts[partIndex]?.header,
      frame.t,
    );
    contextAvailable = coverage.available;
    if (backgroundCloud)
      backgroundCloud.visible = state.backgroundVisible && contextAvailable;
    if (vectorGroup)
      vectorGroup.visible = state.vectorsVisible && contextAvailable;
    if (surveyLanes.length) updateSurveyLanes(partIndex, frame.t);
    updateLaneVisibility();
    updateCrosswalkVisibility();
    const previousChaseSubject = sceneryCamera?.chaseSubjectId;
    sceneryCamera?.observe(
      frame,
      partIndex,
      chaseHistory,
      contextAvailable ? buildingMask : null,
      {
        rate: state.rate,
        playing: state.playing,
        subjectIds: focusedReviewTracks,
        readAhead: (from, to) =>
          session.parts[partIndex].framesInRange(from, to, {
            skipUnavailable: true,
          }),
      },
      motion?.chasePositions,
    );
    if (sceneryCamera?.chaseSubjectId !== previousChaseSubject) notifyClock();
    if (ui.followingScopeStatus) {
      const text = coverage.scoped
        ? contextAvailable
          ? "Catalogued stationary review period · estimates remain provisional"
          : "Excluded review period · stationary context, lane overlays and following measurements unavailable"
        : "";
      if (ui.followingScopeStatus.textContent !== text)
        ui.followingScopeStatus.textContent = text;
    }
    const reviewFrame = contextAvailable
      ? frame
      : {
          ...frame,
          tr: (frame.tr ?? []).map((t) => ({
            ...t,
            following: undefined,
            spd: undefined,
            mspd: undefined,
          })),
        };

    let drewInterpolatedBox = false;
    const nextTracks = motion?.positions?.size
      ? new Map(motion.nextFrame.tr?.map((track) => [track.id, track]))
      : null;
    const seen = new Set();
    const isHighlighted = (id) =>
      hoveredReviewIds?.includes(id) || focusedReviewTracks?.has(id);
    const dimmedBySelection =
      surveyTraffic &&
      sceneryCamera?.mode !== "chase" &&
      reviewFrame.tr?.some(({ id }) => isHighlighted(id));
    hasExtremeBox = false;
    hasRedBeam = false;
    featuredVisual = undefined;
    for (const t of reviewFrame.tr ?? []) {
      const trackDisplay = ui.trackDisplay?.(t.id);
      if (trackDisplay === "hide") continue;
      const reviewing = reviewTracks.has(t.id);
      const featured = Boolean(
        surveyTraffic && String(t.id) === ui.featuredTrackId,
      );
      if (!featured && !reviewing && contextAvailable && buildingMask.hides(t))
        continue;
      seen.add(t.id);
      const band =
        followingReview || (!surveyTraffic && followingLabel(t))
          ? gapBand(t.following?.track_minimum_time_gap_s)
          : null;
      const sampledSpeed = observedTrackSpeed(t);
      const sampledBand =
        speedHarm && !band
          ? replaySampleSpeedBand(sampledSpeed, MPS_TO_MPH)
          : null;
      const colour = band
        ? Number.parseInt(band.colour.slice(1), 16)
        : (sampledBand?.colour ??
          (surveyTraffic
            ? SCENE_COLOURS.dynamic
            : followingReview
              ? 0x6b7c88
              : sceneTrackColour(t.c)));
      let v = visuals.get(t.id);
      if (!v) {
        v = new TrackVisual(scene, colour, {
          foreground: featured,
          emphasiseTrails: ui.wireframe,
          createOutline,
          speedBeamHeight: camera.far * 2,
          speedBeamPhase,
        });
        visuals.set(t.id, v);
      }
      // The recorded class can change while the same track stays visible.
      v.setColour(colour);
      v.setSpeedHarmBand(sampledBand);
      hasExtremeBox ||= sampledBand?.key === "extreme";
      if (featured) featuredVisual = v;
      const position = motion?.positions?.get(t.id);
      drewInterpolatedBox ||= Boolean(position && state.boxesVisible);
      const displayTrack = position ? { ...t, ...position } : t;
      const pose = surveyGrounding?.pose(displayTrack);
      v.update(displayTrack, pose);
      const bandMembers =
        selectedBand === null || partIndex !== 0
          ? null
          : (bandTracks?.get(selectedBand) ?? null);
      const opacity = dimmedBySelection
        ? isHighlighted(t.id)
          ? 1
          : TRACK_REVIEW_CONTEXT_OPACITY
        : !surveyTraffic && reviewTracks.size && !reviewing
          ? 0.35
          : speedBandOpacity(t.id, bandMembers);
      const highlightTrail = trackDisplay === "highlight";
      v.setTrailHighlight(highlightTrail);
      v.setOpacity(featured ? 1 : opacity);
      v.setVisible(state.boxesVisible, false);
      v.setTrailVisible(state.trailsVisible);
      hasRedBeam ||= sampledBand?.key === "high" && !highlightTrail;
      const trail = trailsByTrack?.get(t.id) ?? [];
      const highlightColour = highlightTrail
        ? SCENE_COLOURS.shortTrailReview
        : undefined;
      const last = trail.at(-1);
      const next =
        position && state.trailsVisible ? nextTracks?.get(t.id) : null;
      const groundedHead = last?.toUs === frame.t ? last.section?.[1] : null;
      // Start a fresh ribbon when an eligible bracket follows a birth or gap.
      const head =
        next && surveyTraffic
          ? (groundedHead ??
            groundRibbonSection(
              t,
              frame.t,
              surveyGrounding?.pose(t),
              surveyGrounding,
            ))
          : null;
      const end = head
        ? groundRibbonSection(
            next,
            motion.nextFrame.t,
            surveyGrounding?.pose(next),
            surveyGrounding,
          )
        : null;
      if (head && end) {
        const cap = sampleGroundRibbon(
          head,
          end,
          motion.us,
          surveyGrounding,
          pose?.up,
        );
        const ribbon = groundedHead ? trail : [];
        ribbon.push({ section: [head, cap] });
        v.setVehicleRibbon(ribbon, cap.time, highlightColour);
      } else if (last?.section) {
        v.setVehicleRibbon(
          trail,
          frame.t,
          highlightColour,
          motion?.us ?? frame.t,
        );
      } else {
        const tip =
          position && last?.toUs === frame.t
            ? {
                style: "interpolated",
                points: [last.points[1], sceneTrailPoint(displayTrack, pose)],
                colour: sampledBand?.colour ?? last.colour,
              }
            : null;
        v.setTrailSegments(tip ? [...trail, tip] : trail, highlightColour);
      }

      if (ui.labelLayer) {
        const heldSpeed = contextAvailable ? heldSpeeds?.get(t.id) : undefined;
        const mph = (sampledSpeed ?? heldSpeed) * MPS_TO_MPH;
        const text = surveyTraffic
          ? Number.isFinite(mph)
            ? formatTrackSpeed(mph)
            : ""
          : sceneTrackLabel(t, mph, followingReview);
        if (text || labels.has(t.id)) {
          const label = labelFor(t.id);
          if (label.textContent !== text) label.textContent = text;
          if (heldSpeed !== undefined)
            label.setAttribute("aria-description", "Last observed speed");
          else label.removeAttribute("aria-description");
          if (ui.reviewOutline)
            label.toggleAttribute(
              "data-track-focused",
              Boolean(focusedReviewTracks?.has(t.id)),
            );
          // These labels share a stacking context. Keep their true anchors and
          // paint the highest speed above any slower label it overlaps.
          if (!featured)
            label.style.zIndex = String(
              Math.round((Number.isFinite(mph) ? mph : 0) * 1000),
            );
          label.toggleAttribute(
            "data-speed-badge",
            Boolean(speedHarm && !band),
          );
          label.style.color = band?.colour ?? "";
          if (sampledBand) label.dataset.speedTone = sampledBand.key;
          else delete label.dataset.speedTone;
          label.style.borderColor =
            sampledBand?.css ??
            (speedHarm && !band ? SCENE_CSS_COLOURS.dynamic : "");
          label.title = surveyTraffic
            ? onTrackSelection
              ? `View the speed graph for ${String(t.id) === ui.featuredTrackId ? "Grandma" : `track ${formatSurveyTrackId(t.id)}`}`
              : ""
            : !contextAvailable
              ? "Outside catalogued stationary review coverage"
              : t.following
                ? `Follower ${t.id} → leader ${t.following.leader_id || "unavailable"}; DRAC: ${t.following.drac_status ?? "unavailable"}; follower ${t.following.follower_speed_mps ?? "?"} m/s, leader ${t.following.leader_speed_mps ?? "?"} m/s; ${coverage.scoped ? "minimum within review coverage" : "whole-track minimum"} net time gap ${t.following.track_minimum_time_gap_s ?? "unavailable"} s (includes later evidence)`
                : "";
        }
      }
    }
    for (const [id, v] of visuals) {
      if (!seen.has(id)) {
        v.dispose(scene);
        visuals.delete(id);
        labels.get(id)?.remove();
        labels.delete(id);
        milestoneLabels.get(id)?.remove();
        milestoneLabels.delete(id);
      }
    }
    clearFollowing();
    if (state.boxesVisible)
      for (const pair of followingRelationships(reviewFrame)) {
        if (!seen.has(pair.follower.id) || !seen.has(pair.leader.id)) continue;
        const z = Math.min(pair.follower.z ?? 0, pair.leader.z ?? 0) + 0.12;
        const geometry = new THREE.BufferGeometry().setFromPoints(
          pair.path.map(
            (p) =>
              new THREE.Vector3(toSceneX(p[0]), toSceneY(z), toSceneZ(p[1])),
          ),
        );
        followingGroup.add(
          new THREE.Line(
            geometry,
            new THREE.LineBasicMaterial({
              color: pair.colour,
              depthTest: false,
              transparent: true,
              opacity: 0.9,
            }),
          ),
        );
      }
    pointCloud.update(pointFrame?.p, pointOpacity);
    render();
    if (ui.showSourceDiagnostics && drewInterpolatedBox) interpolatedFrames++;
    return seen.size;
  }

  // ---- transport ----------------------------------------------------------

  const state = {
    seconds: Number.isFinite(ui.startSeconds)
      ? Math.min(session.duration, Math.max(0, ui.startSeconds))
      : 0,
    // Capture freezes on one frame; nothing should advance on its own.
    playing: !capture && !staged && !ui.startPaused && autoplayScene(),
    // Read from the markup so the selector is the one place the default lives.
    rate: Number(ui.rate?.value) || 1,
    pending: false,
    // Mirror each toggle's own checkbox default rather than assuming one, so
    // a harness that omits a checkbox entirely still starts at the same
    // visibility the production page's checked="" markup implies. Previously
    // these were left unset until a change event first fired, which — for
    // lidarVisible specifically, read in a plain truthy check — meant a
    // scene's point-cloud overlay silently failed to appear on first load.
    boxesVisible: ui.boxesToggle?.checked ?? true,
    trailsVisible: ui.trailsToggle?.checked ?? true,
    backgroundVisible: ui.backgroundToggle?.checked ?? false,
    gridVisible: ui.gridToggle?.checked ?? true,
    vectorsVisible: ui.vectorsToggle?.checked ?? true,
    lidarVisible: ui.lidarToggle?.checked ?? true,
    loopOpening: ui.openingLoopToggle?.checked ?? false,
  };
  const interpolate = ui.fullRateTrailMode === "linear";
  const usePlaybackWallClock =
    interpolate ||
    (ui.fullRateTrailMode === "hold" &&
      session.parts[0]?.header?.frame_stride === 1);
  const playbackWallClock = usePlaybackWallClock
    ? createPlaybackWallClock(() => performance.now(), !document.hidden)
    : null;
  if (backgroundCloud) backgroundCloud.visible = state.backgroundVisible;
  groundGroup.visible = state.gridVisible;
  if (vectorGroup) vectorGroup.visible = state.vectorsVisible;
  const playbackDuration = () =>
    sceneLoopDuration(
      session.duration,
      pointCloudSession?.duration,
      state.loopOpening && !reviewRange,
    );

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  async function show(seconds) {
    if (signal.aborted) return false;
    if (state.pending) {
      state.refreshRequested = true;
      return;
    }
    state.pending = true;
    const revision = viewRevision;
    try {
      const { frame, partIndex, nextFrame, us } = await session.frameAt(
        seconds,
        {
          peekNext:
            interpolate ||
            (sceneryCamera?.mode === "chase" &&
              ui.fullRateTrailMode !== "hold"),
        },
      );
      if (!frame) return false;
      const header = session.parts[partIndex]?.header;
      const fullRate =
        header?.frame_stride === 1 &&
        (interpolate || ui.fullRateTrailMode === "hold");
      let pointFrame = null;
      let pointOpacity = 0;
      if (
        state.lidarVisible &&
        pointCloudSession &&
        partIndex === 0 &&
        seconds < pointCloudSession.duration
      ) {
        pointOpacity = pointCloudOverlayOpacity(
          seconds,
          pointCloudSession.duration,
          {
            fadeOutSeconds: pointCloudSession.manifest?.fade_out_seconds,
            fadeInSeconds: pointCloudSession.manifest?.loop_fade_in_seconds,
            loopingIn: state.pointCloudLoopingIn,
          },
        );
        // Use the tracked frame's timestamp, not the animation clock. Both
        // exports contain this frame, so the boxes and returns cannot drift.
        if (pointOpacity > 0) {
          const pointPart = pointCloudSession.parts[0];
          try {
            if (!pointPart.isUnavailable(frame.t)) {
              const sample = await pointPart.frameAtOffset(frame.t);
              pointPart.prefetchAfter(frame.t);
              if (sample?.t === frame.t) pointFrame = sample;
            }
          } catch (err) {
            if (!(err instanceof ChunkUnavailableError)) throw err;
          }
          // The tracks play on without their overlay.
          if (!pointFrame) {
            pointOpacity = 0;
            if (ui.gapWarning) ui.gapWarning.hidden = false;
          }
        }
        if (
          state.pointCloudLoopingIn &&
          seconds >= (pointCloudSession.manifest?.loop_fade_in_seconds ?? 2)
        ) {
          state.pointCloudLoopingIn = false;
        }
      }
      if (!state.lidarVisible) {
        pointFrame = null;
        pointOpacity = 0;
      }
      // Chase also uses the recorded path when visible trails are off.
      let trailsByTrack = null;
      let chaseHistory = [];
      let heldSpeeds = null;
      const trailSeconds = state.trailsVisible
        ? (state.trailHistorySec ?? 5)
        : 0;
      const chaseSeconds = sceneryCamera?.historySeconds ?? 0;
      const captionSeconds = needsCaptionHistory(frame, header)
        ? SPEED_CAPTION_HOLD_US / 1e6
        : 0;
      if (trailSeconds || chaseSeconds || captionSeconds) {
        const history = await session.trailHistoryForPart(
          partIndex,
          us ?? session.locate(seconds).us,
          Math.max(trailSeconds, chaseSeconds, captionSeconds),
          { skipUnavailable: true },
        );
        if (captionSeconds)
          heldSpeeds = heldCaptions(
            frame,
            history.frames,
            history.toUs,
            header,
          );
        if (chaseSeconds) chaseHistory = history.frames;
        if (trailSeconds) {
          const fromUs = Math.max(
            history.fromUs,
            history.toUs - trailSeconds * 1e6,
          );
          const frames =
            fromUs > history.fromUs
              ? history.frames.filter((f) => f.t >= fromUs)
              : history.frames;
          trailsByTrack = buildTrailSegments(
            frames,
            (frame.tr ?? []).flatMap(({ id }) =>
              ui.trackDisplay?.(id) === "hide" ? [] : [id],
            ),
            buildingMask,
            undefined,
            surveyTraffic,
            surveyGrounding,
            reviewTracks,
            speedHarm,
            { fullRate },
          );
          state.effectiveTrailHistorySec = (history.toUs - fromUs) / 1e6;
        }
      }
      if (revision !== viewRevision) return;
      const chaseBracketing =
        sceneryCamera?.mode === "chase" && ui.fullRateTrailMode !== "hold";
      const stride = header?.frame_stride;
      const interpolatedPositions =
        nextFrame &&
        ((interpolate && stride === 1) ||
          (chaseBracketing && (stride === 1 || stride === 2))) &&
        followingScopeAt(header, frame.t).available &&
        followingScopeAt(header, nextFrame.t).available
          ? interpolateTrackPositions(
              frame,
              nextFrame,
              us,
              buildingMask,
              stride,
            )
          : null;
      const displayPositions =
        pointFrame?.p?.length && pointOpacity > 0
          ? null
          : interpolatedPositions;
      const n = renderFrame(
        frame,
        partIndex,
        pointFrame,
        pointOpacity,
        trailsByTrack,
        chaseHistory,
        us === undefined
          ? null
          : {
              positions: displayPositions,
              chasePositions: interpolatedPositions,
              nextFrame,
              us,
            },
        heldSpeeds,
      );
      if (ui.stats) {
        const tracks = frame.tr ?? [];
        const speeds = tracks.map((t) => t.spd ?? 0);
        const fastest = speeds.length ? Math.max(...speeds) : 0;
        // Named by mode rather than totalled, because "14 on foot" says
        // something about a street that "14 objects" does not.
        let vehicle = 0;
        let person = 0;
        let cycle = 0;
        for (const t of tracks) {
          if (t.c === "car" || t.c === "bus" || t.c === "truck") vehicle++;
          else if (t.c === "pedestrian") person++;
          else if (t.c === "cyclist" || t.c === "motorcyclist") cycle++;
        }
        const parts = [];
        if (vehicle) parts.push(`${vehicle} vehicle${vehicle > 1 ? "s" : ""}`);
        if (person) parts.push(`${person} walking`);
        if (cycle) parts.push(`${cycle} cycling`);
        ui.stats.textContent =
          (parts.length ? parts.join(" · ") : `${n} tracked`) +
          (fastest > 0
            ? ` · fastest ${(fastest * MPS_TO_MPH).toFixed(0)} mph`
            : "");
      }
      return true;
    } catch (err) {
      if (revision !== viewRevision) return;
      if (err instanceof ChunkUnavailableError) skipUnavailableChunk();
      else reportError(err);
    } finally {
      state.pending = false;
      if (state.refreshRequested) {
        state.refreshRequested = false;
        void show(state.seconds);
      }
    }
  }

  // Hosts that keep a timeline of their own follow this clock rather than
  // running a second one: see session.playback below.
  const clockListeners = new Set();
  let seekRevision = 0;
  let orbitStops = 0;
  const orbiting = () =>
    flying && (sceneryCamera?.mode ?? "aerial") === "aerial";
  const clockSnapshot = () => ({
    seconds: state.seconds,
    playing: state.playing,
    loopOpening: state.loopOpening,
    rate: state.rate,
    duration: playbackDuration(),
    orbiting: orbiting(),
    cameraMode: sceneryCamera?.mode ?? "aerial",
    chaseSubjectId: sceneryCamera?.chaseSubjectId ?? null,
    seekRevision,
    orbitStops,
  });

  function syncUI() {
    strip?.setPlayhead(state.seconds);
    // The strip is a slider to a screen reader, so it has to say where it is.
    if (ui.timelineCanvas) {
      ui.timelineCanvas.setAttribute(
        "aria-valuenow",
        String(Math.round(state.seconds)),
      );
      ui.timelineCanvas.setAttribute(
        "aria-valuetext",
        `${formatClock(state.seconds)} of ${formatClock(playbackDuration())}`,
      );
    }
    if (ui.clock) ui.clock.textContent = formatClock(state.seconds);
    const playAction = state.playing ? "Pause" : "Play";
    if (
      ui.playToggle &&
      ui.playToggle.getAttribute("aria-label") !== playAction
    ) {
      if (!ui.playToggle.hasAttribute("data-icon-only"))
        ui.playToggle.textContent = playAction;
      ui.playToggle.setAttribute("aria-label", playAction);
    }
    notifyClock();
  }

  function notifyClock() {
    if (!clockListeners.size) return;
    const snapshot = clockSnapshot();
    for (const listener of clockListeners) listener(snapshot);
  }

  const chasePlaythroughLimit = 2;
  let chasePlaythroughs = 0;

  function clearChaseLimit() {
    chasePlaythroughs = 0;
    if (ui.chaseLimitNotice) ui.chaseLimitNotice.hidden = true;
  }

  function setSceneryCameraMode(mode) {
    if (sceneryCamera.mode !== mode) {
      clearChaseLimit();
      labelAnchors = new WeakMap();
    }
    sceneryCamera.setMode(mode);
    syncFlyToggle();
    notifyClock();
  }

  function syncFlyToggle() {
    const toggle = ui.flyToggle;
    if (!toggle) return;
    const street = sceneryCamera?.mode === "street";
    const label = street ? "Spin" : "Fly";
    toggle.hidden = !street && !canFly;
    toggle.textContent = label;
    toggle.setAttribute("aria-label", label);
    toggle.setAttribute("aria-checked", String(flying));
  }

  function stopAtChaseLimit() {
    if (!state.playing || sceneryCamera?.mode !== "chase") return false;
    chasePlaythroughs++;
    if (chasePlaythroughs < chasePlaythroughLimit) return false;
    state.playing = false;
    state.seconds = playbackDuration();
    state.refreshRequested = false;
    if (ui.chaseLimitNotice) ui.chaseLimitNotice.hidden = false;
    return true;
  }

  function stopAtPlaybackEnd() {
    // Keep the outgoing recording moving if it wraps before the departure.
    if (!state.loopOpening && onEnd?.()) return false;
    return stopAtChaseLimit();
  }

  function seekPlayback(seconds, { fromTrackReview = false } = {}) {
    if (fromTrackReview && state.loopOpening && !reviewRange) {
      ui.openingLoopToggle.checked = false;
      setOpeningLoop(false);
    }
    // A seek starts a new shot and must not be mistaken for a natural ending.
    seekRevision++;
    playbackWallClock?.reset();
    resetVisuals();
    state.pointCloudLoopingIn = false;
    state.seconds = Math.min(
      Math.max(Number(seconds) || 0, reviewRange?.start ?? 0),
      reviewRange?.end ?? playbackDuration(),
    );
    void show(state.seconds);
    syncUI();
  }

  function setPlaybackPlaying(playing) {
    if (!playing && state.playing && playbackWallClock)
      advancePlayback(playbackWallClock.elapsed());
    if (playing && !state.playing) {
      playbackWallClock?.reset();
      if (chasePlaythroughs >= chasePlaythroughLimit) clearChaseLimit();
      const duration = playbackDuration();
      if (duration > 0 && state.seconds >= duration) {
        resetVisuals();
        state.seconds = 0;
        state.pointCloudLoopingIn = state.lidarVisible;
      }
    }
    state.playing = playing;
    syncUI();
  }

  function togglePlayback() {
    setPlaybackPlaying(!state.playing);
  }

  function seekFromInput(seconds, options) {
    if (reviewControls) reviewControls.seek(seconds, options);
    else seekPlayback(seconds);
  }

  function onViewportKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return false;
    if (event.key === " ") {
      if (!event.repeat) togglePlayback();
      return true;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      seekFromInput(state.seconds + (event.key === "ArrowLeft" ? -2 : 2), {
        keepTrack: true,
      });
      return true;
    }
    return false;
  }

  // Playback must not stop on a frame it cannot follow. It moves on to the next
  // chunk, and past the last one it goes round again, as it does at the end of
  // a whole recording. The chunks it found missing are not asked for again.
  function skipUnavailableChunk() {
    if (ui.gapWarning) ui.gapWarning.hidden = false;
    const target = sceneSkipTarget(session, state.seconds);
    if (!target) {
      reportError(new SceneError("No frames of this survey could be loaded."));
      return;
    }
    if (reviewRange && (target.wrapped || target.seconds >= reviewRange.end)) {
      state.seconds = reviewRange.end;
      return;
    }
    if (target.wrapped && stopAtPlaybackEnd()) {
      syncUI();
      return;
    }
    // A skip is a jump, as a wrap is: no trail should draw a line across it.
    resetVisuals();
    if (target.wrapped) state.pointCloudLoopingIn = state.lidarVisible;
    state.seconds = target.seconds;
    playbackWallClock?.reset();
    state.refreshRequested = true;
    syncUI();
  }

  function reportError(err) {
    const msg =
      err instanceof SceneError
        ? err.message
        : "The survey could not be loaded.";
    if (ui.status) {
      ui.status.textContent = msg;
      ui.status.hidden = false;
    }
    state.playing = false;
    syncUI();
  }

  // Ease camera and visual effects across slow redraws. Full-rate playback
  // uses its own monotonic clock to keep capture time aligned during a stall.
  const MAX_WALL_STEP_SEC = 0.25;

  let surveyDeparture = null;

  function settleSurveyDeparture(aligned) {
    const pending = surveyDeparture;
    surveyDeparture = null;
    pending?.showCountdown?.(null);
    pending?.resolve(aligned);
  }
  teardown.onDispose(() => settleSurveyDeparture(false));

  /** Wall clock of the previous animation frame; 0 means "no delta yet". */
  let lastWall = 0;

  function advancePlayback(elapsed) {
    if (!state.playing) return;
    if (
      reviewRange &&
      state.seconds + elapsed * state.rate >= reviewRange.end
    ) {
      const finished = reviewRange;
      state.seconds = finished.end;
      state.playing = false;
      finished.onEnd();
      if (!state.playing) void show(state.seconds);
    } else {
      const next = advanceSceneClock(
        state.seconds,
        elapsed,
        state.rate,
        playbackDuration(),
      );
      // At the chase limit, keep the last drawn frame until Play is pressed.
      if (!next.wrapped || !stopAtPlaybackEnd()) {
        state.seconds = next.seconds;
        // A wrap is a jump, so no trail should draw across it.
        if (next.wrapped) {
          resetVisuals();
          state.pointCloudLoopingIn = state.lidarVisible;
        }
        void show(state.seconds);
      }
    }
    syncUI();
  }

  function setPlaybackRate(rate) {
    if (playbackWallClock) advancePlayback(playbackWallClock.elapsed());
    state.rate = Number(rate) > 0 ? Number(rate) : 1;
    if (ui.rate) ui.rate.value = String(state.rate);
    syncUI();
  }

  function loop(now) {
    if (signal.aborted) return;
    const raw = lastWall ? (now - lastWall) / 1000 : 0;
    const wallDt = Math.min(Math.max(raw, 0), MAX_WALL_STEP_SEC);
    lastWall = now;
    const animateSpeed =
      state.playing && state.boxesVisible && !reducedMotion.matches;
    const redDashMoving = animateSpeed && hasRedBeam;
    if (redDashMoving)
      speedBeamPhase.value =
        (speedBeamPhase.value + wallDt * SPEED_BEAM_DRIFT_MPS) %
        SPEED_BEAM_STRIPE_SPACING_M;
    const pulseMoving = animateSpeed && hasExtremeBox;
    speedPulseTime = pulseMoving
      ? (speedPulseTime + wallDt) % EXTREME_SPEED_PULSE_SECONDS
      : 0;
    const nextPulse = pulseMoving ? extremeSpeedPulse(speedPulseTime) : 1;
    const pulseChanged = nextPulse !== speedPulse;
    if (pulseChanged) {
      speedPulse = nextPulse;
      for (const visual of visuals.values()) visual.setSpeedPulse(speedPulse);
    }

    if (
      surveyDeparture &&
      (!surveyDeparture.alive() ||
        !flying ||
        (sceneryCamera && sceneryCamera.mode !== "aerial"))
    )
      settleSurveyDeparture(false);

    // The drone runs on wall time, not scene time, so it keeps circling while
    // playback is paused and does not fly at sixteen times the speed when the
    // recording does.
    if (flying && sceneryCamera?.mode === "street") {
      // Street level uses the ground anchor at eye height for the whole turn.
      sceneCamera.turnAzimuth((Math.PI / 15) * wallDt);
    } else if (flying && flight) {
      let untilTangent = Infinity;
      if (surveyDeparture) {
        untilTangent = orbitTimeToPhase(
          flightSeconds,
          surveyDeparture.phase,
          flight.cycle,
        );
        if (!surveyDeparture.departNow())
          surveyDeparture.showCountdown?.(untilTangent);
      }
      const immediate = surveyDeparture?.departNow();
      const departing = immediate || untilTangent <= wallDt;
      const step = immediate ? 0 : departing ? untilTangent : wallDt;
      flightSeconds += step;
      if (step > 0)
        sceneCamera.turnAzimuth(THREE.MathUtils.degToRad(step * flight.rate));
      if (departing) {
        transitOwnsDrawing = true;
        setFlying(false);
        settleSurveyDeparture({ immediate: Boolean(immediate) });
      }
    }

    advancePlayback(playbackWallClock?.elapsed() ?? wallDt);
    // Redraw for anything that changed the view without changing the frame:
    // an orbit, a pan, a zoom, a resize. This is what keeps the viewport live
    // while playback is paused.
    const chaseMoving = sceneryCamera?.advance(wallDt);
    if (
      viewDirty ||
      scenery?.active ||
      redDashMoving ||
      pulseChanged ||
      chaseMoving
    ) {
      viewDirty = false;
      render();
    }
    requestAnimationFrame(loop);
  }

  viewportKeyHandler = onViewportKey;
  if (ui.playToggle) on(ui.playToggle, "click", togglePlayback);
  on(ui.rate, "change", () => setPlaybackRate(ui.rate.value));
  if (ui.lidarToggle) {
    on(ui.lidarToggle, "change", () => {
      state.lidarVisible = ui.lidarToggle.checked;
      state.pointCloudLoopingIn = false;
      if (!state.lidarVisible) pointCloud.update([], 0);
      void show(state.seconds);
      render();
    });
  }
  if (ui.boxesToggle) {
    on(ui.boxesToggle, "change", () => {
      state.boxesVisible = ui.boxesToggle.checked;
      for (const visual of visuals.values()) {
        visual.setVisible(state.boxesVisible);
      }
      render();
    });
  }
  if (ui.trailsToggle) {
    ui.trailsToggle.title = speedHarm
      ? "Trail colours show sampled speed."
      : "Trails: solid = observed; amber dashes = predicted; grey dashes = unrecorded support; cyan = provisional; purple = final";
    on(ui.trailsToggle, "change", () => {
      state.trailsVisible = ui.trailsToggle.checked;
      for (const visual of visuals.values()) {
        visual.setTrailVisible(state.trailsVisible);
      }
      render();
    });
  }
  if (ui.backgroundToggle) {
    on(ui.backgroundToggle, "change", () => {
      state.backgroundVisible = ui.backgroundToggle.checked;
      if (backgroundCloud)
        backgroundCloud.visible = state.backgroundVisible && contextAvailable;
      render();
    });
  }
  if (ui.gridToggle) {
    on(ui.gridToggle, "change", () => {
      state.gridVisible = ui.gridToggle.checked;
      groundGroup.visible = state.gridVisible;
      render();
    });
  }
  if (ui.vectorsToggle) {
    on(ui.vectorsToggle, "change", () => {
      state.vectorsVisible = ui.vectorsToggle.checked;
      if (vectorGroup)
        vectorGroup.visible = state.vectorsVisible && contextAvailable;
      render();
    });
  }
  on(lanesToggle, "change", () => {
    updateLaneVisibility();
    markDirty();
  });
  on(ui.crosswalkToggle, "change", () => {
    updateCrosswalkVisibility();
    markDirty();
  });
  function updatePlaybackDuration() {
    strip?.setDuration(playbackDuration());
    if (ui.duration) ui.duration.textContent = formatClock(playbackDuration());
  }
  function setOpeningLoop(enabled) {
    state.loopOpening = enabled;
    if (enabled && state.seconds >= playbackDuration()) {
      playbackWallClock?.reset();
      resetVisuals();
      state.seconds = 0;
      state.pointCloudLoopingIn = state.lidarVisible;
      void show(0);
    }
    updatePlaybackDuration();
    syncUI();
  }
  on(ui.openingLoopToggle, "change", () =>
    setOpeningLoop(ui.openingLoopToggle.checked),
  );
  // Returning to a hidden tab should resume, not skip ahead.
  on(document, "visibilitychange", () => {
    if (playbackWallClock) {
      if (document.hidden) advancePlayback(playbackWallClock.elapsed());
      playbackWallClock.setVisible(!document.hidden);
    }
    if (document.visibilityState === "visible") lastWall = 0;
  });

  // --- viewport controls ---------------------------------------------------

  /** Marks one chip as the active viewpoint, or none while the drone flies. */
  function markPreset(id) {
    for (const el of ui.presets?.querySelectorAll("[data-preset]") ?? []) {
      el.setAttribute("aria-pressed", String(el.dataset.preset === id));
    }
  }

  /**
   * Starts or lands the drone.
   *
   * Landing leaves the camera exactly where it is: the point of touching a
   * control is to keep what you were looking at. Taking off keeps the framed
   * target, elevation and distance and starts turning from the current bearing.
   */
  setFlying = (next) => {
    if (next === flying) return;
    const street = sceneryCamera?.mode === "street";
    const wasOrbiting = orbiting();
    flying = next && (street || canFly);
    if (wasOrbiting && !flying && !transitOwnsDrawing) orbitStops++;
    if (flying && !street) {
      if (sceneryCamera && ui.scenery?.cameraSelect) {
        setSceneryCameraMode("aerial");
        ui.scenery.cameraSelect.value = "aerial";
      }
      sceneCamera.lockOrbitToView();
      flightSeconds = flight.phaseFor(
        sceneCamera.currentVantage({ precise: true }).azimuth_deg,
      );
    }
    if (flying) markPreset(null);
    syncFlyToggle();
    syncUI();
  };

  if (cameraDebug && !capture && !ui.fixedCamera) {
    function useSurveyCamera() {
      setFlying(false);
      if (sceneryCamera && sceneryCamera.mode !== "aerial") {
        setSceneryCameraMode("aerial");
        if (ui.scenery?.cameraSelect) ui.scenery.cameraSelect.value = "aerial";
      }
      markPreset(null);
    }
    function inspect(crossings, listen, requestedId, requestedView) {
      return mountCrosswalkView({
        select: cameraDebug.querySelector("[data-crosswalk-view]"),
        overlay: cameraDebug.querySelector("[data-crosswalk-overlay]"),
        markDirty,
        crossings,
        on: listen,
        requestedId,
        requestedView,
        frame(span, mode) {
          const view = crossingView(
            buildCrosswalks(span.paint),
            mode,
            northAzimuthDeg,
          );
          if (!view) return false;
          useSurveyCamera();
          sceneCamera.frameSphere(view);
          return true;
        },
        reset() {
          useSurveyCamera();
          setCameraView(openingView);
        },
      });
    }
    crossingInspection = inspect(
      savedCrosswalks,
      on,
      ui.requestedCrosswalk,
      ui.requestedCrosswalkView,
    );
    const panel = cameraDebug.querySelector("[data-crosswalk-preview]");
    const badge = cameraDebug.querySelector("[data-crosswalk-badge]");
    if (
      panel &&
      badge &&
      previewHash &&
      surveyTraffic &&
      vectorsPlacement?.check?.passed &&
      !crosswalkPaint &&
      !savedCrosswalks?.length &&
      ui.crosswalkToggle
    ) {
      teardown.onDispose(
        mountCrosswalkPreview({
          panel,
          badge,
          on,
          scene: {
            site: ui.siteId,
            placement: vectorsPlacement,
            parts: session.parts,
            hash: previewHash,
          },
          apply(crossings) {
            const mesh = previewMesh(
              crossings,
              createCrosswalkPaint,
              crosswalkHeight,
            );
            const temporary = new AbortController();
            const listen = (node, type, fn) =>
              node.addEventListener(type, fn, { signal: temporary.signal });
            crossingInspection = inspect(
              crossings,
              listen,
              crossings[0].id,
              "overhead",
            );
            const wasChecked = ui.crosswalkToggle.checked;
            ui.crosswalkToggle.checked = true;
            if (crosswalkLabel) crosswalkLabel.hidden = false;
            scene.add(mesh);
            crosswalkPaint = mesh;
            updateCrosswalkVisibility();
            markDirty();
            return () => {
              temporary.abort();
              crossingInspection?.dispose();
              crossingInspection = undefined;
              ui.crosswalkToggle.checked = wasChecked;
              if (crosswalkLabel) crosswalkLabel.hidden = true;
              mesh.removeFromParent();
              mesh.geometry.dispose();
              mesh.material.dispose();
              crosswalkPaint = null;
              useSurveyCamera();
              if (openingView) setCameraView(openingView);
              markDirty();
            };
          },
        }),
      );
    }
    if (crossingInspection) teardown.onDispose(crossingInspection.dispose);
  }

  if (ui.presets) {
    ui.presets.replaceChildren();
    for (const vantage of vantages) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scene-chip";
      btn.textContent = vantage.label;
      btn.dataset.preset = vantage.id;
      btn.setAttribute("aria-pressed", "false");
      on(btn, "click", () => {
        // Picking a viewpoint is a request to stay there, so the drone lands.
        setFlying(false);
        markPreset(sceneCamera.applyPreset(vantage.id));
        // No render() here: moving the camera marks the view dirty and the
        // next animation frame draws it, paused or not.
      });
      ui.presets.appendChild(btn);
    }
  }

  if (ui.flyToggle) {
    if (ui.flyTip) ui.flyTip.hidden = !canFly;
    on(ui.flyToggle, "click", () => setFlying(!flying));
  }

  // The angle-review panel explicitly asks each of its previews to orbit.
  if (canFly && !staged && ui.orbitPreview) {
    flying = true;
    sceneCamera.lockOrbitToView();
    flightSeconds = 0;
  } else {
    markPreset(vantages[0]?.id);
  }
  syncFlyToggle();

  // Framing a useful angle is easy; describing it to whoever edits the scene
  // is not. This hands over the exact numbers a vantage is stored in.
  on(ui.compass, "click", () => {
    setFlying(false);
    sceneCamera.applyVantage(
      northOverhead(sceneCamera.currentVantage(), northAzimuthDeg),
    );
    markPreset(null);
  });
  mountSceneDev({
    panel: ui.devPanel,
    captureView: ui.captureView,
    siteId: ui.siteId,
    gridAzimuthDeg: ui.gridAzimuthDeg,
    northAzimuthDeg: ui.northAzimuthDeg,
    onTop: () => {
      setFlying(false);
      sceneCamera.applyVantage({ azimuth_deg: 0, polar_deg: 0, zoom: 0.85 });
      markPreset(null);
    },
    onChange: (angles) => {
      const updatedVantages = sceneCamera.setVantages(
        authoredVantages,
        angles.north_azimuth_deg,
      );
      for (const button of ui.presets?.querySelectorAll("[data-preset]") ??
        []) {
        const vantage = updatedVantages.find(
          (v) => v.id === button.dataset.preset,
        );
        if (vantage) button.textContent = vantage.label;
      }
      // Registered ground is fixed in the data frame; camera hints cannot rotate it.
      northAzimuthDeg = angles.north_azimuth_deg;
      render();
    },
  });

  if (ui.captureView) {
    on(ui.captureView, "click", async () => {
      const v = sceneCamera.currentVantage();
      const text = JSON.stringify(v);
      let copied = false;
      try {
        if (!navigator.clipboard?.writeText)
          throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        // Clipboard access is often refused; the numbers are shown either way.
      }
      if (ui.captureOutput) {
        ui.captureOutput.textContent = text;
        ui.captureOutput.hidden = false;
      }
      ui.captureView.textContent = copied
        ? "Copied"
        : "Copy failed — shown below";
      setTimeout(() => {
        ui.captureView.textContent = "Copy this view";
      }, 2200);
    });
  }

  if (ui.modeToggle) {
    const setMode = (mode) => {
      const active = sceneCamera.setMode(mode);
      for (const el of ui.modeToggle.querySelectorAll("[data-mode]")) {
        el.setAttribute("aria-pressed", String(el.dataset.mode === active));
      }
    };
    for (const el of ui.modeToggle.querySelectorAll("[data-mode]")) {
      on(el, "click", () => setMode(el.dataset.mode));
    }
    setMode("orbit");
  }

  // --- timeline annotation -------------------------------------------------

  if (ui.timelineCanvas && ui.timelineURL) {
    try {
      const summary = await timelineRequest;
      if (summary) {
        bandTracks = speedBandTracks(summary);
        renderSceneSpeedStats(ui.speedStats, summary);
        strip = createTimelineStrip({
          canvas: ui.timelineCanvas,
          summary,
          duration: session.duration,
          mode: followingReview ? "following" : "traffic",
          darkTheme: ui.timelineDarkTheme,
          cycleColour: surveyTraffic
            ? SCENE_CSS_COLOURS.surveyCycle
            : undefined,
          vehicleTimelineBands: surveyTraffic
            ? (ui.vehicleTimelineBands ?? [])
            : undefined,
          trackTimelineBands: surveyTraffic ? ui.trackTimelineBands : undefined,
          reviewPeriods: followingScopePeriods(session.parts[0]?.header)?.map(
            (p) => ({
              start:
                Number(p.start - BigInt(session.parts[0].header.start_ns)) /
                1e9,
              end:
                Number(p.end - BigInt(session.parts[0].header.start_ns)) / 1e9,
            }),
          ),
          onSeek: seekFromInput,
        });
        strip.setDuration(playbackDuration());
      } else {
        renderSceneSpeedStats(ui.speedStats, null);
      }
    } catch {
      renderSceneSpeedStats(ui.speedStats, null);
      // A scene without a summary still plays; these annotations are aids,
      // not prerequisites.
    }
  }

  if (ui.duration) ui.duration.textContent = formatClock(playbackDuration());
  if (ui.title) ui.title.textContent = session.title;

  /**
   * Freezes the scene on one exact frame, camera and layer set. The one
   * preparation path for a capture view: called both from a URL-booted
   * harness page and, for every view after the first in one recipe, from the
   * capture tool driving this same page directly — never a second, divergent
   * render path.
   *
   * @param {object} viewSpec see scene-capture.js's ViewSpec shape
   * @returns {Promise<{resolvedFrame: object, effectiveTrailHistorySec: number}>}
   */
  async function applyView(viewSpec) {
    validateView(viewSpec);
    const { partIndex, frame, us, frameIndex } = await resolveFrameSelector(
      session,
      viewSpec.frame,
    );
    validateCaptureCoordinateFrame(session.parts[partIndex].header);

    const layers = viewSpec.layers ?? {};
    state.boxesVisible = !!layers.boxes;
    state.trailsVisible = !!layers.trails;
    state.lidarVisible = !!layers.lidar;
    state.trailHistorySec = layers.trailHistorySec ?? 5;

    let trailsByTrack = null;
    let effectiveTrailHistorySec = 0;
    if (state.trailsVisible) {
      const trackIds = (frame.tr ?? []).map((t) => t.id);
      const history = await session.trailHistoryForPart(
        partIndex,
        us,
        state.trailHistorySec,
      );
      trailsByTrack = buildTrailSegments(
        history.frames,
        trackIds,
        buildingMask,
        undefined,
        surveyTraffic,
        surveyGrounding,
        null,
        speedHarm,
      );
      effectiveTrailHistorySec = (history.toUs - history.fromUs) / 1e6;
    }
    state.effectiveTrailHistorySec = effectiveTrailHistorySec;

    let pointFrame = null;
    let pointOpacity = 0;
    if (state.lidarVisible) {
      // The clip overlay only ever aligns with part 0 (see show()'s own
      // guard above) — requesting LiDAR against any other part, or a part 0
      // instant past the overlay's own duration, has no points to show.
      if (
        !pointCloudSession ||
        partIndex !== 0 ||
        us / 1e6 >= pointCloudSession.duration
      ) {
        throw new SceneError(
          "LiDAR layer requested but this export has no point-cloud overlay for the resolved frame",
        );
      }
      pointFrame = (await pointCloudSession.frameAt(us / 1e6)).frame;
      pointOpacity = 1;
    }

    const part = session.parts[partIndex];
    const heldSpeeds = needsCaptionHistory(frame, part.header)
      ? heldCaptions(
          frame,
          await part.framesInRange(us - SPEED_CAPTION_HOLD_US, us, {
            skipUnavailable: true,
          }),
          us,
          part.header,
        )
      : null;
    renderFrame(
      frame,
      partIndex,
      pointFrame,
      pointOpacity,
      trailsByTrack,
      [],
      null,
      heldSpeeds,
    );
    const appliedFovDeg = viewSpec.fovDeg ?? DEFAULT_FOV_DEG;
    applyCapturePose(
      camera,
      viewSpec.camera,
      viewSpec.target,
      appliedFovDeg,
      sceneCamera.upSensor,
    );
    render();

    return {
      resolvedFrame: {
        partIndex,
        frameId: frame.f,
        frameIndex,
        timestampUs: us,
      },
      effectiveTrailHistorySec,
      appliedFovDeg,
    };
  }

  /**
   * Resolves a frame selector without touching the camera or layers, so a
   * caller can look up track positions (e.g. a bullet-time target named by
   * object id) before it knows what camera views to generate. Read-only:
   * repeatable, and safe to call before or between applyView calls.
   */
  async function resolveFrame(frameSelector) {
    const { partIndex, frame, us, frameIndex } = await resolveFrameSelector(
      session,
      frameSelector,
    );
    validateCaptureCoordinateFrame(session.parts[partIndex].header);
    return {
      resolvedFrame: {
        partIndex,
        frameId: frame.f,
        frameIndex,
        timestampUs: us,
      },
      tracks: (frame.tr ?? []).map((t) => ({
        id: t.id,
        x: t.x,
        y: t.y,
        z: t.z,
      })),
    };
  }

  // Picking and ground overlays, for the operator tools.
  //
  // This lives here rather than in the app because the player owns the
  // camera and the ENU-to-scene mapping. A caller doing its own projection
  // would have to restate that convention, and the two would drift the first
  // time either changed.
  const raycaster = new THREE.Raycaster();
  const regionGroup = new THREE.Group();
  scene.add(regionGroup);

  /** Pointer position in normalised device coordinates for this canvas. */
  function pointerNDC(clientX, clientY) {
    const ndc = pointerToNDC(clientX, clientY, canvas.getBoundingClientRect());
    return new THREE.Vector2(ndc.x, ndc.y);
  }

  /**
   * The track whose box is under the pointer, or null.
   *
   * Raycasting the boxes rather than projecting centres means a click lands
   * on what the operator can actually see: a long vehicle is selectable along
   * its whole length, not only near its centre point.
   */
  function trackAt(
    clientX,
    clientY,
    { includeTrails = false, includeOutlineBoxes = includeTrails } = {},
  ) {
    return pickTrackAt(
      visuals,
      renderedCamera,
      canvas.getBoundingClientRect(),
      clientX,
      clientY,
      includeTrails,
      includeOutlineBoxes,
    );
  }

  /**
   * Where the pointer meets the ground plane, in ENU metres, or null when the
   * ray runs parallel to it or points at the sky.
   */
  function groundAt(clientX, clientY) {
    raycaster.setFromCamera(pointerNDC(clientX, clientY), renderedCamera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -groundY);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hit)) return null;
    return sceneGroundToENU(hit);
  }

  /**
   * Draws review annotations as ground outlines. Rounded regions and polygon
   * corners both use the recording's sensor coordinates.
   */
  function setRegions(regions) {
    for (const child of [...regionGroup.children]) {
      regionGroup.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
    for (const region of regions ?? []) {
      if (!region.corners) {
        regionGroup.add(buildRegionRing(region, groundY));
        continue;
      }
      const points = region.corners.map(([x, y]) => {
        const base = [toSceneX(x), groundY, toSceneZ(y)];
        const height = surveyGrounding?.onGround(base)[1] ?? groundY;
        return new THREE.Vector3(base[0], height + 0.05, base[2]);
      });
      const outline = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({
          color: region.colour ?? 0xffc45c,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        }),
      );
      outline.renderOrder = 12;
      regionGroup.add(outline);
    }
    render();
  }

  session.interaction = {
    authoritativeCrosswalks,
    trackAt,
    setSpeedMinima,
    setSpeedMilestones(hits) {
      speedMilestones = hits;
      markDirty();
    },
    setTrackSelection(callback) {
      onTrackSelection = callback;
      markDirty();
    },
    setHoverTrack(id) {
      const next = id == null ? null : String(id);
      if (hoveredTrackId === next) return;
      hoveredTrackId = next;
      markDirty();
    },
    groundAt,
    setRegions,
    setCrosswalkPaint(strokes) {
      if (crosswalkPaint) {
        crosswalkPaint.removeFromParent();
        crosswalkPaint.geometry.dispose();
        crosswalkPaint.material.dispose();
      }
      crosswalkPaint = buildCrosswalks(strokes);
      if (crosswalkPaint) scene.add(crosswalkPaint);
      if (crosswalkLabel) crosswalkLabel.hidden = !crosswalkPaint;
      updateCrosswalkVisibility();
      markDirty();
    },
    refreshTracks() {
      void show(state.seconds);
    },
    setReviewTracks(ids, { focused = false, hoverIds = null } = {}) {
      const previous = reviewTracks;
      const next = new Set(ids);
      if (
        next.size !== reviewTracks.size ||
        [...next].some((id) => !reviewTracks.has(id))
      )
        reviewTracks = next;
      const nextFocus = focused && reviewTracks.size ? reviewTracks : null;
      if (
        reviewTracks === previous &&
        nextFocus === focusedReviewTracks &&
        hoverIds === hoveredReviewIds
      )
        return;
      focusedReviewTracks = nextFocus;
      hoveredReviewIds = hoverIds;
      void show(state.seconds);
    },
  };

  if (surveyLanes.some(({ points }) => points)) {
    let press;
    on(canvas, "pointerdown", (event) => {
      press =
        event.isPrimary &&
        event.button === 0 &&
        !event.shiftKey &&
        !event.ctrlKey
          ? [event.clientX, event.clientY]
          : null;
    });
    on(canvas, "pointercancel", () => {
      press = null;
    });
    on(canvas, "pointerup", (event) => {
      const start = press;
      press = null;
      if (
        !event.isPrimary ||
        !contextAvailable ||
        !lanesToggle?.checked ||
        !start ||
        Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5
      )
        return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const distances = new Map();
      for (const { key, points } of activeSurveyLanes) {
        if (!points) continue;
        let previous;
        for (const point of points) {
          const projected = point.clone().project(renderedCamera);
          const here =
            projected.z >= -1 && projected.z <= 1
              ? {
                  x: ((projected.x + 1) * rect.width) / 2,
                  y: ((1 - projected.y) * rect.height) / 2,
                }
              : null;
          if (previous && here) {
            const distance = pointSegmentDistance(x, y, previous, here);
            distances.set(
              key,
              Math.min(distances.get(key) ?? Infinity, distance),
            );
          }
          previous = here;
        }
      }
      const [first, second] = [...distances].sort((a, b) => a[1] - b[1]);
      if (first && first[1] <= 10 && (!second || second[1] - first[1] >= 2))
        canvas.dispatchEvent(
          new CustomEvent("survey-approach-select", {
            bubbles: true,
            detail: first[0],
          }),
        );
    });
  }

  // Highlighting the tracks behind one histogram bucket, for the survey page.
  // Dimming rather than recolouring keeps each box in its class colour.
  session.highlight = {
    /** True once timeline.json has loaded with per-track peaks. */
    available: () => bandTracks !== null,
    /** Bucket starts (mph) that have at least one track. */
    bands: () =>
      bandTracks ? [...bandTracks.keys()].sort((a, b) => a - b) : [],
    /** Tracks in the bucket starting at `startMph`, or 0 when unknown. */
    count: (startMph) => bandTracks?.get(startMph)?.size ?? 0,
    selected: () => selectedBand,
    /**
     * Select the bucket starting at `startMph`, or clear with null. Returns
     * false, and changes nothing, when that bucket has no tracks.
     */
    setSpeedBand(startMph) {
      const next =
        startMph === null || startMph === undefined ? null : Number(startMph);
      if (next !== null && !bandTracks?.has(next)) return false;
      selectedBand = next;
      void show(state.seconds);
      return true;
    },
  };

  if (capture) session.capture = { applyView, resolveFrame };
  if (ui.orbitPreview) {
    session.orbitPreview = {
      elevationDeg: orbitElevationDeg,
      setElevation(elevationDeg) {
        if (!isOrbitElevation(elevationDeg)) return;
        orbitElevationDeg = elevationDeg;
        sceneCamera.applyVantage({
          ...sceneCamera.currentVantage({ precise: true }),
          polar_deg: 90 - orbitElevationDeg,
          level_orbit: true,
        });
        render();
      },
      setScenerySession(session) {
        previewScenerySession = session;
        scenery?.setSession(session);
      },
    };
  }

  // Disposal clears what the player drew and frees its GPU buffers; the
  // canvas and its WebGL context stay for whichever player mounts next.
  teardown.onDispose(() => {
    resetVisuals();
    scene.traverse((object) => {
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) material?.dispose?.();
    });
  });
  session.dispose = ({ releaseContext = false } = {}) => {
    teardown.dispose();
    if (releaseContext) renderer.forceContextLoss();
  };

  const firstFrame = await show(state.seconds);
  if (staged && !firstFrame) {
    session.dispose({ releaseContext: true });
    throw new SceneError(
      "The first frame of the next survey could not be loaded.",
    );
  }
  syncUI();
  if (ui.status) ui.status.hidden = true;
  if (ui.loading) ui.loading.hidden = true;

  let sceneryGeography;
  function mountScenery() {
    if ((capture && !ui.orbitPreview) || !ui.scenery) return;
    // The independent scene completes its first draw before scenery setup.
    const {
      panel,
      toggle,
      cornerToggle,
      cornerDivider,
      cutawayToggle,
      cutawayDefaultOn,
      revoke,
      creditBar,
      status: sceneryStatus,
      placementURL,
      controlPointsToggle,
      cameraSelect: selector,
      defaultVisible,
    } = ui.scenery;
    const placement = vectorsPlacement
      ? fetch(placementURL, { signal })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : null;
    return Promise.all([
      import("./scene-geography.js"),
      import("./scene-scenery.js"),
      import("./scene-scenery-camera.js"),
      placement,
    ])
      .then(([geo, controller, cameras, sidecar]) => {
        if (signal.aborted) return;
        const geography = geo.sceneGeography(
          sidecar,
          vectorsPlacement,
          ui.siteId,
          { useLocalHeight: ui.scenery.useLocalHeight },
        );
        if (cameraDebug && ui.scenery.useLocalHeight) {
          const height = cameraDebug.querySelector("[data-camera-height]");
          if (height) {
            height.textContent = Number.isFinite(geography?.localGeoidM)
              ? `GEOID18 ${geography.localGeoidM.toFixed(3)} m`
              : "GEOID18 unavailable";
            height.hidden = false;
            teardown.onDispose(() => {
              height.hidden = true;
              height.textContent = "";
            });
          }
        }
        sceneryGeography = geography;
        scenery = controller.mountSceneScenery({
          panel,
          toggle,
          defaultVisible,
          autoStart: !staged,
          cornerToggle,
          cornerDivider,
          cornerAnchor: ui.playToggle,
          cutawayToggle,
          cutawayDefaultOn,
          revoke,
          creditBar,
          status: sceneryStatus,
          diagnosticsPanel: ui.devPanel,
          scene,
          renderer,
          geography,
          roadAlignment,
          roadMarks: ui.wireframe
            ? lanes.filter(
                (mark) => mark.isMesh && mark.name.startsWith("street_use:"),
              )
            : [],
          cutaway:
            capture || ui.fixedCamera
              ? null
              : {
                  footprints: buildingMask.footprints,
                  basis: surveyBasis,
                  groundHeightAt: sceneCamera.groundHeightAt,
                  groundGeometry: groundGroup.children[0]?.geometry,
                },
          onChange: markDirty,
          signal,
          embedded: ui.orbitPreview,
        });
        if (ui.orbitPreview) {
          if (previewScenerySession) scenery.setSession(previewScenerySession);
          return;
        }
        if (ui.fixedCamera) return scenery;
        sceneryCamera = cameras.createSceneryCamera(
          camera,
          sceneCamera,
          surveyGrounding,
        );
        if (selector) selector.disabled = false;
        on(selector, "change", () => {
          setFlying(false);
          setSceneryCameraMode(selector.value);
          if (selector.value === "aerial") {
            sceneCamera.applyVantage(
              {
                ...openingView,
                azimuth_deg: sceneCamera.currentVantage({ precise: true })
                  .azimuth_deg,
              },
              { distanceM: ui.orbitDistanceM },
            );
          }
          void show(state.seconds);
          markDirty();
        });
        if (controlPointsToggle && geography?.controlPoints.length) {
          const points = new THREE.Points(
            new THREE.BufferGeometry().setFromPoints(
              geography.controlPoints.map(({ position }) => position),
            ),
            new THREE.PointsMaterial({
              color: 0xffd067,
              size: 8,
              sizeAttenuation: false,
            }),
          );
          points.visible = controlPointsToggle.checked;
          scene.add(points);
          controlPointsToggle.closest("label").hidden = false;
          on(controlPointsToggle, "change", () => {
            points.visible = controlPointsToggle.checked;
            markDirty();
          });
        }
        return scenery;
      })
      .catch(() => {
        sceneryStatus.textContent =
          "The experimental scenery controls could not be loaded.";
        sceneryStatus.hidden = false;
      });
  }

  // Staging reads the local placement and binds controls. The provider stays
  // off unless the current view hands over its already-enabled layer.
  const sceneryReady = mountScenery();

  const surveyOrbitView = (azimuth) => {
    if (!canFly) return null;
    return {
      ...sceneCamera.currentVantage({ precise: true }),
      azimuth_deg: azimuth,
    };
  };

  function surveyTransitAzimuth(radialBearing) {
    let localNorthAzimuth = -(northAzimuthDeg ?? 0);
    if (sceneryGeography) {
      const north = new THREE.Vector3(0, 1, 0).transformDirection(
        sceneryGeography.sceneToCity.clone().invert(),
      );
      const [x, , z] = surveyBasis.toLevel(north.toArray());
      localNorthAzimuth = THREE.MathUtils.radToDeg(Math.atan2(x, z));
    }
    return surveyOrbitAzimuth(radialBearing, localNorthAzimuth);
  }

  function surveyDepartureDelay(radialBearing) {
    const phase = flight.phaseFor(surveyTransitAzimuth(radialBearing));
    const inAerialOrbit =
      flying && (sceneryCamera?.mode ?? "aerial") === "aerial";
    const current = inAerialOrbit
      ? flightSeconds
      : flight.phaseFor(
          sceneCamera.currentVantage({ precise: true }).azimuth_deg,
        );
    return orbitTimeToPhase(current, phase, flight.cycle);
  }

  function waitForSurveyTangent(
    radialBearing,
    alive,
    showCountdown,
    departNow,
  ) {
    if (!canFly || !alive()) return Promise.resolve(false);
    settleSurveyDeparture(false);
    if (sceneryCamera && sceneryCamera.mode !== "aerial") {
      setFlying(false);
      setSceneryCameraMode("aerial");
      if (ui.scenery.cameraSelect) ui.scenery.cameraSelect.value = "aerial";
    }
    setFlying(true);
    return new Promise((resolve) => {
      const azimuth = surveyTransitAzimuth(radialBearing);
      surveyDeparture = {
        phase: flight.phaseFor(azimuth),
        alive,
        showCountdown,
        departNow,
        resolve,
      };
    });
  }

  let arrivalPhase;
  function prepareSurveyOrbit(radialBearing, arriving, immediate = false) {
    const azimuth = surveyTransitAzimuth(radialBearing);
    if (arriving) sceneCamera.lockOrbitToView();
    const nominal = surveyOrbitView(azimuth);
    if (arriving) {
      sceneCamera.applyVantage(nominal);
    }
    const eye = camera.position.clone();
    const up = new THREE.Vector3(...surveyBasis.up);
    const offset = new THREE.Vector3().subVectors(sceneCamera.target, eye);
    const height = Math.max(1, -offset.dot(up));
    const forward = offset.projectOnPlane(up);
    const radius = forward.length();
    forward.normalize();
    const tangent = new THREE.Vector3().crossVectors(forward, up);
    const bearingOffset = immediate
      ? surveyBearingOffset(
          sceneCamera.currentVantage({ precise: true }).azimuth_deg,
          azimuth,
        )
      : 0;
    const cosine = Math.cos(bearingOffset);
    const sine = Math.sin(bearingOffset);
    const routeForward = forward
      .clone()
      .multiplyScalar(cosine)
      .addScaledVector(tangent, sine);
    const routeTangent = tangent
      .multiplyScalar(cosine)
      .addScaledVector(forward, -sine);
    const routeRadius = immediate ? sceneCamera.orbitRadius(nominal) : radius;
    const initialAlong = radius * sine;
    const initialCross = radius * cosine - routeRadius;
    const look = new THREE.Vector3();
    const transferCamera = camera.clone();
    return {
      radius,
      routeRadius,
      bearingOffset,
      immediate,
      height,
      speed: orbitSpeed(radius, flight.rate),
      turnRate: orbitSpeed(1, flight.rate),
      pitch: Math.atan2(height, radius),
      geography: sceneryGeography,
      deferDraw() {
        transitOwnsDrawing = true;
      },
      cameraAt(
        flightCamera,
        displacement,
        { height: elevation, pitch, cross, yaw },
      ) {
        transferCamera.copy(flightCamera, false);
        transferCamera.position
          .copy(eye)
          .addScaledVector(routeTangent, displacement - initialAlong)
          .addScaledVector(routeForward, initialCross - cross)
          .addScaledVector(up, elevation - height);
        look
          .copy(transferCamera.position)
          .addScaledVector(routeForward, Math.cos(pitch) * Math.cos(yaw))
          .addScaledVector(routeTangent, -Math.cos(pitch) * Math.sin(yaw))
          .addScaledVector(up, -Math.sin(pitch));
        transferCamera.up.copy(up);
        transferCamera.lookAt(look);
        return transferCamera;
      },
      followArrivalOrbit(transfer, { blend, angle }) {
        if (!blend) return;
        const bearing = azimuth + THREE.MathUtils.radToDeg(angle);
        sceneCamera.applyVantage(surveyOrbitView(bearing));
        transfer.position.lerp(camera.position, blend);
        transfer.quaternion.slerp(camera.quaternion, blend);
        if (blend >= 1) arrivalPhase = flight.phaseFor(bearing);
      },
      draw(flightRenderer, transferCamera) {
        transferCamera.updateMatrixWorld();
        // Stream along the actual flight view using the existing renderer,
        // tile cache and consent. Cutaways belong to the local orbit.
        if (!arriving)
          scenery?.update(transferCamera, null, sceneryFrame, flightRenderer);
        // Both passes use the city camera's projection, so their depth
        // buffers agree even though each scene retains its own coordinates.
        flightRenderer.render(scene, transferCamera);
        if (cameraDebug?.open)
          updateCameraDebug(transferCamera, sceneCamera.target);
        positionLabels(transferCamera);
      },
      finish(restore) {
        transitOwnsDrawing = false;
        if (restore) setFlying(true);
        render();
        markDirty();
      },
    };
  }

  // The transport for a host page with its own timeline: the operator's
  // Tracks page seeks, plays and sets the rate through this, and follows the
  // clock with onChange, so the scene and the page cannot drift apart.
  session.playback = {
    snapshot: clockSnapshot,
    sourceDiagnostics() {
      const activePart = session.locate(state.seconds).part;
      const metrics = session.parts.reduce(
        (summary, part) => {
          const diagnostics = part.sourceDiagnostics;
          if (diagnostics) {
            summary.dropped += diagnostics.dropped;
            summary.errors += diagnostics.errors;
            summary.lastError = diagnostics.lastError ?? summary.lastError;
          }
          return summary;
        },
        { dropped: 0, errors: 0 },
      );
      return {
        ...metrics,
        stride: activePart?.header?.frame_stride,
        interpolated: interpolatedFrames,
      };
    },
    prepareSurveyOrbit,
    allowsSurveyFlight() {
      // Preserve an active aerial orbit through the handoff, including when
      // the browser reports reduced motion. A still view can stay still.
      return (
        !reducedMotion.matches ||
        (flying && (sceneryCamera?.mode ?? "aerial") === "aerial")
      );
    },
    surveyOrbitRadius() {
      const view = surveyOrbitView(0);
      return view ? sceneCamera.orbitRadius(view) : 0;
    },
    surveyDepartureDelay,
    waitForSurveyTangent,
    sceneryReady,
    transferSceneryTo(target) {
      return scenery?.transferTo(target);
    },
    activateStagedView(orbit) {
      scenery?.enableRemembered();
      if (!orbit) return;
      setFlying(true);
      if (arrivalPhase !== undefined) flightSeconds = arrivalPhase;
    },
    seek: seekPlayback,
    setReviewControls(controls) {
      reviewControls = controls;
    },
    setReviewRange(range) {
      reviewRange = range;
      if (range && state.loopOpening) {
        ui.openingLoopToggle.checked = false;
        setOpeningLoop(false);
      } else {
        updatePlaybackDuration();
      }
    },
    setPlaying(playing) {
      setPlaybackPlaying(Boolean(playing));
    },
    setRate: setPlaybackRate,
    onChange(listener) {
      clockListeners.add(listener);
      listener(clockSnapshot());
      return () => clockListeners.delete(listener);
    },
  };
  if (ui.fixedCamera) session.setCameraView = setCameraView;
  if (ui.lanePalette && ui.wireframe)
    session.setLanePalette = (palette) => recolourLanes(lanes, palette);
  teardown.onDispose(() => clockListeners.clear());

  playbackWallClock?.reset();
  requestAnimationFrame(loop);

  return session;
}
