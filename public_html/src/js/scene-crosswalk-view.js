import { northOverhead } from "./scene-compass.js";

// The camera follows the saved display paint. A local editing draft may
// temporarily replace the visible strokes, but cannot move the saved target.
export function mountCrosswalkView({
  select,
  crossings,
  on,
  frame,
  reset,
  requestedId,
  requestedView,
}) {
  if (!select) return;
  const saved = (crossings ?? []).filter((span) => span?.paint?.length);
  select.replaceChildren();
  delete select.dataset.crosswalkFocus;
  select.hidden = !saved.length;
  if (!saved.length) return;

  const doc = select.ownerDocument;
  function add(parent, label, value) {
    const option = doc.createElement("option");
    option.textContent = label;
    option.value = value;
    parent.appendChild(option);
    return option;
  }
  const prompt = "Frame a crossing…";
  const current = add(select, prompt, "");
  function focus(span, mode) {
    if (frame(span, mode) === false) return;
    const label = span.label || `Crossing ${saved.indexOf(span) + 1}`;
    select.dataset.crosswalkFocus = mode;
    const count = span.paint.length;
    current.textContent = `${count} ${count === 1 ? "stripe" : "stripes"} · ${label}`;
  }
  function restore() {
    delete select.dataset.crosswalkFocus;
    current.textContent = prompt;
    reset();
  }
  add(select, "Return to sensor", "sensor");
  const actions = new Map();
  for (const [index, span] of saved.entries()) {
    const group = doc.createElement("optgroup");
    group.label = span.label || `Crossing ${index + 1}`;
    for (const mode of ["overhead", "oblique"]) {
      const value = `${index}-${mode}`;
      add(group, mode === "overhead" ? "Overhead" : "Oblique", value);
      actions.set(value, () => focus(span, mode));
    }
    select.appendChild(group);
  }
  on(select, "change", () => {
    const action =
      select.value === "sensor" ? restore : actions.get(select.value);
    select.value = "";
    action?.();
  });
  if (!requestedId) return;
  const matches = saved.filter((s) => s.id === requestedId);
  const mode = requestedView ?? "overhead";
  if (matches.length === 1 && ["overhead", "oblique"].includes(mode))
    focus(matches[0], mode);
  else current.textContent = "Crossing view unavailable";
}

// Fit the same draped vertices the renderer draws, including the full
// width of the outer stripes. Never include the sensor or other spans.
export function crossingView(mesh, mode, northAzimuthDeg) {
  if (!mesh) return null;
  try {
    mesh.geometry.computeBoundingSphere();
    const { center, radius } = mesh.geometry.boundingSphere;
    const point = center.toArray();
    if (
      !point.every(Number.isFinite) ||
      !Number.isFinite(radius) ||
      radius <= 0
    )
      return null;
    const north = northOverhead({}, northAzimuthDeg);
    return {
      point,
      radius,
      azimuth: north.azimuth_deg,
      polar: mode === "oblique" ? 48 : 0,
    };
  } finally {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
