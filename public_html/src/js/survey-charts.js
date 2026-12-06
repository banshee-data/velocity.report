/**
 * Survey charts as SVG strings. Used at build time (Eleventy filters) and in
 * the browser (compare view). Presentation attributes use site theme tokens
 * for axes and labels, and fixed speed bands for observations.
 */
import {
  PERCENTILES,
  SURVEY_SPEED_THRESHOLD_MPH,
  surveySpeedTier,
  validLimit,
} from "./survey-model.js";
import { SCENE_CSS_COLOURS, SURVEY_CAR_CSS_COLOURS } from "./scene-colours.js";

import { speedHarmSegments } from "./speed-harm.js";

const neutral = {
  bg: ["bg", SCENE_CSS_COLOURS.canvas],
  line: ["line", "#1b2632"],
  line2: ["line-strong", "#243140"],
  text: ["text", SCENE_CSS_COLOURS.text],
  soft: ["text-soft", SCENE_CSS_COLOURS.textSoft],
  mute: ["muted", "#7c8898"],
  dim: ["dim", "#4a5563"],
};
export const SURVEY_CHART_THEME_TOKENS = Object.values(neutral).map(
  ([name]) => `--site-${name}`,
);

export const C = {
  ...Object.fromEntries(
    Object.entries(neutral).map(([key, [name, fallback]]) => [
      key,
      `var(--site-${name}, ${fallback})`,
    ]),
  ),
  ...SURVEY_CAR_CSS_COLOURS,
  latest: SCENE_CSS_COLOURS.primaryText,
};
const MONO = "JetBrains Mono, ui-monospace, Menlo, monospace";

/** Colours for recordings, oldest first; the latest always takes C.latest. */
const RECORDING_COLOURS = ["#a78bfa", "#a7b2c0", "#f0abfc", "#fdba74"];
export function recordingColour(index, count) {
  return index === count - 1
    ? C.latest
    : RECORDING_COLOURS[index % RECORDING_COLOURS.length];
}

const HISTOGRAM_PERCENTILES = PERCENTILES.slice(0, 3);

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const n = (v) => Math.round(v * 10) / 10;
const text = (x, y, body, attrs = "") =>
  `<text x="${n(x)}" y="${n(y)}" font-family="${MONO}" ${attrs}>${esc(body)}</text>`;
function percentileLabel(x, y, label, speed, size) {
  const tier = surveySpeedTier(speed);
  const inverse = tier === "extreme";
  const width = label.length * size * 0.65 + 4;
  const badge = inverse
    ? `<rect x="${n(x - width / 2)}" y="${n(y - size)}" width="${n(width)}" height="${n(size + 2)}" rx="2" fill="${C[tier]}"/>`
    : "";
  return (
    badge +
    text(
      x,
      y,
      label,
      `data-speed-tier="${tier}" font-size="${size}" fill="${inverse ? "#000" : C[tier]}" text-anchor="middle"`,
    )
  );
}
const mphTickLabel = (x, y, mph) =>
  text(
    x,
    y,
    mph,
    mph === SURVEY_SPEED_THRESHOLD_MPH
      ? `font-size="14" font-weight="700" fill="${C.text}" text-anchor="middle"`
      : `font-size="9" fill="${C.soft}" text-anchor="middle"`,
  );

/** A shared mph axis for one or more speed summaries: 5 mph steps, at least 5–40. */
export function speedScale(speeds, limit) {
  const list = speeds.filter(Boolean);
  const lo = Math.min(5, ...list.map((s) => s.bins[0]?.from ?? 5));
  const top = Math.max(
    40,
    ...list.map((s) => s.bins.at(-1)?.to ?? 40),
    (validLimit(limit) ?? 0) + 5,
  );
  return { lo, hi: Math.ceil(top / 5) * 5 };
}

/** Y ceiling in percent, rounded up to 5, shared across small multiples. */
export function shareCeiling(speeds) {
  const highest = Math.max(
    0,
    ...speeds.filter(Boolean).flatMap((s) => s.bins.map((b) => b.share * 100)),
  );
  return Math.max(5, Math.ceil(highest / 5) * 5);
}

const histogramOpacity = (tier) =>
  ["yield", "human", "neighbourhood"].includes(tier) ? 0.7 : 0.85;
const overallOpacity = 0.48;

