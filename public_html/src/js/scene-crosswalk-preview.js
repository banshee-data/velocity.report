// A private comparison in the current tab. The receipt is pasted explicitly,
// never read from the URL. Identity checks prevent accidental mix-ups, not
// forgery: a preview is never evidence of approval.
const maxLength = 65536;
const digest = /^[0-9a-f]{64}$/;
const record = /^gms:[A-Z0-9]{26}$/;
function matches(pattern, value) {
  return typeof value === "string" && pattern.test(value);
}

export async function vectorsHash(text) {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}

function validStroke(s) {
  if (!Array.isArray(s) || s.length !== 5 || !s.every(Number.isFinite))
    return false;
  const [x, y, x1, y1, width] = s;
  const length = Math.hypot(x1 - x, y1 - y);
  return (
    s.every((a) => Math.abs(a) <= 250) &&
    length > 0 &&
    length <= 50 &&
    width > 0 &&
    width <= 3
  );
}

export function previewCrossings(text, { site, placement, parts, hash }) {
  if (text.length > maxLength) throw new Error("Preview too large");
  const data = JSON.parse(text);
  if (
    data?.format !== "crosswalk-preview-v1" ||
    !site ||
    data.site !== site ||
    !matches(/^sha256:[0-9a-f]{64}$/, data.scan_id) ||
    !matches(record, data.accepted_record) ||
    !matches(record, data.published_record) ||
    data.published_record !== placement?.record_id ||
    placement.check?.passed !== true ||
    !matches(digest, hash) ||
    data.vectors_sha256 !== hash ||
    !Array.isArray(data.parts) ||
    !parts?.length ||
    data.parts.length !== parts.length ||
    !parts.every(
      ({ header }, i) =>
        header?.site === site &&
        matches(digest, header.source_vrlog_sha256) &&
        matches(/^[0-9]+$/, header.start_ns) &&
        data.parts[i]?.source_vrlog_sha256 === header.source_vrlog_sha256 &&
        data.parts[i]?.start_ns === header.start_ns,
    )
  )
    throw new Error("Preview does not match the scene");
  const ids = new Set();
  const rows = new Set();
  if (
    !Array.isArray(data.crossings) ||
    !data.crossings.length ||
    data.crossings.length > 32
  )
    throw new Error("Missing or excessive crossings");
  return data.crossings.map(
    ({ id, source_row, label, paint, stripe_count = paint?.length }) => {
      if (
        !matches(record, id) ||
        !matches(record, source_row) ||
        ids.has(id) ||
        rows.has(source_row) ||
        typeof label !== "string" ||
        !label.trim() ||
        label.length > 160 ||
        !Array.isArray(paint) ||
        paint.length > 150 ||
        !paint.every(validStroke) ||
        !Number.isInteger(stripe_count) ||
        stripe_count < 1 ||
        stripe_count > paint.length
      )
        throw new Error("Invalid crossing");
      ids.add(id);
      rows.add(source_row);
      return { id, source_row, label, paint, stripe_count };
    },
  );
}

export function previewMesh(crossings, build, heightAt) {
  // Reject the whole preview before attaching a mesh if even one edge
  // would need a fallback plane.
  return build(
    crossings.flatMap((c) => c.paint),
    (x, y) => {
      const z = heightAt(x, y);
      if (!Number.isFinite(z)) throw new Error("Missing survey surface");
      return z;
    },
  );
}

export function mountCrosswalkPreview({ panel, badge, scene, on, apply }) {
  const action = panel.querySelector("button");
  const input = panel.querySelector("textarea");
  const status = panel.querySelector("output");
  let restore;
  function clear() {
    restore?.();
    restore = undefined;
    input.value = "";
    status.textContent = "";
    badge.hidden = input.hidden = true;
    action.textContent = "Preview local paint…";
  }
  clear();
  panel.hidden = false;
  on(action, "click", () => {
    if (restore) return clear();
    if (input.hidden) {
      input.hidden = false;
      action.textContent = "Show preview";
      input.focus();
      return;
    }
    if (!input.value.trim()) return clear();
    try {
      const crossings = previewCrossings(input.value, scene);
      restore = apply(crossings);
      input.value = "";
      input.hidden = true;
      status.textContent = "";
      badge.hidden = false;
      action.textContent = "Clear preview";
    } catch {
      status.textContent =
        "Check the receipt, recording, placement and ground coverage.";
    }
  });
  on(input, "keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      clear();
      action.focus();
    }
  });
  on(panel.ownerDocument.defaultView, "pagehide", clear);
  return () => {
    clear();
    panel.hidden = true;
  };
}
