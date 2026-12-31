import {
  LANE_DEFAULTS,
  laneColour,
  laneHue,
  packRGB,
} from "../js/lane-palette.js";

export const LANE_WHEELS = ["rgb", "byb", "ryb", "lab"];
export const LANE_SNAPS = [0, 5, 10, 15, 30, 45];
export function readLanePalette(params) {
  const wheel = params.get("lane-wheel");
  if (!LANE_WHEELS.includes(wheel)) return null;
  function read(name, min, max) {
    const raw = params.get("lane-" + name);
    const value = Number(raw);
    return raw?.trim() &&
      Number.isInteger(value) &&
      value >= min &&
      value <= max
      ? value
      : LANE_DEFAULTS[name];
  }
  const snap = read("snap", 0, 45);
  return {
    wheel,
    rotation: read("rotation", 0, 359),
    lightness: read("lightness", 30, 90),
    strength: read("strength", 10, 100),
    snap: LANE_SNAPS.includes(snap) ? snap : 0,
  };
}

export function writeLanePalette(params, palette) {
  for (const key of Object.keys(LANE_DEFAULTS))
    params.set("lane-" + key, palette[key]);
}

// The custom blue–yellow–blue ring passes through red and cyan on its
// two sides. The artist's wheel spaces red, yellow and blue 120° apart,
// with green, violet and orange across from them.
const anchors = {
  byb: [240, 360, 420, 540, 600],
  ryb: [0, 30, 60, 120, 240, 270, 360],
};
function rgbWheel(hue, { wheel, lightness, strength }) {
  const stops = anchors[wheel];
  if (stops) {
    const step = (hue / 360) * (stops.length - 1);
    const i = Math.floor(step);
    hue = stops[i] + (stops[i + 1] - stops[i]) * (step - i);
  }
  const l = lightness / 100;
  const a = (strength / 100) * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => {
    const k = (n + hue / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
}

export function previewColour(bearing, palette) {
  if (palette.wheel === "lab" || !Number.isFinite(bearing))
    return laneColour(bearing, palette);
  return packRGB(rgbWheel(laneHue(bearing, palette), palette));
}
