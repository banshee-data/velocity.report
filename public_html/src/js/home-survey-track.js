import { HOME_CHART_START_TRIM_SECONDS } from "./home-survey-model.js";
import { formatSurveyTrackId } from "./survey-model.js";
import { timeAtChartPointer, timeChart } from "./survey-stop-review.js";
import { analyseStopFrames, captureCadence } from "./survey-stop-metrics.js";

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
  const playIcon = playButton.querySelector("[data-play-icon]");
  const pauseIcon = playButton.querySelector("[data-pause-icon]");
  const grannyButton = find("granny");
  const openingButton = find("opening");
  const title = find("track-title");
  const status = find("track-status");
  const plot = find("track-chart");
  const { playback, interaction } = session;
  const part = session.parts[0];
  const cadence = captureCadence(part.header);
  let selected;
  let chart;
  let playhead;
  let request = 0;
  let visible = false;
  let loop = true;
  let playing = true;

  function syncPlayback() {
    playback.setPlaying(visible && playing);
    playButton.setAttribute("aria-label", playing ? "Pause" : "Play");
    playIcon.toggleAttribute("hidden", playing);
    pauseIcon.toggleAttribute("hidden", !playing);
  }

  function update({ seconds }) {
    if (!selected) return;
    const x = chart?.x?.(seconds);
    if (playhead) {
      playhead.setAttribute("visibility", x == null ? "hidden" : "visible");
      if (x != null) {
        playhead.setAttribute("x1", x);
        playhead.setAttribute("x2", x);
      }
    }
  }

  function drawChart() {
    if (!selected) return;
    chart = timeChart(selected, Math.max(112, plot.clientWidth), {
      markBox: true,
      startTrimSeconds: HOME_CHART_START_TRIM_SECONDS,
    });
    plot.innerHTML = chart.html;
    playhead = plot.querySelector("[data-stop-playhead]");
    update(playback.snapshot());
  }

  function showTrack(track) {
    selected = track;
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
    loopButton.disabled = track.end <= track.start;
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
    if (!chart?.timeAt) return;
    playing = false;
    syncPlayback();
    playback.seek(Math.max(chart.start, Math.min(selected.end, seconds)));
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
          time = chart?.start;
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
