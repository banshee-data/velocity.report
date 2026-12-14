import legacyGeometry from "./marina-review-geometry.js";
import { MARINA_MINIMUM_BOUNDARY_COLOUR } from "./marina-stop-lanes.js";

// Sensor metres. The top-left pixel of the independent 3DEP intensity view
// is (-50, 58). The plan flips Y, like SVG screen coordinates.
const bounds = [-50, -58, 82, 90];
const crossingColour = "#ffc45c";
const ns = "http://www.w3.org/2000/svg";

export function marinaCrosswalkPaint(geometry = legacyGeometry) {
  return geometry.crosswalks.flatMap(({ paint = [] }) => paint);
}

export function marinaReviewRegions(
  geometry = legacyGeometry,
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
const validPoint = (p) =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];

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
    points.some((p) => !validPoint(p)) ||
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

export function outlineSegments(points) {
  if (points.length < 2) return [];
  return points.map((from, i) => ({
    from,
    to: points[(i + 1) % points.length],
  }));
}

export function outlineFromSegments(segments) {
  if (
    !Array.isArray(segments) ||
    segments.some(
      (segment) => !validPoint(segment?.from) || !validPoint(segment?.to),
    ) ||
    segments.some(
      ({ to }, i) => !samePoint(to, segments[(i + 1) % segments.length].from),
    )
  )
    throw new Error(
      "Each segment needs X and Y coordinates and must end at the next segment’s start.",
    );
  const points = segments.map(({ from }) => from);
  if (!validRing(points))
    throw new Error(
      "The outline must close with at least three corners and no crossing edges.",
    );
  return points;
}

export function paintFromSegments(segments) {
  if (
    !Array.isArray(segments) ||
    segments.some(
      (segment) =>
        !validPoint(segment?.from) ||
        !validPoint(segment?.to) ||
        samePoint(segment.from, segment.to) ||
        !Number.isFinite(segment.width) ||
        segment.width <= 0,
    )
  )
    throw new Error(
      "Each stripe needs two distinct endpoints and a positive width in metres.",
    );
  return segments.map(({ from, to, width }) => [...from, ...to, width]);
}

const midpoint = (a, b) => a.map((value, i) => (value + b[i]) / 2);

export function curveOutlineEdge(points, edge, through) {
  const from = points[edge];
  const to = points[(edge + 1) % points.length];
  const control = midpoint(from, to).map((value, i) => 2 * through[i] - value);
  const interior = Array.from({ length: 5 }, (_, i) => {
    const t = (i + 1) / 6;
    return from.map(
      (value, axis) =>
        (1 - t) ** 2 * value +
        2 * t * (1 - t) * control[axis] +
        t ** 2 * to[axis],
    );
  });
  return points.toSpliced(edge + 1, 0, ...interior);
}

const paintSegments = (paint) =>
  paint.map(([x0, y0, x1, y1, width]) => ({
    from: [x0, y0],
    to: [x1, y1],
    width,
  }));

