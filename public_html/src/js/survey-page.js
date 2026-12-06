/**
 * Survey listing and location pages: recording switcher, compare view,
 * share and chart export, and the listing's search, filters and table.
 *
 * The pages are complete without this script: the latest recording and every
 * listing row are rendered at build time. This adds the interactive parts.
 * The pure functions (readSurveyState, renderCompare, filterRows, sortRows)
 * are exported for tests.
 */
import {
  FAMILIES,
  SENSORS,
  compareSelection,
  compareRows,
  compareFinding,
  comparabilityNotes,
  familyAvailability,
  mph,
  pct,
  shareAbove,
  SURVEY_SPEED_THRESHOLD_MPH,
  surveySpeedTier,
} from "./survey-model.js";
import {
  bandBarStyle,
  histogramSvg,
  percentileRowsSvg,
  recordingColour,
  shareCeiling,
  speedScale,
  SURVEY_CHART_THEME_TOKENS,
  surveyHistogramSvg,
} from "./survey-charts.js";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

function compareApproachRate(label, count, sample, overall, total) {
  const change = (100 * (count / sample - overall / total)).toFixed(1);
  return `<li><strong>${label}</strong> ${pct(count / sample)} vs ${pct(overall / total)} (${Number(change) > 0 ? "+" : ""}${change} percentage points)</li>`;
}

export function renderApproachComparison(recording, group, limit) {
  if (!group) return "";
  const other = `<p class="sv-note">${group.otherMotor} other motor-vehicle tracks and ${group.unclassified} unclassified moving tracks with this origin are outside the car distribution.</p>`;
  if (!group.speed)
    return `<p class="sv-note">No car tracks had a confirmed ${esc(group.label)} origin.</p>${other}`;
  const baseline = recording.speed;
  const selected = group.speed;
  const all = recording.approachProfile.overall;
  return `<ul class="sv-approach__rates">
    ${group.rates.aboveLimit === null ? "" : compareApproachRate(`Above ${limit} mph posted limit`, group.rates.aboveLimit, selected.count, all.aboveLimit, baseline.count)}
    ${compareApproachRate("30 mph and above", group.rates.atLeast30, selected.count, all.atLeast30, baseline.count)}
    <li><strong>P85</strong> ${mph(selected.p85)} mph vs ${mph(baseline.p85)} mph</li>
  </ul>${selected.count < 20 ? '<p class="sv-note">Small directional sample.</p>' : ""}${other}`;
}

function connectApproachProfile(root, recording, { limit, scale }, signal) {
  const id = CSS.escape(recording.id);
  const card = root.querySelector(`#family-speed-${id}`);
  const panel = card?.querySelector("[data-approach-panel]");
  if (!panel) return;
  const output = card.querySelector("[data-approach-comparison]");
  const buttons = [...panel.querySelectorAll("[data-approach]")];
  const lens = root.querySelector(`[data-speed-bands-for="${id}"]`);
  const charts = [
    ["wide", card.querySelector(".sv-chart--histogram .sv-chart__wide")],
    ["narrow", card.querySelector(".sv-chart--histogram .sv-chart__narrow")],
    ["lens", lens?.querySelector(".sv-lens__chart-wide")],
    ["lensMini", lens?.querySelector(".sv-lens__chart-narrow")],
  ]
    .filter(([, el]) => el)
    .map(([layout, el]) => ({ layout, el, original: el.innerHTML }));
  const legends = [card, lens].flatMap((el) => [
    ...(el?.querySelectorAll("[data-approach-legend]") ?? []),
  ]);
  const groups = new Map(
    recording.approachProfile.groups.map((group) => [group.key, group]),
  );
  function choose(key) {
    if (key && !groups.has(key)) return;
    for (const button of buttons)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.approach === key),
      );
    const group = groups.get(key);
    const speed = group?.speed ?? { count: 0, bins: [] };
    const options = {
      limit,
      scale,
      overall: recording.speed,
      approachLabel: group?.label,
      ymax: shareCeiling([recording.speed, speed]),
    };
    for (const { layout, el, original } of charts) {
      el.innerHTML = group
        ? surveyHistogramSvg(speed, layout, options)
        : original;
      el.dispatchEvent(
        new Event("survey-histogram-rendered", { bubbles: true }),
      );
    }
    for (const legend of legends) {
      legend.hidden = !group;
      if (!group) continue;
      legend.querySelector("[data-approach-overall]").textContent =
        `Overall · ${recording.speed.count}`;
      legend.querySelector("[data-approach-selected]").textContent =
        `${group.label} · ${speed.count}`;
    }
    output.innerHTML = renderApproachComparison(recording, group, limit);
  }
  for (const button of buttons)
    button.addEventListener("click", () => choose(button.dataset.approach), {
      signal,
    });
  root.addEventListener(
    "survey-approach-select",
    (event) => choose(event.detail),
    { signal },
  );
}

