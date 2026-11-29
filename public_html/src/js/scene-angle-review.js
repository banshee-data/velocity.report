const step = 5;

export function snapOpeningBearing(degrees) {
  return (((Math.round(degrees / step) * step) % 360) + 360) % 360;
}

export function reviewedOrbitStarts(rows) {
  if (
    !rows.length ||
    rows.some(
      ({ verified, bearing }) =>
        !verified ||
        !Number.isFinite(bearing) ||
        snapOpeningBearing(bearing) !== bearing,
    )
  )
    return null;
  return Object.fromEntries(
    rows
      .toSorted((a, b) => a.id.localeCompare(b.id))
      .map(({ id, bearing }) => [id, bearing]),
  );
}

function mountAngleReview(root) {
  const form = root.querySelector("[data-angle-preset]");
  const apply = root.querySelector("[data-angle-apply]");
  const checkAll = root.querySelector("[data-angle-all]");
  const download = root.querySelector("[data-angle-export]");
  const progress = root.querySelector("[data-angle-progress]");
  const cards = new Map();
  const rows = [...root.querySelectorAll("[data-angle-site]")].map((card) => {
    const input = card.querySelector("[data-angle-input]");
    const row = {
      id: card.dataset.angleSite,
      card,
      input,
      preview: card.querySelector("[data-angle-preview]"),
      checked: card.querySelector("[data-angle-checked]"),
      review: card.querySelector("[data-angle-verified]"),
      bearing: Number.isFinite(input.valueAsNumber)
        ? input.valueAsNumber
        : null,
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

  function showBearing(row) {
    row.input.value = row.bearing ?? "";
    row.review.checked = row.verified;
    row.review.disabled = !row.player;
    if (row.player && row.bearing !== null)
      row.player.setOpeningAzimuth(row.bearing);
  }

  function setBearing(row, bearing) {
    if (Number.isFinite(bearing)) {
      const snapped = snapOpeningBearing(bearing);
      if (snapped !== row.bearing) row.verified = false;
      row.bearing = snapped;
    }
    showBearing(row);
  }

  const visible = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const row = cards.get(target);
      if (!isIntersecting && row.frame) {
        row.frame.remove();
        row.frame = null;
        row.player = null;
        row.review.disabled = true;
      } else if (isIntersecting && !row.frame) {
        const link = row.card.querySelector("h2 a");
        const url = new URL(link.href);
        url.searchParams.set("angle-preview", "1");
        url.hash = "";
        const frame = document.createElement("iframe");
        frame.title = `${link.textContent} opening angle preview`;
        frame.src = url.href;
        row.frame = frame;
        row.preview.append(frame);
      }
    }
  });

  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.data !== "scene-angle-ready")
      return;
    const row = rows.find(({ frame }) => frame?.contentWindow === event.source);
    if (!row) return;
    const player = event.source.sceneAnglePreview;
    if (!player || !Number.isFinite(player.openingAzimuth)) return;
    row.player = player;
    row.bearing ??= snapOpeningBearing(player.openingAzimuth);
    showBearing(row);
  });

  for (const row of rows) {
    row.input.addEventListener("change", () => {
      setBearing(row, row.input.valueAsNumber);
      sync();
    });
    row.checked.addEventListener("change", sync);
    row.review.addEventListener("change", () => {
      row.verified = row.review.checked;
      sync();
    });
    visible.observe(row.card);
  }

  checkAll.addEventListener("change", () => {
    for (const row of rows) row.checked.checked = checkAll.checked;
    sync();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const preset = Number(form.elements.bearing.value);
    for (const row of rows) if (row.checked.checked) setBearing(row, preset);
    sync();
  });
  download.addEventListener("click", () => {
    const angles = reviewedOrbitStarts(rows);
    if (!angles) return;
    const file = new Blob([JSON.stringify(angles, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sceneOrbitStarts.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  sync();
}

if (typeof document !== "undefined") {
  const root = document.querySelector("[data-angle-review]");
  if (root) mountAngleReview(root);
}