const surveyHistogramLayouts = {
  wide: { width: 720, height: 220 },
  narrow: { width: 343, height: 200 },
  lens: { width: 308, height: 176, showTrackCount: false },
  lensMini: {
    width: 168,
    height: 86,
    compact: true,
    showPercentileLabels: true,
    showTrackCount: false,
  },
};

export function surveyHistogramSvg(speed, layout, opts) {
  return histogramSvg(speed, { ...surveyHistogramLayouts[layout], ...opts });
}

export function histogramSvg(speed, opts = {}) {
  if (!speed) return "";
  const {
    width = 720,
    height = 240,
    compact = false,
    showMph = false,
    showPercentileLabels = !compact,
    showTrackCount = true,
    label = "Vehicle speed distribution",
    trackNoun = "vehicle tracks",
    overall = null,
    approachLabel = "Selected direction",
  } = opts;
  const limit = validLimit(opts.limit);
  const { lo, hi } = opts.scale ?? speedScale([speed, overall], limit);
  const ymax = opts.ymax ?? shareCeiling([speed, overall]);
  const pl = compact ? 3 : 16;
  const pr = compact ? 4 : 10;
  const pt = compact ? 14 : 20;
  const pb = compact ? (showPercentileLabels ? 24 : 18) : 38;
  const iw = width - pl - pr;
  const ih = height - pt - pb;
  const x = (v) => pl + ((v - lo) / (hi - lo)) * iw;
  const y = (share) => pt + ih - ((share * 100) / ymax) * ih;
  const out = [];
  const describe = [
    overall
      ? `${approachLabel}, ${speed.count} tracks, compared with ${overall.count} overall tracks, darker bars`
      : showTrackCount
        ? `${speed.count} ${trackNoun}`
        : "",
    ...HISTOGRAM_PERCENTILES.filter(({ key }) =>
      Number.isFinite(speed[key]),
    ).map(({ key, label }) => `${label} ${speed[key]} mph`),
    Number.isFinite(speed.max) ? `fastest ${speed.max} mph` : "",
    limit === null ? "" : `posted limit ${limit} mph`,
  ].filter(Boolean);
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(
      [label, ...describe].join(", "),
    )}">`,
  );
  for (const { start, end, band } of speedHarmSegments(lo, hi)) {
    if (start >= SURVEY_SPEED_THRESHOLD_MPH)
      out.push(
        `<rect x="${n(x(start))}" y="${pt}" width="${n(x(end) - x(start))}" height="${ih}" fill="${band.fillCss}" opacity=".06"/>`,
      );
  }
  if (!compact) {
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const yy = n(pt + ih * f);
      out.push(
        `<line x1="${pl}" x2="${width - pr}" y1="${yy}" y2="${yy}" stroke="${C.line}" stroke-width="1"/>`,
      );
    }
  }
  const selectedBins = new Map(speed.bins.map((bin) => [bin.from, bin]));
  const overallBins = new Map(overall?.bins.map((bin) => [bin.from, bin]));
  const series = overall
    ? [
        ["overall", overall],
        ["approach", speed],
      ]
    : [["", speed]];
  const share = (bin) => `${((bin?.share ?? 0) * 100).toFixed(1)}%`;
  for (const [role, summary] of series) {
    for (const b of summary.bins) {
      const top = y(b.share);
      const above = selectedBins.get(b.from);
      const all = overallBins.get(b.from);
      const title = esc(
        `${b.from}–${b.to} mph: ${
          overall
            ? `${approachLabel} ${share(above)} (${above?.count ?? 0} tracks), overall ${share(all)} (${all?.count ?? 0} tracks)`
            : showTrackCount
              ? `${b.count} tracks (${share(b)})`
              : `${share(b)} of vehicles`
        }`,
      );
      const paints = speedHarmSegments(b.from, b.to);
      const binWidth = Math.max(1, x(b.to) - x(b.from) - 2);
      const gap = overall ? Math.min(1, binWidth / 3) : 0;
      const barWidth = overall ? (binWidth - gap) / 2 : binWidth;
      const offset = role === "approach" ? barWidth + gap : 0;
      const barX = (mph) =>
        x(b.from) + 1 + offset + ((mph - b.from) / (b.to - b.from)) * barWidth;
      for (const { start, end, band } of paints) {
        const left = n(barX(start));
        const { opacity, stroke } = bandBarStyle(b, null, band.key, role);
        out.push(
          `<rect data-band="${b.from}" data-speed-tier="${band.key}"${role ? ` data-speed-series="${role}"` : ""} x="${left}" y="${n(top)}" width="${n(barX(end) - left)}" height="${n(pt + ih - top)}" rx="${paints.length === 1 ? 1.5 : 0}" fill="${band.fillCss}"${stroke ? ` stroke="${stroke}"` : ""} opacity="${opacity}"><title>${title}</title></rect>`,
        );
      }
    }
  }
  const baseline = pt + ih;
  if (limit !== null) {
    const limitX = x(limit);
    const alignRight = limitX > width - 65;
    out.push(
      `<line x1="${n(limitX)}" x2="${n(limitX)}" y1="${pt - 8}" y2="${baseline}" stroke="${C.text}" stroke-width="1.5"/>`,
      text(
        limitX + (alignRight ? -4 : 4),
        pt - 2,
        `LIMIT: ${limit}`,
        `font-size="10" font-weight="600" fill="${C.text}" text-anchor="${alignRight ? "end" : "start"}"`,
      ),
    );
  }
  const marks = HISTOGRAM_PERCENTILES.filter(({ key }) =>
    Number.isFinite(speed[key]),
  )
    .map((mark) => ({ ...mark, value: speed[mark.key], x: x(speed[mark.key]) }))
    .sort((a, b) => a.x - b.x);
  // Tight percentiles share a row. Spread the labels while keeping each tick
  // at its value, and lead displaced labels back to their ticks.
  const labelGap = compact ? 25 : 22;
  let nextLabel = 11;
  for (const mark of marks) {
    mark.labelX = Math.max(mark.x, nextLabel);
    nextLabel = mark.labelX + labelGap;
  }
  nextLabel = width - 11;
  for (const mark of marks.toReversed()) {
    mark.labelX = Math.min(mark.labelX, nextLabel);
    nextLabel = mark.labelX - labelGap;
  }
  for (const { x: tick, labelX, label, value } of marks) {
    const colour = C[surveySpeedTier(value)];
    out.push(
      `<line x1="${n(tick)}" x2="${n(tick)}" y1="${baseline}" y2="${baseline + 6}" stroke="${colour}" stroke-width="2"/>`,
    );
    if (showPercentileLabels) {
      if (Math.abs(tick - labelX) > 1)
        out.push(
          `<line x1="${n(tick)}" x2="${n(labelX)}" y1="${baseline + 6}" y2="${baseline + 10}" stroke="${colour}"/>`,
        );
      out.push(
        percentileLabel(
          labelX,
          baseline + 20,
          label,
          value,
          compact ? 11 : 9.5,
        ),
      );
    }
  }
  if (!compact) {
    for (let t = lo; t <= hi; t += 5)
      if (t !== SURVEY_SPEED_THRESHOLD_MPH)
        out.push(mphTickLabel(x(t), height - 3, t));
    if (lo <= SURVEY_SPEED_THRESHOLD_MPH && SURVEY_SPEED_THRESHOLD_MPH <= hi)
      out.push(
        mphTickLabel(
          x(SURVEY_SPEED_THRESHOLD_MPH),
          height - 3,
          SURVEY_SPEED_THRESHOLD_MPH,
        ),
      );
  } else if (showMph) {
    const step = 5 * Math.max(1, Math.ceil((hi - lo) / 25));
    for (let t = lo; t < hi - step / 2; t += step)
      out.push(text(x(t), height - 1, t, `font-size="10" fill="${C.soft}"`));
    out.push(
      text(
        x(hi),
        height - 1,
        `${hi} mph`,
        `font-size="10" fill="${C.soft}" text-anchor="end"`,
      ),
    );
  }
  out.push("</svg>");
  return out.join("");
}

