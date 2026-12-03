const clock = /^-?\d{1,20}$/;
const sha256 = /^[0-9a-f]{64}$/;

const isClock = (value) => typeof value === "string" && clock.test(value);

/** Return half-open part-local microsecond windows. Null is a legacy unscoped lane. */
export function laneWindowsForPart(
  properties,
  header,
  { allowPreview = false } = {},
) {
  if (!Object.hasOwn(properties, "reviewed_lane_windows")) {
    if (!Object.hasOwn(properties, "direction_preview_window_us")) return null;
    const window = properties.direction_preview_window_us;
    return allowPreview &&
      Array.isArray(window) &&
      window.length === 2 &&
      window.every(Number.isFinite) &&
      window[0] < window[1]
      ? [window]
      : [];
  }

  const windows = properties.reviewed_lane_windows;
  const start = header?.start_ns;
  const fingerprint = header?.source_vrlog_sha256;
  if (
    !Array.isArray(windows) ||
    !isClock(start) ||
    typeof fingerprint !== "string" ||
    !sha256.test(fingerprint)
  )
    return [];
  const origin = BigInt(start);
  return windows.flatMap((window) => {
    if (
      window?.source_vrlog_sha256 !== fingerprint ||
      window.part_start_ns !== start ||
      !isClock(window.start_ns) ||
      !isClock(window.end_ns)
    )
      return [];
    const first = Number(BigInt(window.start_ns) - origin);
    const last = Number(BigInt(window.end_ns) - origin);
    return Number.isSafeInteger(first) &&
      Number.isSafeInteger(last) &&
      first < last
      ? [[first / 1000, last / 1000]]
      : [];
  });
}

export function laneWindowContains(windows, offsetUs) {
  return (
    windows === null ||
    Boolean(
      Number.isFinite(offsetUs) &&
      windows?.some(([start, end]) => offsetUs >= start && offsetUs < end),
    )
  );
}
