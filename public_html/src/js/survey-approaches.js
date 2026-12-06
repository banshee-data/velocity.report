import { isSavedTravelLane } from "./scene-road-alignment.js";
import {
  laneWindowContains,
  laneWindowsForPart,
} from "./scene-lane-windows.js";
import { MPS_TO_MPH, summariseSpeed, validLimit } from "./survey-model.js";

const BOUNDS = new Map(
  Object.entries({
    N: "Northbound",
    NE: "Northeastbound",
    E: "Eastbound",
    SE: "Southeastbound",
    S: "Southbound",
    SW: "Southwestbound",
    W: "Westbound",
    NW: "Northwestbound",
  }),
);
const MOTORISED = new Set(["car", "bus", "truck"]);
const ORIGIN_WINDOW_US = 5_000_000;
const OBSERVATION_INTERVAL_US = 200_000;
const MIN_FORWARD_COSINE = Math.cos(Math.PI / 5);

export function approachKey(feature) {
  const properties = feature?.properties;
  if (
    typeof properties?.street !== "string" ||
    typeof properties.bound !== "string"
  )
    return null;
  const street = properties.street.trim().replace(/\s+/g, " ").toUpperCase();
  const bound = properties.bound.trim().toUpperCase();
  return street && BOUNDS.has(bound) ? `${street}|${bound}` : null;
}

/** Distance from a pointer to a visible line segment, in CSS pixels. */
export function pointSegmentDistance(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t =
    length > 0
      ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length))
      : 0;
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}

function labelFor(key) {
  const [street, bound] = key.split("|");
  const name = street
    .toLowerCase()
    .replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());
  return `${BOUNDS.get(bound)} ${name}`;
}

function laneEvidence(collection, header) {
  const heading = collection?.placement?.heading_deg;
  if (!Number.isFinite(heading)) return [];
  return (collection.features ?? []).flatMap((feature) => {
    if (!isSavedTravelLane(feature)) return [];
    const windows = laneWindowsForPart(feature.properties, header, {
      allowPreview: true,
    });
    if (windows?.length === 0) return [];
    const key = approachKey(feature);
    const bearing = Number(feature.properties.bearing_deg);
    const width = Number(feature.properties.width_m);
    if (
      !key ||
      String(feature.properties.bearing_deg ?? "").trim() === "" ||
      !Number.isFinite(bearing) ||
      !(width >= 1 && width <= 8)
    )
      return [];
    const angle = ((bearing - heading) * Math.PI) / 180;
    const points = feature.geometry.coordinates;
    const [first, last] = [points[0], points.at(-1)];
    // The saved bearing orients the path. Measured heading must agree with
    // the segment alongside the vehicle, including on a curved approach.
    const order = Math.sign(
      (last[0] - first[0]) * Math.sin(angle) +
        (last[1] - first[1]) * Math.cos(angle),
    );
    const segments = [];
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1];
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const length = Math.hypot(dx, dy);
      if (order && Number.isFinite(x) && Number.isFinite(y) && length > 0.1)
        segments.push({ x, y, dx, dy, length, order });
    }
    return segments.length
      ? [
          {
            key,
            width,
            segments,
            windows,
            preview: Object.hasOwn(
              feature.properties,
              "direction_preview_window_us",
            ),
          },
        ]
      : [];
  });
}

function laneScore(track, lane, speed) {
  let best = Infinity;
  for (const { x, y, dx, dy, length, order } of lane.segments) {
    const forward =
      (order * (track.vx * dx + track.vy * dy)) / (speed * length);
    if (forward < MIN_FORWARD_COSINE) continue;
    const vx = track.x - x;
    const vy = track.y - y;
    const along = Math.max(
      0,
      Math.min(1, (vx * dx + vy * dy) / (length * length)),
    );
    const distance = Math.hypot(vx - along * dx, vy - along * dy);
    if (distance <= lane.width / 2 + 0.5)
      best = Math.min(best, distance + (1 - forward) * 2);
  }
  return best;
}

function candidate(track, lanes, at, speed) {
  const choices = new Map();
  for (const lane of lanes) {
    if (!laneWindowContains(lane.windows, at)) continue;
    const score = laneScore(track, lane, speed);
    if (Number.isFinite(score))
      choices.set(lane.key, Math.min(choices.get(lane.key) ?? Infinity, score));
  }
  const [first, second] = [...choices].sort((a, b) => a[1] - b[1]);
  return first && (!second || second[1] - first[1] >= 0.35) ? first[0] : null;
}

function distribution(peaks, minimum, bucketSize) {
  if (!peaks.length) return null;
  const sorted = peaks.map((peak) => peak.mph).sort((a, b) => a - b);
  const counts = new Map();
  for (const peak of peaks)
    counts.set(peak.start_mph, (counts.get(peak.start_mph) ?? 0) + 1);
  // Match the recording-wide nearest ranks. Multiply by the integer
  // percentile before dividing to keep exact ranks on their boundary.
  const percentile = (p) => sorted[Math.ceil((p * sorted.length) / 100) - 1];
  return summariseSpeed({
    minimum_speed: minimum,
    bucket_size: bucketSize,
    track_count: peaks.length,
    p50: percentile(50),
    p85: percentile(85),
    p98: percentile(98),
    max: sorted.at(-1),
    histogram: [...counts].map(([start_mph, count]) => ({ start_mph, count })),
  });
}

