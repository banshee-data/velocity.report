import {
  MARINA_CAR_LENGTH_M,
  marinaJunction,
  marinaLanes,
} from "./marina-stop-lanes.js";
import { MPS_TO_MPH } from "./survey-model.js";
import { timeChart } from "./survey-stop-review.js";
import { analyseStopFrames, captureCadence } from "./survey-stop-metrics.js";
import { formatTrackSpeed } from "./survey-track-speed.js";

const mapPoint = ([x, y]) => `${y},${-x}`;

function laneMap(minimum) {
  const junction = marinaJunction.map(mapPoint).join(" ");
  const lanes = marinaLanes
    .map(
      ([, width, points]) =>
        `<polyline points="${points.map(mapPoint).join(" ")}" stroke-width="${width}" />`,
    )
    .join("");
  const marker = minimum
    ? `<circle cx="${minimum.y}" cy="${-minimum.x}" r="0.85" fill="#fff" stroke="#152026" stroke-width="0.25"><title>Minimum recorded in ${minimum.lane}</title></circle>`
    : "";
  return `<svg viewBox="0 -19 27 33" role="img" aria-label="Plan of counted lanes and minimum-speed sample">
    <polygon points="${junction}" fill="#24363d" stroke="#24363d" stroke-linejoin="round" stroke-width="${MARINA_CAR_LENGTH_M * 2}"/>
    <g fill="none" stroke="#387579" stroke-opacity="0.32" stroke-linejoin="round" stroke-linecap="round">${lanes}</g>
    <mask id="home-counted-area"><polygon points="${junction}" fill="white" stroke="white" stroke-linejoin="round" stroke-width="${MARINA_CAR_LENGTH_M * 2}"/></mask>
    <g fill="none" stroke="#66d9d0" stroke-opacity="0.72" stroke-linejoin="round" stroke-linecap="round" mask="url(#home-counted-area)">${lanes}</g>
    <polygon points="${junction}" fill="none" stroke="#17262d" stroke-width="0.22" stroke-dasharray="0.45 0.4"/>
    ${marker}<circle data-home-track-map-sample r="0.65" stroke="#111b20" stroke-width="0.3" visibility="hidden"/>
    </svg>`;
}

export function mountFeaturedTrack(find, session, granny, trackCards, signal) {
  const loopButton = find("loop");
  const grannyButton = find("granny");
  const title = find("track-title");
  const current = find("track-speed");
  const minimum = find("track-minimum");
  const laneMinimum = find("lane-minimum");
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
      ? `${sample.usable ? `Speed ${speed(sample)}` : "Speed unavailable"} · ${sample.lane ?? "Outside counted lanes"}`
      : "Track outside the current replay time";
    const marker = find("track-map-sample");
    marker.setAttribute("visibility", sample ? "visible" : "hidden");
    if (sample) {
      marker.setAttribute("cx", sample.y);
      marker.setAttribute("cy", -sample.x);
      marker.setAttribute(
        "fill",
        sample.usable && sample.lane ? "#63f0db" : "#c8d2d7",
      );
    }
  }

  function drawChart() {
    if (!selected) return;
    chart = timeChart(selected, Math.max(112, plot.clientWidth));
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
    title.textContent = `${name} · ${Number((track.end - track.start).toFixed(1))} seconds`;
    grannyButton.setAttribute("aria-pressed", String(isGranny));
    loopButton.hidden = !isGranny;
    minimum.textContent = track.trackMinimum
      ? `Track min ${speed(track.trackMinimum)}`
      : "Track minimum unavailable";
    laneMinimum.textContent = track.minimum
      ? `Lane min ${speed(track.minimum)} · ${track.minimum.lane}`
      : "No usable speed in counted lanes";
    map.innerHTML = laneMap(track.minimum);
    interaction.setReviewTracks([track.id], { focused: true });
    drawChart();
  }

  function rewind() {
    playback.seek(granny.start);
    syncPlayback();
  }

  function setLoopRange() {
    loopButton.textContent = loop ? "Stop looping" : "Loop Granny again";
    loopButton.setAttribute("aria-pressed", String(loop));
    playback.setReviewRange(
      loop ? { start: granny.start, end: granny.end, onEnd: rewind } : null,
    );
  }

  async function select(id) {
    const revision = ++request;
    if (id === granny.id) {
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
    loopButton.hidden = true;
    grannyButton.setAttribute("aria-pressed", "false");
    current.textContent = `Loading track ${id}…`;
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
      showTrack(track);
      if (seconds < start || seconds > end)
        playback.seek(track.trackMinimum?.time ?? start);
    } catch {
      if (revision === request && !signal.aborted)
        current.textContent = `Track ${id} is unavailable. Select Granny to resume the replay.`;
    }
  }

  loopButton.addEventListener(
    "click",
    () => {
      loop = !loop;
      playing = true;
      setLoopRange();
      if (loop) rewind();
      else syncPlayback();
    },
    { signal },
  );
  grannyButton.addEventListener("click", () => void select(granny.id), {
    signal,
  });
  loopButton.disabled = grannyButton.disabled = false;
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
