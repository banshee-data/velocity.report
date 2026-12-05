import {
  MARINA_MINIMUM_BOUNDARY_COLOUR,
  marinaLanes,
  marinaMinimumBoundary,
} from "./marina-stop-lanes.js";
import { formatSurveyTrackId, MPS_TO_MPH } from "./survey-model.js";
import { formatTrackSpeed } from "./survey-track-speed.js";
import { timeAtChartPointer, timeChart } from "./survey-stop-review.js";
import { analyseStopFrames, captureCadence } from "./survey-stop-metrics.js";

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

export function mountFeaturedTrack(
  find,
  session,
  granny,
  openingTrack,
  trackCards,
  signal,
) {
  const loopButton = find("loop");
  const playButton = find("play");
  const grannyButton = find("granny");
  const openingButton = find("opening");
  const risk = find("encounter");
  const riskValues = find("encounter-values");
  const title = find("track-title");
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
    const name = isGranny
      ? "Grandma"
      : `Track ${formatSurveyTrackId(track.id)}`;
    title.textContent = name;
    grannyButton.setAttribute("aria-pressed", String(isGranny));
    openingButton?.setAttribute(
      "aria-pressed",
      String(track.id === openingTrack?.id),
    );
    const encounter = track.encounter;
    risk.hidden = !encounter;
    if (encounter) {
      const { start, end } = encounter.approach;
      riskValues.textContent = `${formatTrackSpeed(start.speed * MPS_TO_MPH)} → ${formatTrackSpeed(end.speed * MPS_TO_MPH)} · ≈${encounter.closest.distance.toFixed(1)} m closest gap`;
    }
    loopButton.disabled = track.end <= track.start;
    map.innerHTML = laneMap(track);
    interaction.setReviewTracks([track.id], { focused: true });
    drawChart();
  }

  function rewind() {
    playback.seek(selected.start);
    syncPlayback();
  }

  function setLoopRange() {
    loopButton.setAttribute("aria-pressed", String(loop));
    playback.setReviewRange(
      loop ? { start: selected.start, end: selected.end, onEnd: rewind } : null,
    );
  }

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  async function select(id) {
    const revision = ++request;
    const featured =
      id === granny.id ? granny : openingTrack?.id === id ? openingTrack : null;
    if (featured) {
      showStatus("");
      playing = true;
      loop = true;
      showTrack(featured);
      setLoopRange();
      rewind();
      return;
    }
    const entry = trackCards.get(id);
    if (!entry) return;
    playing = false;
    syncPlayback();
    loop = false;
    setLoopRange();
    loopButton.disabled = true;
    const displayId = formatSurveyTrackId(id);
    showStatus(`Loading track ${displayId}…`);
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
      if (revision === request && !signal.aborted) {
        loopButton.disabled = selected.end <= selected.start;
        showStatus(`Track ${displayId} is unavailable.`);
      }
    }
  }

  function seekTrack(seconds) {
    playing = false;
    syncPlayback();
    playback.seek(Math.max(selected.start, Math.min(selected.end, seconds)));
  }

  plot.addEventListener(
    "click",
    (event) => {
      const time = timeAtChartPointer(plot, event, chart?.timeAt);
      if (time != null) seekTrack(time);
    },
    { signal },
  );
  plot.addEventListener(
    "keydown",
    (event) => {
      const step = event.shiftKey ? 5 : 1;
      const now = playback.snapshot().seconds;
      let time;
      switch (event.key) {
        case "ArrowLeft":
          time = now - step;
          break;
        case "ArrowRight":
          time = now + step;
          break;
        case "Home":
          time = selected.start;
          break;
        case "End":
          time = selected.end;
          break;
        default:
          return;
      }
      event.preventDefault();
      seekTrack(time);
    },
    { signal },
  );
  loopButton.addEventListener(
    "click",
    () => {
      loop = !loop;
      setLoopRange();
      const { seconds } = playback.snapshot();
      if (loop && (seconds < selected.start || seconds >= selected.end))
        rewind();
    },
    { signal },
  );
  grannyButton.addEventListener("click", () => void select(granny.id), {
    signal,
  });
  openingButton?.addEventListener("click", () => void select(openingTrack.id), {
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
  if (openingButton) openingButton.disabled = false;
  showTrack(openingTrack ?? granny);
  setLoopRange();
  const observer = new ResizeObserver(drawChart);
  observer.observe(plot);
  const removeListener = playback.onChange(update);
  return {
    select(id) {
      if (id !== selected?.id) return select(id);
    },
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
