import * as THREE from "../vendor/three/three.module.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";
import { trackBoxAnchor, trackBoxSize } from "./scene-track-box.js";
import { MPS_TO_MPH, surveySpeedTier } from "./survey-model.js";
import { sceneFade } from "./scene-fade.js";

const HISTORY_US = 2_000_000;
const TRAIL_LIFT_M = 0.025;

// One shallow, smooth wall-clock pulse per 1.6 seconds. The brightest band
// stays visible throughout, with no alternating black/white frames.
export const EXTREME_SPEED_PULSE_SECONDS = 1.6;
export function extremeSpeedPulse(seconds) {
  return (
    0.94 +
    0.06 * Math.cos((2 * Math.PI * seconds) / EXTREME_SPEED_PULSE_SECONDS)
  );
}

export function vehicleRibbonMaterial(pulse, sceneryContrast) {
  const material = sceneFade(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexColors: true,
    }),
  );
  const applyRangeFade = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    applyRangeFade(shader);
    shader.uniforms.speedPulse = pulse;
    shader.uniforms.sceneryTrailContrast = sceneryContrast;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float speedPulse;\nuniform float sceneryTrailContrast;",
      )
      .replace(
        "#include <color_fragment>",
        `float ribbonOpacity = diffuseColor.a;
        #include <color_fragment>
        #ifdef USE_COLOR_ALPHA
          diffuseColor.a = ribbonOpacity * mix(vColor.a, sqrt(vColor.a), sceneryTrailContrast);
        #endif
        float whiteSegment = step(0.99, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
        diffuseColor.rgb *= mix(1.0, speedPulse, whiteSegment);`,
      );
  };
  material.customProgramCacheKey = () => "survey-ribbon-speed-pulse";
  return material;
}

// An upright section through the rear centreline, from ground to the roof edge.
// A box heading describes an axis; use travel to find the rear face.
export function vehicleRearSection(
  track,
  time,
  pose,
  grounding,
  travelHeading = track.hdg,
) {
  const [cx, cy] = trackBoxAnchor(track);
  const [length, height] = trackBoxSize(track);
  const yaw = track.bh ?? track.hdg ?? 0;
  const heading = travelHeading ?? yaw;
  if (![cx, cy, track.z, length, height, yaw, heading].every(Number.isFinite))
    return null;
  const dir = Math.cos(yaw - heading) < 0 ? -1 : 1;
  const base = pose?.base ?? [toSceneX(cx), toSceneY(track.z), toSceneZ(cy)];
  const forward = pose?.forward ?? [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = pose?.up ?? [0, 1, 0];
  const rear = base.map((v, axis) => v - (length / 2) * dir * forward[axis]);
  const ground = grounding?.onGround(rear) ?? rear;
  const bottom = ground.map((v, axis) => v + TRAIL_LIFT_M * up[axis]);
  const top = rear.map((v, axis) => v + height * up[axis]);
  const clearance = top.reduce(
    (sum, v, axis) => sum + (v - bottom[axis]) * up[axis],
    0,
  );
  return {
    time,
    mph: track.spd * MPS_TO_MPH,
    ends: [bottom, clearance > 0 ? top : bottom],
  };
}

function clipSection(from, to, time) {
  const fraction = (time - from.time) / (to.time - from.time);
  return {
    time,
    ends: from.ends.map((point, i) =>
      point.map((value, axis) =>
        THREE.MathUtils.lerp(value, to.ends[i][axis], fraction),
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
  if (!count) return false;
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
  let hasExtreme = false;
  const colour = new THREE.Color();
  for (let i = first; i < segments.length; i++) {
    const [older, newer] = segments[i].rear;
    const a = older.time < cutoff ? clipSection(older, newer, cutoff) : older;
    const alphaA = ((a.time - cutoff) / HISTORY_US) ** 1.6;
    const alphaB = ((newer.time - cutoff) / HISTORY_US) ** 1.6;
    colour.setHex(colourForSpeed(newer.mph));
    hasExtreme ||= surveySpeedTier(newer.mph) === "extreme";
    const [bottom, top] = a.ends;
    const [nextBottom, nextTop] = newer.ends;
    for (const [point, alpha] of [
      [bottom, alphaA],
      [top, alphaA],
      [nextBottom, alphaB],
      [top, alphaA],
      [nextTop, alphaB],
      [nextBottom, alphaB],
    ]) {
      positions.setXYZ(index, ...point);
      colours.setXYZW(index, colour.r, colour.g, colour.b, alpha);
      index++;
    }
  }
  positions.needsUpdate = true;
  colours.needsUpdate = true;
  return hasExtreme;
}
