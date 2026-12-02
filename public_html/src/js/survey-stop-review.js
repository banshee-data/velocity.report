import {
  analyseStopFrames,
  brakingSamples,
  captureCadence,
  EXAMPLE_ACCELERATION,
  sampleAt,
  sortStopCandidates,
  SPEED_ROUNDING,
  STOP_SPEED,
} from "./survey-stop-metrics.js";

const PAGE = 60;
const COLOURS = ["#56d5e8", "#f0b370", "#c7b5ff", "#87d7a1", "#f28ca9"];
const n = (value, digits = 2) => value.toFixed(digits);

function dwellText(dwell) {
  if (!dwell) return "Possible dwell —";
  if (dwell.upper === null) return `Possible dwell ≥ ${n(dwell.lower)} s`;
  return `Dwell ${n(dwell.value)} s (${n(dwell.lower)}–${n(dwell.upper)})`;
}

function chart(content, label, height = 136) {
  return `<svg class="stop-review__chart" viewBox="0 0 352 ${height}" role="img" aria-label="${label}">${content}</svg>`;
}

function pathFor(rows, x, y) {
  return rows
    .map(
      (row, i) =>
        `${i === 0 || row.gap ? "M" : "L"}${n(x(row.time), 1)},${n(y(row.speed), 1)}`,
    )
    .join(" ");
}

function uncertaintyBand(samples, x, y, braking) {
  const segments = [];
  for (const sample of samples) {
    if (!segments.length || sample.gap) segments.push([]);
    segments.at(-1).push(sample);
  }
  return segments
    .map((segment) => {
      const edge = (row, direction) => {
        const value = row.speed + direction * (row.error ?? SPEED_ROUNDING);
        return `${n(x(row.time), 1)},${n(y(braking ? value : Math.max(0, value)), 1)}`;
      };
      const top = segment.map((row) => edge(row, 1));
      const bottom = segment.toReversed().map((row) => edge(row, -1));
      return `M${[...top, ...bottom].join("L")}Z`;
    })
    .join(" ");
}

function line(x1, y1, x2, y2, attributes = "") {
  return `<line x1="${n(x1, 1)}" y1="${n(y1, 1)}" x2="${n(x2, 1)}" y2="${n(y2, 1)}" ${attributes}/>`;
}

function whisker(x, y, low, high, colour) {
  const style = `stroke="${colour}"`;
  return (
    line(x, low, x, high, style) +
    line(x - 4, low, x + 4, low, style) +
    line(x - 4, high, x + 4, high, style) +
    `<circle cx="${n(x, 1)}" cy="${n(y, 1)}" r="3" fill="${colour}"/>`
  );
}

