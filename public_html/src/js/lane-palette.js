// Angles are clockwise from geographic north. A colour always belongs to
// a travel bearing, independent of the camera, sensor and street name.
export const LANE_DEFAULTS = Object.freeze({
  wheel: "lab",
  rotation: 0,
  lightness: 70,
  strength: 78,
  snap: 0,
});
export const LANE_WHEELS = ["rgb", "byb", "ryb", "lab"];
export const LANE_SNAPS = [0, 5, 10, 15, 30, 45];
const wrap = (value) => ((value % 360) + 360) % 360;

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

export function laneHue(bearing, { rotation, snap }) {
  const degrees = wrap(bearing);
  return wrap((snap ? Math.round(degrees / snap) * snap : degrees) + rotation);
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

// A constant L* circle in CIELAB (D65, the same white as sRGB). Shrink
// chroma into gamut along the ray, preserving the hue and lightness.
// See https://www.w3.org/TR/css-color-4/#color-conversion-code
function labWheel(hue, { lightness, strength }) {
  const radians = (hue * Math.PI) / 180;
  const a = Math.cos(radians) / 500;
  const b = Math.sin(radians) / 200;
  const fy = (lightness + 16) / 116;
  const inverse = (v) =>
    v > 6 / 29 ? v ** 3 : (v - 4 / 29) * 3 * (6 / 29) ** 2;
  function linear(chroma) {
    const x = 0.95047 * inverse(fy + chroma * a);
    const y = inverse(fy);
    const z = 1.08883 * inverse(fy - chroma * b);
    return [
      3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
      -0.969266 * x + 1.8760108 * y + 0.041556 * z,
      0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
    ];
  }
  let low = 0,
    high = strength;
  let rgb = linear(high);
  const inGamut = (values) => values.every((v) => v >= 0 && v <= 1);
  if (!inGamut(rgb)) {
    while (high - low > 0.01) {
      const mid = (low + high) / 2;
      if (inGamut(linear(mid))) low = mid;
      else high = mid;
    }
    rgb = linear(low);
  }
  return rgb.map((v) =>
    v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055,
  );
}

export function laneColour(bearing, palette) {
  if (!Number.isFinite(bearing)) return 0xaeb7c2;
  const hue = laneHue(bearing, palette);
  const rgb = (palette.wheel === "lab" ? labWheel : rgbWheel)(hue, palette);
  return rgb.reduce((hex, v) => (hex << 8) | Math.round(v * 255), 0);
}
