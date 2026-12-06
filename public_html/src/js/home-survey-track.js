import {
  HOME_CHART_START_TRIM_SECONDS,
  openingCarTiming,
} from "./home-survey-model.js";
import { formatSurveyTrackId } from "./survey-model.js";
import { timeAtChartPointer, timeChart } from "./survey-stop-review.js";
import { analyseStopFrames, captureCadence } from "./survey-stop-metrics.js";

export function mountFeaturedTrack(
  find,
  session,
  granny,
  openingTracks,
  trackCards,
  signal,
) {
  const loopButton = find("loop");
  const playButton = find("play");
  const playIcon = playButton.querySelector("[data-play-icon]");
  const pauseIcon = playButton.querySelector("[data-pause-icon]");
  const grannyButton = find("granny");
  const openingButton = openingTracks.length ? find("opening") : null;
  const title = find("track-title");
  const status = find("track-status");
  const plot = find("track-chart");
  const { playback, interaction } = session;
  const part = session.parts[0];
  const cadence = captureCadence(part.header);
  const opening = openingCarTiming(openingTracks, cadence.retainedHz);
  let selected;
  let chart;
  let playhead;
  let request = 0;
  let visible = false;
  let loop = true;
  let playing = true;
  let openingIndex = openingTracks.length ? 0 : -1;

  function syncPlayback() {
    playback.setPlaying(visible && playing);
    playButton.setAttribute("aria-label", playing ? "Pause" : "Play");
    playIcon.toggleAttribute("hidden", playing);
    pauseIcon.toggleAttribute("hidden", !playing);
  }

  function updatePlayhead({ seconds }) {
    if (!selected) return;
    const displayedTime =
      openingIndex >= 0 && chart?.end != null
        ? Math.min(seconds, chart.end)
        : seconds;
    const x = chart?.x?.(displayedTime);
    if (playhead) {
      playhead.setAttribute("visibility", x == null ? "hidden" : "visible");
      if (x != null) {
        playhead.setAttribute("x1", x);
        playhead.setAttribute("x2", x);
      }
    }
  }

  function update(snapshot) {
    if (openingIndex >= 0 && playing && visible) {
      const index = opening.handoffs.findLastIndex(
        (handoff) => snapshot.seconds >= handoff,
      );
      if (index > openingIndex) {
        openingIndex = index;
        showTrack(openingTracks[index]);
      }
    }
    updatePlayhead(snapshot);
  }

  function drawChart() {
    if (!selected) return;
    chart = timeChart(selected, Math.max(112, plot.clientWidth), {
      markBox: true,
      fullWidth: true,
      height: plot.clientHeight || undefined,
      startTrimSeconds: HOME_CHART_START_TRIM_SECONDS,
    });
    plot.innerHTML = chart.html;
    playhead = plot.querySelector("[data-stop-playhead]");
    updatePlayhead(playback.snapshot());
  }

  function showTrack(track) {
    selected = track;
    const isGranny = track.id === granny.id;
    const name = isGranny
      ? "Grandma"
      : `Track ${formatSurveyTrackId(track.id)}`;
    title.textContent = name;
    grannyButton.setAttribute("aria-pressed", String(isGranny));
    loopButton.disabled = track.end <= track.start;
    interaction.setReviewTracks([track.id], { focused: true });
    drawChart();
  }

  function rewind() {
    playback.seek(selected.start);
    syncPlayback();
  }

  function reviewBounds() {
    return openingIndex >= 0
      ? { start: opening.handoffs[0], end: opening.end }
      : { start: selected.start, end: selected.end };
  }

  function restartOpening() {
    openingIndex = 0;
    showTrack(openingTracks[0]);
    setLoopRange();
    rewind();
  }

  function finishClip() {
    if (openingIndex < 0) {
      rewind();
      return;
    }
    if (loop) {
      restartOpening();
      return;
    }
    // With Loop off, the scene clock continues past the group.
    openingIndex = -1;
    setLoopRange();
    syncPlayback();
  }

  function setLoopRange() {
    loopButton.setAttribute("aria-pressed", String(loop));
    openingButton?.setAttribute("aria-pressed", String(openingIndex >= 0));
    playback.setReviewRange(
      openingIndex >= 0 || loop
        ? { ...reviewBounds(), onEnd: finishClip }
        : null,
    );
  }

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  async function select(id) {
    const entry = trackCards.get(id);
    if (!entry && id !== granny.id) return;
    const revision = ++request;
    openingIndex = -1;
    if (id === granny.id) {
      showStatus("");
      playing = true;
      loop = true;
      showTrack(granny);
      setLoopRange();
      rewind();
      return;
    }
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
    playback.seek(Math.max(chart.start, Math.min(chart.end, seconds)));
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
          time = chart?.end;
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
      const { start, end } = reviewBounds();
      if (loop && (seconds < start || seconds >= end)) {
        if (openingIndex >= 0) restartOpening();
        else rewind();
      }
    },
    { signal },
  );
  grannyButton.addEventListener("click", () => void select(granny.id), {
    signal,
  });
  openingButton?.addEventListener(
    "click",
    () => {
      request++;
      showStatus("");
      playing = true;
      loop = true;
      restartOpening();
    },
    { signal },
  );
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
  showTrack(openingTracks[0] ?? granny);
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
