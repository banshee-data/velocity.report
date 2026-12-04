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