/** Label for one speed band, e.g. "20–25 mph". */
export function bandLabel(bin) {
  return `${bin.from}–${bin.to} mph`;
}

/** The note under the band buttons for the current selection. */
export function bandNote(bins, selected) {
  const bin = bins.find((b) => b.from === selected);
  if (!bin)
    return "Select a speed band to highlight its tracks in the 3D view.";
  return `Highlighting ${bandLabel(bin)} · ${pct(bin.share)} of vehicles · ${bin.count} tracks`;
}

/**
 * Connect a recording's speed histogram to the 3D player, so selecting a band
 * highlights the tracks whose peak speed falls in it. Does nothing when the
 * player cannot tell which tracks those are (exports without track_peaks).
 *
 * The band buttons are the accessible control; clicking a bar is a pointer
 * shortcut to the same button.
 */
export function connectSpeedBands(root, session, recording) {
  const highlight = session?.highlight;
  const bins = recording?.speed?.bins ?? [];
  if (!highlight?.available() || bins.length === 0) return null;
  // The Lens card over the scene, or the speed card below it on a page
  // built without one.
  const figure =
    root.querySelector(
      `[data-speed-bands-for="${CSS.escape(recording.id)}"]`,
    ) ??
    root
      .querySelector(`#family-speed-${CSS.escape(recording.id)}`)
      ?.querySelector(".sv-speed__chart");
  if (!figure) return null;

  const group = document.createElement("div");
  group.className = "sv-bands";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Highlight a speed band in the 3D view");
  const note = document.createElement("p");
  note.className = "sv-bands__note sv-mono";
  note.setAttribute("aria-live", "polite");

  const buttons = new Map();
  for (const bin of bins) {
    if (highlight.count(bin.from) === 0) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sv-btn sv-btn--small sv-bands__band";
    button.dataset.band = String(bin.from);
    button.textContent = bandLabel(bin);
    button.setAttribute("aria-pressed", "false");
    button.setAttribute(
      "aria-label",
      `${bandLabel(bin)}, ${pct(bin.share)} of vehicles`,
    );
    button.addEventListener("click", () =>
      select(highlight.selected() === bin.from ? null : bin.from),
    );
    buttons.set(bin.from, button);
    group.append(button);
  }
  if (buttons.size === 0) return null;

  function renderSelection() {
    const selected = highlight.selected();
    for (const [start, button] of buttons)
      button.setAttribute("aria-pressed", String(start === selected));
    for (const rect of figure.querySelectorAll("rect[data-band]")) {
      const bin = bins.find((b) => b.from === Number(rect.dataset.band));
      if (!bin) continue;
      if (buttons.has(bin.from)) rect.style.cursor = "pointer";
      const style = bandBarStyle(
        bin,
        selected,
        rect.dataset.speedTier,
        rect.dataset.speedSeries,
      );
      rect.setAttribute("opacity", String(style.opacity));
      if (style.stroke) rect.setAttribute("stroke", style.stroke);
      else rect.removeAttribute("stroke");
    }
    note.textContent = bandNote(bins, selected);
  }

  function select(from) {
    if (highlight.setSpeedBand(from)) renderSelection();
  }

  figure.addEventListener("click", (event) => {
    const rect = event.target.closest?.("rect[data-band]");
    buttons.get(Number(rect?.dataset.band))?.click();
  });
  figure.addEventListener("survey-histogram-rendered", renderSelection);
  renderSelection();
  figure.append(group, note);
  return { select };
}

/**
 * Read the survey JSON and the query string into the page state:
 * { data, recording, compare } where compare is a compareSelection or null.
 * ?recording=<id> picks a recording; ?compare=<id>,<id>&base=<id> compares.
 */
