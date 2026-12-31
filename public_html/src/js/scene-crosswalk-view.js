import { GreaterDepth, Mesh } from "../vendor/three/three.module.js";
import { northOverhead } from "./scene-compass.js";

// The camera follows the saved display paint. A local editing draft may
// temporarily replace the visible strokes, but cannot move the saved target.
export function mountCrosswalkView({
  select,
  overlay,
  markDirty,
  crossings,
  on,
  frame,
  reset,
  requestedId,
  requestedView,
}) {
  const through = overlay?.querySelector("input");
  let hiddenPaint;
  function clearHiddenPaint() {
    // The ordinary paint owns the shared geometry.
    if (!hiddenPaint) return;
    hiddenPaint.removeFromParent();
    hiddenPaint.material.dispose();
    hiddenPaint = undefined;
  }
  function clearComparison() {
    clearHiddenPaint();
    if (overlay) overlay.hidden = true;
    if (through) through.checked = false;
  }
  clearComparison();
  if (!select) return;
  const saved = (crossings ?? []).filter((span) => span?.paint?.length);
  select.replaceChildren();
  delete select.dataset.crosswalkFocus;
  select.hidden = !saved.length;
  if (!saved.length) return;

  if (through) on(through, "change", markDirty);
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
  let selected = null;
  function focus(span, mode) {
    if (frame(span, mode) === false) return;
    if (selected !== span) clearComparison();
    selected = span;
    const label = span.label || `Crossing ${saved.indexOf(span) + 1}`;
    select.dataset.crosswalkFocus = mode;
    const count =
      Number.isInteger(span.stripe_count) &&
      span.stripe_count > 0 &&
      span.stripe_count <= span.paint.length
        ? span.stripe_count
        : span.paint.length;
    current.textContent = `${count} ${count === 1 ? "stripe" : "stripes"} · ${label}`;
  }
  function clearFocus() {
    selected = null;
    clearComparison();
    delete select.dataset.crosswalkFocus;
  }
  function restore() {
    clearFocus();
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
  if (requestedId) {
    const matches = saved.filter((s) => s.id === requestedId);
    const mode = requestedView ?? "overhead";
    if (matches.length === 1 && ["overhead", "oblique"].includes(mode))
      focus(matches[0], mode);
    else current.textContent = "Crossing view unavailable";
  }

  return {
    updatePaint(paint, sceneryVisible) {
      const hide = !selected || !sceneryVisible || !paint?.visible;
      if (overlay && overlay.hidden !== hide) overlay.hidden = hide;
      if (paint)
        paint.material.depthTest = !sceneryVisible || Boolean(selected);
      if (hide || !through?.checked) {
        clearHiddenPaint();
        return;
      }
      if (hiddenPaint?.parent === paint) return;
      clearHiddenPaint();
      // Keep the white pass and its polygon offset. The complementary pass
      // shows only fragments that failed the ordinary LessEqual depth test.
      const material = paint.material.clone();
      material.depthFunc = GreaterDepth;
      material.color.setHex(0xffb020);
      hiddenPaint = new Mesh(paint.geometry, material);
      hiddenPaint.renderOrder = paint.renderOrder;
      paint.add(hiddenPaint);
    },
    dispose() {
      clearFocus();
      select.hidden = true;
    },
  };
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
