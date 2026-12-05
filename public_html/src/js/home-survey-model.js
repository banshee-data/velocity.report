export const HOME_MINIMUM_TRAIL_SECONDS = 3;

// Compare the recorded track lifetime, in microseconds, with the cutoff.
export function isShortHomeTrail(track, minimumSeconds) {
  return (
    minimumSeconds > 0 &&
    track != null &&
    Math.round((track[1] - track[0]) * 1e6) < minimumSeconds * 1e6
  );
}

// Time is measured on the replay clock, so seeking can reconstruct a popup.
export function minimumPopupOpacity(
  seconds,
  minimumTime,
  reducedMotion = false,
) {
  const elapsed = seconds - minimumTime;
  if (elapsed < 0) return 0;
  if (elapsed < 10) return 1;
  return reducedMotion ? 0 : Math.max(0, 1 - (elapsed - 10) / 0.5);
}

export function homeCameraVantage(start, end, fraction) {
  const t = Math.max(0, Math.min(1, fraction));
  const blend = (a, b) => a + (b - a) * t;
  const turn = ((end.azimuth_deg - start.azimuth_deg + 540) % 360) - 180;
  return {
    azimuth_deg: (start.azimuth_deg + turn * t + 360) % 360,
    polar_deg: blend(start.polar_deg, end.polar_deg),
    distance_m: blend(start.distance_m, end.distance_m),
    offset_x: blend(start.offset_x ?? 0, end.offset_x ?? 0),
    offset_y: blend(start.offset_y ?? 0, end.offset_y ?? 0),
  };
}
