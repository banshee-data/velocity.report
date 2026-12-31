// Angles are clockwise from geographic north. A colour always belongs to
// a travel bearing, independent of the camera, sensor and street name.
export const LANE_DEFAULTS = Object.freeze({
  wheel: "lab",
  rotation: 55,
  lightness: 40,
  strength: 80,
  snap: 0,
});
const wrap = (value) => ((value % 360) + 360) % 360;

export function laneHue(bearing, { rotation, snap }) {
  const degrees = wrap(bearing);
  return wrap((snap ? Math.round(degrees / snap) * snap : degrees) + rotation);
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

export function laneColour(bearing, palette = LANE_DEFAULTS) {
  if (!Number.isFinite(bearing)) return 0xaeb7c2;
  return packRGB(labWheel(laneHue(bearing, palette), palette));
}

export function packRGB(rgb) {
  return rgb.reduce((hex, v) => (hex << 8) | Math.round(v * 255), 0);
}
