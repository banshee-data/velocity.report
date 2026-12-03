/** Per exported track, in m/s. A track can be a fragment of a road user's trip. */
export function minimumTrackSpeeds(frames) {
  const minima = new Map();
  for (const frame of frames) {
    for (const { id, spd, mspd, support } of frame.tr ?? []) {
      if (
        id == null ||
        !Number.isFinite(spd) ||
        spd < 0 ||
        (support != null && support !== "observed")
      )
        continue;
      // This legacy recording initialises velocity at zero and does not
      // record sample support. Keep zero once the track has a positive peak.
      if (support == null && spd === 0 && !(mspd > 0)) continue;
      const key = String(id);
      if (spd < (minima.get(key) ?? Infinity)) minima.set(key, spd);
    }
  }
  return minima;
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
