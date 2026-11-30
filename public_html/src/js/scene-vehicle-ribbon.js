import * as THREE from "../vendor/three/three.module.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";
import { trackBoxAnchor, trackBoxSize } from "./scene-track-box.js";
import { MPS_TO_MPH } from "./survey-model.js";

const HISTORY_US = 2_000_000;
const TRAIL_LIFT_M = 0.1;

// A cross-section at the lower rear edge of the measured box. A box heading
// describes an axis; use the travel heading to identify which end is behind.
export function vehicleRearSection(track, time) {
  const [cx, cy] = trackBoxAnchor(track);
  const [length, , width] = trackBoxSize(track);
  const yaw = track.bh ?? track.hdg ?? 0;
  const heading = track.hdg ?? yaw;
  if (![cx, cy, track.z, length, width, yaw, heading].every(Number.isFinite))
    return null;
  const dir = Math.cos(yaw - heading) < 0 ? -1 : 1;
  const cos = Math.cos(yaw) * dir;
  const sin = Math.sin(yaw) * dir;
  const x = cx - (length / 2) * cos;
  const y = cy - (length / 2) * sin;
  const halfWidth = width * 0.34;
  const sideX = -sin * halfWidth;
  const sideY = cos * halfWidth;
  const z = toSceneY(track.z + TRAIL_LIFT_M);
  return {
    time,
    mph: track.spd * MPS_TO_MPH,
    sides: [
      [toSceneX(x + sideX), z, toSceneZ(y + sideY)],
      [toSceneX(x - sideX), z, toSceneZ(y - sideY)],
    ],
  };
}

function clipSection(from, to, time) {
  const fraction = (time - from.time) / (to.time - from.time);
  return {
    time,
    sides: from.sides.map((point, i) =>
      point.map((value, axis) =>
        THREE.MathUtils.lerp(value, to.sides[i][axis], fraction),
      ),
    ),
  };
}

/**
 * Fill a reusable triangle buffer from the connected run ending at the
 * displayed frame. Trim the oldest sample against exactly two seconds of
 * recording time and fade the ribbon back to zero.
 */
export function updateVehicleRibbon(geometry, segments, now, colourForSpeed) {
  let first = segments.length;
  let last = segments.at(-1)?.rear?.[1];
  const cutoff = now - HISTORY_US;
  if (last?.time === now) {
    while (first > 0 && last.time > cutoff) {
      const rear = segments[first - 1].rear;
      if (rear?.[1] !== last) break;
      last = rear[0];
      first--;
    }
  }
  const count = (segments.length - first) * 6;
  geometry.setDrawRange(0, count);
  if (!count) return;
  if ((geometry.getAttribute("position")?.count ?? 0) < count) {
    const capacity = Math.max(24, count * 2);
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(capacity * 3), 3),
    );
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(capacity * 4), 4),
    );
  }
  const positions = geometry.getAttribute("position");
  const colours = geometry.getAttribute("color");
  let index = 0;
  const colour = new THREE.Color();
  for (let i = first; i < segments.length; i++) {
    const [older, newer] = segments[i].rear;
    const a = older.time < cutoff ? clipSection(older, newer, cutoff) : older;
    const alphaA = ((a.time - cutoff) / HISTORY_US) ** 1.6;
    const alphaB = ((newer.time - cutoff) / HISTORY_US) ** 1.6;
    colour.setHex(colourForSpeed(newer.mph));
    const [left, right] = a.sides;
    const [nextLeft, nextRight] = newer.sides;
    for (const [point, alpha] of [
      [left, alphaA],
      [right, alphaA],
      [nextLeft, alphaB],
      [right, alphaA],
      [nextRight, alphaB],
      [nextLeft, alphaB],
    ]) {
      positions.setXYZ(index, ...point);
      colours.setXYZW(index, colour.r, colour.g, colour.b, alpha);
      index++;
    }
  }
  positions.needsUpdate = true;
  colours.needsUpdate = true;
}
