import { lastNonCoastedTime } from "./survey-track-speed.js";

export const HOME_MINIMUM_TRACK_SECONDS = 3;
export const HOME_CHART_START_TRIM_SECONDS = 1.5;

export function openingCarTiming(tracks, retainedHz) {
  let end = -Infinity;
  const handoffs = tracks.map((track) => {
    const handoff = Math.max(track.start, end);
    const last = lastNonCoastedTime(track.samples) ?? track.end;
    const next = track.samples.find(({ time }) => time > last)?.time;
    // Hold the final real detection through its frame interval.
    end = Math.max(handoff, Math.min(next ?? Infinity, last + 1 / retainedHz));
    return handoff;
  });
  return { handoffs, end };
}

// Compare the recorded track lifetime, in microseconds, with the cutoff.
export function isShortHomeTrack(track, minimumSeconds) {
  return (
    minimumSeconds > 0 &&
    track != null &&
    Math.round((track[1] - track[0]) * 1e6) < minimumSeconds * 1e6
  );
}

// Time is measured on the replay clock, so seeking can reconstruct a popup.
export function speedEventPopupOpacity(
  seconds,
  eventTime,
  kind,
  reducedMotion = false,
) {
  const elapsed = seconds - eventTime;
  const hold = kind === "Max" ? 3 : 5;
  if (elapsed < 0) return 0;
  if (elapsed <= hold) return 1;
  return reducedMotion ? 0 : Math.max(0, 1 - (elapsed - hold) / 0.6);
}

export function homeCameraVantage(vantages, fraction) {
  if (vantages.length === 1) return vantages[0];
  const scaled = Math.max(0, Math.min(1, fraction)) * (vantages.length - 1);
  const index = Math.min(Math.floor(scaled), vantages.length - 2);
  const [start, end] = [vantages[index], vantages[index + 1]];
  const t = scaled - index;
  const blend = (a, b) => a + (b - a) * t;
  const turn = ((end.azimuth_deg - start.azimuth_deg + 540) % 360) - 180;
  return {
    azimuth_deg: (start.azimuth_deg + turn * t + 360) % 360,
    polar_deg: blend(start.polar_deg, end.polar_deg),
    zoom: blend(start.zoom ?? 1, end.zoom ?? 1),
    distance_m: blend(start.distance_m, end.distance_m),
    offset_x: blend(start.offset_x ?? 0, end.offset_x ?? 0),
    offset_y: blend(start.offset_y ?? 0, end.offset_y ?? 0),
  };
}
