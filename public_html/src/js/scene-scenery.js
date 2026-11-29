export const GOOGLE_ACK_KEY = "velocity.scene.google-3d-tiles.acknowledgment";
export const GOOGLE_ACK_VERSION = "1";

function storedAcknowledgment() {
  try {
    return window.localStorage.getItem(GOOGLE_ACK_KEY) === GOOGLE_ACK_VERSION;
  } catch {
    return false;
  }
}

function writeAcknowledgment(remember) {
  try {
    if (remember)
      window.localStorage.setItem(GOOGLE_ACK_KEY, GOOGLE_ACK_VERSION);
    else window.localStorage.removeItem(GOOGLE_ACK_KEY);
  } catch {
    // Acknowledgment remains available for this page with storage blocked.
  }
}

export function mountSceneScenery({
  panel,
  toggle,
  creditBar,
  scene,
  renderer,
  geography,
  onChange,
  signal,
}) {
  const revoke = panel.querySelector("[data-scenery-revoke]");
  const status = panel.querySelector("[data-scenery-status]");
  const registration = panel.querySelector("[data-scenery-registration]");
  const stats = panel.querySelector("[data-scenery-stats]");
  const dialog = panel.querySelector("dialog");
  const remember = dialog.querySelector("input");
  const allow = dialog.querySelector("[data-scenery-allow]");
  const credits = creditBar.querySelector("[data-scenery-credits]");
  const { key } = panel.dataset;
  let acknowledged = storedAcknowledgment();
  let request = 0;
  let layer = null;
  let createOutline = null;
  let firstTileMs;
  let enabledAt;
  let lastStatsAt = -Infinity;

  toggle.disabled = !key || !geography;
  toggle.checked = false;
  revoke.disabled = !acknowledged;
  status.textContent = !key
    ? "Google 3D imagery has no browser key configured."
    : !geography
      ? "This recording has no checked geographic placement."
      : "Google 3D imagery is off.";
  if (geography) {
    const { sensor, cityOrigin, epoch, record, sceneToCity } = geography;
    const matrix = Array.from({ length: 4 }, (_, row) =>
      [0, 1, 2, 3]
        .map((col) => sceneToCity.elements[col * 4 + row].toFixed(6))
        .join(" "),
    );
    registration.textContent = [
      `Sensor estimate (WGS84)  ${sensor.latDeg.toFixed(6)}°, ${sensor.lonDeg.toFixed(6)}°, ${sensor.ellipsoidalM.toFixed(1)} m ellipsoidal`,
      `City ENU origin  ${cityOrigin.lat_deg}°, ${cityOrigin.lon_deg}° NAD83(2011), 0 m NAVD88`,
      `Vertical approximation  NAVD88 zero at ${geography.navd88ZeroEllipsoidalM} m ellipsoidal at city origin`,
      `Sensor up in site frame  ${geography.sensorLocalUpM.toFixed(2)} m relative to NAVD88 zero`,
      `Datum transform epoch  ${epoch.toFixed(3)}`,
      `Placement  ${record.registration_state}, ${record.pose_source}, ${record.record_id}`,
      `Local fit σ  horizontal ${record.sigma_horizontal_m ?? "unknown"} m, heading ${record.sigma_heading_deg ?? "unknown"}°`,
      "Absolute horizontal, vertical and heading uncertainty  unknown",
      `Independent controls  ${geography.controlPoints.length}`,
      ...geography.controlPoints.map(({ id, source }) => `  ${id} · ${source}`),
      "Renderer scene → Gerardus city ENU (row-major, metres)",
      ...matrix,
    ].join("\n");
  }

  const on = (target, event, handler) =>
    target.addEventListener(event, handler, { signal });
  function stop(message = "Google 3D imagery is off.") {
    request++;
    layer?.dispose();
    layer = null;
    createOutline = null;
    toggle.checked = false;
    creditBar.hidden = true;
    credits.textContent = "";
    stats.textContent = "";
    if (!toggle.disabled) status.textContent = message;
    onChange();
  }

  async function start() {
    if (toggle.disabled || !acknowledged || signal.aborted) return;
    const current = ++request;
    toggle.checked = true;
    status.textContent = "Starting Google 3D imagery…";
    enabledAt = performance.now();
    firstTileMs = undefined;
    lastStatsAt = -Infinity;
    try {
      const { createSceneryLayer, createTrackOutline } =
        await import("../scenery/google-tiles.js");
      if (current !== request || signal.aborted) return;
      layer = createSceneryLayer({
        key,
        scene,
        renderer,
        ecefToScene: geography.ecefToScene,
        onFatal: (message) => {
          if (current === request) stop(message);
        },
      });
      createOutline = createTrackOutline;
      onChange();
    } catch {
      if (current === request)
        stop("The Google 3D renderer could not start on this browser.");
    }
  }

  on(toggle, "change", () => {
    if (!toggle.checked) stop();
    else if (acknowledged) void start();
    else {
      toggle.checked = false;
      remember.checked = false;
      dialog.showModal();
    }
  });
  on(allow, "click", () => {
    acknowledged = true;
    if (remember.checked) writeAcknowledgment(true);
    revoke.disabled = false;
    dialog.close();
    void start();
  });
  on(dialog, "close", () => toggle.focus());
  on(revoke, "click", () => {
    acknowledged = false;
    writeAcknowledgment(false);
    revoke.disabled = true;
    stop("Google 3D imagery acknowledgment removed.");
    if (!toggle.disabled) toggle.focus();
  });
  on(window, "storage", (event) => {
    if (
      (event.key === null || event.key === GOOGLE_ACK_KEY) &&
      !storedAcknowledgment()
    ) {
      acknowledged = false;
      revoke.disabled = true;
      stop();
    }
  });
  on(window, "pagehide", () => stop());
  signal.addEventListener("abort", () => stop(), { once: true });

  return {
    get active() {
      return layer !== null;
    },
    update(camera) {
      if (!layer) return null;
      layer.update(camera);
      const d = layer.diagnostics;
      creditBar.hidden = d.visible === 0;
      if (credits.textContent !== d.credits) credits.textContent = d.credits;
      const now = performance.now();
      if (d.visible && firstTileMs === undefined) firstTileMs = now - enabledAt;
      const message = d.tileFailure
        ? "Some Google 3D tiles could not be loaded."
        : d.visible
          ? "Google 3D imagery is visible."
          : "Loading Google 3D imagery…";
      if (status.textContent !== message) status.textContent = message;
      const outline = d.visible ? createOutline : null;
      if (now - lastStatsAt < 250) return outline;
      lastStatsAt = now;
      const { render, memory } = renderer.info;
      stats.textContent = [
        `Session ${d.sessionActive ? "active" : "starting"} · ${d.requests} requests`,
        `Tiles ${d.visible} visible · ${d.queued} loading · ${d.failed} failed`,
        `Tile cache estimate ${(d.cacheBytes / 1024 ** 2).toFixed(1)} MiB`,
        firstTileMs === undefined
          ? "Waiting for first scenery tile"
          : `First scenery tile ${Math.round(firstTileMs)} ms`,
        `Last draw ${render.calls} calls · ${render.triangles} triangles`,
        `Renderer resources ${memory.geometries} geometries · ${memory.textures} textures`,
      ].join("\n");
      return outline;
    },
  };
}
