import { inMarinaMinimumArea, marinaLaneAt } from "./marina-stop-lanes.js";
import { MPS_TO_MPH } from "./survey-model.js";
import {
  TRACK_NEAR_ZERO_MPH,
  hasSampledTrackSpeed,
} from "./survey-track-speed.js";
import { SPEED_HARM_BY_KEY } from "./speed-harm.js";

export const MARINA_SCORING_AREA = {
  contains: inMarinaMinimumArea,
  laneAt: marinaLaneAt,
};
export const SPEED_ROUNDING = 0.005;
const EXAMPLE_ACCELERATION = 3;
const MAX_JOIN_SECONDS = 0.55;
const US = 1e6;
const MIN_CLEAN_SECONDS = 4;
const MIN_CLEAN_TRAVEL = 12;
export const TRACK_METRIC_MIN_PEAK_MPH = SPEED_HARM_BY_KEY.human.from;
const meetsPeakThreshold = (speed) =>
  Number.isFinite(speed) && speed >= TRACK_METRIC_MIN_PEAK_MPH / MPS_TO_MPH;

export function captureCadence(header) {
  const stride = header.frame_stride ?? 1;
  const retainedHz = (header.frame_count - 1) / header.duration_sec;
  return { retainedHz, sourceHz: retainedHz * stride, stride };
}

function compatible(a, b) {
  const before = a.rows.at(-1);
  const after = b.rows[0];
  const dt = after.time - before.time;
  if (
    !before.usable ||
    !after.usable ||
    dt <= 0 ||
    dt > MAX_JOIN_SECONDS ||
    before.speed < 1 ||
    after.speed < 1
  )
    return false;
  if (
    before.classification &&
    after.classification &&
    before.classification !== after.classification
  )
    return false;
  if (Math.abs(before.speed - after.speed) > 1) return false;
  const norm =
    Math.hypot(before.vx, before.vy) * Math.hypot(after.vx, after.vy);
  const dot = before.vx * after.vx + before.vy * after.vy;
  if (!(dot >= 0.94 * norm && norm > 0)) return false;
  return (
    Math.hypot(
      before.x + before.vx * dt - after.x,
      before.y + before.vy * dt - after.y,
    ) <= 0.6
  );
}

function joinUnambiguous(trails) {
  const starters = [...trails].sort((a, b) => a.rows[0].time - b.rows[0].time);
  const endings = [...trails].sort(
    (a, b) => a.rows.at(-1).time - b.rows.at(-1).time,
  );
  const next = new Map();
  const matches = new Map();
  let first = 0;
  for (const trail of endings) {
    const end = trail.rows.at(-1).time;
    while (first < starters.length && starters[first].rows[0].time <= end)
      first++;
    const options = [];
    for (
      let i = first;
      i < starters.length && starters[i].rows[0].time <= end + MAX_JOIN_SECONDS;
      i++
    ) {
      const candidate = starters[i];
      if (!compatible(trail, candidate)) continue;
      options.push(candidate);
      matches.set(candidate, (matches.get(candidate) ?? 0) + 1);
    }
    if (options.length === 1) next.set(trail, options[0]);
  }
  for (const [trail, candidate] of next) {
    if (matches.get(candidate) !== 1) next.delete(trail);
  }
  const joined = new Set(next.values());
  return trails
    .filter((trail) => !joined.has(trail))
    .map((trail) => {
      const ids = [trail.id];
      const rows = [...trail.rows];
      for (let child = next.get(trail); child; child = next.get(child)) {
        ids.push(child.id);
        rows.push({ ...child.rows[0], gap: true }, ...child.rows.slice(1));
      }
      return { id: trail.id, ids, rows };
    });
}

function continuity(rows, maxGap, scoringArea) {
  return rows.map((row, i) => {
    const inMinimumBox = scoringArea?.contains(row) ?? false;
    const lane = inMinimumBox ? scoringArea.laneAt(row) : null;
    const previous = rows[i - 1];
    const breakInTrack =
      previous &&
      (row.gap ||
        row.replayFragmentId !== previous.replayFragmentId ||
        row.time - previous.time > maxGap);
    const gap = Boolean(
      previous && (breakInTrack || !row.usable || !previous.usable),
    );
    const chartGap = Boolean(
      previous && (breakInTrack || !row.chartUsable || !previous.chartUsable),
    );
    return {
      ...row,
      gap,
      chartUsable: row.chartUsable === row.usable ? undefined : row.chartUsable,
      chartGap: chartGap === gap ? undefined : chartGap,
      lane,
      inMinimumBox,
      inZone: Boolean(lane),
    };
  });
}