export function readSurveyState(source, search) {
  const text = typeof source === "string" ? source : source?.textContent;
  const data = JSON.parse(text || "{}");
  const recordings = data.recordings ?? [];
  const params = new URLSearchParams(search ?? "");
  const latest = recordings.at(-1) ?? null;
  const recording =
    recordings.find((r) => r.id === params.get("recording")) ?? latest;
  let compare = null;
  if (params.has("compare")) {
    const ids = params.get("compare").split(",").filter(Boolean);
    compare = compareSelection(
      recordings.filter((r) => r.speed),
      ids,
      params.get("base"),
    );
  }
  return { data, recording, compare, compareRequested: params.has("compare") };
}

/** The query string for a comparison. */
export function compareSearch(ids, baseId) {
  const params = new URLSearchParams();
  params.set("compare", ids.join(","));
  if (baseId) params.set("base", baseId);
  return `?${params.toString().replace(/%2C/g, ",")}`;
}

const sensorTag = (kind) =>
  `<span class="sv-sensor sv-sensor--${esc(kind)}">${esc((SENSORS[kind] ?? SENSORS.unknown).tag)}</span>`;

function speedHTML(text, tier) {
  return tier
    ? `<span class="sv-speed-ink" data-speed-tone="${tier}">${esc(text)}</span>`
    : esc(text);
}

const findingHTML = (segments) =>
  segments
    .map((s) => {
      const body = speedHTML(s.text, s.speedTone);
      if (s.tone === "strong") return `<b>${body}</b>`;
      if (s.tone === "over") return `<span class="sv-over">${body}</span>`;
      return body;
    })
    .join("");

function signed(value, unit) {
  if (value === null || value === undefined)
    return `<span class="sv-muted">—</span>`;
  const cls = value < 0 ? "sv-em" : value > 0 ? "sv-over" : "sv-muted";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  return `<span class="${cls}">${sign}${Math.abs(value).toFixed(1)}${unit === "pts" ? " pts" : ""}</span>`;
}

function chartPair(wide, narrow) {
  return `<div class="sv-chart"><div class="sv-chart__wide">${wide}</div><div class="sv-chart__narrow">${narrow}</div></div>`;
}

