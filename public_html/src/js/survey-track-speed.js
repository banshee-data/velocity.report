import { roadUserKind } from "./scene-colours.js";
import { MPS_TO_MPH, truncateMph } from "./survey-model.js";
import {
  SPEED_HARM_BANDS as TRACK_SPEED_BANDS,
  SPEED_HARM_BY_KEY,
  SPEED_HARM_HIGH_MPH,
  getSpeedHarmBand as trackSpeedBand,
} from "./speed-harm.js";

export { TRACK_SPEED_BANDS, trackSpeedBand };

/** Replay accents use the sampled speed and start strictly above 30 mph. */
export function replaySampleSpeedBand(speed, mphPerUnit = 1) {
  return speed === SPEED_HARM_HIGH_MPH / mphPerUnit
    ? SPEED_HARM_BY_KEY.over
    : trackSpeedBand(speed, mphPerUnit);
}

export const TRACK_NEAR_ZERO_MPH = 0.01;
export const TRACK_SPEED_MARKS = Object.freeze({
  nearZero: "✅",
  warning: "⚠️",
});

export function lastNonCoastedTime(samples) {
  return samples.findLast(({ coasted }) => !coasted)?.time;
}

/** Use the same sampled-speed label in badges, cards and graph details. */
export function formatTrackSpeed(mph) {
  if (!Number.isFinite(mph)) return "—";
  return `${mph === 0 ? "0" : truncateMph(mph, 2).toFixed(2)} mph`;
}

/** Legacy exports start at zero before the tracker estimates a velocity. */
export function hasSampledTrackSpeed({
  spd,
  mspd,
  support,
  speed_source,
  speed_sampled,
}) {
  return (
    Number.isFinite(spd) &&
    spd >= 0 &&
    speed_source !== "coasted" &&
    (support == null
      ? speed_source === "bumper" ||
        (speed_source === "tracker_fallback" && speed_sampled === true) ||
        spd > 0 ||
        mspd > 0
      : support === "observed")
  );
}

export function observedTrackSpeed(track) {
  return !track.coasted && hasSampledTrackSpeed(track) ? track.spd : undefined;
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
