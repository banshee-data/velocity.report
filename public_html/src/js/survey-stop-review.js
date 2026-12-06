import { roadUserKind } from "./scene-colours.js";
import {
  formatSurveyTrackId,
  MPS_TO_MPH,
  truncateMph,
} from "./survey-model.js";
import { formatTrackSpeed, trackSpeedBand } from "./survey-track-speed.js";
import { SPEED_HARM_BANDS, SPEED_HARM_THRESHOLD_MPH } from "./speed-harm.js";
import {
  analyseStopFrames,
  captureCadence,
  highMinimumPassages,
  MARINA_SCORING_AREA,
  nearbyCleanTracks,
  sortStopCandidates,
  SPEED_ROUNDING,
} from "./survey-stop-metrics.js";

const PAGE = 60;
const SPEED_STEP_MPH = 5;
const n = (value, digits = 2) => value.toFixed(digits);
let chartNumber = 0;

const speedTransitions = SPEED_HARM_BANDS.slice(1)
  .map(({ from, fillCss }, i) => ({
    speed: from / MPS_TO_MPH,
    below: SPEED_HARM_BANDS[i].fillCss,
    above: fillCss,
  }))
  .filter(({ below, above }) => below !== above);

function speedGradient(id, runs, start, duration, left, right) {
  const stops = [];
  const at = (time, colour) =>
    stops.push(
      `<stop offset="${(time - start) / duration}" stop-color="${colour}"/>`,
    );
  const colourFor = ({ speed }) => trackSpeedBand(speed, MPS_TO_MPH).fillCss;
  for (const run of runs) {
    if (run.length < 2) continue;
    at(run[0].time, colourFor(run[0]));
    for (let i = 1; i < run.length; i++) {
      const [a, b] = [run[i - 1], run[i]];
      const rising = b.speed > a.speed;
      const low = Math.min(a.speed, b.speed);
      const high = Math.max(a.speed, b.speed);
      const crossed = speedTransitions.filter(
        ({ speed }) => low < speed && speed <= high,
      );
      if (!rising) crossed.reverse();
      for (const { speed, below, above } of crossed) {
        // Match the straight chart segment between these observed samples.
        const fraction = (speed - a.speed) / (b.speed - a.speed);
        const time = a.time + (b.time - a.time) * fraction;
        at(time, rising ? below : above);
        at(time, rising ? above : below);
      }
    }
    const last = run.at(-1);
    at(last.time, colourFor(last));
  }
  if (!stops.length) return "";
  return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${left}" x2="${right}" y1="0" y2="0">${stops.join("")}</linearGradient></defs>`;
}

function speedValue(mph) {
  if (mph == null) return "—";
  return mph === 0 ? "0" : n(truncateMph(mph, 2));
}

function chart(content, label, width) {
  return `<svg class="stop-review__chart" viewBox="0 0 ${width} 117" role="img" aria-label="${label}">${content}</svg>`;
}

function line(x1, y1, x2, y2, attributes = "") {
  return `<line x1="${n(x1, 1)}" y1="${n(y1, 1)}" x2="${n(x2, 1)}" y2="${n(y2, 1)}" ${attributes}/>`;
}

function minimumMarker(minimum, start, x, y, allowance) {
  const { time, speed, lane } = minimum;
  const mph = speed * MPS_TO_MPH;
  const band = trackSpeedBand(speed, MPS_TO_MPH);
  const low = Math.max(0, speed - SPEED_ROUNDING) * MPS_TO_MPH;
  const high = (speed + SPEED_ROUNDING) * MPS_TO_MPH;
  const mx = x(time);
  const bottom = y(low);
  const top = y(high);
  let marks =
    line(mx, bottom, mx, top) +
    line(mx - 4, bottom, mx + 4, bottom) +
    line(mx - 4, top, mx + 4, top) +
    `<circle cx="${n(mx, 1)}" cy="${n(y(mph), 1)}" r="3"/>`;
  if (allowance != null)
    marks += line(
      mx,
      bottom,
      mx,
      y(Math.max(0, low - allowance * MPS_TO_MPH)),
      'stroke-dasharray="2 2"',
    );
  return `<g class="stop-minimum" fill="${band.css}" stroke="${band.css}"><title>Lane minimum ${formatTrackSpeed(mph)} at ${n(time - start, 1)} s into the track · ${lane}</title>${marks}</g>`;
}