/** Build one recording's aggregates. All IDs and frame positions stay at build time. */
export function createApproachProfiler(
  collection,
  vehicleSpeed,
  postedLimit,
  header,
) {
  const lanes = laneEvidence(collection, header);
  const peaks = vehicleSpeed?.track_peaks;
  if (
    !lanes.length ||
    !peaks?.length ||
    peaks.length !== vehicleSpeed.track_count
  )
    return null;
  const limit = validLimit(postedLimit);
  const cohort = new Map();
  const buckets = new Map();
  for (const peak of peaks) {
    if (
      !peak.id ||
      cohort.has(peak.id) ||
      !Number.isFinite(peak.mph) ||
      !Number.isFinite(peak.start_mph)
    )
      return null;
    cohort.set(peak.id, peak);
    buckets.set(peak.start_mph, (buckets.get(peak.start_mph) ?? 0) + 1);
  }
  if (
    vehicleSpeed.histogram?.some(
      (bin) => (buckets.get(bin.start_mph) ?? 0) !== bin.count,
    ) ||
    [...buckets.keys()].some(
      (from) => !vehicleSpeed.histogram?.some((bin) => bin.start_mph === from),
    )
  )
    return null;
  const observed = new Map();

  return {
    observe(frame, available = true) {
      for (const track of frame.tr ?? []) {
        if (typeof track.id !== "string") continue;
        let entry = observed.get(track.id);
        if (!entry) {
          entry = {
            first: null,
            last: -Infinity,
            origin: null,
            run: null,
            labelled: false,
            motorised: false,
            peak: 0,
          };
          observed.set(track.id, entry);
        }
        entry.labelled ||= Boolean(
          track.c && track.c !== "unknown" && track.c !== "unclassified",
        );
        entry.motorised ||= MOTORISED.has(track.c);
        entry.peak = Math.max(entry.peak, track.spd ?? 0);
        const speed = Math.hypot(track.vx, track.vy);
        if (
          !(speed >= 1.5) ||
          !Number.isFinite(speed) ||
          !Number.isFinite(track.x) ||
          !Number.isFinite(track.y)
        )
          continue;
        entry.first ??= frame.t;
        if (
          !available ||
          entry.origin ||
          frame.t - entry.first > ORIGIN_WINDOW_US ||
          frame.t - entry.last < OBSERVATION_INTERVAL_US
        )
          continue;
        entry.last = frame.t;
        const key = candidate(track, lanes, frame.t, speed);
        if (!key) {
          entry.run = null;
          continue;
        }
        if (entry.run?.key !== key || frame.t - entry.run.last > 600_000) {
          entry.run = { key, x: track.x, y: track.y, first: frame.t };
        }
        entry.run.last = frame.t;
        if (
          frame.t - entry.run.first >= 400_000 &&
          Math.hypot(track.x - entry.run.x, track.y - entry.run.y) >= 2.5
        )
          entry.origin = key;
      }
    },
    finish() {
      if ([...cohort.keys()].some((id) => !observed.has(id))) return null;
      const groups = new Map(
        lanes.map(({ key }) => [
          key,
          { peaks: [], otherMotor: 0, unclassified: 0 },
        ]),
      );
      let unassigned = 0;
      for (const [id, peak] of cohort) {
        const group = groups.get(observed.get(id).origin);
        if (group) group.peaks.push(peak);
        else unassigned++;
      }
      for (const [id, entry] of observed) {
        if (
          cohort.has(id) ||
          entry.peak * MPS_TO_MPH <= vehicleSpeed.minimum_speed
        )
          continue;
        const group = groups.get(entry.origin);
        if (!group) continue;
        if (entry.motorised) group.otherMotor++;
        else if (!entry.labelled) group.unclassified++;
      }
      const rates = (list) => ({
        aboveLimit:
          limit === null
            ? null
            : list.filter((peak) => peak.mph > limit).length,
        atLeast30: list.filter((peak) => peak.start_mph >= 30).length,
      });
      return {
        unassigned,
        preview: lanes.some(({ preview }) => preview),
        overall: rates(peaks),
        groups: [...groups]
          .map(([key, group]) => ({
            key,
            label: labelFor(key),
            speed: distribution(
              group.peaks,
              vehicleSpeed.minimum_speed,
              vehicleSpeed.bucket_size,
            ),
            rates: rates(group.peaks),
            otherMotor: group.otherMotor,
            unclassified: group.unclassified,
          }))
          .sort((a, b) => a.label.localeCompare(b.label)),
      };
    },
  };
}
