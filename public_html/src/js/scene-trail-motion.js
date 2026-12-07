import { trackBoxAnchor } from "./scene-track-box.js";
import { observedTrackSpeed } from "./survey-track-speed.js";

export const MAX_NATIVE_ROTATION_GAP_US = 125_000;
export const SPEED_CAPTION_HOLD_US = 500_000;

const PREDICTED_SUPPORT = new Set([
  "coasted",
  "occluded_inferred",
  "missed_unknown",
  "out_of_fov",
]);

export function isPredictedSupport(support) {
  return PREDICTED_SUPPORT.has(support);
}

function trackHasPredictedSupport(track) {
  return track.coasted === true || isPredictedSupport(track.support);
}

function hasBoxCentre(track) {
  return Number.isFinite(track.bx) && Number.isFinite(track.by);
}

export function trailContinuityKey(track) {
  return JSON.stringify([
    track.source_id ?? "",
    track.replayFragmentId ?? "",
    track.estimate_stage ?? "",
    track.estimate_revision ?? "",
    track.anchor ?? (hasBoxCentre(track) ? "published_box_center" : "position"),
  ]);
}

export function consecutiveRotations(left, right, stride = 1) {
  return (
    Number.isSafeInteger(left?.f) &&
    right?.f === left.f + stride &&
    right.t > left.t &&
    right.t - left.t <= MAX_NATIVE_ROTATION_GAP_US * stride
  );
}

export function canJoinNativeTracks(left, right, buildingMask) {
  const start = trackBoxAnchor(left);
  const end = trackBoxAnchor(right);
  return (
    !trackHasPredictedSupport(left) &&
    !trackHasPredictedSupport(right) &&
    hasBoxCentre(left) === hasBoxCentre(right) &&
    trailContinuityKey(left) === trailContinuityKey(right) &&
    start.every(Number.isFinite) &&
    end.every(Number.isFinite) &&
    !buildingMask?.hides(left) &&
    !buildingMask?.hides(right) &&
    !buildingMask?.crosses(start, end)
  );
}

function uniqueTracks(tracks = []) {
  const unique = new Map();
  for (const track of tracks)
    unique.set(track.id, unique.has(track.id) ? null : track);
  return unique;
}

/** Find the last observed caption speed within each continuous track. */
export function heldTrackSpeeds(frame, history, us, stride = 1) {
  const held = new Map();
  const pending = uniqueTracks(frame.tr);
  for (const [id, track] of pending) {
    if (!track || observedTrackSpeed(track) !== undefined) pending.delete(id);
    else pending.set(id, trailContinuityKey(track));
  }

  let next = frame;
  for (let i = history.length - 1; i >= 0 && pending.size; i--) {
    const previous = history[i];
    if (previous.t >= frame.t) continue;
    if (
      us - previous.t > SPEED_CAPTION_HOLD_US ||
      !consecutiveRotations(previous, next, stride)
    )
      break;

    const tracks = uniqueTracks(previous.tr);
    for (const [id, key] of pending) {
      const track = tracks.get(id);
      if (!track || trailContinuityKey(track) !== key) {
        pending.delete(id);
        continue;
      }
      const speed = observedTrackSpeed(track);
      if (speed !== undefined) {
        held.set(id, speed);
        pending.delete(id);
      }
    }
    next = previous;
  }
  return held;
}

/** Positions for display only. The caller keeps the original frame for measurements. */
export function interpolateTrackPositions(
  left,
  right,
  us,
  buildingMask,
  stride = 1,
) {
  if (
    !consecutiveRotations(left, right, stride) ||
    !(left.t < us && us < right.t)
  )
    return null;

  const fraction = (us - left.t) / (right.t - left.t);
  const next = uniqueTracks(right.tr);
  const positions = new Map();
  for (const [id, track] of uniqueTracks(left.tr)) {
    const endpoint = next.get(id);
    if (
      !track ||
      !endpoint ||
      !canJoinNativeTracks(track, endpoint, buildingMask)
    )
      continue;
    const [startX, startY] = trackBoxAnchor(track);
    const [endX, endY] = trackBoxAnchor(endpoint);
    const x = startX + (endX - startX) * fraction;
    const y = startY + (endY - startY) * fraction;
    if (x !== startX || y !== startY)
      positions.set(id, hasBoxCentre(track) ? { bx: x, by: y } : { x, y });
  }
  return positions;
}
