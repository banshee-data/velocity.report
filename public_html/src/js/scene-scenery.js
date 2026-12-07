// The scenery bundle exists only in the public site's Eleventy build, beside
// the modules. The operator app bundles the shared player too, so a literal
// specifier would make its bundler try, and fail, to resolve the file; the
// browser resolves this relative to this module at run time either way.
const SCENERY_BUNDLE = "../scenery/google-tiles.js";

export const GOOGLE_ACK_KEY = "velocity.scene.google-3d-tiles.acknowledgment";
export const GOOGLE_ACK_VERSION = "2";
const GOOGLE_ACK_REVOKED = "velocity:google-3d-acknowledgment-revoked";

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

function setImageryToggle(toggle, enabled) {
  if (toggle.type === "button")
    toggle.setAttribute("aria-pressed", String(enabled));
  else toggle.checked = enabled;
}

/** Shared opt-in for the survey player and the review page. */
export function mountGoogleConsent({
  panel,
  toggle,
  acceptButton,
  revoke = panel.querySelector("[data-scenery-revoke]"),
  clickThrough = false,
  autoStart = true,
  available,
  setEnabled,
  signal,
}) {
  const dialog = clickThrough ? null : panel.querySelector("dialog");
  const disclosure = clickThrough
    ? panel.querySelector("[data-scenery-disclosure]")
    : null;
  let acknowledged = storedAcknowledgment();
  let activeView = autoStart;
  toggle.disabled = !available;
  if (acceptButton) acceptButton.disabled = !available;
  setImageryToggle(toggle, false);
  if (revoke) revoke.disabled = !acknowledged;
  const on = (target, event, handler) =>
    target?.addEventListener(event, handler, { signal });
  function setDisclosureOpen(open) {
    if (!disclosure) return;
    disclosure.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }
  setDisclosureOpen(available && !acknowledged);

  function dismissDisclosure() {
    setDisclosureOpen(false);
    toggle.focus({ preventScroll: true });
  }

  function onImagery() {
    setImageryToggle(toggle, true);
    setEnabled(true);
  }

  function accept() {
    acknowledged = true;
    setDisclosureOpen(false);
    writeAcknowledgment(true);
    if (revoke) revoke.disabled = false;
    onImagery();
  }

  function enableRemembered() {
    activeView = true;
    if (!storedAcknowledgment()) return;
    acknowledged = true;
    setDisclosureOpen(false);
    if (revoke) revoke.disabled = false;
    const enabled =
      toggle.checked || toggle.getAttribute?.("aria-pressed") === "true";
    if (available && !enabled) onImagery();
  }

  function off(message) {
    setImageryToggle(toggle, false);
    setEnabled(false, message);
  }

  function forget(message) {
    acknowledged = false;
    setDisclosureOpen(false);
    if (revoke) revoke.disabled = true;
    off(message);
  }

  if (clickThrough) {
    on(acceptButton, "click", () => {
      if (
        acceptButton.disabled ||
        toggle.getAttribute("aria-pressed") === "true"
      )
        return;
      if (acknowledged) onImagery();
      else accept();
      toggle.focus({ preventScroll: true });
    });
    on(
      disclosure?.querySelector("[data-scenery-dismiss]"),
      "click",
      dismissDisclosure,
    );
    on(disclosure, "keydown", (event) => {
      if (event.key === "Escape") dismissDisclosure();
    });
    on(toggle, "click", () => {
      if (toggle.disabled) return;
      if (toggle.getAttribute("aria-pressed") === "true") off();
      else if (acknowledged) onImagery();
      else if (disclosure) {
        setDisclosureOpen(true);
        acceptButton?.focus({ preventScroll: true });
      } else if (!acceptButton) accept();
    });
  } else {
    const allow = dialog.querySelector("[data-scenery-allow]");
    on(toggle, "change", () => {
      if (!toggle.checked) off();
      else if (acknowledged) onImagery();
      else {
        toggle.checked = false;
        dialog.showModal();
      }
    });
    on(allow, "click", () => {
      dialog.close();
      accept();
    });
    on(dialog, "close", () => toggle.focus());
  }
  on(revoke, "click", () => {
    writeAcknowledgment(false);
    // The storage event reaches other tabs. Staged viewers share this window.
    window.dispatchEvent(new Event(GOOGLE_ACK_REVOKED));
    if (available) toggle.focus();
  });
  on(window, GOOGLE_ACK_REVOKED, () => {
    forget("Google 3D imagery acknowledgment removed.");
  });
  on(window, "storage", (event) => {
    if (event.key !== null && event.key !== GOOGLE_ACK_KEY) return;
    if (!storedAcknowledgment()) forget();
    else if (activeView) enableRemembered();
  });
  on(window, "pagehide", () => off());
  on(window, "pageshow", (event) => {
    if (!event.persisted || !activeView) return;
    if (storedAcknowledgment()) enableRemembered();
    else forget();
  });
  if (autoStart) enableRemembered();
  return {
    enableRemembered,
    inheritAcknowledgment() {
      acknowledged = true;
      setDisclosureOpen(false);
      if (revoke) revoke.disabled = false;
    },
  };
}

