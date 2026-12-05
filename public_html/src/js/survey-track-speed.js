import { roadUserKind, SCENE_COLOURS } from "./scene-colours.js";
import { MPS_TO_MPH, truncateMph } from "./survey-model.js";

export const TRACK_SPEED_BANDS = [
  ["near-stop", 0, "0–<0.1", 0xffc45c],
  ["slow", 0.1, "0.1–<5", SCENE_COLOURS.walking],
  ["moderate", 5, "5–<10", SCENE_COLOURS.surveyCycle],
  ["under", 10, "10–<20", SCENE_COLOURS.surveyCarSlow],
  ["over", 20, "20–<30", SCENE_COLOURS.surveyCarFast],
  ["high", 30, "30–<40", SCENE_COLOURS.surveyCarHigh],
  ["extreme", 40, "40+", SCENE_COLOURS.surveyCarExtreme],
].map(([key, from, label, colour]) => ({
  key,
  from,
  label,
  colour,
  css: `#${colour.toString(16).padStart(6, "0")}`,
}));

export function trackSpeedBand(speed, mphPerUnit = 1) {
  if (!Number.isFinite(speed) || speed < 0) return null;
  return TRACK_SPEED_BANDS.findLast(({ from }) => speed >= from / mphPerUnit);
}

/** Use the same sampled-speed label in badges, cards and graph details. */
export function formatTrackSpeed(mph) {
  if (!Number.isFinite(mph)) return "—";
  return `${mph === 0 ? "0" : truncateMph(mph, 2).toFixed(2)} mph`;
}

/** Legacy exports start at zero before the tracker estimates a velocity. */
export function hasSampledTrackSpeed({ spd, mspd, support }) {
  return (
    Number.isFinite(spd) &&
    spd >= 0 &&
    (support == null ? spd > 0 || mspd > 0 : support === "observed")
  );
}

/** Count one ID per interval, using its highest speed and prevailing mode. */
export function trackSpeedCounts(
  frames,
  { buckets, bucket_seconds: seconds },
  reviewFrame,
) {
  const intervals = buckets.map(() => ({ frames: 0, peaks: new Map() }));
  for (const frame of frames) {
    const interval = intervals[Math.floor(frame.t / 1e6 / seconds)];
    if (!interval) continue;
    interval.frames++;
    const reviewed = reviewFrame ? reviewFrame(frame) : frame;
    for (const { id, spd, c } of reviewed.tr ?? []) {
      if (id == null) continue;
      const track = interval.peaks.get(id) ?? {
        speed: -1,
        vehicles: 0,
        walkingCycling: 0,
      };
      if (Number.isFinite(spd)) track.speed = Math.max(track.speed, spd);
      const kind = roadUserKind(c);
      if (kind === "vehicle") track.vehicles++;
      else if (kind === "walking" || kind === "cycle") track.walkingCycling++;
      interval.peaks.set(id, track);
    }
  }
  return intervals.map(({ frames: retained, peaks }, i) => {
    if (
      !retained ||
      (Number.isFinite(buckets[i].n) && retained !== buckets[i].n)
    )
      return null;
    const emptyBands = () =>
      Object.fromEntries(TRACK_SPEED_BANDS.map(({ key }) => [key, 0]));
    const counts = { vehicles: emptyBands(), walkingCycling: emptyBands() };
    for (const { speed, vehicles, walkingCycling } of peaks.values()) {
      const band = trackSpeedBand(speed, MPS_TO_MPH);
      if (!band || vehicles === walkingCycling) continue;
      const side = vehicles > walkingCycling ? "vehicles" : "walkingCycling";
      counts[side][band.key]++;
    }
    return counts;
  });
}