/** One horizontal mph scale with the percentile markers and the limit. */
export function percentileStripSvg(speed, opts = {}) {
  if (!speed) return "";
  const { width = 420 } = opts;
  const height = Math.max(opts.height ?? 0, 74);
  const limit = validLimit(opts.limit);
  const lo =
    opts.lo ??
    Math.max(
      0,
      Math.floor(
        Math.min(speed.p50 - 5, limit ?? Infinity, SURVEY_SPEED_THRESHOLD_MPH) /
          5,
      ) * 5,
    );
  const hi =
    opts.hi ??
    Math.max(
      SURVEY_SPEED_THRESHOLD_MPH,
      lo + 15,
      Math.ceil((Math.max(speed.max, limit ?? 0) + 2) / 5) * 5,
    );
  const pl = 12;
  const pr = width - pl;
  const x = (v) => pl + ((v - lo) / (hi - lo)) * (pr - pl);
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(
      `Percentile speeds on one scale: P50 ${speed.p50}, P85 ${speed.p85}, P98 ${speed.p98}, fastest ${speed.max} mph. Scale ${lo} to ${hi} mph in 5 mph steps.`,
    )}">`,
    `<line x1="${pl}" x2="${pr}" y1="24" y2="24" stroke="${C.line2}" stroke-width="2"/>`,
  ];
  if (limit !== null) {
    const limitX = x(limit);
    const limitLabelX = Math.max(26, Math.min(width - 26, limitX));
    out.push(
      `<rect x="${n(limitX)}" y="18" width="${n(pr - limitX)}" height="12" fill="${C.over}" opacity=".08"/>`,
    );
    out.push(
      `<line x1="${n(limitX)}" x2="${n(limitX)}" y1="10" y2="38" stroke="${C.text}" stroke-width="1.5"/>`,
    );
    out.push(
      text(
        limitLabelX,
        8,
        `LIMIT: ${limit}`,
        `font-size="9.5" fill="${C.text}" text-anchor="middle"`,
      ),
    );
  }
  for (const m of PERCENTILES) {
    const v = speed[m.key];
    if (!Number.isFinite(v)) continue;
    const tier = surveySpeedTier(v);
    out.push(`<circle cx="${n(x(v))}" cy="24" r="4.5" fill="${C[tier]}"/>`);
    const labelX = Math.max(12, Math.min(width - 12, x(v)));
    out.push(percentileLabel(labelX, 48, m.label, v, 9.5));
  }
  const axisY = height - 19;
  out.push(
    `<line x1="${pl}" x2="${pr}" y1="${axisY}" y2="${axisY}" stroke="${C.line2}"/>`,
  );
  for (let mph = Math.ceil(lo / 5) * 5; mph <= hi; mph += 5) {
    const tick = n(x(mph));
    const threshold = mph === SURVEY_SPEED_THRESHOLD_MPH;
    out.push(
      `<line x1="${tick}" x2="${tick}" y1="${axisY}" y2="${axisY + 4}" stroke="${threshold ? C.text : C.soft}"/>`,
      mphTickLabel(tick, height - 3, mph),
    );
  }
  out.push("</svg>");
  return out.join("");
}