/** HTML for the compare view. Pure: same input, same string. */
export function renderCompare(data, selection) {
  const { recordings: recs, base, latest } = selection;
  const all = data.recordings;
  const colourOf = (r) =>
    recordingColour(
      all.findIndex((x) => x.id === r.id),
      all.length,
    );
  const limit = data.limit ?? null;
  const scale = speedScale(
    recs.map((r) => r.speed),
    limit,
  );
  const ymax = shareCeiling(recs.map((r) => r.speed));
  const rows = compareRows(selection, limit);
  const sensors = [...new Set(recs.map((r) => r.sensor))];
  const ids = recs.map((r) => r.id);

  const chips = recs
    .map(
      (r) =>
        `<span class="sv-recchip-c"><i class="sv-recchip-c__box" style="background:${colourOf(r)}"></i><b>${esc(r.label)}</b><span class="sv-mono">${esc(r.when.time)}</span>${sensorTag(r.sensor)}${r.id === base.id ? `<span class="sv-tag sv-tag--em">BASELINE</span>` : ""}</span>`,
    )
    .join("");

  const rowsData = recs.map((r) => ({
    label: r.label,
    colour: colourOf(r),
    speed: r.speed,
  }));
  const dots = chartPair(
    percentileRowsSvg(rowsData, { width: 560, limit }),
    percentileRowsSvg(rowsData, {
      width: 311,
      limit,
      labelWidth: 70,
      rowHeight: 34,
    }),
  );

  const table = `<table class="sv-ctable">
    <caption class="sv-sr">Speed percentiles per recording, with the change from ${esc(base.label)} to ${esc(latest.label)}</caption>
    <thead><tr><th scope="col"><span class="sv-mono">MPH</span></th>${recs
      .map(
        (r) =>
          `<th scope="col" class="${r.id === base.id ? "is-base" : ""}"><span class="sv-mono" style="color:${colourOf(r)}">${esc(r.label.toUpperCase())}</span></th>`,
      )
      .join(
        "",
      )}<th scope="col" class="sv-ctable__delta"><span class="sv-mono">Δ VS ${esc(base.label.slice(0, 3).toUpperCase())}</span></th></tr></thead>
    <tbody>${rows
      .map(
        (row) =>
          `<tr><th scope="row"><span class="sv-mono">${esc(row.label)}</span> <span class="sv-ctable__name">${esc(row.name)}</span></th>${row.values
            .map(
              (v, i) =>
                `<td class="${recs[i].id === base.id ? "is-base" : ""}${recs[i].id === latest.id ? " is-latest" : ""}">${row.share ? pct(v) : speedHTML(mph(v), surveySpeedTier(v))}</td>`,
            )
            .join(
              "",
            )}<td class="sv-ctable__delta">${signed(row.delta, row.unit)}</td></tr>`,
      )
      .join("")}</tbody></table>`;

  const multiples = recs
    .map(
      (r) => `<figure class="sv-multiple${r.id === base.id ? " is-base" : ""}">
        <figcaption><span class="sv-mono" style="color:${colourOf(r)}">${esc(r.label.toUpperCase())}</span><span class="sv-mono sv-small">${esc(r.when.time)} · ${r.when.minutes} min</span></figcaption>
        ${histogramSvg(r.speed, { width: 320, height: 160, limit, scale, ymax, label: `${r.label} speed distribution` })}
        <p class="sv-mono sv-small">${speedHTML(`P85 ${mph(r.speed.p85)}`, surveySpeedTier(r.speed.p85))} · &gt; ${SURVEY_SPEED_THRESHOLD_MPH} mph <span class="sv-over">${pct(shareAbove(r.speed, SURVEY_SPEED_THRESHOLD_MPH))}</span>${limit ? ` · exceeded limit <span class="sv-over">${pct(shareAbove(r.speed, limit))}</span>` : ""} · n ${r.speed.count}</p>
      </figure>`,
    )
    .join("");

  const facts = [
    ["Sensor", (r) => `${sensorTag(r.sensor)}`],
    ["Day &amp; time", (r) => esc(r.when.time)],
    ["Context", (r) => esc(r.when.context)],
    ["Duration", (r) => `${r.when.minutes} min`],
    ["Pipeline", (r) => `<code>${esc(r.build ?? "—")}</code>`],
  ];
  const comparability = `<div class="sv-facts" style="--cols:${recs.length}">
      <span></span>${recs.map((r) => `<span class="sv-mono" style="color:${colourOf(r)}">${esc(r.label.toUpperCase())}</span>`).join("")}
      ${facts.map(([label, f]) => `<span class="sv-mono">${label}</span>${recs.map((r) => `<span>${f(r)}</span>`).join("")}`).join("")}
    </div>
    <ul class="sv-notes">${comparabilityNotes(selection)
      .map(
        (n) =>
          `<li class="sv-notes__${n.tone}"><span aria-hidden="true">${n.tone === "warn" ? "◐" : "–"}</span><span>${esc(n.text)}</span></li>`,
      )
      .join("")}</ul>`;

  const availability = familyAvailability(selection);
  const others = availability.length
    ? `<section class="sv-section"><div class="sv-section__head"><h2 class="sv-section__title">Other measurements across recordings</h2></div>
        <div class="sv-card"><table class="sv-avail"><thead><tr><th></th>${recs
          .map(
            (r) =>
              `<th scope="col"><span class="sv-mono" style="color:${colourOf(r)}">${esc(r.label.toUpperCase())}</span> ${sensorTag(r.sensor)}</th>`,
          )
          .join("")}</tr></thead><tbody>${availability
          .map(
            (a) =>
              `<tr><th scope="row">${esc(a.family.name)}</th>${a.cells
                .map(
                  (c, i) =>
                    `<td><span class="sv-status sv-status--${c}">${c === "measured" ? "● Measured" : c === "missing" ? "◌ Not reported" : `– Not recorded · ${esc((SENSORS[recs[i].sensor] ?? SENSORS.unknown).label.toLowerCase())}`}</span></td>`,
                )
                .join("")}</tr>`,
          )
          .join("")}</tbody></table></div></section>`
    : "";

  return `
  <div class="sv-comparebar">
    <span class="sv-mono sv-em">COMPARING ${recs.length}</span>
    ${chips}
    <span class="sv-spacer"></span>
    <code class="sv-mono sv-hide-narrow">${esc(compareSearch(ids, base.id))}</code>
    <button type="button" class="sv-btn sv-btn--small" data-open-compare>Edit</button>
    <a class="sv-btn sv-btn--small" href="?">✕ Exit compare</a>
  </div>
  <div class="sv-finding">
    <p class="sv-eyebrow sv-em">Change · vehicle speed · ${esc(base.label)} → ${esc(latest.label)}</p>
    <p class="sv-finding__text">${findingHTML(compareFinding(selection, limit))}</p>
  </div>
  <section class="sv-card sv-card--accent" id="family-speed" aria-labelledby="compare-speed-title">
    <div class="sv-card__head">
      <h2 class="sv-card__title" id="compare-speed-title">Vehicle speed</h2>
      <span class="sv-status sv-status--measured">● Measured</span>
      <span class="sv-mono">comparable in all ${recs.length} · ${sensors.map((s) => esc((SENSORS[s] ?? SENSORS.unknown).label)).join(" + ")}</span>
      <span class="sv-spacer"></span>
      ${limit ? `<span class="sv-reftag">LAW</span>` : ""}
      <span class="sv-mono sv-hide-narrow">${esc(FAMILIES[0].definition)}</span>
    </div>
    <div class="sv-compare__grid">
      <div class="sv-stack"><h3 class="sv-eyebrow">Percentiles per recording</h3>${dots}</div>
      <div class="sv-stack"><h3 class="sv-eyebrow">Values</h3>${table}</div>
    </div>
    <details class="sv-dists">
      <summary><span class="sv-eyebrow">Distribution · same scale</span> <span class="sv-mono sv-small">share of vehicles per 5 mph bin · y-axis fixed at ${ymax}%</span></summary>
      <div class="sv-multiples" style="--cols:${recs.length}">${multiples}</div>
    </details>
    <div class="sv-stack sv-divided"><h3 class="sv-eyebrow">Are these comparable?</h3>${comparability}</div>
    <div class="sv-card__foot">
      <button type="button" class="sv-btn sv-btn--small" data-open-compare>Baseline: ${esc(base.label)} ▾</button>
      <button type="button" class="sv-btn sv-btn--small" data-compare-csv>⤓ Comparison CSV</button>
      <button type="button" class="sv-btn sv-btn--small" data-share>Share comparison <span aria-hidden="true">↗</span></button>
      <span class="sv-spacer"></span>
      <span class="sv-mono sv-small">n = ${recs.map((r) => r.speed.count).join(" / ")} vehicle tracks</span>
    </div>
  </section>
  ${others}`;
}