/** One in-memory root response for the review page's approved visible frames. */
export function createScenerySession() {
  const lifetime = new AbortController();
  let root;
  return {
    async loadRoot(url) {
      lifetime.signal.throwIfAborted();
      root ??= fetch(url.href, {
        signal: lifetime.signal,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "strict-origin",
      }).then(async (response) => ({
        ok: response.ok,
        status: response.status,
        tileset: response.ok ? await response.json() : null,
      }));
      const { ok, status, tileset } = await root;
      return { ok, status, json: () => structuredClone(tileset) };
    },
    dispose() {
      lifetime.abort();
      root = null;
    },
  };
}

export function mountSceneScenery({
  panel,
  toggle,
  acceptButton,
  clickThrough = false,
  autoStart = true,
  cornerToggle,
  cornerDivider,
  cornerAnchor,
  cutawayToggle,
  cutawayDefaultOn = false,
  revoke,
  creditBar,
  status,
  diagnosticsPanel,
  scene,
  renderer,
  geography,
  roadAlignment,
  roadMarks = [],
  cutaway,
  onChange,
  signal,
  embedded = false,
}) {
  const registration = diagnosticsPanel?.querySelector(
    "[data-scenery-registration]",
  );
  const stats = diagnosticsPanel?.querySelector("[data-scenery-stats]");
  const credits = creditBar.querySelector("[data-scenery-credits]");
  const dividerSvg = cornerDivider?.querySelector("svg");
  const dividerPath = dividerSvg?.querySelector("path");
  const { key } = panel.dataset;
  let request = 0;
  let layer = null;
  const roadCasings = [];
  let firstTileMs;
  let enabledAt;
  let lastStatsAt = -Infinity;

  function showStatus(message, visible = false) {
    if (status.textContent !== message) status.textContent = message;
    if (status.hidden === visible) status.hidden = !visible;
  }

  toggle.disabled = !key || !geography;
  setImageryToggle(toggle, false);
  showStatus(
    !key
      ? "Google 3D imagery has no browser key configured."
      : !geography
        ? "This recording has no checked geographic placement."
        : "Google 3D imagery is off.",
    clickThrough && toggle.disabled,
  );
  if (geography && registration) {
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
  function resetLayerControls() {
    if (cornerToggle) {
      cornerToggle.disabled = !layer;
      cornerToggle.checked = false;
    }
    if (cornerDivider) cornerDivider.hidden = true;
    if (cutawayToggle) {
      cutawayToggle.disabled = !layer || !cutaway?.footprints?.length;
      cutawayToggle.checked = !cutawayToggle.disabled && cutawayDefaultOn;
    }
  }
  resetLayerControls();
  if (cornerToggle) on(cornerToggle, "change", onChange);
  if (cutawayToggle) on(cutawayToggle, "change", onChange);

  function cornerAtPlaybackButton() {
    const canvas = renderer.domElement.getBoundingClientRect();
    const button = cornerAnchor.getBoundingClientRect();
    const { width, height } = canvas;
    if (!button.width || !width || !height) return null;
    const x = Math.max(0, button.right - canvas.left + 6);
    const top = Math.min(height, button.top + button.height / 2 - canvas.top);
    const run = Math.min(width - x, top);
    if (run <= 0) return null;

    const viewBox = `0 0 ${width} ${height}`;
    const path = `M ${x} ${top} L ${x + run} ${top - run}`;
    if (dividerSvg?.getAttribute("viewBox") !== viewBox)
      dividerSvg?.setAttribute("viewBox", viewBox);
    if (dividerPath?.getAttribute("d") !== path)
      dividerPath?.setAttribute("d", path);
    return { x, y: height - top, width, height };
  }

  function stop(message = "Google 3D imagery is off.", showError = false) {
    request++;
    layer?.dispose();
    layer = null;
    for (const casing of roadCasings.splice(0)) casing.dispose();
    resetLayerControls();
    setImageryToggle(toggle, false);
    creditBar.hidden = true;
    credits.textContent = "";
    delete panel.dataset.roadAlignment;
    delete panel.dataset.roadControls;
    if (stats) stats.textContent = "";
    if (toggle.disabled) status.hidden = true;
    else showStatus(message, showError);
    onChange();
  }

  const layerTarget = (current) => ({
    scene,
    renderer,
    ecefToScene: geography.ecefToScene,
    roadAlignment,
    cutaway,
    onFatal(message) {
      if (current === request) stop(message, true);
    },
  });

  async function start(session) {
    if (toggle.disabled || signal.aborted) return;
    const current = ++request;
    setImageryToggle(toggle, true);
    showStatus("Starting Google 3D imagery…", true);
    enabledAt = performance.now();
    firstTileMs = undefined;
    lastStatsAt = -Infinity;
    try {
      const { createSceneryLayer, createRoadMarkingCasing } = await import(
        /* @vite-ignore */ SCENERY_BUNDLE
      );
      if (current !== request || signal.aborted) return;
      layer = createSceneryLayer({
        key,
        session,
        ...layerTarget(current),
      });
      for (const mark of roadMarks)
        roadCasings.push(createRoadMarkingCasing(mark));
      resetLayerControls();
      onChange();
    } catch {
      if (current === request)
        stop("The Google 3D renderer could not start on this browser.", true);
    }
  }

  let consent;
  if (embedded) on(window, "pagehide", () => stop());
  else {
    consent = mountGoogleConsent({
      panel,
      toggle,
      acceptButton,
      clickThrough,
      autoStart,
      revoke,
      signal,
      available: Boolean(key && geography),
      setEnabled: (enabled, message) =>
        enabled ? void start() : stop(message),
    });
  }
  signal.addEventListener("abort", () => stop(), { once: true });

  return {
    enableRemembered() {
      consent?.enableRemembered();
    },
    transferTo(target) {
      if (!layer || !target?.adopt({ key, layer, enabledAt })) return false;
      layer = null;
      stop();
      return true;
    },
    adopt(active) {
      if (embedded || toggle.disabled || signal.aborted || active.key !== key)
        return false;
      active.layer.moveTo(layerTarget(++request));
      layer?.dispose();
      ({ layer, enabledAt } = active);
      resetLayerControls();
      consent.inheritAcknowledgment();
      setImageryToggle(toggle, true);
      onChange();
      return true;
    },
    setSession(session) {
      if (!embedded) return;
      if (session && toggle.disabled) status.hidden = false;
      else if (session) void start(session);
      else stop();
    },
    get active() {
      return layer !== null;
    },
    update(camera, foregroundOrigin, foregroundFrame, renderTarget) {
      if (!layer) return null;
      const corner =
        !renderTarget && cornerToggle?.checked && cornerAnchor
          ? cornerAtPlaybackButton()
          : null;
      layer.update(
        camera,
        cutawayToggle?.checked ? foregroundOrigin : null,
        foregroundFrame,
        renderTarget,
        corner,
      );
      const d = layer.diagnostics;
      if (cornerDivider) cornerDivider.hidden = !corner || !d.visible;
      for (const { line } of roadCasings) line.visible = d.visible > 0;
      if (panel.dataset.roadAlignment !== d.road.state)
        panel.dataset.roadAlignment = d.road.state;
      const roadControls = `${d.road.matches}/${d.road.controls}`;
      if (panel.dataset.roadControls !== roadControls)
        panel.dataset.roadControls = roadControls;
      creditBar.hidden = d.visible === 0;
      if (credits.textContent !== d.credits) credits.textContent = d.credits;
      const message = d.tileFailure
        ? "Some Google 3D tiles could not be loaded."
        : d.visible
          ? "Google 3D imagery is visible."
          : "Loading Google 3D imagery…";
      showStatus(message, d.tileFailure || !d.visible);
      const visible = d.visible > 0;
      if (!stats || diagnosticsPanel.hidden) return visible;
      const now = performance.now();
      if (d.visible && firstTileMs === undefined) firstTileMs = now - enabledAt;
      if (now - lastStatsAt < 250) return visible;
      lastStatsAt = now;
      const { render, memory } = renderer.info;
      stats.textContent = [
        `Session ${d.sessionActive ? "active" : "starting"} · ${d.requests} requests`,
        `Tiles ${d.visible} visible · ${d.queued} loading · ${d.failed} failed`,
        `Tile cache estimate ${(d.cacheBytes / 1024 ** 2).toFixed(1)} MiB`,
        `Road alignment ${d.road.state} · ${roadControls} controls matched${d.road.masked ? ` · ${d.road.masked} above lane marks` : ""}`,
        firstTileMs === undefined
          ? "Waiting for first scenery tile"
          : `First scenery tile ${Math.round(firstTileMs)} ms`,
        `Last draw ${render.calls} calls · ${render.triangles} triangles`,
        `Renderer resources ${memory.geometries} geometries · ${memory.textures} textures`,
      ].join("\n");
      return visible;
    },
  };
}