/**
 * Percentile dot plot, one row per recording on a shared mph axis.
 * rows: [{ label, colour, speed }]
 */
export function percentileRowsSvg(rows, opts = {}) {
  const { width = 640, rowHeight = 38, labelWidth = 96 } = opts;
  const limit = validLimit(opts.limit);
  const values = rows.flatMap((r) =>
    PERCENTILES.map((m) => r.speed?.[m.key]).filter(Number.isFinite),
  );
  const lo =
    opts.lo ?? Math.max(0, Math.floor((Math.min(...values) - 3) / 5) * 5);
  const hi =
    opts.hi ?? Math.ceil((Math.max(...values, limit ?? 0) + 3) / 5) * 5;
  const pl = labelWidth;
  const pr = 12;
  const top = 22;
  const body = rows.length * rowHeight;
  const height = top + body + 24;
  const x = (v) => pl + ((v - lo) / (hi - lo)) * (width - pl - pr);
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(
      `Percentile speeds per recording${limit ? ` against the ${limit} mph limit` : ""}: ${rows
        .map((r) => `${r.label} P85 ${r.speed?.p85 ?? "n/a"}`)
        .join("; ")}`,
    )}">`,
  ];
  if (limit !== null)
    out.push(
      `<rect x="${n(x(limit))}" y="${top - 6}" width="${n(x(hi) - x(limit))}" height="${body + 6}" fill="${C.over}" opacity=".06"/>`,
    );
  for (let t = lo; t <= hi; t += 5) {
    out.push(
      `<line x1="${n(x(t))}" x2="${n(x(t))}" y1="${top - 6}" y2="${top + body}" stroke="${C.line}" stroke-width="1"/>`,
    );
    out.push(
      text(
        x(t),
        height - 6,
        t,
        `font-size="9.5" fill="${C.dim}" text-anchor="middle"`,
      ),
    );
  }
  if (limit !== null) {
    out.push(
      `<line x1="${n(x(limit))}" x2="${n(x(limit))}" y1="${top - 12}" y2="${top + body}" stroke="${C.text}" stroke-width="1.5"/>`,
    );
    out.push(
      text(
        x(limit) + 5,
        top - 10,
        `LIMIT: ${limit}`,
        `font-size="10" fill="${C.text}"`,
      ),
    );
  }
  rows.forEach((r, i) => {
    const cy = top + i * rowHeight + rowHeight / 2;
    out.push(text(0, cy + 4, r.label, `font-size="11" fill="${r.colour}"`));
    if (!r.speed) return;
    out.push(
      `<line x1="${n(x(r.speed.p50))}" x2="${n(x(r.speed.max))}" y1="${n(cy)}" y2="${n(cy)}" stroke="${C.line2}" stroke-width="2"/>`,
    );
    for (const m of PERCENTILES) {
      const v = r.speed[m.key];
      if (!Number.isFinite(v)) continue;
      out.push(
        `<circle cx="${n(x(v))}" cy="${n(cy)}" r="${m.key === "p85" ? 6 : 4.5}" fill="${C[surveySpeedTier(v)]}" stroke="${C.bg}" stroke-width="1.5"><title>${esc(`${r.label} ${m.label} ${v} mph`)}</title></circle>`,
      );
      if (i === 0)
        out.push(
          percentileLabel(Math.min(width - 12, x(v)), cy - 11, m.label, v, 9),
        );
    }
  });
  out.push("</svg>");
  return out.join("");
}