/**
 * Collapse or expand the Lens bottom sheet (phones). Collapsed, it keeps only
 * the timeline. Returns the new collapsed state.
 */
export function setSheetCollapsed(panel, button, collapsed) {
  panel.toggleAttribute("data-collapsed", collapsed);
  button.setAttribute("aria-expanded", String(!collapsed));
  button.setAttribute(
    "aria-label",
    collapsed ? "Expand track review" : "Collapse to the timeline",
  );
  return collapsed;
}

/**
 * A function the 3D player calls when a plain wheel was left to scroll the
 * page: it shows how to zoom for a moment.
 */
export function lensWheelHint(root, ms = 1400) {
  const hint = root?.querySelector?.("[data-wheel-hint]");
  let timer = null;
  return () => {
    if (!hint) return;
    hint.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      hint.hidden = true;
    }, ms);
  };
}

function initLens(root, signal) {
  const panel = root.querySelector("[data-lens-panel]");
  const collapse = root.querySelector("[data-lens-collapse]");
  if (panel && collapse)
    collapse.addEventListener("click", () =>
      setSheetCollapsed(panel, collapse, !panel.hasAttribute("data-collapsed")),
    );

  const lens = root.querySelector("[data-lens]");
  const full = lens?.querySelector("[data-lens-fullscreen]");
  const fullscreenTarget = root.closest("[data-survey-host]") ?? lens;
  if (
    full &&
    document.fullscreenEnabled &&
    fullscreenTarget.requestFullscreen
  ) {
    full.hidden = false;
    full.addEventListener("click", () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void fullscreenTarget.requestFullscreen();
    });
    const syncFullscreen = () => {
      const enabled = document.fullscreenElement === fullscreenTarget;
      full.setAttribute("aria-pressed", String(enabled));
      if (enabled && panel && collapse)
        setSheetCollapsed(panel, collapse, false);
    };
    document.addEventListener("fullscreenchange", syncFullscreen, { signal });
    syncFullscreen();
  }
}

