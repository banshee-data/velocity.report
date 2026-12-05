import published from "./marina-review-geometry.json" with { type: "json" };
import {
  downloadMarinaGeometry,
  marinaCrosswalkPaint,
  marinaReviewRegions,
} from "./marina-review-editor.js";

const edges = ["left", "right", "up", "down"];
const { origin, rightAngleDeg } = published.intersection;
const angle = (rightAngleDeg * Math.PI) / 180;
const rightX = Math.cos(angle);
const rightY = Math.sin(angle);

function toIntersection([x, y]) {
  const dx = x - origin[0];
  const dy = y - origin[1];
  return [dx * rightX + dy * rightY, dy * rightX - dx * rightY];
}

function fromIntersection([x, y]) {
  return [
    origin[0] + x * rightX - y * rightY,
    origin[1] + x * rightY + y * rightX,
  ];
}

export function crosswalkExtents(crossing) {
  const projected = crossing.points.map(toIntersection);
  const xs = projected.map(([x]) => x);
  const ys = projected.map(([, y]) => y);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    up: Math.max(...ys),
    down: Math.min(...ys),
  };
}

export function resizeCrosswalk(crossing, next) {
  const previous = crosswalkExtents(crossing);
  if (
    !edges.every((edge) => Number.isFinite(next[edge])) ||
    next.left >= next.right ||
    next.down >= next.up
  )
    return null;
  if (edges.every((edge) => previous[edge] === next[edge])) return crossing;
  const sx = (next.right - next.left) / (previous.right - previous.left);
  const sy = (next.up - next.down) / (previous.up - previous.down);

  function resize(point) {
    const [x, y] = toIntersection(point);
    return fromIntersection([
      next.left + (x - previous.left) * sx,
      next.down + (y - previous.down) * sy,
    ]);
  }

  const resized = { ...crossing, points: crossing.points.map(resize) };
  if (crossing.paint?.length) {
    const [x0, y0, x1, y1] = crossing.paint[0];
    const [ax, ay] = resize([x0, y0]);
    const [bx, by] = resize([x1, y1]);
    // Width is measured perpendicular to a bar's centre line.
    const widthScale =
      (sx * sy * Math.hypot(x1 - x0, y1 - y0)) / Math.hypot(bx - ax, by - ay);
    resized.paint = crossing.paint.map(([x0, y0, x1, y1, width]) => [
      ...resize([x0, y0]),
      ...resize([x1, y1]),
      width * widthScale,
    ]);
  }
  return resized;
}

export function mountMarinaCrosswalkExtents(panel, interaction, signal) {
  if (!panel) return;
  const select = panel.querySelector("[data-home-crosswalk]");
  const output = panel.querySelector("output");
  const reset = panel.querySelector("[data-home-crosswalk-reset]");
  const download = panel.querySelector("[data-home-crosswalk-download]");
  const fields = edges.map((edge) =>
    panel.querySelector(`[data-home-crosswalk-edge="${edge}"]`),
  );
  let draft = published;
  const format = (number) => number.toFixed(3);

  function drawOutlines() {
    const regions = marinaReviewRegions(draft, { showCrosswalks: panel.open });
    if (panel.open)
      regions.push({
        corners: [
          [0, 0.4],
          [0.4, 0],
          [0, -0.4],
          [-0.4, 0],
        ].map(fromIntersection),
        colour: "#c084fc",
      });
    interaction.setRegions(regions);
  }

  function showSelection() {
    const extents = crosswalkExtents(draft.crosswalks[Number(select.value)]);
    for (const [i, edge] of edges.entries())
      fields[i].value = format(extents[edge]);
    download.disabled = false;
    output.textContent = "";
  }

  function preview() {
    const index = Number(select.value);
    const current = crosswalkExtents(draft.crosswalks[index]);
    const extents = Object.fromEntries(
      edges.map((edge, i) => [
        edge,
        fields[i].value === format(current[edge])
          ? current[edge]
          : fields[i].valueAsNumber,
      ]),
    );
    const crossing = fields.every((field) => field.validity.valid)
      ? resizeCrosswalk(published.crosswalks[index], extents)
      : null;
    download.disabled = !crossing;
    if (!crossing) {
      output.textContent =
        "Use offsets between −100 and 100 m. Left must be below Right, and Down below Up.";
      return;
    }
    draft = {
      ...draft,
      crosswalks: draft.crosswalks.map((item, i) =>
        i === index ? crossing : item,
      ),
    };
    interaction.setCrosswalkPaint(marinaCrosswalkPaint(draft));
    drawOutlines();
    output.textContent = "Preview updated.";
  }

  select.replaceChildren(
    ...published.crosswalks.map(({ label }, i) => new Option(label, i)),
  );
  for (const field of fields)
    field.addEventListener("input", preview, { signal });
  select.addEventListener("change", showSelection, { signal });
  reset.addEventListener(
    "click",
    () => {
      draft = published;
      showSelection();
      interaction.setCrosswalkPaint(marinaCrosswalkPaint());
      drawOutlines();
      output.textContent = "Restored the published crossings.";
    },
    { signal },
  );
  download.addEventListener(
    "click",
    () => {
      if (download.disabled) return;
      downloadMarinaGeometry(draft);
      output.textContent = "Geometry downloaded.";
    },
    { signal },
  );
  panel.addEventListener("toggle", drawOutlines, { signal });
  showSelection();
  panel.hidden = false;
  drawOutlines();
}
