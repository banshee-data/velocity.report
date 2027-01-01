import { LANE_DEFAULTS } from "../js/lane-palette.js";
import { previewColour, readLanePalette, writeLanePalette } from "./wheels.mjs";

// Loaded only by the local server when a preview link supplies a wheel.
export function lanePreview(params) {
  const initial = readLanePalette(params);
  if (!initial) return null;
  return {
    colour: (bearing) => previewColour(bearing, initial),
    mount(template, setColour) {
      const drawer = template.content.querySelector(".lp-drawer");
      template.replaceWith(template.content);
      drawer.open = matchMedia("(min-width: 960px)").matches;
      mountLanePicker(drawer, initial, (palette) => {
        setColour((bearing) => previewColour(bearing, palette));
      });
    },
  };
}

const explanation = {
  rgb: "RGB hues at constant HSL lightness.",
  byb: "Blue to yellow via red, back via cyan.",
  ryb: "Artist’s red, yellow and blue wheel.",
  lab: "Even lightness, with chroma limited to sRGB.",
};
export function swatch(bearing, palette) {
  return "#" + previewColour(bearing, palette).toString(16).padStart(6, "0");
}

function drawWheel(canvas, palette) {
  const ctx = canvas.getContext("2d");
  const turn = Math.PI / 180;
  ctx.clearRect(0, 0, 360, 360);
  ctx.lineWidth = 56;
  for (let i = 0; i < 360; i++) {
    ctx.strokeStyle = swatch(i, palette);
    ctx.beginPath();
    ctx.arc(180, 180, 116, (i - 90.5) * turn, (i - 88.8) * turn);
    ctx.stroke();
  }
  ctx.fillStyle = getComputedStyle(canvas).color;
  ctx.font = "600 24px Geist, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [i, label] of [..."NESW"].entries()) {
    const angle = (i * Math.PI) / 2;
    ctx.fillText(
      label,
      180 + 165 * Math.sin(angle),
      180 - 165 * Math.cos(angle),
    );
  }
  ctx.beginPath();
  ctx.arc(180, 64, 15, 0, 2 * Math.PI);
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#0a1119";
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "white";
  ctx.stroke();
}

export function mountLanePicker(root, initial, update) {
  const form = root.querySelector("[data-lane-controls]");
  const dial = form.querySelector("[data-wheel]");
  const preview = root.querySelector("[data-preview]");
  let current = initial;
  function save() {
    const url = new URL(location.href);
    writeLanePalette(url.searchParams, current);
    history.replaceState(history.state, "", url);
  }
  function render(next) {
    current = next;
    const lab = next.wheel === "lab";
    for (const button of form.querySelectorAll("[data-model]"))
      button.setAttribute("aria-pressed", button.dataset.model === next.wheel);
    form.querySelector("[data-explanation]").textContent =
      explanation[next.wheel];
    form.querySelector("[data-offset]").textContent = next.rotation + "°";
    form.querySelector("[data-strength]").textContent = lab
      ? "Chroma"
      : "Saturation";
    for (const input of form.querySelectorAll("input, select")) {
      input.value = next[input.name];
      const output = input.nextElementSibling;
      if (output)
        output.textContent =
          input.value + (input.name === "rotation" ? "°" : lab ? "" : "%");
    }
    drawWheel(dial, next);
    form.querySelectorAll(".lp-pairs span").forEach((span, index) => {
      const hex = swatch([0, 180, 90, 270][index], next);
      span.querySelector("i").style.background = hex;
      span.querySelector("code").textContent = hex.toUpperCase();
    });
    const link = new URL(preview.href);
    writeLanePalette(link.searchParams, next);
    preview.href = link;
    update(next);
  }
  form.addEventListener("input", ({ target }) =>
    render({ ...current, [target.name]: Number(target.value) }),
  );
  // Update the address on release. Replacing browser history for every
  // pointer sample can exhaust Safari's rate limit during a long drag.
  form.addEventListener("change", save);
  dial.addEventListener("lostpointercapture", save);
  for (const button of form.querySelectorAll("[data-model]"))
    button.addEventListener("click", () => {
      render({ ...current, wheel: button.dataset.model });
      save();
    });
  root.querySelector("[data-reset]")?.addEventListener("click", () => {
    render(LANE_DEFAULTS);
    save();
  });
  const angle = (event) => {
    const rect = dial.getBoundingClientRect();
    return (
      (Math.atan2(
        event.clientX - rect.left - rect.width / 2,
        rect.top + rect.height / 2 - event.clientY,
      ) *
        180) /
      Math.PI
    );
  };
  let start;
  dial.addEventListener("pointerdown", (event) => {
    dial.setPointerCapture(event.pointerId);
    start = angle(event) + current.rotation;
  });
  dial.addEventListener("pointermove", (event) => {
    if (dial.hasPointerCapture(event.pointerId))
      render({
        ...current,
        rotation: Math.round(start - angle(event) + 360) % 360,
      });
  });
  render(initial);
}