/** CSV of the compare table. */
export function compareCSV(data, selection) {
  const rows = compareRows(selection, data.limit ?? null);
  const head = [
    "metric",
    ...selection.recordings.map((r) => r.id),
    `delta_vs_${selection.base.id}`,
  ];
  const lines = [head.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.key,
        ...row.values.map((v) =>
          v === null ? "" : row.share ? (v * 100).toFixed(2) : v,
        ),
        row.delta ?? "",
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

// --- listing ----------------------------------------------------------------

/** Rows (plain objects with the data-* fields) that pass the query and filters. */
export function filterRows(rows, query, filters) {
  const q = String(query ?? "")
    .trim()
    .toLowerCase();
  return rows.filter((row) => {
    if (q && !`${row.name} ${row.cell ?? ""}`.toLowerCase().includes(q))
      return false;
    for (const f of filters) {
      const [kind, value] = f.split(":");
      if (kind === "multi" && !(Number(row.recordings) > 1)) return false;
      if (
        kind === "year" &&
        !String(row.years ?? "")
          .split(" ")
          .includes(value)
      )
        return false;
      if (
        kind === "sensor" &&
        !String(row.sensors ?? "")
          .split(" ")
          .includes(value)
      )
        return false;
      if (
        kind === "family" &&
        !String(row.families ?? "")
          .split(" ")
          .includes(value)
      )
        return false;
    }
    return true;
  });
}

/** Sort rows by a field; missing values always sort last, never as zero. */
export function sortRows(rows, key, direction = 1) {
  return [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    const am = av === undefined || av === null || av === "";
    const bm = bv === undefined || bv === null || bv === "";
    if (am || bm) return am === bm ? 0 : am ? 1 : -1;
    const an = Number(av);
    const bn = Number(bv);
    const cmp =
      Number.isFinite(an) && Number.isFinite(bn)
        ? an - bn
        : String(av).localeCompare(String(bv));
    return cmp * direction;
  });
}

// --- browser wiring -----------------------------------------------------------

function setHidden(el, hidden) {
  if (el) el.hidden = hidden;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Rasterise a chart SVG with a caption line, for sharing in slides or posts. */
async function saveChartPNG(svg, name, caption) {
  const clone = svg.cloneNode(true);
  const palette = getComputedStyle(svg);
  for (const token of SURVEY_CHART_THEME_TOKENS)
    clone.style.setProperty(token, palette.getPropertyValue(token).trim());
  const w = Number(clone.getAttribute("width")) || svg.viewBox.baseVal.width;
  const h = Number(clone.getAttribute("height")) || svg.viewBox.baseVal.height;
  const scale = 2;
  const pad = 16;
  const footer = 28;
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], {
      type: "image/svg+xml",
    }),
  );
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = (w + pad * 2) * scale;
    canvas.height = (h + pad * 2 + footer) * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = clone.style.getPropertyValue("--site-bg") || "#07090c";
    ctx.fillRect(0, 0, w + pad * 2, h + pad * 2 + footer);
    ctx.drawImage(img, pad, pad, w, h);
    ctx.fillStyle =
      clone.style.getPropertyValue("--site-text-soft") || "#a7b2c0";
    ctx.font = "11px JetBrains Mono, ui-monospace, Menlo, monospace";
    ctx.fillText(caption, pad, h + pad + footer - 6, w);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (blob) download(`${name}.png`, blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * `signal` removes the listeners this adds to the document, for a page the
 * survey picker swaps in and later takes out again.
 */
function initLocation(root, signal, doc = document, search = location.search) {
  const dataEl = doc.querySelector("#survey-data");
  if (!dataEl) return;
  const state = readSurveyState(dataEl, search);
  const { data, recording, compare } = state;
  initLens(root, signal);
  if (!compare && recording?.approachProfile)
    connectApproachProfile(root, recording, data, signal);

  // Recording: show its block, its header meta and its provenance.
  if (recording) {
    for (const el of root.querySelectorAll("[data-recording]"))
      el.hidden = el.dataset.recording !== recording.id;
    for (const el of root.querySelectorAll("[data-recording-only]"))
      el.hidden = el.dataset.recordingOnly !== recording.id;
    const label = root.querySelector("[data-recselect-label]");
    if (label) label.textContent = recording.label;
    setHidden(
      root.querySelector("[data-recselect-latest]"),
      recording !== data.recordings.at(-1),
    );
    for (const a of root.querySelectorAll("[data-recording-link]")) {
      if (a.dataset.recordingLink === recording.id)
        a.setAttribute("aria-current", "true");
    }
    // The "On this page" links name the latest recording's cards at build time.
    for (const a of root.querySelectorAll("[data-family-link]"))
      a.hash = compare
        ? `family-${a.dataset.familyLink}`
        : `family-${a.dataset.familyLink}-${recording.id}`;
  }

  // A recording without 3D playback (a radar survey) has no evidence section.
  if (recording) {
    for (const el of root.querySelectorAll(
      "#evidence, [data-evidence-link], [data-scene-tools]",
    ))
      el.hidden = !recording.hasPlayback;
  }

  // Recording menu.
  const button = root.querySelector("[data-recselect-button]");
  const menu = root.querySelector("[data-recselect-menu]");
  if (button && menu) {
    const close = () => {
      menu.hidden = true;
      button.setAttribute("aria-expanded", "false");
    };
    button.addEventListener("click", () => {
      menu.hidden = !menu.hidden;
      button.setAttribute("aria-expanded", String(!menu.hidden));
    });
    document.addEventListener(
      "click",
      (e) => {
        if (!menu.hidden && !e.target.closest("[data-recselect]")) close();
      },
      { signal },
    );
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && !menu.hidden) {
          close();
          button.focus();
        }
      },
      { signal },
    );
  }

  // Expand / collapse the full distribution.
  root.addEventListener("click", (e) => {
    const expand = e.target.closest("[data-expand]");
    if (!expand) return;
    const panel = root.querySelector(
      `#${CSS.escape(expand.getAttribute("aria-controls"))}`,
    );
    const open = expand.getAttribute("aria-expanded") !== "true";
    expand.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
    panel.closest("[data-speed-body]")?.classList.toggle("is-expanded", open);
    const label = expand.querySelector("[data-expand-label]");
    if (label) label.textContent = open ? "− Collapse" : "+ Full distribution";
  });

  // Chart PNG.
  root.addEventListener("click", (e) => {
    const save = e.target.closest("[data-save-chart]");
    if (!save) return;
    const card = save.closest("[data-family]");
    const svg = [...card.querySelectorAll(".sv-chart--histogram svg")].find(
      (s) => s.getBoundingClientRect().width > 0,
    );
    if (!svg) return;
    const rec = recording;
    const direction = card.querySelector(
      "[data-approach-legend]:not([hidden]) [data-approach-selected]",
    );
    const series = direction
      ? ` · ${direction.textContent} (bright), overall (dark)`
      : "";
    const caption = `${data.title} · ${rec.label} · n=${rec.speed?.count ?? "?"} tracks${series}${data.limit ? ` · limit ${data.limit} mph` : ""}${rec.build ? ` · pipeline ${rec.build}` : ""} · velocity.report/surveys/${data.id}/`;
    void saveChartPNG(
      svg,
      save.dataset.chartName || `${data.id}-speed`,
      caption,
    );
  });

  // Share.
  const shareStatus = root.querySelector("[data-share-status]");
  root.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-share]")) return;
    const url = new URL(location.href);
    if (!compare) {
      url.searchParams.delete("compare");
      url.searchParams.delete("base");
      if (recording) url.searchParams.set("recording", recording.id);
    }
    const ok = await copyText(url.toString());
    if (shareStatus) {
      shareStatus.textContent = ok ? "Link copied" : url.toString();
      if (ok) setTimeout(() => (shareStatus.textContent = ""), 2500);
    }
  });

  // Compare picker.
  const dialog = root.querySelector("[data-compare-dialog]");
  if (dialog) {
    const form = dialog.querySelector("[data-compare-form]");
    const error = dialog.querySelector("[data-compare-error]");
    if (compare) {
      for (const box of form.querySelectorAll('input[name="rec"]'))
        box.checked = compare.recordings.some((r) => r.id === box.value);
      for (const radio of form.querySelectorAll('input[name="base"]'))
        radio.checked = radio.value === compare.base.id;
    }
    root.addEventListener("click", (e) => {
      if (!e.target.closest("[data-open-compare]")) return;
      error.hidden = true;
      if (menu && !menu.hidden) {
        // Opened from the menu: return focus to the button, not a hidden item.
        menu.hidden = true;
        button.setAttribute("aria-expanded", "false");
        button.focus();
      }
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    });
    dialog
      .querySelector("[data-compare-cancel]")
      .addEventListener("click", () => dialog.close());
    form.addEventListener("submit", (e) => {
      const ids = [...form.querySelectorAll('input[name="rec"]:checked')].map(
        (b) => b.value,
      );
      if (ids.length < 2 || ids.length > 4) {
        e.preventDefault();
        error.textContent =
          ids.length < 2
            ? "Pick at least two recordings."
            : "Pick at most four recordings.";
        error.hidden = false;
        return;
      }
      const base = form.querySelector('input[name="base"]:checked')?.value;
      location.assign(compareSearch(ids, ids.includes(base) ? base : null));
    });
  }

  // Compare view.
  const view = root.querySelector("[data-compare-view]");
  if (state.compareRequested && !compare && view) {
    view.innerHTML = `<p class="sv-note">That comparison needs two or more recordings with a speed summary. Showing the ${esc(recording?.label ?? "latest")} recording instead; use Compare to pick again.</p>`;
    view.hidden = false;
  }
  if (compare && view) {
    for (const el of root.querySelectorAll(
      "[data-recording], [data-single-only]",
    ))
      el.hidden = true;
    for (const el of root.querySelectorAll("#methods [data-recording-only]")) {
      el.hidden = !compare.recordings.some(
        (r) => r.id === el.dataset.recordingOnly,
      );
    }
    for (const el of root.querySelectorAll("[data-compare-only]"))
      el.hidden = false;
    for (const t of root.querySelectorAll("[data-compare-toggle]")) {
      t.textContent = "Comparing ✕";
      t.removeAttribute("data-open-compare");
      t.addEventListener("click", () => location.assign("?"));
    }
    view.innerHTML = renderCompare(data, compare);
    view.hidden = false;
    view.querySelector("[data-compare-csv]")?.addEventListener("click", () => {
      download(
        `${data.id}-speed-comparison.csv`,
        new Blob([compareCSV(data, compare)], { type: "text/csv" }),
      );
    });
  }
}

