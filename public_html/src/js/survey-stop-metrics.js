// Marina–Broderick's DataSF centreline junction in the published sensor frame.
// The circle is a review area for the spike. A directed surveyed stop line
// and observed/coasted state are required for a stop-outcome classification.
const JUNCTION = { x: 6.16, y: 14.08, radius: 18 };
export const STOP_SPEED = 0.3;
export const SPEED_ROUNDING = 0.005;
export const EXAMPLE_ACCELERATION = 3;
const MIN_DWELL = 0.5;
const MAX_JOIN_SECONDS = 0.55;
const US = 1e6;

export function captureCadence(header) {
  const stride = header.frame_stride ?? 1;
  const retainedHz = (header.frame_count - 1) / header.duration_sec;
  return { retainedHz, sourceHz: retainedHz * stride, stride };
}

function inReviewArea(row) {
  return Math.hypot(row.x - JUNCTION.x, row.y - JUNCTION.y) <= JUNCTION.radius;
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

function continuity(rows, maxGap) {
  return rows.map((row, i) => ({
    ...row,
    gap:
      i > 0 &&
      (row.gap ||
        !row.usable ||
        !rows[i - 1].usable ||
        row.time - rows[i - 1].time > maxGap),
    inZone: inReviewArea(row),
  }));
}

function dwellBounds(rows) {
  let longest = null;
  let i = 0;
  while (i < rows.length) {
    if (
      !rows[i].usable ||
      !rows[i].inZone ||
      rows[i].speed + SPEED_ROUNDING > STOP_SPEED
    ) {
      i++;
      continue;
    }
    const first = i;
    i++;
    while (
      i < rows.length &&
      !rows[i].gap &&
      rows[i].usable &&
      rows[i].inZone &&
      rows[i].speed + SPEED_ROUNDING <= STOP_SPEED
    )
      i++;
    const start = rows[first].time;
    const end = rows[i - 1].time;
    const lower = end - start;
    // Rounding can leave speeds on either side of the threshold. Include those
    // timestamps in the bracket until a definite movement sample or a gap.
    let before = first;
    while (before > 0 && !rows[before].gap && rows[before - 1].inZone) {
      before--;
      if (
        rows[before].speed + SPEED_ROUNDING <= STOP_SPEED ||
        rows[before].speed - SPEED_ROUNDING > STOP_SPEED
      )
        break;
    }
    let after = i - 1;
    while (
      after + 1 < rows.length &&
      !rows[after + 1].gap &&
      rows[after + 1].inZone
    ) {
      after++;
      if (
        rows[after].speed + SPEED_ROUNDING <= STOP_SPEED ||
        rows[after].speed - SPEED_ROUNDING > STOP_SPEED
      )
        break;
    }
    const startLo =
      rows[before].speed - SPEED_ROUNDING > STOP_SPEED
        ? rows[before].time
        : null;
    const endHi =
      rows[after].speed - SPEED_ROUNDING > STOP_SPEED ? rows[after].time : null;
    const upper = startLo !== null && endHi !== null ? endHi - startLo : null;
    if (
      lower <= 0 ||
      (lower < MIN_DWELL && upper !== null && upper < MIN_DWELL)
    )
      continue;
    const value = upper === null ? lower : (lower + upper) / 2;
    if (
      !longest ||
      lower > longest.lower ||
      (lower === longest.lower && value > longest.value)
    ) {
      longest = { start, end, startLo, endHi, lower, upper, value };
    }
  }
  return longest;
}

// The export contains tracker estimates, including potential coasts. Bounds
// here describe its numerical resolution and observed timestamp brackets.
export function analyseStopFrames(frames, cadence) {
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
      rows.push({
        time,
        x: track.x,
        y: track.y,
        vx: track.vx,
        vy: track.vy,
        speed: track.spd,
        // Legacy exports omit support and supply tracker estimates only.
        usable: track.support == null || track.support === "observed",
        classification: track.c === "dynamic" ? null : track.c || null,
      });
    }
  }

  const maxGap = 1.5 / cadence.retainedHz;
  return joinUnambiguous([...trails.values()])
    .filter(({ rows }) => rows.length >= 2)
    .map(({ id, ids, rows }) => {
      const samples = continuity(rows, maxGap);
      const counts = new Map();
      let minimum = null;
      let maxInterval = 0;
      let maxAllowance = 0;
      let partial = false;
      samples.forEach((row, i) => {
        if (row.classification)
          counts.set(
            row.classification,
            (counts.get(row.classification) ?? 0) + 1,
          );
        if (row.inZone && row.usable && (!minimum || row.speed < minimum.speed))
          minimum = row;
        if (row.inZone && !row.usable) partial = true;
        if (i > 0 && (row.inZone || samples[i - 1].inZone)) {
          const interval = row.time - samples[i - 1].time;
          maxInterval = Math.max(maxInterval, interval);
          // Interior samples bound a dip from both sides. At a zone edge only
          // the inside sample contributes to the reported sampled minimum.
          const coverage = row.inZone && samples[i - 1].inZone ? 0.5 : 1;
          maxAllowance = Math.max(
            maxAllowance,
            interval * coverage * EXAMPLE_ACCELERATION,
          );
          if (row.gap) partial = true;
        }
      });
      partial ||= samples[0].inZone || samples.at(-1).inZone;
      const classification =
        [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "unclassified";
      const dwell = dwellBounds(samples);
      return {
        id,
        ids,
        samples,
        classification,
        minimum,
        dwell,
        partial,
        maxInterval,
        samplingAllowance: minimum && !partial ? maxAllowance : null,
        sampleRate:
          (samples.filter((row) => row.usable).length - 1) /
          (samples.at(-1).time - samples[0].time),
        start: samples[0].time,
        end: samples.at(-1).time,
      };
    });
}

export function sortStopCandidates(candidates, order) {
  const byDwell = order.startsWith("dwell");
  const descending = order === "dwell" || order === "minimum-desc";
  const value = (track) =>
    byDwell ? track.dwell?.value : track.minimum?.speed;
  return [...candidates].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left == null || right == null) {
      if (left != null) return -1;
      if (right != null) return 1;
    } else if (left !== right) return descending ? right - left : left - right;
    return a.start - b.start || a.id.localeCompare(b.id);
  });
}

export function sampleAt(track, time, tolerance) {
  let left = 0;
  let right = track.samples.length;
  while (left < right) {
    const mid = (left + right) >>> 1;
    if (track.samples[mid].time <= time) left = mid + 1;
    else right = mid;
  }
  const row = track.samples[left - 1];
  return row?.usable && time <= track.end && time - row.time <= tolerance
    ? row
    : null;
}

export function brakingSamples(samples, window = 1) {
  // Use capture-time support on either side. Reset on a gap, and never
  // differentiate a jump between source trails.
  let start = 0;
  let newSegment = true;
  return samples.flatMap((row, i) => {
    if (row.gap) {
      start = i;
      newSegment = true;
    }
    if (!row.usable) return [];
    while (start < i && row.time - samples[start].time > window) start++;
    const previous = samples[start];
    const dt = row.time - previous.time;
    if (dt < window / 2) return [];
    const point = {
      time: (row.time + previous.time) / 2,
      speed: (previous.speed - row.speed) / dt,
      error: (2 * SPEED_ROUNDING) / dt,
      gap: newSegment,
    };
    newSegment = false;
    return [point];
  });
}
