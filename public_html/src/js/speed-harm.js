const CRIMSON = "#EF4444";

// Inclusive mph thresholds for every web speed visualisation. At a shared
// boundary the higher band wins. The extreme band has separate edge and fill.
export const SPEED_HARM_BANDS = Object.freeze(
  [
    ["yield", 0, "Yield / stopped", "#10B981", 1.25, 0.15],
    ["human", 2, "Human-scale / bike pace", "#06B6D4", 1.25, 0.15],
    [
      "neighbourhood",
      15,
      "Neighborhood Vision Zero limit",
      "#F59E0B",
      1.8,
      0.25,
    ],
    ["over", 20, "High injury risk", "#F97316", 1.8, 0.25],
    ["high", 30, "Lethal danger", CRIMSON, 2.6, 0.35],
    ["extreme", 40, "Extreme danger", "#FFFFFF", 2.8, 0.45, CRIMSON],
  ].map(
    ([key, from, name, css, strokeWidth, opacity, fillCss = css], i, bands) => {
      const to = bands[i + 1]?.[1];
      return Object.freeze({
        key,
        from,
        name,
        label: to == null ? `${from}+` : `${from}–<${to}`,
        css,
        colour: parseInt(css.slice(1), 16),
        fillCss,
        fill: parseInt(fillCss.slice(1), 16),
        strokeWidth,
        opacity,
      });
    },
  ),
);

export const SPEED_HARM_BY_KEY = Object.freeze(
  Object.fromEntries(SPEED_HARM_BANDS.map((band) => [band.key, band])),
);
export const SPEED_HARM_THRESHOLD_MPH = SPEED_HARM_BY_KEY.over.from;
export const SPEED_HARM_HIGH_MPH = SPEED_HARM_BY_KEY.high.from;
export const MPS_TO_MPH = 2.2369362920544;

export function getSpeedHarmBand(speed, mphPerUnit = 1) {
  if (!Number.isFinite(speed) || speed < 0) return null;
  // Comparing in native units avoids a rounding error right at a threshold.
  return SPEED_HARM_BANDS.findLast(({ from }) => speed >= from / mphPerUnit);
}

export function getSpeedHarmColor(speedMph) {
  return getSpeedHarmBand(speedMph)?.css ?? null;
}

// Colour the speed ranges within a bin while keeping the original height
// and count. A threshold inside a bin does not imply a finer distribution.
export function speedHarmSegments(from, to) {
  const edges = SPEED_HARM_BANDS.map((band) => band.from).filter(
    (cut) => cut > from && cut < to,
  );
  const stops = [from, ...edges, to];
  return stops.slice(1).map((end, i) => ({
    start: stops[i],
    end,
    band: getSpeedHarmBand(stops[i]),
  }));
}
