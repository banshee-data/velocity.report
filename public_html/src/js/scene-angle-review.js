import { createScenerySession, mountGoogleConsent } from "./scene-scenery.js";

const step = 5;

export function snapOrbitElevation(degrees) {
  return Math.max(0, Math.min(90, Math.round(degrees / step) * step));
}

export function reviewedOrbitElevations(rows) {
  if (
    !rows.length ||
    rows.some(
      ({ verified, elevation, configuredElevation }) =>
        !verified ||
        !Number.isFinite(elevation) ||
        elevation < 0 ||
        elevation > 90 ||
        (snapOrbitElevation(elevation) !== elevation &&
          elevation !== configuredElevation),
    )
  )
    return null;
  return Object.fromEntries(
    rows
      .toSorted((a, b) => a.id.localeCompare(b.id))
      .map(({ id, elevation }) => [id, elevation]),
  );
}

function mountAngleReview(root) {
  const form = root.querySelector("[data-angle-preset]");
  const apply = root.querySelector("[data-angle-apply]");
  const checkAll = root.querySelector("[data-angle-all]");
  const download = root.querySelector("[data-angle-export]");
  const progress = root.querySelector("[data-angle-progress]");
  const cards = new Map();
  let scenerySession = null;
  const rows = [...root.querySelectorAll("[data-angle-site]")].map((card) => {
    const input = card.querySelector("[data-angle-input]");
    const configuredElevation = input.hasAttribute("data-configured")
      ? Number(input.dataset.configured)
      : null;
    const row = {
      id: card.dataset.angleSite,
      card,
      input,
      output: card.querySelector("[data-angle-value]"),
      preview: card.querySelector("[data-angle-preview]"),
      checked: card.querySelector("[data-angle-checked]"),
      review: card.querySelector("[data-angle-verified]"),
      configuredElevation,
      elevation: configuredElevation,
      verified: false,
      frame: null,
      player: null,
    };
    cards.set(card, row);
    return row;
  });

  function sync() {
    const checked = rows.filter((row) => row.checked.checked).length;
    const verified = rows.filter((row) => row.verified).length;
    progress.textContent = `${verified} of ${rows.length} sites reviewed`;
    checkAll.checked = checked > 0 && checked === rows.length;
    checkAll.indeterminate = checked > 0 && checked < rows.length;
    apply.disabled = checked === 0;
    download.disabled = rows.length === 0 || verified !== rows.length;
  }

  function showElevation(row) {
    if (row.elevation !== null) row.input.value = row.elevation;
    row.input.disabled = row.elevation === null;
    row.output.textContent = row.elevation === null ? "—" : `${row.elevation}°`;
    if (row.elevation !== null)
      row.input.setAttribute("aria-valuetext", `${row.elevation}°`);
    row.review.checked = row.verified;
    row.review.disabled = !row.player;
    if (row.player && row.elevation !== null)
      row.player.setElevation(row.elevation);
  }

  function setElevation(row, elevation) {
    if (Number.isFinite(elevation)) {
      const snapped = snapOrbitElevation(elevation);
      if (snapped !== row.elevation) row.verified = false;
      row.elevation = snapped;
    }
    showElevation(row);
  }

  const visible = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting, intersectionRatio } of entries) {
        const row = cards.get(target);
        if (!isIntersecting && row.frame) {
          row.player?.setScenerySession(null);
          row.frame.remove();
          row.frame = null;
          row.player = null;
          row.review.disabled = true;
        } else if (intersectionRatio >= 0.35 && !row.frame) {
          const link = row.card.querySelector("h2 a");
          const url = new URL(link.href);
          url.searchParams.set("angle-preview", "1");
          url.hash = "";
          const frame = document.createElement("iframe");
          frame.title = `${link.textContent} orbit preview`;
          frame.src = url.href;
          row.frame = frame;
          row.preview.append(frame);
        }
      }
    },
    { threshold: [0, 0.35] },
  );

  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.data !== "scene-angle-ready")
      return;
    const row = rows.find(({ frame }) => frame?.contentWindow === event.source);
    if (!row) return;
    const player = event.source.sceneAnglePreview;
    if (!player || !Number.isFinite(player.elevationDeg)) return;
    row.player = player;
    row.elevation ??= snapOrbitElevation(player.elevationDeg);
    showElevation(row);
    if (scenerySession) player.setScenerySession(scenerySession);
  });

  for (const row of rows) {
    row.input.addEventListener("input", () => {
      setElevation(row, row.input.valueAsNumber);
      sync();
    });
    row.checked.addEventListener("change", sync);
    row.review.addEventListener("change", () => {
      row.verified = row.review.checked;
      sync();
    });
    showElevation(row);
    visible.observe(row.card);
  }

  const scenery = root.querySelector("[data-angle-scenery]");
  if (scenery) {
    const toggle = scenery.querySelector("input[role=switch]");
    const status = scenery.querySelector("[data-angle-scenery-status]");
    const available = scenery.dataset.configured === "true";
    if (!available)
      status.textContent = "Google 3D imagery has no browser key configured.";
    mountGoogleConsent({
      panel: scenery,
      toggle,
      available,
      setEnabled(enabled, message) {
        scenerySession?.dispose();
        scenerySession = enabled ? createScenerySession() : null;
        for (const row of rows) row.player?.setScenerySession(scenerySession);
        if (available)
          status.textContent =
            message ??
            (enabled
              ? "Google 3D imagery is on for visible previews."
              : "Google 3D imagery is off.");
      },
    });
  }

  checkAll.addEventListener("change", () => {
    for (const row of rows) row.checked.checked = checkAll.checked;
    sync();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const preset = Number(form.elements.elevation.value);
    for (const row of rows) if (row.checked.checked) setElevation(row, preset);
    sync();
  });
  download.addEventListener("click", () => {
    const angles = reviewedOrbitElevations(rows);
    if (!angles) return;
    const file = new Blob([JSON.stringify(angles, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sceneOrbitElevations.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  sync();
}

if (typeof document !== "undefined") {
  const root = document.querySelector("[data-angle-review]");
  if (root) mountAngleReview(root);
}
