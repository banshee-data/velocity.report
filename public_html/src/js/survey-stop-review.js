import { roadUserKind } from "./scene-colours.js";
import { MPS_TO_MPH, truncateMph } from "./survey-model.js";
import { trackSpeedBand } from "./survey-track-speed.js";
import {
  analyseStopFrames,
  captureCadence,
  nearbyCleanTracks,
  previewPassages,
  sortStopCandidates,
  SPEED_ROUNDING,
} from "./survey-stop-metrics.js";

const PAGE = 60;
const n = (value, digits = 2) => value.toFixed(digits);

function speedText(mph) {
  if (mph == null) return "—";
  return `${mph === 0 ? "0" : n(truncateMph(mph, 2))} mph`;
}

function chart(content, label, height) {
  return `<svg class="stop-review__chart" viewBox="0 0 352 ${height}" role="img" aria-label="${label}">${content}</svg>`;
}

function line(x1, y1, x2, y2, attributes = "") {
  return `<line x1="${n(x1, 1)}" y1="${n(y1, 1)}" x2="${n(x2, 1)}" y2="${n(y2, 1)}" ${attributes}/>`;
}

function minimumMarker(minimum, start, x, y, allowance) {
  const { time, speed } = minimum;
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
  return `<g class="stop-minimum" fill="${band.css}" stroke="${band.css}"><title>Minimum ${speedText(mph)} at ${n(time - start, 1)} s into the track</title>${marks}</g>`;
}

function timeChart(track) {
  const samples = track.samples.filter((row) => row.usable);
  if (!samples.length) return { html: "", x: null, timeAt: null };
  const { start, end, minimum, samplingAllowance } = track;
  const duration = Math.max(0.2, end - start);
  const upper = samples.reduce(
    (max, row) => Math.max(max, (row.speed + SPEED_ROUNDING) * MPS_TO_MPH),
    2,
  );
  const x = (time) => 37 + ((time - start) * 301) / duration;
  const y = (mph) => 95 - (mph * 74) / upper;
  const point = (row) =>
    `${n(x(row.time), 1)},${n(y(row.speed * MPS_TO_MPH), 1)}`;
  const traces = new Map();
  for (let i = 1; i < samples.length; i++) {
    const newer = samples[i];
    if (newer.gap) continue;
    // Match the trail's colour for the newer sample.
    const band = trackSpeedBand(newer.speed, MPS_TO_MPH);
    if (!traces.has(band)) traces.set(band, []);
    traces.get(band).push(`M${point(samples[i - 1])}L${point(newer)}`);
  }
  let marks = [0, upper / 2, upper]
    .map(
      (speed) =>
        line(37, y(speed), 338, y(speed), 'class="stop-grid"') +
        `<text x="32" y="${n(y(speed) + 3, 1)}" text-anchor="end">${n(speed, 1)}</text>`,
    )
    .join("");
  marks += '<text x="37" y="12">mph</text>';
  for (const time of [start, start + duration / 2, end])
    marks += `<text x="${n(x(time), 1)}" y="110" text-anchor="middle">${n(time - start, 1)} s</text>`;
  for (const [band, segments] of traces)
    marks += `<path class="stop-series" data-stop-speed-tier="${band.key}" stroke="${band.css}" d="${segments.join(" ")}"/>`;
  if (!traces.size)
    for (const row of samples) {
      const band = trackSpeedBand(row.speed, MPS_TO_MPH);
      marks += `<circle cx="${n(x(row.time), 1)}" cy="${n(y(row.speed * MPS_TO_MPH), 1)}" r="2" fill="${band.css}"/>`;
    }
  if (minimum) marks += minimumMarker(minimum, start, x, y, samplingAllowance);
  marks +=
    '<line class="stop-current" data-stop-playhead y1="20" y2="95" visibility="hidden"/>';
  return {
    html: chart(marks, "Selected track speed over time", 117),
    x: (time) => (time >= start && time <= end ? x(time) : null),
    timeAt: (pixel) =>
      pixel >= 37 && pixel <= 338
        ? start + ((pixel - 37) * duration) / 301
        : null,
  };
}

function trackType(classification) {
  if (classification === "car") return "car";
  return roadUserKind(classification) === "cycle" ? "bike" : "other";
}

function candidateRow(track, active) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "stop-review__row";
  button.dataset.stopCandidate = track.id;
  button.setAttribute("aria-pressed", String(track === active));

  const title = document.createElement("span");
  const kind = document.createElement("span");
  const minimum = document.createElement("span");
  title.textContent = `Track ${track.id}`;
  if (track.ids.length > 1) title.title = `Linked IDs: ${track.ids.join(", ")}`;
  kind.className = "stop-review__type";
  kind.textContent =
    trackType(track.classification) === "bike"
      ? "Cycle"
      : track.classification.charAt(0).toUpperCase() +
        track.classification.slice(1);
  minimum.className = "stop-review__minimum";
  const mph = track.minimum ? track.minimum.speed * MPS_TO_MPH : null;
  minimum.textContent = speedText(mph);
  const band = trackSpeedBand(track.minimum?.speed, MPS_TO_MPH);
  if (band) minimum.style.color = band.css;
  button.setAttribute(
    "aria-label",
    `${title.textContent}, ${kind.textContent}, minimum speed ${mph == null ? "unavailable" : minimum.textContent}`,
  );
  button.append(title, kind, minimum);
  item.append(button);
  return item;
}

