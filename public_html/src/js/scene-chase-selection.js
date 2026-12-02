// All samples and spans are in recording microseconds. Waits on screen use
// the playback rate so the same limits apply at 1× and 16×.
const US = 1e6;
export const CHASE_IDLE_SECONDS = 0.5;
const LEAD_SECONDS = 2.5;
const MAX_GAP_US = 500000;
export const MAX_CHASE_STOP_US = 2.5 * US;
const VEHICLES = new Set(["car", "bus", "truck", "motorcyclist"]);

export const hasChasePosition = ({ x, y, z }) =>
  Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z);

export const isChaseVehicle = (track, mask) =>
  VEHICLES.has(track.c) && hasChasePosition(track) && !mask?.hides(track);

export function indexChaseRuns(frames, mask) {
  const runs = [];
  const latest = new Map();
  for (const { t, tr } of frames) {
    for (const track of tr ?? []) {
      if (!isChaseVehicle(track, mask)) continue;
      let run = latest.get(track.id);
      if (run && (t - run.seen > MAX_GAP_US || t - run.end > MAX_CHASE_STOP_US))
        run = null;
      if (track.spd > 1) {
        if (!run) {
          run = { track, start: t, end: t, seen: t };
          runs.push(run);
          latest.set(track.id, run);
        }
        run.end = t;
      }
      if (run) run.seen = t;
    }
  }
  return runs;
}

/** Compare time spent following with the wait needed to get each shot. */
export function selectChaseRun(runs, available, time, rate, playing) {
  let best;
  let score = -Infinity;
  let bestWait = Infinity;
  for (const run of runs) {
    if (run.end < time) continue;
    const wait = Math.max(0, run.start - time);
    if (wait > (playing ? LEAD_SECONDS * rate * US : 0)) continue;
    const track = wait > 0 ? run.track : available.get(run.track.id);
    if (!(track?.spd > 1)) continue;
    const value = run.end - Math.max(time, run.start) - wait;
    if (value > score || (value === score && wait < bestWait)) {
      best = { track, start: run.start };
      score = value;
      bestWait = wait;
    }
  }
  // With nothing on screen, a short upcoming shot is still useful.
  return best;
}

export function createChaseLookahead() {
  let window;
  return {
    reset() {
      window = null;
    },
    runs(time, rate, read, mask) {
      if (!read) return null;
      const horizon = Math.max(24, (LEAD_SECONDS + 2) * rate) * US;
      if (
        !window ||
        window.mask !== mask ||
        window.to - time < horizon - 6 * US
      ) {
        const next = {
          mask,
          to: time + horizon,
          runs: window?.mask === mask ? window.runs : null,
        };
        window = next;
        // Look ahead through the same local frame-chunk reader as playback.
        // The current recording can keep drawing during a slow or failed read.
        void read(time, next.to)
          .then((frames) => {
            if (window === next) next.runs = indexChaseRuns(frames, mask);
          })
          .catch(() => {});
      }
      return window.runs;
    },
  };
}
