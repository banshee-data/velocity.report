import * as THREE from "../vendor/three/three.module.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";
import { trackBoxAnchor } from "./scene-track-box.js";
import { MPS_TO_MPH } from "./survey-model.js";
import { replaySampleSpeedBand } from "./survey-track-speed.js";
import { sceneFade } from "./scene-fade.js";

const HISTORY_US = 2_000_000;
const TRAIL_LIFT_M = 0.045;

export const EXTREME_SPEED_PULSE_SECONDS = 3.6;
export function extremeSpeedPulse(seconds) {
  return (
    0.96 +
    0.04 * Math.cos((2 * Math.PI * seconds) / EXTREME_SPEED_PULSE_SECONDS)
  );
}

export function vehicleRibbonMaterial(fadeExponent) {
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
    shader.uniforms.trailFadeExponent = fadeExponent;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float trailFadeExponent;",
      )
      .replace(
        "#include <color_fragment>",
        `float ribbonOpacity = diffuseColor.a;
        #include <color_fragment>
        #ifdef USE_COLOR_ALPHA
          diffuseColor.a = ribbonOpacity * pow(vColor.a, trailFadeExponent);
        #endif`,
      );
  };
  material.customProgramCacheKey = () => "survey-ground-ribbon";
  return material;
}

/** Project a strip across the track centre onto the independent road surface. */
export function groundRibbonSection(track, time, pose, grounding, heading) {
  const [cx, cy] = trackBoxAnchor(track);
  if (![cx, cy, track.z, track.spd].every(Number.isFinite)) return null;
  const yaw = heading ?? track.bh ?? track.hdg ?? 0;
  const base = pose?.base ?? [toSceneX(cx), toSceneY(track.z), toSceneZ(cy)];
  const forward = pose?.forward ?? [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = pose?.up ?? [0, 1, 0];
  const side = [
    forward[1] * up[2] - forward[2] * up[1],
    forward[2] * up[0] - forward[0] * up[2],
    forward[0] * up[1] - forward[1] * up[0],
  ];
  const halfWidth = Math.max(0.22, Math.min(0.6, (track.w || 0) * 0.3));
  const ends = [-halfWidth, halfWidth].map((offset) => {
    const point = base.map((value, axis) => value + offset * side[axis]);
    const ground = grounding?.onGround(point) ?? point;
    return ground.map((value, axis) => value + TRAIL_LIFT_M * up[axis]);
  });
  return { time, mph: track.spd * MPS_TO_MPH, ends };
}

/** Match the edges of an undirected cross-section when the fitted box yaw flips. */
export function alignRibbonSection(reference, section) {
  const [a, b] = reference.ends;
  const [c, d] = section.ends;
  const alignment = a.reduce(
    (dot, value, axis) => dot + (b[axis] - value) * (d[axis] - c[axis]),
    0,
  );
  return alignment < 0 ? { ...section, ends: [d, c] } : section;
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

/** Sample the moving cap between the recorded cross-sections on the terrain. */
export function sampleGroundRibbon(from, to, time, grounding, up) {
  const sample = clipSection(from, alignRibbonSection(from, to), time);
  if (grounding && up) {
    // Recover the unlifted cross-section before projecting it onto the road.
    sample.ends = sample.ends.map((point) => {
      const base = point.map((value, axis) => value - TRAIL_LIFT_M * up[axis]);
      return grounding
        .onGround(base)
        .map((value, axis) => value + TRAIL_LIFT_M * up[axis]);
    });
  }
  return { ...sample, mph: from.mph };
}

/**
 * Fill a reusable triangle buffer from the connected run ending at the
 * displayed sample. Trim and fade at the replay playhead, which may be ahead
 * of the current anchor when there is no next measured position.
 */
export function updateVehicleRibbon(
  geometry,
  segments,
  headTime,
  highlightColour,
  now = headTime,
) {
  let first = segments.length;
  let last = segments.at(-1)?.section?.[1];
  const cutoff = now - HISTORY_US;
  if (last?.time === headTime) {
    while (first > 0 && last.time > cutoff) {
      const section = segments[first - 1].section;
      if (section?.[1] !== last) break;
      last = section[0];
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
  const colour = new THREE.Color();
  for (let i = first; i < segments.length; i++) {
    const [older, newer] = segments[i].section;
    const a = older.time < cutoff ? clipSection(older, newer, cutoff) : older;
    const alphaA = ((a.time - cutoff) / HISTORY_US) ** 1.6;
    const alphaB = ((newer.time - cutoff) / HISTORY_US) ** 1.6;
    // The replay holds the older speed until the next recorded observation.
    colour.setHex(highlightColour ?? replaySampleSpeedBand(older.mph).colour);
    const [left, right] = a.ends;
    const [nextLeft, nextRight] = newer.ends;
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
  return true;
}