function trackSpeedCallout(event, mph, markerX, markerY, width) {
  const text = `${event === "minimum" ? "Min" : "Max"} ${formatTrackSpeed(mph)}`;
  const edge = text.length * 3.5 + 4;
  const labelX = Math.min(width - edge, Math.max(edge, markerX));
  const below = event === "minimum" ? markerY < 38 : markerY <= 72;
  const labelY = markerY + (below ? 23 : -17);
  const lineEnd = labelY + (labelY > markerY ? -10 : 4);
  return `<g class="stop-track-speed-callout" data-stop-${event}-callout>
    ${line(markerX, markerY, labelX, lineEnd, 'stroke="currentColor"')}
    <text x="${n(labelX, 1)}" y="${n(labelY, 1)}" text-anchor="middle">${text}</text>
  </g>`;
}

export function timeChart(
  track,
  width,
  {
    markBox = false,
    markExtrema = markBox,
    scored = true,
    hideExtrema = false,
    startTrimSeconds = 0,
  } = {},
) {
  const { start, minimum, samplingAllowance } = track;
  const chartStart = start + startTrimSeconds;
  const end = track.samples.findLast((row) => !row.coasted)?.time;
  const inChart = (time) => time >= chartStart && time <= end;
  const samples = track.samples.filter(
    (row) => row.usable && inChart(row.time),
  );
  if (!samples.length) return { html: "", x: null, timeAt: null };
  const duration = Math.max(0.2, end - chartStart);
  const peak = samples.reduce(
    (max, row) => Math.max(max, (row.speed + SPEED_ROUNDING) * MPS_TO_MPH),
    0,
  );
  const steps = Math.ceil(
    Math.max(SPEED_HARM_THRESHOLD_MPH, peak) / SPEED_STEP_MPH,
  );
  const upper = steps * SPEED_STEP_MPH;
  const left = 34;
  const right = width - 16;
  const x = (time) => left + ((time - chartStart) * (right - left)) / duration;
  const y = (mph) => 95 - (mph * 74) / upper;
  const point = (row) =>
    `${n(x(row.time), 1)},${n(y(row.speed * MPS_TO_MPH), 1)}`;
  const encounter = markBox ? track.encounter : null;
  const runs = [];
  for (const row of samples) {
    if (!runs.length || row.gap) runs.push([]);
    runs.at(-1).push(row);
  }
  const gradient = `stop-speed-scale-${++chartNumber}`;
  let marks = speedGradient(gradient, runs, chartStart, duration, left, right);
  if (encounter) {
    const startTime = Math.max(chartStart, encounter.approach.start.time);
    const endTime = Math.min(end, encounter.approach.end.time);
    if (endTime > startTime)
      marks += `<rect data-stop-crossing-approach x="${n(x(startTime), 1)}" y="20" width="${n(x(endTime) - x(startTime), 1)}" height="75" fill="#ffc45c" fill-opacity="0.17"><title>Crossing approach</title></rect>`;
  }
  const labelEvery = Math.ceil(steps / 10);
  for (let step = 0; step <= steps; step++) {
    const speed = step * SPEED_STEP_MPH;
    const axisY = y(speed);
    marks += line(left, axisY, right, axisY, 'class="stop-grid"');
    if (step % labelEvery === 0)
      marks += `<text class="stop-speed-tick" x="${left - 5}" y="${n(axisY + 3, 1)}" text-anchor="end">${speed}</text>`;
  }
  marks += `<text x="${left}" y="12">mph</text>`;
  const harmY = y(SPEED_HARM_THRESHOLD_MPH);
  marks += line(
    left,
    harmY,
    right,
    harmY,
    'class="stop-harm-threshold" data-stop-harm-threshold stroke-dasharray="4 3"',
  );
  marks += `<text class="stop-harm-threshold-label" x="${right}" y="${n(harmY - 4, 1)}" text-anchor="end">${SPEED_HARM_THRESHOLD_MPH} mph harm threshold</text>`;
  const elapsed = end - start;
  const labelEveryTick = Math.max(
    1,
    Math.ceil(((end - chartStart) * 25) / (5 * (right - left))),
  );
  marks += line(left, 95, left, 98, 'stroke="var(--line-2)"');
  marks += `<text class="stop-time-tick" x="${left}" y="110" text-anchor="start">${startTrimSeconds}s</text>`;
  for (let second = 5; second < elapsed; second += 5) {
    if (second <= startTrimSeconds) continue;
    const tickX = x(start + second);
    marks += line(tickX, 95, tickX, 98, 'stroke="var(--line-2)"');
    if ((second / 5) % labelEveryTick === 0 && x(end) - tickX >= 27) {
      marks += `<text class="stop-time-tick" x="${n(tickX, 1)}" y="110" text-anchor="middle">${second}s</text>`;
    }
  }
  const endpoint = Number(elapsed.toFixed(1));
  if (!elapsed || x(end) - left >= 24)
    marks += `<text class="stop-time-tick" x="${n(x(end), 1)}" y="110" text-anchor="end">${endpoint}s</text>`;
  for (const run of runs) {
    if (run.length === 1) {
      const [row] = run;
      const band = trackSpeedBand(row.speed, MPS_TO_MPH);
      marks += `<circle cx="${n(x(row.time), 1)}" cy="${n(y(row.speed * MPS_TO_MPH), 1)}" r="2" fill="${band.fillCss}"/>`;
      continue;
    }
    const path = `M${run.map(point).join("L")}`;
    marks += `<path data-stop-speed-area fill="url(#${gradient})" fill-opacity=".18" d="${path}L${n(x(run.at(-1).time), 1)},95L${n(x(run[0].time), 1)},95Z"/>`;
    marks += `<path class="stop-series" stroke="url(#${gradient})" d="${path}"/>`;
  }
  const counted = samples.filter((row) =>
    markBox ? row.inMinimumBox : row.lane,
  );
  if (counted.length)
    marks += `<path class="stop-counted-samples" d="${counted.map((row) => `M${n(x(row.time), 1)},97v4`).join(" ")}"><title>${markBox ? "Samples inside the scoring box" : "Samples inside a counted lane in the scoring box"}</title></path>`;
  if (!hideExtrema && inChart(minimum?.time))
    marks += minimumMarker(minimum, start, x, y, samplingAllowance);
  for (const [event, sample] of [
    ["minimum", hideExtrema ? null : track.trackMinimum],
    ["maximum", markExtrema ? track.trackMaximum : null],
  ]) {
    if (!inChart(sample?.time)) continue;
    const { time, speed } = sample;
    const mph = speed * MPS_TO_MPH;
    const markerX = x(time);
    const markerY = y(mph);
    if (markExtrema)
      marks += trackSpeedCallout(event, mph, markerX, markerY, width);
    const band = trackSpeedBand(speed, MPS_TO_MPH);
    const title =
      event === "minimum"
        ? scored
          ? "Track minimum inside the scoring box"
          : "Track minimum"
        : "Track maximum";
    marks += `<circle class="stop-track-${event}" cx="${n(markerX, 1)}" cy="${n(markerY, 1)}" r="4" fill="${band.fillCss}" stroke="${band.css}"><title>${title} · ${formatTrackSpeed(mph)} at ${n(time - start, 1)}s</title></circle>`;
  }
  if (inChart(encounter?.closest.time)) {
    const { time, distance } = encounter.closest;
    const xo = x(time);
    marks += `<g data-stop-closest-approach><title>Closest estimated gap · ${distance.toFixed(1)} m at ${n(time - start, 1)}s</title>${line(xo, 20, xo, 95, 'stroke="#ffc45c" stroke-dasharray="3 3"')}</g>`;
  }
  marks +=
    '<line class="stop-current" data-stop-playhead y1="20" y2="95" visibility="hidden"/>';
  return {
    html: chart(marks, "Selected track speed over time", width),
    start: chartStart,
    end,
    x: (time) => (inChart(time) ? x(time) : null),
    timeAt: (pixel) =>
      pixel >= left && pixel <= right
        ? Math.min(
            end,
            chartStart + ((pixel - left) * duration) / (right - left),
          )
        : null,
  };
}