/** Tiny distribution for listings, using the same fixed speed bands. */
export function sparklineSvg(speed, opts = {}) {
  if (!speed) return "";
  const { width = 90, height = 22 } = opts;
  const limit = validLimit(opts.limit);
  // A fixed 5–45 scale keeps listings comparable; a faster site extends it.
  const { lo, hi } = opts.scale ?? {
    lo: 5,
    hi: Math.max(45, speed.bins.at(-1)?.to ?? 0),
  };
  const peak = Math.max(...speed.bins.map((b) => b.share)) || 1;
  const x = (v) => ((v - lo) / (hi - lo)) * width;
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">`,
  ];
  for (const b of speed.bins) {
    if (b.from >= hi) continue;
    const h = Math.max(b.count > 0 ? 1 : 0, (b.share / peak) * height);
    const end = Math.min(b.to, hi);
    const binWidth = Math.max(0.5, x(end) - x(b.from) - 1);
    const barX = (mph) =>
      x(b.from) + 0.5 + ((mph - b.from) / (end - b.from)) * binWidth;
    for (const paint of speedHarmSegments(b.from, end))
      out.push(
        `<rect x="${n(barX(paint.start))}" y="${n(height - h)}" width="${n(barX(paint.end) - barX(paint.start))}" height="${n(h)}" fill="${paint.band.fillCss}"${paint.band.key === "extreme" ? ` stroke="${paint.band.css}" stroke-width="0.6"` : ""} opacity="${histogramOpacity(paint.band.key)}"/>`,
      );
  }
  if (limit !== null && limit < hi)
    out.push(
      `<line x1="${n(x(limit))}" x2="${n(x(limit))}" y1="0" y2="${height}" stroke="${C.text}" stroke-width="1"/>`,
    );
  out.push("</svg>");
  return out.join("");
}

/**
 * Bar styles while one speed band is highlighted in the 3D scene: the chosen
 * bar keeps its colour and gains an outline, the others fade. With no band
 * selected every bar returns to the static chart's opacity, so the PNG export
 * of a cleared chart matches the build-time one.
 */
export function bandBarStyle(
  bin,
  selected,
  tier = surveySpeedTier(bin.from),
  series,
) {
  const multiplier = series === "overall" ? overallOpacity : 1;
  const edge = tier === "extreme" ? C[tier] : null;
  if (selected === null || selected === undefined)
    return { opacity: histogramOpacity(tier) * multiplier, stroke: edge };
  return bin.from === selected
    ? { opacity: 0.95 * multiplier, stroke: C.text }
    : { opacity: 0.25 * multiplier, stroke: edge };
}