// Screen for discontinuities between retained estimates. These thresholds
// select examples for the viewer and do not label physical stop outcomes.
function cleanPass(samples) {
  // A predicted tail is outside the observed passage. Interior gaps still
  // disqualify the example from the clean passage review.
  const first = samples.findIndex(({ coasted }) => !coasted);
  const last = samples.findLastIndex(({ coasted }) => !coasted);
  if (first < 0 || samples[last].time - samples[first].time < MIN_CLEAN_SECONDS)
    return false;
  let travelled = 0;
  for (let i = first + 1; i <= last; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (b.gap) return false;
    const dt = b.time - a.time;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    const vx = (a.vx + b.vx) / 2;
    const vy = (a.vy + b.vy) / 2;
    const residual =
      Number.isFinite(vx) && Number.isFinite(vy)
        ? Math.hypot(dx - vx * dt, dy - vy * dt)
        : Math.abs(distance - ((a.speed + b.speed) * dt) / 2);
    const boxShift = Math.hypot(b.bx - a.bx - dx, b.by - a.by - dy);
    if (residual > 1 || boxShift > 1.5 || Math.abs(b.speed - a.speed) > 3)
      return false;
    travelled += distance;
  }
  return travelled >= MIN_CLEAN_TRAVEL;
}

// Keep the full recorded lifetime, including predictions after a missed return.
export function analyseStopFrames(
  frames,
  cadence,
  { joinFragments = true, scoringArea = MARINA_SCORING_AREA } = {},
) {
  const trails = new Map();
  let lastTime = -Infinity;
  for (const frame of frames) {
    const time = frame.t / US;
    if (!Number.isFinite(time) || time <= lastTime) continue;
    lastTime = time;
    for (const track of frame.tr ?? []) {
      if (
        track.id == null ||
        ![track.x, track.y, track.spd].every(Number.isFinite) ||
        track.spd < 0
      )
        continue;
      const id = String(track.id);
      if (!trails.has(id)) trails.set(id, { id, rows: [] });
      const rows = trails.get(id).rows;
      if (rows.at(-1)?.time === time) continue;
      const coasted = track.coasted === true || track.support === "coasted";
      const usable = hasSampledTrackSpeed(track);
      // A rounded fallback zero has enough evidence to plot, but the export
      // has no precision for a near-zero threshold or a scored minimum.
      // Keep a single velocity reference through end-face loss and recovery.
      // Bumper exports replace spd but retain the centre velocity components.
      const bumper = track.speed_source === "bumper";
      const chartSpeed = bumper
        ? Number.isFinite(track.vx) && Number.isFinite(track.vy)
          ? Math.hypot(track.vx, track.vy)
          : null
        : undefined;
      const chartUsable =
        !coasted &&
        chartSpeed !== null &&
        (usable ||
          (track.support == null &&
            track.speed_source === "tracker_fallback" &&
            track.spd === 0 &&
            track.speed_sampled === true));
      rows.push({
        id,
        time,
        x: track.x,
        y: track.y,
        vx: track.vx,
        vy: track.vy,
        bx: track.bx,
        by: track.by,
        speed: track.spd,
        ...(chartSpeed != null ? { chartSpeed } : {}),
        replayFragmentId: track.replayFragmentId,
        coasted,
        usable,
        chartUsable,
        classification: track.c === "dynamic" ? null : track.c || null,
      });
    }
  }

  const maxGap = 1.5 / cadence.retainedHz;
  const recorded = [...trails.values()];
  const trackList = joinFragments
    ? joinUnambiguous(recorded)
    : recorded.map((trail) => ({ ...trail, ids: [trail.id] }));
  return trackList.map(({ id, ids, rows }) => {
    const samples = continuity(rows, maxGap, scoringArea);
    const counts = new Map();
    let minimum = null;
    let trackMinimum = null;
    let trackMaximum = null;
    let maxAllowance = 0;
    let hasCoverageGap = samples[0].inZone || samples.at(-1).inZone;
    samples.forEach((row, i) => {
      if (row.classification)
        counts.set(
          row.classification,
          (counts.get(row.classification) ?? 0) + 1,
        );
      if (
        row.usable &&
        meetsPeakThreshold(row.speed) &&
        (!trackMaximum || row.speed > trackMaximum.speed)
      )
        trackMaximum = row;
      if (row.usable && (!scoringArea || row.inMinimumBox)) {
        if (!trackMinimum || row.speed < trackMinimum.speed) trackMinimum = row;
        if (row.inZone && (!minimum || row.speed < minimum.speed))
          minimum = row;
      }
      if (row.inZone && !row.usable) hasCoverageGap = true;
      if (i > 0 && (row.inZone || samples[i - 1].inZone)) {
        const interval = row.time - samples[i - 1].time;
        // Interior samples bound a dip from both sides. At a zone edge only
        // the inside sample contributes to the reported sampled minimum.
        const coverage = row.inZone && samples[i - 1].inZone ? 0.5 : 1;
        maxAllowance = Math.max(
          maxAllowance,
          interval * coverage * EXAMPLE_ACCELERATION,
        );
        if (row.gap) hasCoverageGap = true;
      }
    });
    const classification =
      [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "unclassified";
    return {
      id,
      ids,
      samples,
      classification,
      minimum,
      reviewMinimum: scoringArea ? minimum : trackMinimum,
      trackMinimum,
      trackMaximum,
      clean: Boolean(
        (scoringArea ? minimum : trackMinimum) &&
        ids.length === 1 &&
        cleanPass(samples),
      ),
      samplingAllowance: minimum && !hasCoverageGap ? maxAllowance : null,
      start: samples[0].time,
      end: samples.at(-1).time,
    };
  });
}

/** Near-zero speed intervals and first high-speed hits per box, in replay time. */
export function trackSpeedMilestones(tracks, scoredSite) {
  const hits = new Map();
  const nearZeroSpeed = TRACK_NEAR_ZERO_MPH / MPS_TO_MPH;
  const highSpeed = SPEED_HARM_BY_KEY.high.from / MPS_TO_MPH;
  const extremeSpeed = SPEED_HARM_BY_KEY.extreme.from / MPS_TO_MPH;
  for (const { samples } of tracks) {
    let interval;
    let intervalId;
    for (const {
      id,
      time,
      speed,
      usable,
      coasted,
      inMinimumBox,
      gap,
    } of samples) {
      const observed = usable && !coasted;
      const nearZero =
        observed && speed < nearZeroSpeed && (!scoredSite || inMinimumBox);
      const high = observed && speed >= highSpeed;
      if (!nearZero || gap || intervalId !== id) interval = undefined;
      if (!nearZero && !high) continue;
      const hit = hits.get(id) ?? {};
      if (nearZero) {
        if (interval) {
          interval[1] = time;
        } else {
          interval = [time, time];
          intervalId = id;
          (hit.nearZeroIntervals ??= []).push(interval);
        }
      }
      if (high) hit.highAt ??= time;
      if (speed >= extremeSpeed) hit.extremeAt ??= time;
      hits.set(id, hit);
    }
  }
  return hits;
}

const minimumSample = (track) => track.reviewMinimum ?? track.minimum;

export const TRACK_REVIEW_METRICS = Object.freeze([
  {
    key: "minimum",
    label: "Minimum speed",
    shortLabel: "Min mph",
    sample: minimumSample,
    scope: (scoredSite) =>
      scoredSite ? "Counted junction lanes" : "Whole track",
  },
  {
    key: "maximum",
    label: "Maximum speed",
    shortLabel: "Max mph",
    sample: (track) => track.trackMaximum,
    scope: () => "Whole track",
  },
]);

export const TRACK_METRIC_BIN_MPH = 5;

export function trackMetricDistribution(tracks, metric) {
  const buckets = new Map();
  let count = 0;
  for (const track of tracks) {
    if (!meetsPeakThreshold(track.trackMaximum?.speed)) continue;
    const speed = metric.sample(track)?.speed;
    if (!Number.isFinite(speed) || speed < 0) continue;
    // Compare in the native unit so an exact mph boundary enters its upper bin.
    let from =
      Math.floor((speed * MPS_TO_MPH) / TRACK_METRIC_BIN_MPH) *
      TRACK_METRIC_BIN_MPH;
    if (speed >= (from + TRACK_METRIC_BIN_MPH) / MPS_TO_MPH)
      from += TRACK_METRIC_BIN_MPH;
    else if (speed < from / MPS_TO_MPH) from -= TRACK_METRIC_BIN_MPH;
    buckets.set(from, (buckets.get(from) ?? 0) + 1);
    count++;
  }
  const bins = [...buckets]
    .sort(([a], [b]) => a - b)
    .map(([from, entries]) => ({
      from,
      to: from + TRACK_METRIC_BIN_MPH,
      count: entries,
      share: entries / count,
    }));
  return { count, bins };
}

export function nearbyCleanTracks(
  tracks,
  seconds,
  { requireClean = true, sample = minimumSample } = {},
) {
  return tracks
    .filter((track) => sample(track) && (!requireClean || track.clean))
    .map((track) => ({
      track,
      distance: Math.max(track.start - seconds, seconds - track.end, 0),
      distanceToSample: Math.abs(sample(track).time - seconds),
    }))
    .sort(
      (a, b) =>
        a.distance - b.distance || a.distanceToSample - b.distanceToSample,
    )
    .map(({ track }) => track);
}

export function highMinimumPassages(tracks) {
  return tracks
    .filter(
      (track) =>
        track.clean &&
        track.classification === "car" &&
        track.minimum?.speed >= 5 / MPS_TO_MPH,
    )
    .sort(
      (a, b) =>
        b.minimum.speed - a.minimum.speed ||
        b.end - b.start - (a.end - a.start),
    );
}

export function sortStopCandidates(candidates, order, sample = minimumSample) {
  const descending = order === "minimum-desc";
  return [...candidates].sort((a, b) => {
    const left = sample(a)?.speed;
    const right = sample(b)?.speed;
    if (left == null || right == null) {
      if (left != null) return -1;
      if (right != null) return 1;
    } else if (left !== right) return descending ? right - left : left - right;
    return a.start - b.start || a.id.localeCompare(b.id);
  });
}
