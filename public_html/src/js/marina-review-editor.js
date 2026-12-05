import published from "./marina-review-geometry.json" with { type: "json" };
import { MARINA_MINIMUM_BOUNDARY_COLOUR } from "./marina-stop-lanes.js";

// Sensor metres. The top-left pixel of the independent 3DEP intensity view
// is (-50, 58). The plan flips Y, like SVG screen coordinates.
const bounds = [-50, -58, 82, 90];
const crossingColour = "#ffc45c";
const ns = "http://www.w3.org/2000/svg";

export function marinaCrosswalkPaint(geometry = published) {
  return geometry.crosswalks.flatMap(({ paint = [] }) => paint);
}

export function marinaReviewRegions(
  geometry = published,
  { showCrosswalks = true } = {},
) {
  return [
    { corners: geometry.scoring, colour: MARINA_MINIMUM_BOUNDARY_COLOUR },
    ...(showCrosswalks ? geometry.crosswalks : []).map(({ points }) => ({
      corners: points,
      colour: crossingColour,
    })),
  ].filter(({ corners }) => corners.length > 1);
}

export function downloadMarinaGeometry(geometry) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(geometry, null, 2) + "\n"], {
      type: "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "marina-review-geometry.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const turn = ([ax, ay], [bx, by], [cx, cy]) =>
  Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));

function segmentsMeet(a, b, c, d) {
  const on = (p, q, r) =>
    [0, 1].every(
      (i) => p[i] >= Math.min(q[i], r[i]) && p[i] <= Math.max(q[i], r[i]),
    );
  const abC = turn(a, b, c);
  const abD = turn(a, b, d);
  const cdA = turn(c, d, a);
  const cdB = turn(c, d, b);
  return (
    (abC * abD < 0 && cdA * cdB < 0) ||
    (!abC && on(c, a, b)) ||
    (!abD && on(d, a, b)) ||
    (!cdA && on(a, c, d)) ||
    (!cdB && on(b, c, d))
  );
}

export function validRing(points) {
  if (
    points.length < 3 ||
    points.some((p) => p.length !== 2 || !p.every(Number.isFinite)) ||
    new Set(points.map((p) => p.join(","))).size !== points.length
  )
    return false;
  const size = points.length;
  let area = 0;
  for (let i = 0; i < size; i++) {
    const a = points[i];
    const b = points[(i + 1) % size];
    area += a[0] * b[1] - a[1] * b[0];
    for (let j = i + 2; j < size; j++) {
      if (i === 0 && j === size - 1) continue;
      if (segmentsMeet(a, b, points[j], points[(j + 1) % size])) return false;
    }
  }
  return Math.abs(area) > 1e-6;
}

function svgNode(tag, attributes) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  return node;
}