function initListing(root) {
  const items = [...root.querySelectorAll("[data-site-row]")];
  const read = (el) => ({ el, ...el.dataset });
  const rows = items.map(read);
  const search = root.querySelector("[data-site-search]");
  const empty = root.querySelector("[data-site-empty]");
  const status = root.querySelector("[data-site-status]");
  const chips = [...root.querySelectorAll("[data-filter]")];

  // The listing shows no visible site count while each site has one recording,
  // so screen readers hear the match count from a hidden status line instead.
  const apply = (announce = true) => {
    const active = chips
      .filter((c) => c.getAttribute("aria-pressed") === "true")
      .map((c) => c.dataset.filter);
    const shown = new Set(
      filterRows(rows, search?.value, active).map((r) => r.site),
    );
    for (const r of rows) r.el.hidden = !shown.has(r.site);
    const n = shown.size;
    if (empty) empty.hidden = n > 0;
    if (status && announce)
      status.textContent = n
        ? `${n} ${n === 1 ? "site matches" : "sites match"}`
        : "No surveys match";
  };
  search?.addEventListener("input", () => apply());
  for (const chip of chips) {
    chip.addEventListener("click", () => {
      chip.setAttribute(
        "aria-pressed",
        String(chip.getAttribute("aria-pressed") !== "true"),
      );
      apply();
    });
  }

  // Table sort.
  const tbody = root.querySelector("[data-site-tbody]");
  for (const th of root.querySelectorAll("[data-sort]")) {
    th.querySelector("button")?.addEventListener("click", () => {
      const current = th.getAttribute("aria-sort");
      const dir = current === "ascending" ? -1 : 1;
      for (const other of root.querySelectorAll("[data-sort]"))
        other.removeAttribute("aria-sort");
      th.setAttribute("aria-sort", dir === 1 ? "ascending" : "descending");
      const tableRows = [...tbody.querySelectorAll("[data-site-row]")].map(
        read,
      );
      for (const r of sortRows(tableRows, th.dataset.sort, dir))
        tbody.append(r.el);
    });
  }
  apply(false);
}

/**
 * The location page's interactive parts, for a site page the survey picker
 * swapped in without a reload. Returns a teardown that removes the
 * listeners it added to the document, so a page taken out again is not kept
 * alive by them.
 */
export function initSurveyPage(root, doc = document, search) {
  const controller = new AbortController();
  if (root) initLocation(root, controller.signal, doc, search);
  return () => controller.abort();
}

if (typeof document !== "undefined") {
  const page = document.querySelector("[data-survey-page]");
  if (page && !page.closest("[data-survey-host]")) initLocation(page);
  const list = document.querySelector("[data-survey-list]");
  if (list) initListing(list);
}
