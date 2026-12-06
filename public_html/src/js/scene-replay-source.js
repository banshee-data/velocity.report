const pairedSources = new Map([
  ["stride-2", "stride-2"],
  ["stride-1", "stride-1"],
  ["interpolated", "stride-1"],
]);

export function surveyReplaySource(params, hasPair) {
  const mode = hasPair ? params.get("replay-source") : null;
  return pairedSources.has(mode)
    ? { mode, path: `replay-source/${pairedSources.get(mode)}` }
    : { mode: "published", path: null };
}

export function replaySourceURL(href, mode, playback) {
  const url = new URL(href);
  if (mode === "published") url.searchParams.delete("replay-source");
  else url.searchParams.set("replay-source", mode);
  url.searchParams.set("debug", "true");
  if (playback) {
    const { seconds, playing, rate } = playback;
    url.searchParams.set("replay-time", seconds.toFixed(6));
    url.searchParams.set("replay-paused", playing ? "0" : "1");
    if (rate) url.searchParams.set("replay-rate", String(rate));
  }
  url.hash ||= "evidence";
  return url;
}

export function mountReplaySource(
  panel,
  { mode, hasPair, playback, loadError },
) {
  const controller = new AbortController();
  const { signal } = controller;
  const select = panel.querySelector("select");
  const stride = panel.querySelector("[data-source-stride]");
  const interpolated = panel.querySelector("[data-source-interpolated]");
  const dropped = panel.querySelector("[data-source-dropped]");
  const errors = panel.querySelector("[data-source-errors]");
  const error = panel.querySelector("[data-source-error]");
  panel.hidden = false;
  panel.open = mode !== "published";
  for (const option of select.options)
    option.disabled = option.hidden = option.value !== "published" && !hasPair;
  select.value = mode;
  select.addEventListener(
    "change",
    () => {
      location.assign(
        replaySourceURL(location.href, select.value, playback?.snapshot()),
      );
    },
    { signal },
  );

  function update() {
    if (!panel.open) return;
    const metrics = playback?.sourceDiagnostics() ?? {
      interpolated: 0,
      dropped: 0,
      errors: 0,
      lastError: loadError,
    };
    stride.textContent = metrics.stride ?? "—";
    interpolated.textContent = metrics.interpolated;
    dropped.textContent = metrics.dropped;
    errors.textContent = metrics.errors;
    error.hidden = !metrics.lastError;
    error.textContent = metrics.lastError ?? "";
  }
  panel.addEventListener("toggle", update, { signal });
  update();
  const interval = playback ? setInterval(update, 500) : null;
  return () => {
    panel.hidden = true;
    controller.abort();
    if (interval !== null) clearInterval(interval);
  };
}