function timeChart(tracks, mode) {
  const overview = mode === "overview";
  const braking = mode === "braking";
  const traces = tracks
    .map((track) => {
      const zero = overview ? track.minimum?.time : track.start;
      const original = braking ? brakingSamples(track.samples) : track.samples;
      const samples = original
        .filter(
          (row) =>
            (braking || row.usable) &&
            (!overview || (zero != null && Math.abs(row.time - zero) <= 4)),
        )
        .map((row) => ({ ...row, time: row.time - zero }));
      return { samples, track, zero };
    })
    .filter(({ samples }) => samples.length);
  if (!traces.length) return { html: "", x: null, timeAt: null };
  const duration = Math.max(0.1, tracks[0].end - tracks[0].start);
  const from = overview ? -4 : 0;
  const to = overview ? 4 : duration;
  const values = traces.flatMap(({ samples }) =>
    samples.map(({ speed, error }) => ({
      low: speed - (error ?? SPEED_ROUNDING),
      high: speed + (error ?? SPEED_ROUNDING),
    })),
  );
  const upper = Math.max(1, ...values.map(({ high }) => high));
  const lower = braking ? Math.min(0, ...values.map(({ low }) => low)) : 0;
  const x = (time) => 37 + ((time - from) * 301) / (to - from);
  const y = (value) => 95 - ((value - lower) * 74) / (upper - lower);
  let marks = [lower, (upper + lower) / 2, upper]
    .map(
      (value) =>
        line(37, y(value), 338, y(value), 'class="stop-grid"') +
        `<text x="32" y="${n(y(value) + 3, 1)}" text-anchor="end">${n(value, 1)}</text>`,
    )
    .join("");
  marks += `<text x="37" y="12">${braking ? "m/s²" : "m/s"}</text>`;
  for (const time of [from, (from + to) / 2, to]) {
    marks += `<text x="${n(x(time), 1)}" y="110" text-anchor="middle">${n(time, overview ? 0 : 1)} s</text>`;
  }
  if (!braking)
    marks += line(
      37,
      y(STOP_SPEED),
      338,
      y(STOP_SPEED),
      'class="stop-threshold"',
    );
  traces.forEach(({ samples, track, zero }, i) => {
    const colour = COLOURS[i % COLOURS.length];
    marks += `<path fill="${colour}" opacity=".25" d="${uncertaintyBand(samples, x, y, braking)}"/>`;
    marks += `<path class="stop-series" stroke="${colour}" d="${pathFor(samples, x, y)}"/>`;
    if (!braking && track.minimum) {
      const { time, speed } = track.minimum;
      const mx = x(time - zero);
      const floor = Math.max(0, speed - SPEED_ROUNDING);
      if (!overview && track.samplingAllowance != null) {
        marks += line(
          mx,
          y(floor),
          mx,
          y(Math.max(0, floor - track.samplingAllowance)),
          `stroke="${colour}" stroke-dasharray="2 2"`,
        );
      }
      marks += whisker(
        mx,
        y(speed),
        y(floor),
        y(speed + SPEED_ROUNDING),
        colour,
      );
    }
  });
  const active = tracks[0];
  if (active.dwell && !overview && !braking) {
    const { start, end, startLo, endHi } = active.dwell;
    const offset = active.start;
    const yDwell = 124;
    marks += line(
      x(start - offset),
      yDwell,
      x(end - offset),
      yDwell,
      `stroke="${COLOURS[0]}" stroke-width="3"`,
    );
    for (const [inner, outer] of [
      [start, startLo],
      [end, endHi],
    ]) {
      if (outer == null) continue;
      marks += line(
        x(inner - offset),
        yDwell,
        x(outer - offset),
        yDwell,
        `stroke="${COLOURS[0]}" stroke-dasharray="2 2"`,
      );
      marks += line(
        x(outer - offset),
        yDwell - 4,
        x(outer - offset),
        yDwell + 4,
        `stroke="${COLOURS[0]}"`,
      );
    }
  }
  marks +=
    '<line class="stop-current" data-stop-playhead y1="20" y2="95" visibility="hidden"/>';
  const label = overview
    ? "Multiple speed traces aligned at their minimum near the junction"
    : braking
      ? "Deceleration against capture time, with rounding bounds"
      : "Selected track speed, minimum rounding whisker, and timestamp brackets for near-zero dwell";
  const zero = overview ? active.minimum?.time : active.start;
  return {
    html: chart(marks, label),
    x: (time) => {
      const relative = time - zero;
      return relative >= from && relative <= to ? x(relative) : null;
    },
    timeAt: (pixel) =>
      zero != null && pixel >= 37 && pixel <= 338
        ? zero + from + ((pixel - 37) * (to - from)) / 301
        : null,
  };
}