export function timeAtChartPointer(plot, event, timeAt) {
  const matrix = plot.firstElementChild?.getScreenCTM();
  if (!matrix || !timeAt) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    matrix.inverse(),
  );
  return point.y >= 15 && point.y <= 117 ? timeAt(point.x) : null;
}

function trackType(classification) {
  if (classification === "car") return "car";
  return roadUserKind(classification) === "cycle" ? "bike" : "other";
}

function kindLabel(classification) {
  if (classification === "unclassified") return "Unknown";
  return trackType(classification) === "bike"
    ? "Cycle"
    : classification.charAt(0).toUpperCase() + classification.slice(1);
}

function candidateRow(track, active, hovered, suggested) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "stop-review__row";
  button.dataset.stopCandidate = track.id;
  button.setAttribute("aria-pressed", String(track === active));
  button.toggleAttribute("data-stop-hovered", track === hovered);
  button.toggleAttribute(
    "data-stop-highlight",
    track === suggested && track === active,
  );

  const kind = document.createElement("span");
  const minimum = document.createElement("span");
  kind.className = "stop-review__type";
  kind.textContent = kindLabel(track.classification);
  minimum.className = "stop-review__minimum";
  const speed = track.reviewMinimum?.speed;
  const mph = speed != null ? speed * MPS_TO_MPH : null;
  minimum.textContent = speedValue(mph);
  const band = trackSpeedBand(speed, MPS_TO_MPH);
  if (band) minimum.style.color = band.css;
  button.setAttribute(
    "aria-label",
    `${kind.textContent}, minimum speed ${mph == null ? "unavailable" : `${minimum.textContent} mph`}, track ${formatSurveyTrackId(track.id)}`,
  );
  button.append(kind, minimum);
  item.append(button);
  return item;
}

