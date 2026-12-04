import {
  MARINA_MINIMUM_BOUNDARY_COLOUR,
  marinaLanes,
  marinaMinimumBoundary,
} from "./marina-stop-lanes.js";
import { MPS_TO_MPH } from "./survey-model.js";
import { timeChart } from "./survey-stop-review.js";
import { analyseStopFrames, captureCadence } from "./survey-stop-metrics.js";
import { formatTrackSpeed } from "./survey-track-speed.js";

const mapCorners = marinaMinimumBoundary.map(([x, y]) => [y, -x]);
const mapBox = mapCorners.join(" ");
const [[mapLeft, mapRight], [mapTop, mapBottom]] = [0, 1].map((axis) => {
  const positions = mapCorners.map((point) => point[axis]);
  return [
    Math.floor(Math.min(...positions)) - 1,
    Math.ceil(Math.max(...positions)) + 1,
  ];
});
const mapViewBox = [
  mapLeft,
  mapTop,
  mapRight - mapLeft,
  mapBottom - mapTop,
].join(" ");

function laneMap(track) {
  const lanes = marinaLanes
    .map(
      ([, width, points]) =>
        `<polyline points="${points.map(([x, y]) => `${y},${-x}`).join(" ")}" stroke-width="${width}" />`,
    )
    .join("");
  const marker = (sample, fill, label) =>
    sample
      ? `<circle cx="${sample.y}" cy="${-sample.x}" r="0.85" fill="${fill}" stroke="#152026" stroke-width="0.25"><title>${label}</title></circle>`
      : "";
  return `<svg viewBox="${mapViewBox}" role="img" aria-label="Plan of the scoring box, counted lanes and minimum-speed samples">
    <polygon points="${mapBox}" fill="#24363d"/>
    <g fill="none" stroke="#387579" stroke-opacity="0.32" stroke-linejoin="round" stroke-linecap="round">${lanes}</g>
    <clipPath id="home-counted-area"><polygon points="${mapBox}"/></clipPath>
    <g fill="none" stroke="#66d9d0" stroke-opacity="0.72" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#home-counted-area)">${lanes}</g>
    <polygon points="${mapBox}" fill="none" stroke="${MARINA_MINIMUM_BOUNDARY_COLOUR}" stroke-width="0.32"/>
    ${marker(track.minimum, "#63f0db", "Lane minimum")}${marker(track.trackMinimum, "#fff", "Track minimum inside the scoring box")}
    <circle data-home-track-map-sample r="0.65" stroke="#111b20" stroke-width="0.3" visibility="hidden"/>
    </svg>`;
}