function histogram(track) {
  const samples = track.samples.filter((row) => row.usable);
  if (!samples.length) return "";
  const maximum = samples.reduce((max, row) => Math.max(max, row.speed), 0);
  const binSize = Math.max(0.5, Math.ceil((maximum / 16) * 2) / 2);
  const bins = Array(Math.max(1, Math.floor(maximum / binSize) + 1)).fill(0);
  for (const row of samples) bins[Math.floor(row.speed / binSize)]++;
  const max = Math.max(...bins);
  const x = (speed) => 40 + (speed / (binSize * bins.length)) * 299;
  const bars = bins
    .map((count, i) => {
      const h = (count / max) * 35;
      return `<rect x="${n(x(i * binSize), 1)}" y="${n(48 - h, 1)}" width="${n(299 / bins.length - 2, 1)}" height="${n(h, 1)}" fill="${COLOURS[0]}" opacity=".7"><title>${n(i * binSize, 1)}–${n((i + 1) * binSize, 1)} m/s, ${count} retained estimates</title></rect>`;
    })
    .join("");
  let marks =
    line(40, 48, 340, 48, 'class="stop-grid"') +
    '<text x="35" y="16" text-anchor="end">rows</text>' +
    '<text x="40" y="63">0</text>' +
    `<text x="343" y="63" text-anchor="end">${n(bins.length * binSize, 1)} m/s</text>` +
    bars;
  if (track.minimum) {
    const { speed } = track.minimum;
    const left = x(Math.max(0, speed - SPEED_ROUNDING));
    const right = x(speed + SPEED_ROUNDING);
    marks +=
      line(left, 9, right, 9, 'stroke="currentColor"') +
      line(left, 5, left, 13, 'stroke="currentColor"') +
      line(right, 5, right, 13, 'stroke="currentColor"') +
      line(x(speed), 12, x(speed), 48, 'class="stop-current"');
  }
  return chart(marks, "Selected track speed histogram with minimum marker", 68);
}

function minimumText(track) {
  if (!track.minimum) return "Min. in area —";
  return `Min ${n(track.minimum.speed)} ± 0.005 m/s${track.partial ? " · partial" : ""}`;
}

function candidateRow(track, active) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "stop-review__row";
  button.dataset.stopCandidate = track.id;
  button.setAttribute("aria-pressed", String(track === active));
  for (const [main, sub] of [
    [
      `Track ${track.id}`,
      `${track.classification} · ${new Date(track.start * 1000).toISOString().slice(14, 19)}${track.ids.length > 1 ? ` · ${track.ids.length} linked IDs` : ""}`,
    ],
    [minimumText(track), dwellText(track.dwell)],
  ]) {
    const column = document.createElement("span");
    const title = document.createElement("strong");
    const detail = document.createElement("small");
    title.textContent = main;
    detail.textContent = sub;
    column.append(title, detail);
    button.append(column);
  }
  item.append(button);
  return item;
}