export function mountStopReview(root, session) {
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
  const previous = find("previous");
  const next = find("next");
  const plot = find("chart");
  const plotTitle = find("chart-title");
  const plotSummary = find("chart-summary");
  const canvas = root.querySelector(
    "#scene-canvas, [data-survey-staged-id='scene-canvas']",
  );
  const part = session.parts[0];
  const cadence = captureCadence(part.header);
  let candidates = null;
  let unavailable = 0;
  let byId = new Map();
  let filtered = [];
  let ordered = [];
  let active;
  let pinned = false;
  let positionBin = null;
  let displayed = PAGE;
  let queue = [];
  let queueIndex = -1;
  let mode = "";
  let timeToX;
  let xToTime;
  let playhead;

  function redraw() {
    plotTitle.textContent = active ? `Track ${active.id} speed` : "Track speed";
    const result = active ? timeChart(active) : { html: "" };
    plot.innerHTML = result.html;
    timeToX = result.x;
    xToTime = result.timeAt;
    playhead = plot.querySelector("[data-stop-playhead]");
    plotSummary.textContent = active
      ? "Speed unavailable"
      : "No track selected.";
    plotSummary.hidden = Boolean(result.html);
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

  function tick({ seconds }) {
    if (
      candidates &&
      sort.value === "nearby" &&
      Math.floor(seconds / 5) !== positionBin
    )
      refreshAt(seconds);
    updatePlayhead(seconds);
  }

  function renderRows() {
    rows.replaceChildren(
      ...ordered
        .slice(0, displayed)
        .map((track) => candidateRow(track, active)),
    );
    more.hidden = displayed >= ordered.length;
  }

  function syncTrackFocus() {
    session.interaction.setReviewTracks(active?.ids ?? [], {
      focused: pinned || Boolean(mode),
    });
  }

  function select(track, seek) {
    active = track;
    syncTrackFocus();
    const old = rows.querySelector('[aria-pressed="true"]');
    old?.setAttribute("aria-pressed", "false");
    const button = [...rows.querySelectorAll("[data-stop-candidate]")].find(
      (entry) => entry.dataset.stopCandidate === track?.id,
    );
    button?.setAttribute("aria-pressed", "true");
    if (track && seek)
      session.playback.seek(track.minimum?.time ?? track.start, {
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
    const nextTrack =
      pinned || mode || (!nearby && ordered.includes(active))
        ? active
        : ordered[0];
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
    previous.disabled = next.disabled = true;
    syncTrackFocus();
  }

  function playTrack(track, from = 0) {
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
    const entry = from >= start && from < end ? from : start;
    if (session.playback.snapshot().seconds !== entry)
      session.playback.seek(entry);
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

  function playEntry(index, from) {
    queueIndex = index;
    const track = queue[index];
    playTrack(track, from);
    refreshAt(session.playback.snapshot().seconds);
    revealSelectedRow();
    previous.disabled = index === 0;
    next.disabled = index === queue.length - 1;
  }

  function playReview() {
    if (mode) return false;
    const { seconds } = session.playback.snapshot();
    if (pinned && active) {
      mode = "track";
      playTrack(active, seconds);
      return true;
    }
    const preview = previewPassages(filtered);
    if (!preview.length) return false;
    const nextPass = preview.findIndex((track) => seconds < track.end);
    mode = "preview";
    queue = preview;
    playEntry(Math.max(0, nextPass), nextPass < 0 ? 0 : seconds);
    return true;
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

  let down = null;
  canvas?.addEventListener(
    "pointerdown",
    (event) => {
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
    },
    { signal },
  );
  canvas?.addEventListener(
    "pointercancel",
    () => {
      down = null;
    },
    { signal },
  );
  canvas?.addEventListener(
    "pointerup",
    (event) => {
      const tap =
        down?.id === event.pointerId &&
        Math.hypot(event.clientX - down.x, event.clientY - down.y) <= 6;
      down = null;
      if (!tap) return;
      const id = session.interaction.trackAt(event.clientX, event.clientY, {
        includeTrails: true,
      });
      if (id != null) selectManually(byId.get(String(id)), false);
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
  sort.addEventListener("change", () => refreshTracks(), { signal });
  filter.addEventListener(
    "change",
    () => {
      if (mode) {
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
    pinned = true;
    syncTrackFocus();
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
  previous.addEventListener("click", () => playEntry(queueIndex - 1), {
    signal,
  });
  next.addEventListener("click", () => playEntry(queueIndex + 1), { signal });
  let scrubbed = false;
  session.playback.setReviewControls({
    play: playReview,
    seek(seconds, { keepTrack = false } = {}) {
      scrubbed = true;
      endMode();
      session.playback.setPlaying(false);
      if (!keepTrack) pinned = false;
      session.playback.seek(seconds, { fromTrackReview: true });
      if (candidates && sort.value === "nearby") refreshAt(seconds, true);
    },
  });
  const detach = session.playback.onChange(tick);

  void (async () => {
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
    candidates = analyseStopFrames(frames, cadence);
    byId = new Map(
      candidates.flatMap((track) => track.ids.map((id) => [id, track])),
    );
    refreshTracks();
    if (!scrubbed && session.playback.snapshot().playing) playReview();
  })().catch(() => {
    if (signal.aborted) return;
    status.hidden = false;
    status.textContent = plotSummary.textContent = "Track data unavailable.";
  });

  return () => {
    controller.abort();
    detach();
    session.playback.setReviewControls(null);
  };
}