const line = ({ from, to }, attributes) =>
  svgNode("line", {
    x1: from[0],
    y1: -from[1],
    x2: to[0],
    y2: -to[1],
    ...attributes,
  });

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
  const mode = find("mode");
  const span = find("span");
  const json = find("json");
  const apply = find("apply");
  const published = {
    ...legacyGeometry,
    crosswalks:
      interaction.authoritativeCrosswalks ?? legacyGeometry.crosswalks,
  };
  let draft = structuredClone(published);
  let selected = "scoring";
  let vertex = null;
  let selectedEdge = null;
  let drag = null;
  let drawing = false;
  let syncedJSON;
  const inPaint = () => selected.startsWith("paint:");
  const crossing = () =>
    draft.crosswalks.find(({ id }) => id === selected.replace(/^paint:/, ""));
  const current = () =>
    inPaint()
      ? paintSegments(crossing().paint ?? []).flatMap(({ from, to }) => [
          from,
          to,
        ])
      : selected === "scoring"
        ? draft.scoring
        : crossing().points;
  const segments = () =>
    inPaint()
      ? paintSegments(crossing().paint ?? [])
      : outlineSegments(current());
  const writePoints = (points) => {
    if (inPaint()) {
      crossing().paint = crossing().paint.map((row, i) => [
        ...points[2 * i],
        ...points[2 * i + 1],
        row[4],
      ]);
    } else if (selected === "scoring") draft.scoring = points;
    else crossing().points = points;
  };
  const moveSpan = () =>
    Math.max(
      1,
      Math.min(current().length, Math.floor(span.valueAsNumber) || 1),
    );
  const drawPreview = () => {
    interaction.setRegions(
      marinaReviewRegions(panel.open ? draft : published, {
        showCrosswalks: panel.open,
      }),
    );
    interaction.setCrosswalkPaint(
      marinaCrosswalkPaint(panel.open ? draft : published),
    );
  };
  const syncJSON = () => {
    syncedJSON =
      "[\n" +
      segments()
        .map((entry) => "  " + JSON.stringify(entry))
        .join(",\n") +
      "\n]";
    json.value = syncedJSON;
    apply.disabled = drawing;
  };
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
    for (const segment of paintSegments(marinaCrosswalkPaint(draft))) {
      shapes.append(
        line(segment, {
          stroke: "#fff",
          "stroke-opacity": 0.8,
          "stroke-width": segment.width,
        }),
      );
    }
    const edges = drawing ? [] : segments();
    const edgeCount = inPaint() || mode.value === "curve" ? 1 : moveSpan();
    edges.forEach((segment, i) => {
      const highlighted =
        selectedEdge !== null &&
        (i - selectedEdge + edges.length) % edges.length < edgeCount;
      shapes.append(
        line(segment, {
          stroke: highlighted ? "#ffc45c" : "#a2f3f2",
          "stroke-width": highlighted ? 3 : 1,
          "vector-effect": "non-scaling-stroke",
        }),
        line(segment, {
          stroke: "transparent",
          "stroke-width": 12,
          "vector-effect": "non-scaling-stroke",
          "data-segment": i,
        }),
      );
    });
    current().forEach(([a, b], i) => {
      shapes.append(
        svgNode("circle", {
          cx: a,
          cy: -b,
          r: inPaint() ? 0.45 : 0.26,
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
      inPaint() || !point || (selected === "scoring" && current().length <= 3);
    insert.disabled = inPaint() || !point || current().length < 2;
    clear.disabled = inPaint() || selected === "scoring";
    mode.disabled = inPaint() || drawing;
    span.disabled = mode.disabled || mode.value === "curve";
    span.max = current().length;
    find("finish").disabled = !drawing || !validRing(current());
    if (panel.open) drawPreview();
  }

  function populate() {
    select.replaceChildren(
      new Option("Scoring outline", "scoring"),
      ...draft.crosswalks.flatMap(({ id, label }) => [
        new Option(label, id),
        new Option(`${label} paint`, `paint:${id}`),
      ]),
    );
    select.value = selected;
    draw();
    syncJSON();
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
      selectedEdge = null;
      draw();
      syncJSON();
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
      selectedEdge = null;
      status.textContent =
        "Click the corners of the crosswalk on the LiDAR plan.";
      populate();
    },
    { signal },
  );
  mode.addEventListener("change", draw, { signal });
  span.addEventListener("input", draw, { signal });
  apply.addEventListener(
    "click",
    () => {
      try {
        const entries = JSON.parse(json.value);
        if (inPaint()) crossing().paint = paintFromSegments(entries);
        else writePoints(outlineFromSegments(entries));
        selectedEdge = null;
        vertex = null;
        draw();
        syncJSON();
        status.textContent = "Applied the segment JSON to the draft.";
      } catch (error) {
        status.textContent =
          error instanceof SyntaxError
            ? "Enter a valid JSON array."
            : error.message;
      }
    },
    { signal },
  );
  map.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || drag) return;
      const handle = event.target.getAttribute("data-vertex");
      const hit = event.target.getAttribute("data-segment");
      if (handle !== null || hit !== null) {
        vertex = handle === null ? null : Number(handle);
        selectedEdge = hit === null ? null : Number(hit);
        drag = {
          pointer: event.pointerId,
          points: structuredClone(current()),
          start: pointAt(event),
          edge: selectedEdge,
          vertex,
          span: moveSpan(),
          mode: mode.value,
          moved: false,
        };
        map.setPointerCapture(drag.pointer);
      } else if (drawing) {
        vertex = current().length;
        current().push(pointAt(event));
        syncJSON();
      } else {
        vertex = null;
        selectedEdge = null;
      }
      draw();
    },
    { signal },
  );
  map.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerId !== drag?.pointer) return;
      const position = pointAt(event);
      const delta = position.map((value, i) => value - drag.start[i]);
      if (!drag.moved && Math.hypot(...delta) < 0.015) return;
      drag.moved = true;
      const { points, edge } = drag;
      if (drag.vertex !== null) {
        writePoints(points.with(drag.vertex, position));
      } else if (!inPaint() && drag.mode === "curve") {
        const centre = midpoint(
          points[edge],
          points[(edge + 1) % points.length],
        );
        writePoints(
          curveOutlineEdge(
            points,
            edge,
            centre.map((value, i) => value + delta[i]),
          ),
        );
      } else {
        const affected = inPaint()
          ? [2 * edge, 2 * edge + 1]
          : Array.from(
              { length: Math.min(drag.span + 1, points.length) },
              (_, i) => (edge + i) % points.length,
            );
        writePoints(
          points.map((point, i) =>
            affected.includes(i)
              ? point.map((value, axis) => value + delta[axis])
              : point,
          ),
        );
      }
      draw();
      syncJSON();
    },
    { signal },
  );
  map.addEventListener(
    "lostpointercapture",
    (event) => {
      if (event.pointerId === drag?.pointer) drag = null;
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
        if (vertex !== null && Number.isFinite(input.valueAsNumber)) {
          const points = current();
          writePoints(
            points.with(vertex, points[vertex].with(axis, input.valueAsNumber)),
          );
          syncJSON();
        }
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
      syncJSON();
    },
    { signal },
  );
  remove.addEventListener(
    "click",
    () => {
      current().splice(vertex, 1);
      vertex = null;
      draw();
      syncJSON();
    },
    { signal },
  );
  find("finish").addEventListener(
    "click",
    () => {
      drawing = false;
      status.textContent = "Crosswalk added to the draft.";
      draw();
      syncJSON();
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
      selectedEdge = null;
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
      selectedEdge = null;
      status.textContent = "Restored the published geometry.";
      populate();
    },
    { signal },
  );
  find("capture").addEventListener(
    "click",
    () => {
      if (json.value !== syncedJSON) {
        status.textContent = "Apply the segment JSON before downloading.";
        return;
      }
      if (
        !validRing(draft.scoring) ||
        draft.crosswalks.some(({ points }) => !validRing(points))
      ) {
        status.textContent =
          "Each outline needs three or more corners and edges that do not cross.";
        return;
      }
      try {
        paintFromSegments(paintSegments(marinaCrosswalkPaint(draft)));
      } catch (error) {
        status.textContent = error.message;
        return;
      }
      downloadMarinaGeometry(draft);
      status.textContent =
        "Downloaded the draft. Save the reviewed revision in Gerardus before publishing.";
    },
    { signal },
  );
  panel.addEventListener("toggle", drawPreview, { signal });
  populate();
  return () => controller.abort();
}