export function mountStopReview(root, session) {
  const review = root.querySelector("[data-stop-review]");
  if (!review) return () => {};
  const controller = new AbortController();
  const { signal } = controller;
  const find = (selector) => root.querySelector(`[data-stop-${selector}]`);
  const cadenceLabel = find("cadence");
  const rows = find("rows");
  const sort = find("sort");
  const more = find("more");
  const loop = find("loop");
  const play = find("play");
  const previous = find("previous");
  const next = find("next");
  const chartMode = find("chart-mode");
  const plot = find("chart");
  const plotTitle = find("chart-title");
  const plotLegend = find("chart-legend");
  const plotSummary = find("chart-summary");
  const hist = find("histogram");
  const histChart = find("hist-chart");
  const histSummary = find("hist-summary");
  const current = find("current");
  const part = session.parts[0];
  const cadence = captureCadence(part.header);
  let candidates = [];
  let ordered = [];
  let active;
  let displayed = PAGE;
  let queue = [];
  let queueIndex = -1;
  let mode = "";
  let timeToX;
  let xToTime;
  let playhead;

  function redraw() {
    if (!active) return;
    plotTitle.textContent =
      chartMode.value === "overview"
        ? "Track low points"
        : chartMode.selectedOptions[0].textContent;
    const comparison = ordered
      .filter((track) => track !== active && track.minimum)
      .slice(0, 4);
    const series =
      chartMode.value === "overview" ? [active, ...comparison] : [active];
    const result = timeChart(series, chartMode.value);
    plot.innerHTML = result.html;
    plotLegend.replaceChildren();
    if (chartMode.value === "overview" && result.html) {
      series
        .filter((track) => track.minimum)
        .forEach((track, i) => {
          const key = document.createElement("li");
          key.style.setProperty("--trace-ink", COLOURS[i]);
          key.textContent = `Track ${track.id}`;
          plotLegend.append(key);
        });
    }
    timeToX = result.x;
    xToTime = result.timeAt;
    playhead = plot.querySelector("[data-stop-playhead]");
    plotSummary.textContent = `${minimumText(active)} · ${dwellText(active.dwell)}.`;
    if (!result.html)
      plotSummary.textContent += " No continuous data for this chart.";
    if (chartMode.value === "overview" && result.html)
      plotSummary.textContent += " Traces aligned at each minimum.";
    if (chartMode.value === "speed" && active.samplingAllowance != null)
      plotSummary.textContent += ` Dotted whisker assumes ${EXAMPLE_ACCELERATION} m/s²: up to ${n(active.samplingAllowance)} m/s below the sampled minimum, plus rounding.`;
    const coverage = [
      active.sampleRate > 0 && `${n(active.sampleRate, 1)} estimates/s`,
      active.maxInterval > 0 &&
        `${n(active.maxInterval)} s largest review-area interval`,
    ]
      .filter(Boolean)
      .join(" · ");
    if (coverage) plotSummary.textContent += ` ${coverage}.`;
    if (!hist.hidden) {
      histChart.innerHTML = histogram(active);
      histSummary.textContent = `Track ${active.id} · ${minimumText(active)} · ${dwellText(active.dwell)}`;
      if (coverage) histSummary.textContent += ` · ${coverage}`;
    }
    tick(session.playback.snapshot());
  }

  function tick({ seconds }) {
    if (!active) return;
    const row = sampleAt(active, seconds, (1 / cadence.retainedHz) * 1.15);
    const speed = row ? `${n(row.speed)} m/s` : "— m/s";
    if (current.textContent !== speed) current.textContent = speed;
    if (!playhead) return;
    const x = timeToX(seconds);
    playhead.setAttribute("visibility", x === null ? "hidden" : "visible");
    if (x !== null) {
      playhead.setAttribute("x1", x);
      playhead.setAttribute("x2", x);
    }
  }

  function renderRows() {
    rows.replaceChildren(
      ...ordered
        .slice(0, displayed)
        .map((track) => candidateRow(track, active)),
    );
    more.hidden = displayed >= ordered.length;
  }

  function select(track, seek) {
    active = track;
    session.interaction.setReviewTracks(track.ids);
    const old = rows.querySelector('[aria-pressed="true"]');
    old?.setAttribute("aria-pressed", "false");
    const button = [...rows.querySelectorAll("[data-stop-candidate]")].find(
      (entry) => entry.dataset.stopCandidate === track.id,
    );
    button?.setAttribute("aria-pressed", "true");
    if (seek)
      session.playback.seek(track.minimum?.time ?? track.start, {
        fromTrackReview: true,
      });
    redraw();
  }

  function endMode() {
    session.playback.setReviewRange(null);
    queue = [];
    queueIndex = -1;
    mode = "";
    loop.setAttribute("aria-pressed", "false");
    play.setAttribute("aria-pressed", "false");
    previous.disabled = next.disabled = true;
  }

  function playTrack(track) {
    hist.hidden = false;
    select(track, false);
    const start = Math.max(0, track.start - 0.5);
    const end = Math.min(session.duration, track.end + 0.5);
    session.playback.setReviewRange({
      start,
      end,
      onEnd() {
        if (mode === "loop") playTrack(track);
        else if (queueIndex + 1 < queue.length) playEntry(queueIndex + 1);
        else endMode();
      },
    });
    session.playback.seek(start);
    session.playback.setPlaying(true);
  }

  function playEntry(index) {
    queueIndex = index;
    const track = queue[index];
    const rank = ordered.indexOf(track);
    if (rank >= displayed) {
      displayed = rank + 1;
      renderRows();
    }
    playTrack(track);
    const button = rows.children[rank]?.firstElementChild;
    const scroller = find("scroller");
    if (button) {
      const bounds = button.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      if (bounds.top < viewport.top)
        scroller.scrollTop += bounds.top - viewport.top;
      if (bounds.bottom > viewport.bottom)
        scroller.scrollTop += bounds.bottom - viewport.bottom;
    }
    previous.disabled = index === 0;
    next.disabled = index === queue.length - 1;
  }

  rows.addEventListener(
    "click",
    (event) => {
      const id = event.target.closest("[data-stop-candidate]")?.dataset
        .stopCandidate;
      const track = ordered.find((candidate) => candidate.id === id);
      if (!track) return;
      endMode();
      session.playback.setPlaying(false);
      hist.hidden = false;
      select(track, true);
    },
    { signal },
  );
  more.addEventListener(
    "click",
    () => {
      const firstNew = displayed;
      displayed += PAGE;
      renderRows();
      rows.children[firstNew]?.firstElementChild?.focus();
    },
    { signal },
  );
  sort.addEventListener(
    "change",
    () => {
      ordered = sortStopCandidates(candidates, sort.value);
      displayed = Math.max(PAGE, ordered.indexOf(active) + 1);
      find("scroller").scrollTop = 0;
      renderRows();
      redraw();
    },
    { signal },
  );
  chartMode.addEventListener("change", redraw, { signal });
  const scrub = (event) => {
    if (!(event.buttons & 1)) return;
    const svg = plot.firstElementChild;
    const matrix = svg?.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    if (point.y < 20 || point.y > 95) return;
    const time = xToTime?.(point.x);
    if (time == null) return;
    endMode();
    session.playback.setPlaying(false);
    session.playback.seek(Math.max(active.start, Math.min(active.end, time)), {
      fromTrackReview: true,
    });
  };
  plot.addEventListener("pointerdown", scrub, { signal });
  plot.addEventListener("pointermove", scrub, { signal });
  loop.addEventListener(
    "click",
    () => {
      if (mode === "loop") {
        endMode();
        session.playback.setPlaying(false);
        return;
      }
      endMode();
      mode = "loop";
      loop.setAttribute("aria-pressed", "true");
      playTrack(active);
    },
    { signal },
  );
  play.addEventListener(
    "click",
    () => {
      if (mode === "list") {
        endMode();
        session.playback.setPlaying(false);
        return;
      }
      endMode();
      mode = "list";
      play.setAttribute("aria-pressed", "true");
      queue = [...ordered];
      playEntry(0);
    },
    { signal },
  );
  previous.addEventListener("click", () => playEntry(queueIndex - 1), {
    signal,
  });
  next.addEventListener("click", () => playEntry(queueIndex + 1), { signal });
  const detach = session.playback.onChange(tick);

  void (async () => {
    const frames = [];
    let unavailable = 0;
    for (let i = 0; i < part.chunks.length && !signal.aborted; i += 4) {
      const chunks = await Promise.allSettled(
        part.chunks.slice(i, i + 4).map(({ c }) => part.loadChunk(c)),
      );
      for (const chunk of chunks) {
        if (chunk.status === "fulfilled") frames.push(...chunk.value);
        else unavailable++;
      }
    }
    if (signal.aborted) return;
    candidates = analyseStopFrames(frames, cadence);
    ordered = sortStopCandidates(candidates, sort.value);
    cadenceLabel.textContent = `≈${n(cadence.sourceHz, 1)} Hz capture · ${n(cadence.retainedHz, 1)} Hz retained (stride ${cadence.stride}) · ${ordered.length.toLocaleString()} trails`;
    if (unavailable)
      cadenceLabel.textContent += ` · ${unavailable} missing chunks`;
    if (!ordered.length) {
      plotSummary.textContent = "No track trails available in this export.";
      return;
    }
    const initial =
      ordered.find(
        (track) =>
          track.classification === "car" && track.minimum && !track.partial,
      ) ?? ordered[0];
    select(initial, false);
    renderRows();
    for (const button of [loop, play]) button.disabled = false;
  })().catch(() => {
    if (signal.aborted) return;
    cadenceLabel.textContent = "Could not analyse this survey export.";
    plotSummary.textContent = "Track data unavailable.";
  });

  return () => {
    controller.abort();
    detach();
  };
}
