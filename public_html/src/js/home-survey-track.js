import {
  MARINA_CAR_LENGTH_M,
  marinaJunction,
  marinaLanes,
} from "./marina-stop-lanes.js";
import { MPS_TO_MPH } from "./survey-model.js";
import { speedText, timeChart } from "./survey-stop-review.js";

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

export function mountFeaturedTrack(find, session, track, signal) {
  const loopButton = find("loop");
  const current = find("track-speed");
  const minimum = find("track-minimum");
  const plot = find("track-chart");
  const map = find("track-map");
  const { id, start, end, samples } = track;
  const { playback, interaction } = session;
  let loop = true;
  let chart;
  let playhead;
  let index = 0;
  let shownSample;

  map.innerHTML = laneMap(track.minimum);
  const mapSample = find("track-map-sample");
  minimum.textContent = track.minimum
    ? `Min ${speedText(track.minimum.speed * MPS_TO_MPH)} · ${track.minimum.lane}`
    : "Minimum unavailable in counted lanes";

  function update({ seconds }) {
    const inside = seconds >= start && seconds <= end;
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
    const sample = inside ? samples[index] : null;
    if (sample === shownSample) return;
    shownSample = sample;
    const usable = sample?.usable;
    const speed = usable
      ? `Speed ${speedText(sample.speed * MPS_TO_MPH)}`
      : "Speed unavailable";
    current.textContent = sample
      ? `${speed} · ${sample.lane ?? "Outside counted lanes"}`
      : "Pedestrian outside the current replay time";
    mapSample.setAttribute("visibility", sample ? "visible" : "hidden");
    if (sample) {
      mapSample.setAttribute("cx", sample.y);
      mapSample.setAttribute("cy", -sample.x);
      mapSample.setAttribute(
        "fill",
        usable && sample.lane ? "#63f0db" : "#c8d2d7",
      );
    }
  }

  const observer = new ResizeObserver(() => {
    chart = timeChart(track, Math.max(112, plot.clientWidth));
    plot.innerHTML = chart.html;
    playhead = plot.querySelector("[data-stop-playhead]");
    update(playback.snapshot());
  });
  observer.observe(plot);
  const removeListener = playback.onChange(update);

  function rewind() {
    playback.seek(start);
    playback.setPlaying(true);
  }

  const range = { start, end, onEnd: rewind };
  function setLoop() {
    loopButton.textContent = loop ? "Stop looping" : "Loop pedestrian again";
    loopButton.setAttribute("aria-pressed", String(loop));
    playback.setReviewRange(loop ? range : null);
    interaction.setReviewTracks([id], { focused: true });
  }
  loopButton.addEventListener(
    "click",
    () => {
      loop = !loop;
      setLoop();
      if (loop) rewind();
    },
    { signal },
  );
  loopButton.disabled = false;
  setLoop();
  return () => {
    observer.disconnect();
    removeListener();
  };
}