export function mountFeaturedTrack(find, session, granny, trackCards, signal) {
  const loopButton = find("loop");
  const playButton = find("play");
  const grannyButton = find("granny");
  const title = find("track-title");
  const current = find("track-speed");
  const minimum = find("track-minimum");
  const laneSpeed = find("lane-speed");
  const laneName = find("lane-name");
  const status = find("track-status");
  const plot = find("track-chart");
  const map = find("track-map");
  const { playback, interaction } = session;
  const part = session.parts[0];
  const cadence = captureCadence(part.header);
  let selected;
  let chart;
  let playhead;
  let index;
  let shownSample;
  let request = 0;
  let visible = false;
  let loop = true;
  let playing = true;

  const speed = (sample) => formatTrackSpeed(sample?.speed * MPS_TO_MPH);

  function syncPlayback() {
    playback.setPlaying(visible && playing);
    playButton.textContent = playing ? "Pause" : "Play";
  }

  function update({ seconds }) {
    if (!selected) return;
    const { start, end, samples } = selected;
    const x = chart?.x?.(seconds);
    if (playhead) {
      playhead.setAttribute("visibility", x == null ? "hidden" : "visible");
      if (x != null) {
        playhead.setAttribute("x1", x);
        playhead.setAttribute("x2", x);
      }
    }
    while (index > 0 && seconds < samples[index].time) index--;
    while (index + 1 < samples.length && seconds >= samples[index + 1].time)
      index++;
    const sample = seconds >= start && seconds <= end ? samples[index] : null;
    if (sample === shownSample) return;
    shownSample = sample;
    current.textContent = sample
      ? `${sample.usable ? `Speed ${speed(sample)}` : "Speed unavailable"} · ${sample.lane ?? (sample.inMinimumBox ? "In scoring box" : "Outside scoring box")}`
      : "Track outside the current replay time";
    const marker = find("track-map-sample");
    marker.setAttribute("visibility", sample ? "visible" : "hidden");
    if (sample) {
      marker.setAttribute("cx", sample.y);
      marker.setAttribute("cy", -sample.x);
      marker.setAttribute(
        "fill",
        sample.usable && sample.inMinimumBox ? "#63f0db" : "#c8d2d7",
      );
    }
  }

  function drawChart() {
    if (!selected) return;
    chart = timeChart(selected, Math.max(112, plot.clientWidth), {
      markBox: true,
    });
    plot.innerHTML = chart.html;
    playhead = plot.querySelector("[data-stop-playhead]");
    update(playback.snapshot());
  }

  function showTrack(track) {
    selected = track;
    index = 0;
    shownSample = undefined;
    const isGranny = track.id === granny.id;
    const name = isGranny ? "Granny" : `Track ${track.id}`;
    title.textContent = name;
    grannyButton.setAttribute("aria-pressed", String(isGranny));
    loopButton.disabled = !isGranny;
    minimum.textContent = track.trackMinimum
      ? `Track min ${speed(track.trackMinimum)}`
      : "Track min —";
    laneSpeed.textContent = track.minimum
      ? `Lane min ${speed(track.minimum)}`
      : "Lane min —";
    laneName.textContent = track.minimum ? ` · ${track.minimum.lane}` : "";
    map.innerHTML = laneMap(track);
    interaction.setReviewTracks([track.id], { focused: true });
    drawChart();
  }

  function rewind() {
    playback.seek(granny.start);
    syncPlayback();
  }

  function setLoopRange() {
    loopButton.setAttribute("aria-pressed", String(loop));
    playback.setReviewRange(
      loop ? { start: granny.start, end: granny.end, onEnd: rewind } : null,
    );
  }

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  async function select(id) {
    const revision = ++request;
    if (id === granny.id) {
      showStatus("");
      playing = true;
      loop = true;
      setLoopRange();
      showTrack(granny);
      rewind();
      return;
    }
    const entry = trackCards.get(id);
    if (!entry) return;
    playing = false;
    syncPlayback();
    playback.setReviewRange(null);
    loopButton.disabled = true;
    loopButton.setAttribute("aria-pressed", "false");
    grannyButton.setAttribute("aria-pressed", "false");
    showStatus(`Loading track ${id}…`);
    const [start, end] = entry;
    try {
      const frames = await part.framesInRange(
        Math.round(start * 1e6),
        Math.round(end * 1e6),
      );
      if (revision !== request || signal.aborted) return;
      const [track] = analyseStopFrames(
        frames.map(({ t, tr }) => ({
          t,
          tr: tr?.filter((row) => String(row.id) === id),
        })),
        cadence,
        { joinFragments: false },
      );
      if (!track) throw new Error("Track samples unavailable");
      const seconds = playback.snapshot().seconds;
      showStatus("");
      showTrack(track);
      if (seconds < start || seconds > end)
        playback.seek(track.trackMinimum?.time ?? start);
    } catch {
      if (revision === request && !signal.aborted)
        showStatus(`Track ${id} is unavailable.`);
    }
  }

  loopButton.addEventListener(
    "click",
    () => {
      loop = !loop;
      setLoopRange();
      const { seconds } = playback.snapshot();
      if (loop && (seconds < granny.start || seconds >= granny.end)) rewind();
    },
    { signal },
  );
  grannyButton.addEventListener("click", () => void select(granny.id), {
    signal,
  });
  playButton.addEventListener(
    "click",
    () => {
      playing = !playing;
      syncPlayback();
    },
    { signal },
  );
  playButton.disabled = grannyButton.disabled = false;
  setLoopRange();
  showTrack(granny);
  const observer = new ResizeObserver(drawChart);
  observer.observe(plot);
  const removeListener = playback.onChange(update);
  return {
    select,
    setVisible(isVisible) {
      visible = isVisible;
      syncPlayback();
    },
    dispose() {
      observer.disconnect();
      removeListener();
    },
  };
}