export function mountStopReview(
  root,
  session,
  { initialTrackId, scoredSite = false, featuredTrackId } = {},
) {
  const canvas = root.querySelector(
    "#scene-canvas, [data-survey-staged-id='scene-canvas']",
  );
  const review = root.querySelector("[data-stop-review]");
  if (!review) return () => {};
  const controller = new AbortController();
  const { signal } = controller;
  const find = (selector) => root.querySelector(`[data-stop-${selector}]`);
  const status = find("status");
  const rows = find("rows");
  const sort = find("sort");
  const filter = find("filter");
  const scroller = find("scroller");
  const more = find("more");
  const loop = find("loop");
  const play = find("play");
  const plot = find("chart");
  const plotTitle = find("chart-title");
  const plotSummary = find("chart-summary");
  const part = session.parts[0];
  const cadence = captureCadence(part.header);
  let candidates = null;
  let unavailable = 0;
  let byId = new Map();
  let filtered = [];
  let highMinimum = [];
  let ordered = [];
  let active;
  let suggested;
  let hovered;
  let pinned = false;
  let positionBin = null;
  let displayed = PAGE;
  let queue = [];
  let queueIndex = -1;
  let mode = "";
  let timeToX;
  let xToTime;
  let playhead;
  let chartWidth;

  function redraw() {
    const track = hovered ?? active;
    chartWidth = plot.clientWidth;
    plotTitle.textContent = track?.ids.includes(initialTrackId)
      ? "Grandma’s speed"
      : track
        ? `${kindLabel(track.classification)} speed`
        : "Track speed";
    const result = track
      ? timeChart(track, Math.max(112, chartWidth), {
          markExtrema: !track.ids.includes(featuredTrackId),
          hideExtrema: track.ids.includes(featuredTrackId),
          scored: scoredSite,
        })
      : { html: "" };
    plot.innerHTML = result.html;
    timeToX = result.x;
    xToTime = result.timeAt;
    playhead = plot.querySelector("[data-stop-playhead]");
    const minimum = track?.reviewMinimum;
    const lane = minimum?.lane ? ` · ${minimum.lane}` : "";
    plotSummary.textContent = minimum
      ? `${formatTrackSpeed(minimum.speed * MPS_TO_MPH)} minimum${lane} · ${n(minimum.time - track.start, 1)} s into track`
      : track
        ? scoredSite
          ? "No usable speed samples in the counted lanes near the junction."
          : "No usable speed samples on this track."
        : "No track selected.";
    updatePlayhead(session.playback.snapshot().seconds);
  }

  function updatePlayhead(seconds) {
    if (!playhead) return;
    const x = timeToX(seconds);
    playhead.setAttribute("visibility", x === null ? "hidden" : "visible");
    if (x !== null) {
      playhead.setAttribute("x1", x);
      playhead.setAttribute("x2", x);
    }
  }

  const observer = new ResizeObserver(() => {
    if (plot.clientWidth !== chartWidth) redraw();
  });
  observer.observe(plot);

  function suggestionAt(seconds) {
    const visible = (track) => seconds >= track.start && seconds <= track.end;
    if (suggested && highMinimum.includes(suggested) && visible(suggested))
      return suggested;
    return highMinimum.find(visible);
  }

  function tick({ seconds, playing }) {
    const leftTrack =
      playing &&
      pinned &&
      !mode &&
      (seconds < active.start - 0.5 || seconds > active.end + 0.2);
    if (leftTrack) pinned = false;
    if (
      candidates &&
      (leftTrack ||
        suggested !== suggestionAt(seconds) ||
        (sort.value === "nearby" && Math.floor(seconds / 5) !== positionBin))
    )
      refreshAt(seconds);
    updatePlayhead(seconds);
  }

  function renderRows() {
    rows.replaceChildren(
      ...ordered
        .slice(0, displayed)
        .map((track) => candidateRow(track, active, hovered, suggested)),
    );
    more.hidden = displayed >= ordered.length;
  }

  function syncTrackFocus() {
    session.interaction.setReviewTracks(active?.ids ?? [], {
      focused:
        pinned || Boolean(mode) || (active != null && active === suggested),
      hoverIds: hovered?.ids ?? null,
    });
  }

  function rowFor(track) {
    return [...rows.querySelectorAll("[data-stop-candidate]")].find(
      (entry) => entry.dataset.stopCandidate === track?.id,
    );
  }

  function select(track, seek) {
    active = track;
    syncTrackFocus();
    const old = rows.querySelector('[aria-pressed="true"]');
    old?.setAttribute("aria-pressed", "false");
    rowFor(track)?.setAttribute("aria-pressed", "true");
    if (track && seek)
      session.playback.seek(track.reviewMinimum?.time ?? track.start, {
        fromTrackReview: true,
      });
    redraw();
  }

  function refreshAt(seconds, resetList = false) {
    const nearby = sort.value === "nearby";
    positionBin = Math.floor(seconds / 5);
    ordered = nearby
      ? nearbyCleanTracks(filtered, seconds)
      : sortStopCandidates(filtered, sort.value);
    if (nearby && !ordered.length && !scoredSite)
      ordered = nearbyCleanTracks(filtered, seconds, { requireClean: false });
    suggested = suggestionAt(seconds);
    const nextTrack =
      pinned || mode
        ? active
        : (suggested ??
          (!nearby && ordered.includes(active) ? active : ordered[0]));
    if (
      filtered.includes(nextTrack) &&
      !ordered.slice(0, PAGE).includes(nextTrack)
    ) {
      ordered = [nextTrack, ...ordered.filter((track) => track !== nextTrack)];
    }
    if (nextTrack !== active || !candidates.length) select(nextTrack, false);
    else syncTrackFocus();
    if (resetList) {
      displayed = PAGE;
      scroller.scrollTop = 0;
    }
    renderRows();
    if (suggested && active === suggested && !pinned && !mode)
      revealSelectedRow();
    let message = unavailable ? "Some track data is unavailable." : "";
    if (!candidates.length) message = "No tracks available.";
    else if (!filtered.length && !ordered.length)
      message = "No tracks match the selected types.";
    else if (!ordered.length) message = "No clean tracks match these types.";
    status.textContent = message;
    status.hidden = !message;
    loop.disabled = !active;
    play.disabled = !ordered.length;
  }

  function refreshTracks() {
    if (!candidates) return;
    const types = new Set(
      Array.from(
        filter.querySelectorAll("input:checked"),
        ({ value }) => value,
      ),
    );
    filtered = candidates.filter(({ classification }) =>
      types.has(trackType(classification)),
    );
    highMinimum = highMinimumPassages(filtered);
    if (!filtered.includes(active)) pinned = false;
    refreshAt(session.playback.snapshot().seconds, true);
  }

  function endMode() {
    session.playback.setReviewRange(null);
    queue = [];
    queueIndex = -1;
    mode = "";
    loop.setAttribute("aria-pressed", "false");
    play.setAttribute("aria-pressed", "false");
    syncTrackFocus();
  }

  function playTrack(track) {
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
    if (session.playback.snapshot().seconds !== start)
      session.playback.seek(start);
    session.playback.setPlaying(true);
  }

  function revealSelectedRow() {
    const button = rows.querySelector('[aria-pressed="true"]');
    if (button) {
      const bounds = button.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      if (bounds.top < viewport.top)
        scroller.scrollTop += bounds.top - viewport.top;
      if (bounds.bottom > viewport.bottom)
        scroller.scrollTop += bounds.bottom - viewport.bottom;
    }
  }

  function playEntry(index) {
    queueIndex = index;
    const track = queue[index];
    playTrack(track);
    refreshAt(session.playback.snapshot().seconds);
    revealSelectedRow();
  }

  function selectManually(track, seek) {
    if (!track) return;
    endMode();
    session.playback.setPlaying(false);
    pinned = true;
    select(track, seek);
    refreshAt(session.playback.snapshot().seconds);
    revealSelectedRow();
  }

  function trackAt(x, y) {
    const id = session.interaction.trackAt(x, y, { includeTrails: true });
    return id == null ? undefined : byId.get(String(id));
  }

  function setHover(track) {
    if (track === hovered) return;
    rowFor(hovered)?.removeAttribute("data-stop-hovered");
    hovered = track;
    rowFor(hovered)?.setAttribute("data-stop-hovered", "");
    syncTrackFocus();
    redraw();
  }

  let hoverPoint;
  let hoverFrame = 0;
  let lastPick = -Infinity;
  function sampleHover(now) {
    hoverFrame = 0;
    if (!hoverPoint) return;
    if (now - lastPick >= 80) {
      lastPick = now;
      setHover(trackAt(hoverPoint.x, hoverPoint.y));
    }
    hoverFrame = requestAnimationFrame(sampleHover);
  }

  function clearHover() {
    hoverPoint = undefined;
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    lastPick = -Infinity;
    setHover(undefined);
  }

  let down = null;
  canvas?.addEventListener(
    "pointerdown",
    (event) => {
      clearHover();
      down =
        event.isPrimary && event.button === 0
          ? { id: event.pointerId, x: event.clientX, y: event.clientY }
          : null;
    },
    { signal },
  );
  canvas?.addEventListener(
    "pointermove",
    (event) => {
      if (
        down &&
        Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6
      )
        down = null;
      if (event.pointerType === "touch" || event.buttons) return;
      hoverPoint = { x: event.clientX, y: event.clientY };
      if (!hoverFrame) hoverFrame = requestAnimationFrame(sampleHover);
    },
    { signal },
  );
  canvas?.addEventListener(
    "pointercancel",
    () => {
      down = null;
      clearHover();
    },
    { signal },
  );
  canvas?.addEventListener("pointerleave", clearHover, { signal });
  canvas?.addEventListener(
    "pointerup",
    (event) => {
      const tap =
        down?.id === event.pointerId &&
        Math.hypot(event.clientX - down.x, event.clientY - down.y) <= 6;
      down = null;
      if (!tap) return;
      selectManually(trackAt(event.clientX, event.clientY), false);
    },
    { signal },
  );

  rows.addEventListener(
    "click",
    (event) => {
      const id = event.target.closest("[data-stop-candidate]")?.dataset
        .stopCandidate;
      selectManually(byId.get(id), true);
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
  filter.addEventListener(
    "change",
    (event) => {
      if (event.target !== sort && mode) {
        endMode();
        session.playback.setPlaying(false);
      }
      refreshTracks();
    },
    { signal },
  );
  filter.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !filter.open) return;
      event.stopPropagation();
      filter.open = false;
      filter.querySelector("summary").focus();
    },
    { signal },
  );
  root.ownerDocument.addEventListener(
    "click",
    (event) => {
      if (filter.open && !filter.contains(event.target)) filter.open = false;
    },
    { signal },
  );
  const scrub = (event) => {
    if (!(event.buttons & 1)) return;
    const time = timeAtChartPointer(plot, event, xToTime);
    if (time == null) return;
    const track = hovered ?? active;
    if (!track) return;
    clearHover();
    endMode();
    pinned = true;
    select(track, false);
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
      pinned = false;
      mode = "list";
      play.setAttribute("aria-pressed", "true");
      queue = [...ordered];
      playEntry(0);
    },
    { signal },
  );
  session.playback.setReviewControls({
    seek(seconds, { keepTrack = false } = {}) {
      clearHover();
      endMode();
      session.playback.setPlaying(false);
      if (!keepTrack) pinned = false;
      session.playback.seek(seconds, { fromTrackReview: true });
      if (candidates) refreshAt(seconds, true);
    },
  });
  if (initialTrackId)
    session.interaction.setReviewTracks([initialTrackId], { focused: true });
  const detach = session.playback.onChange(tick);

  async function loadTracks() {
    const frames = [];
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
    candidates = analyseStopFrames(frames, cadence, {
      joinFragments: scoredSite,
      scoringArea: scoredSite ? MARINA_SCORING_AREA : null,
    });
    session.interaction.setSpeedEvents(
      candidates.flatMap((track) => {
        if (track.ids.includes(featuredTrackId)) return [];
        return [
          [track.trackMinimum, "Min"],
          [track.trackMaximum, "Max"],
        ].flatMap(([sample, kind]) =>
          sample
            ? [{ id: sample.id, kind, speed: sample.speed, time: sample.time }]
            : [],
        );
      }),
    );
    byId = new Map(
      candidates.flatMap((track) => track.ids.map((id) => [id, track])),
    );
    const featured = byId.get(initialTrackId);
    const { seconds, seekRevision } = session.playback.snapshot();
    if (
      !seekRevision &&
      featured &&
      seconds >= featured.start &&
      seconds <= featured.end
    ) {
      pinned = true;
      select(featured, false);
    }
    refreshTracks();
  }
  function startLoading() {
    void loadTracks().catch(() => {
      if (signal.aborted) return;
      status.hidden = false;
      status.textContent = plotSummary.textContent = "Track data unavailable.";
    });
  }
  let reviewObserver;
  if (initialTrackId || !globalThis.IntersectionObserver) startLoading();
  else {
    reviewObserver = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        reviewObserver.disconnect();
        startLoading();
      },
      { rootMargin: "200px" },
    );
    reviewObserver.observe(review);
  }
  session.interaction.setTrackSelection((id) =>
    selectManually(byId.get(id), false),
  );

  return () => {
    reviewObserver?.disconnect();
    session.interaction.setTrackSelection(null);
    controller.abort();
    cancelAnimationFrame(hoverFrame);
    observer.disconnect();
    detach();
    session.playback.setReviewControls(null);
  };
}