export function mountMarinaReviewEditor(panel, intensityURL, interaction) {
  if (!panel) return () => {};
  const controller = new AbortController();
  const { signal } = controller;
  const find = (name) => panel.querySelector(`[data-marina-${name}]`);
  const map = find("map");
  const shapes = find("shapes");
  const select = find("feature");
  const status = find("status");
  const clear = find("clear");
  const remove = find("remove");
  const insert = find("insert");
  const x = find("x");
  const y = find("y");
  let draft = structuredClone(published);
  let selected = "scoring";
  let vertex = null;
  let drag = null;
  let drawing = false;
  const current = () =>
    selected === "scoring"
      ? draft.scoring
      : draft.crosswalks.find((row) => row.id === selected).points;
  map.setAttribute("viewBox", bounds.join(" "));
  map.prepend(
    svgNode("image", {
      x: bounds[0],
      y: bounds[1],
      width: bounds[2],
      height: bounds[3],
      href: intensityURL,
      preserveAspectRatio: "none",
    }),
  );

  function draw() {
    shapes.replaceChildren();
    for (const { corners, colour } of marinaReviewRegions(draft)) {
      const isNew = corners.length < 3;
      shapes.append(
        svgNode(isNew ? "polyline" : "polygon", {
          points: corners.map(([a, b]) => `${a},${-b}`).join(" "),
          fill: "none",
          stroke: colour,
          "stroke-width": 1.6,
          "vector-effect": "non-scaling-stroke",
        }),
      );
    }
    current().forEach(([a, b], i) => {
      shapes.append(
        svgNode("circle", {
          cx: a,
          cy: -b,
          r: 0.7,
          fill: i === vertex ? "#ffc45c" : "#fff",
          stroke: "#172227",
          "stroke-width": 0.2,
          "data-vertex": i,
        }),
      );
    });
    const point = current()[vertex];
    for (const [input, axis] of [
      [x, 0],
      [y, 1],
    ]) {
      input.disabled = !point;
      input.value = point ? point[axis].toFixed(3) : "";
    }
    remove.disabled =
      !point || (selected === "scoring" && current().length <= 3);
    insert.disabled = !point || current().length < 2;
    clear.disabled = selected === "scoring";
    find("finish").disabled = !drawing || !validRing(current());
    if (panel.open) interaction.setRegions(marinaReviewRegions(draft));
  }

  function populate() {
    select.replaceChildren(
      new Option("Scoring outline", "scoring"),
      ...draft.crosswalks.map(({ id, label }) => new Option(label, id)),
    );
    select.value = selected;
    draw();
  }

  function pointAt(event) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      map.getScreenCTM().inverse(),
    );
    return [
      Math.min(bounds[0] + bounds[2], Math.max(bounds[0], p.x)),
      -Math.min(bounds[1] + bounds[3], Math.max(bounds[1], p.y)),
    ];
  }

  select.addEventListener(
    "change",
    () => {
      selected = select.value;
      drawing = false;
      vertex = null;
      draw();
    },
    { signal },
  );
  find("add").addEventListener(
    "click",
    () => {
      selected = crypto.randomUUID();
      drawing = true;
      draft.crosswalks.push({
        id: selected,
        label: `Crosswalk ${draft.crosswalks.length + 1}`,
        points: [],
      });
      vertex = null;
      status.textContent =
        "Click the corners of the crosswalk on the LiDAR plan.";
      populate();
    },
    { signal },
  );
  map.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || drag) return;
      const handle = event.target.getAttribute("data-vertex");
      if (handle !== null) {
        vertex = Number(handle);
        drag = event.pointerId;
        map.setPointerCapture(drag);
      } else if (drawing) {
        vertex = current().length;
        current().push(pointAt(event));
      } else {
        vertex = null;
      }
      draw();
    },
    { signal },
  );
  map.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerId !== drag) return;
      current()[vertex] = pointAt(event);
      draw();
    },
    { signal },
  );
  map.addEventListener(
    "lostpointercapture",
    (event) => {
      if (event.pointerId === drag) drag = null;
    },
    { signal },
  );
  for (const [input, axis] of [
    [x, 0],
    [y, 1],
  ]) {
    input.addEventListener(
      "change",
      () => {
        if (vertex !== null && Number.isFinite(input.valueAsNumber))
          current()[vertex][axis] = input.valueAsNumber;
        draw();
      },
      { signal },
    );
  }
  insert.addEventListener(
    "click",
    () => {
      const points = current();
      const b = points[(vertex + 1) % points.length];
      const a = points[vertex++];
      points.splice(
        vertex,
        0,
        a.map((n, i) => (n + b[i]) / 2),
      );
      draw();
    },
    { signal },
  );
  remove.addEventListener(
    "click",
    () => {
      current().splice(vertex, 1);
      vertex = null;
      draw();
    },
    { signal },
  );
  find("finish").addEventListener(
    "click",
    () => {
      drawing = false;
      status.textContent = "Crosswalk added to the draft.";
      draw();
    },
    { signal },
  );
  clear.addEventListener(
    "click",
    () => {
      draft.crosswalks = draft.crosswalks.filter(({ id }) => id !== selected);
      selected = "scoring";
      drawing = false;
      vertex = null;
      populate();
    },
    { signal },
  );
  find("reset").addEventListener(
    "click",
    () => {
      draft = structuredClone(published);
      selected = "scoring";
      drawing = false;
      vertex = null;
      status.textContent = "Restored the published geometry.";
      populate();
    },
    { signal },
  );
  find("capture").addEventListener(
    "click",
    () => {
      if (
        !validRing(draft.scoring) ||
        draft.crosswalks.some(({ points }) => !validRing(points))
      ) {
        status.textContent =
          "Each outline needs three or more corners and edges that do not cross.";
        return;
      }
      downloadMarinaGeometry(draft);
      status.textContent =
        "Downloaded the reviewed geometry. Commit it and rebuild to publish the new outline and scores.";
    },
    { signal },
  );
  panel.addEventListener(
    "toggle",
    () => {
      interaction.setRegions(
        marinaReviewRegions(panel.open ? draft : published, {
          showCrosswalks: panel.open,
        }),
      );
    },
    { signal },
  );
  populate();
  return () => controller.abort();
}
