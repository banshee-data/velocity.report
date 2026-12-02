import { roadUserKind } from "./scene-colours.js";
import {
  analyseStopFrames,
  captureCadence,
  minimumSpeedBand,
  sortStopCandidates,
  SPEED_ROUNDING,
} from "./survey-stop-metrics.js";

const PAGE = 60;
const n = (value, digits = 2) => value.toFixed(digits);

function speedText(speed) {
  if (speed == null) return "—";
  return `${speed === 0 ? "0" : n(speed)} m/s`;
}

function chart(content, label, height) {
  return `<svg class="stop-review__chart" viewBox="0 0 352 ${height}" role="img" aria-label="${label}">${content}</svg>`;
}

function line(x1, y1, x2, y2, attributes = "") {
  return `<line x1="${n(x1, 1)}" y1="${n(y1, 1)}" x2="${n(x2, 1)}" y2="${n(y2, 1)}" ${attributes}/>`;
}

function minimumMarker(minimum, start, x, y, allowance) {
  const { time, speed } = minimum;
  const band = minimumSpeedBand(speed);
  const low = Math.max(0, speed - SPEED_ROUNDING);
  const high = speed + SPEED_ROUNDING;
  const mx = x(time);
  const bottom = y(low);
  const top = y(high);
  let marks =
    line(mx, bottom, mx, top) +
    line(mx - 4, bottom, mx + 4, bottom) +
    line(mx - 4, top, mx + 4, top) +
    `<circle cx="${n(mx, 1)}" cy="${n(y(speed), 1)}" r="3"/>`;
  if (allowance != null)
    marks += line(
      mx,
      bottom,
      mx,
      y(Math.max(0, low - allowance)),
      'stroke-dasharray="2 2"',
    );
  return `<g class="stop-minimum" data-stop-speed-band="${band}"><title>Minimum ${speedText(speed)} at ${n(time - start, 1)} s into the track</title>${marks}</g>`;
}

function timeChart(track) {
  const samples = track.samples.filter((row) => row.usable);
  if (!samples.length) return { html: "", x: null, timeAt: null };
  const { start, end, minimum, samplingAllowance } = track;
  const duration = end - start;
  const upper = samples.reduce(
    (max, row) => Math.max(max, row.speed + SPEED_ROUNDING),
    1,
  );
  const x = (time) => 37 + ((time - start) * 301) / duration;
  const y = (speed) => 95 - (speed * 74) / upper;
  const trace = samples
    .map(
      (row, i) =>
        `${i === 0 || row.gap ? "M" : "L"}${n(x(row.time), 1)},${n(y(row.speed), 1)}`,
    )
    .join(" ");
  let marks = [0, upper / 2, upper]
    .map(
      (speed) =>
        line(37, y(speed), 338, y(speed), 'class="stop-grid"') +
        `<text x="32" y="${n(y(speed) + 3, 1)}" text-anchor="end">${n(speed, 1)}</text>`,
    )
    .join("");
  marks += '<text x="37" y="12">m/s</text>';
  for (const time of [start, start + duration / 2, end])
    marks += `<text x="${n(x(time), 1)}" y="110" text-anchor="middle">${n(time - start, 1)} s</text>`;
  marks += `<path class="stop-series" d="${trace}"/>`;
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

function histogram(track) {
  const samples = track.samples.filter((row) => row.usable);
  if (!samples.length) return "";
  const maximum = samples.reduce((max, row) => Math.max(max, row.speed), 0);
  const binSize = Math.max(0.5, Math.ceil((maximum / 16) * 2) / 2);
  const bins = Array(Math.floor(maximum / binSize) + 1).fill(0);
  for (const row of samples) bins[Math.floor(row.speed / binSize)]++;
  const max = Math.max(...bins);
  const x = (speed) => 40 + (speed / (binSize * bins.length)) * 299;
  const bars = bins
    .map((count, i) => {
      const h = (count / max) * 35;
      return `<rect class="stop-bin" x="${n(x(i * binSize), 1)}" y="${n(48 - h, 1)}" width="${n(299 / bins.length - 2, 1)}" height="${n(h, 1)}"><title>${n(i * binSize, 1)}–${n((i + 1) * binSize, 1)} m/s, ${count} samples</title></rect>`;
    })
    .join("");
  let marks =
    line(40, 48, 340, 48, 'class="stop-grid"') +
    '<text x="35" y="16" text-anchor="end">count</text>' +
    '<text x="40" y="63">0</text>' +
    `<text x="343" y="63" text-anchor="end">${n(bins.length * binSize, 1)} m/s</text>` +
    bars;
  if (track.minimum) {
    const { speed } = track.minimum;
    const band = minimumSpeedBand(speed);
    marks += `<g class="stop-minimum" data-stop-speed-band="${band}"><title>Minimum ${speedText(speed)}</title>${line(x(speed), 9, x(speed), 48, 'stroke-dasharray="2 2"')}</g>`;
  }
  return chart(marks, "Selected track speed histogram", 68);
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
    roadUserKind(track.classification) === "cycle"
      ? "Cycle"
      : track.classification.charAt(0).toUpperCase() +
        track.classification.slice(1);
  minimum.className = "stop-review__minimum";
  const speed = track.minimum?.speed;
  minimum.textContent = speedText(speed);
  const band = minimumSpeedBand(speed);
  if (band) minimum.dataset.stopSpeedBand = band;
  button.setAttribute(
    "aria-label",
    `${title.textContent}, ${kind.textContent}, minimum speed ${speed == null ? "unavailable" : minimum.textContent}`,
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
  const more = find("more");
  const loop = find("loop");
  const play = find("play");
  const previous = find("previous");
  const next = find("next");
  const plot = find("chart");
  const plotTitle = find("chart-title");
  const plotSummary = find("chart-summary");
  const hist = find("histogram");
  const histTitle = find("hist-title");
  const histChart = find("hist-chart");
  const histSummary = find("hist-summary");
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
    plotTitle.textContent = `Track ${active.id} speed`;
    const result = timeChart(active);
    plot.innerHTML = result.html;
    timeToX = result.x;
    xToTime = result.timeAt;
    playhead = plot.querySelector("[data-stop-playhead]");
    plotSummary.textContent = "Speed unavailable";
    plotSummary.hidden = Boolean(result.html);
    if (!hist.hidden) {
      histTitle.textContent = `Track ${active.id} speed distribution`;
      histChart.innerHTML = histogram(active);
      histSummary.hidden = Boolean(histChart.firstElementChild);
    }
    tick(session.playback.snapshot());
  }

  function tick({ seconds }) {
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
    status.hidden = unavailable === 0 && ordered.length > 0;
    if (!ordered.length) {
      status.textContent = plotSummary.textContent = "No tracks available.";
      return;
    }
    if (unavailable) status.textContent = "Some track data is unavailable.";
    const initial =
      ordered
        .slice(0, PAGE)
        .find(
          (track) =>
            track.classification === "car" && track.samplingAllowance != null,
        ) ?? ordered[0];
    select(initial, false);
    renderRows();
    for (const button of [loop, play]) button.disabled = false;
  })().catch(() => {
    if (signal.aborted) return;
    status.hidden = false;
    status.textContent = plotSummary.textContent = "Track data unavailable.";
  });

  return () => {
    controller.abort();
    detach();
  };
}
