import { sceneFade } from "./scene-fade.js";
import { SCENE_COLOURS } from "./scene-colours.js";
// Gerardus's street geometry in a scene: kerbs, walls, roofs, trees, and registered
// ground, as Gerardus measured or inferred them, drawn in the
// scene's own sensor frame.
//
// tools/s2-archive/scene-vectors.py writes the file, placing each feature by
// the inverse of the site's accepted pose, so it arrives in the same frame as
// the points and boxes and the player only maps it to three.js axes. A scene
// without an accepted pose has no file, and the player draws nothing extra.
//
// Everything here is drawn as thin lines and faint fills under the boxes: the
// geometry is context for the traffic, and should lose every contrast fight
// with it. The geometry is built as plain arrays first (vectorLayers), so it
// can be tested under Node without WebGL.

import * as THREE from "../vendor/three/three.module.js";
import { horizonBasis } from "./scene-horizon.js";
import {
  savedLaneStrokes,
  savedLaneStyleEnabled,
  isSavedTravelLane,
} from "./scene-lane-markings.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";
import { LANE_CLEARANCE_M } from "./scene-road-alignment.js";

/**
 * How each layer is drawn. Colours avoid the class colours (vehicle red,
 * cycle blue, walking green, bird purple), so a wall never reads as a road
 * user. `fill` is the opacity of a polygon's face, `line` of its edges.
 */
export const VECTOR_STYLE = {
  street_use: {
    label: "saved inferred travel lanes",
    colour: 0x4ce4ea,
    line: 0.75,
    lift: 0.08,
  },
  lane_proposals: {
    label: "proposed travel lanes",
    colour: 0xb69aff,
    line: 0.65,
    lift: 0.1,
  },
  trees: {
    label: "trees",
    colour: SCENE_COLOURS.treeCrown,
    fill: 0.16,
    line: 0.75,
  },
  city_streets: { label: "street centrelines", colour: 0x56656e, line: 0.4 },
  footprints: {
    label: "building footprints",
    colour: SCENE_COLOURS.buildingOutline,
    line: 0.35,
  },
  observed: {
    label: "kerbs",
    colour: SCENE_COLOURS.kerb,
    line: 0.75,
    lift: 0.06,
  },
  box_walls: {
    label: "building walls",
    colour: SCENE_COLOURS.buildingWall,
    edge: SCENE_COLOURS.buildingOutline,
    fill: 0.1,
    line: 0.44,
  },
  wall_surfaces: {
    label: "building walls",
    colour: SCENE_COLOURS.buildingWall,
    edge: SCENE_COLOURS.buildingOutline,
    fill: 0.1,
    line: 0.44,
  },
  roof_planes: {
    label: "roof planes",
    colour: SCENE_COLOURS.buildingRoof,
    edge: SCENE_COLOURS.buildingOutline,
    fill: 0.12,
    line: 0.46,
  },
};

const toScene = (p) => [toSceneX(p[0]), toSceneY(p[2] ?? 0), toSceneZ(p[1])];

const hiddenLaneGuide = "street_use:occluded";

function liftReviewedLane(p, { up }) {
  return [
    p[0] + up[0] * LANE_CLEARANCE_M,
    p[1] - up[2] * LANE_CLEARANCE_M,
    (p[2] ?? 0) + up[1] * LANE_CLEARANCE_M,
  ];
}

/** A ring without its closing repeat. */
function openRing(ring) {
  if (ring.length > 1) {
    const a = ring[0];
    const b = ring[ring.length - 1];
    if (a[0] === b[0] && a[1] === b[1] && (a[2] ?? 0) === (b[2] ?? 0)) {
      return ring.slice(0, -1);
    }
  }
  return ring;
}

/** A ring's normal by Newell's method, in the sensor frame. */
export function ringNormal(ring) {
  const n = [0, 0, 0];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const az = a[2] ?? 0;
    const bz = b[2] ?? 0;
    n[0] += (a[1] - b[1]) * (az + bz);
    n[1] += (az - bz) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}

/**
 * Triangulates a planar polygon in 3D, flat or upright: it is projected onto
 * the coordinate plane it faces most squarely and cut into triangles there.
 * Returns indices over the outer ring's vertices, then each hole's.
 */
export function triangulatePolygon(outer, holes = []) {
  if (outer.length < 3) return [];
  const n = ringNormal(outer);
  const a = n.map(Math.abs);
  if (a[0] + a[1] + a[2] < 1e-9) return [];
  const drop = a[2] >= a[0] && a[2] >= a[1] ? 2 : a[0] >= a[1] ? 0 : 1;
  const [u, v] = drop === 2 ? [0, 1] : drop === 0 ? [1, 2] : [2, 0];
  const flat = (ring) => ring.map((p) => new THREE.Vector2(p[u], p[v] ?? 0));
  const faces = THREE.ShapeUtils.triangulateShape(flat(outer), holes.map(flat));
  return faces.flat();
}

function pushSegments(out, points, closed) {
  for (let i = 0; i + 1 < points.length; i++)
    out.push(points[i], points[i + 1]);
  if (closed && points.length > 2)
    out.push(points[points.length - 1], points[0]);
}

function lifted(p, lift) {
  return lift ? [p[0], p[1], (p[2] ?? 0) + lift] : p;
}

/** Infer trunk and crown along registered gravity, retaining the measured base. */
function treeGeometry(destination, points, props, basis) {
  if (!points.length) return;
  // Construct in the level frame; convert every generated vertex back to the
  // sensor frame before the shared renderer maps it to three.js axes.
  const level = (p) => {
    const q = basis.toLevel(toScene(p));
    return [q[0], q[2], q[1]];
  };
  points = points.map(level);
  const layer = { segments: [], positions: [], indices: [] };
  const a = points[0],
    b = points[points.length - 1];
  const [base, top] = (a[2] ?? 0) <= (b[2] ?? 0) ? [a, b] : [b, a];
  const r = props.crown_radius_m > 0 ? props.crown_radius_m : 2;
  const z0 = base[2] ?? 0;
  const bottom = Number.isFinite(props.crown_base_m)
    ? z0 + props.crown_base_m
    : (top[2] ?? z0);
  const crownTop = Number.isFinite(props.height_m)
    ? z0 + props.height_m
    : bottom + 2 * r;
  const half = Math.max(0, (crownTop - bottom) / 2);
  const mid = bottom + half;
  const centre = props.crown_centre_sensor_m;
  const [cx, cy] =
    Array.isArray(centre) &&
    centre.length === 3 &&
    centre.every(Number.isFinite)
      ? level(centre)
      : base;
  const trunk = [base, top];
  const trunkRadius = props.dbh_m / 2;
  if (Number.isFinite(trunkRadius) && trunkRadius > 0) {
    const rings = trunk.map((p) =>
      Array.from({ length: 8 }, (_, i) => {
        const angle = (i * Math.PI) / 4;
        return [
          p[0] + trunkRadius * Math.cos(angle),
          p[1] + trunkRadius * Math.sin(angle),
          p[2],
        ];
      }),
    );
    for (const ring of rings) pushSegments(trunk, ring, true);
    for (let i = 0; i < 8; i += 2) trunk.push(rings[0][i], rings[1][i]);
  }
  const start = layer.positions.length;
  const rows = 10,
    columns = 20;
  for (let j = 0; j <= rows; j++) {
    const latitude = (j / rows) * Math.PI;
    for (let i = 0; i < columns; i++) {
      const longitude = (i / columns) * 2 * Math.PI;
      layer.positions.push([
        cx + r * Math.sin(latitude) * Math.cos(longitude),
        cy + r * Math.sin(latitude) * Math.sin(longitude),
        mid + half * Math.cos(latitude),
      ]);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const a = start + j * columns + i,
        b = start + j * columns + ((i + 1) % columns);
      layer.indices.push(a, a + columns, b, b, a + columns, b + columns);
    }
  }
  // Three restrained crown rings keep its extent legible without a dense wire mesh.
  for (const plane of [0, 1, 2]) {
    const ring = [];
    for (let i = 0; i < columns; i++) {
      const t = (i / columns) * 2 * Math.PI;
      ring.push(
        plane === 0
          ? [cx + r * Math.cos(t), cy + r * Math.sin(t), mid]
          : plane === 1
            ? [cx + r * Math.cos(t), cy, mid + half * Math.sin(t)]
            : [cx, cy + r * Math.cos(t), mid + half * Math.sin(t)],
      );
    }
    pushSegments(layer.segments, ring, true);
  }
  const sensor = (p) => {
    const q = basis.fromLevel([p[0], p[2], p[1]]);
    return [q[0], -q[2], q[1]];
  };
  const offset = destination.positions.length;
  destination.segments.push(...layer.segments.map(sensor));
  destination.trunks.push(...trunk.map(sensor));
  destination.positions.push(...layer.positions.map(sensor));
  destination.indices.push(...layer.indices.map((i) => i + offset));
}

function polygonsOf(geometry) {
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

function linesOf(geometry) {
  if (geometry.type === "LineString") return [geometry.coordinates];
  if (geometry.type === "MultiLineString") return geometry.coordinates;
  return [];
}

/**
 * The geometry of each layer the file carries, in three.js scene axes:
 * `lines` as segment pairs for a LineSegments, `fill` as triangles for a
 * Mesh where the layer fills its polygons. Layers come in the file's order.
 */
export function vectorLayers(collection) {
  const layers = new Map();
  const styledLanes = savedLaneStyleEnabled(collection);
  const basis = horizonBasis(collection?.placement?.up_sensor);
  for (const f of collection?.features ?? []) {
    const props = f.properties ?? {};
    const style = VECTOR_STYLE[props.layer];
    if (!style || !f.geometry) continue;
    if (styledLanes && isSavedTravelLane(f)) continue;
    if (props.layer === "observed" && props.kind === "facade") continue;
    if (
      props.layer === "footprints" &&
      collection.features.some((f) =>
        ["wall_surfaces", "box_walls"].includes(f.properties?.layer),
      )
    )
      continue;
    let layer = layers.get(props.layer);
    if (!layer) {
      layer = {
        layer: props.layer,
        style,
        segments: [],
        trunks: [],
        positions: [],
        indices: [],
        count: 0,
      };
      layers.set(props.layer, layer);
    }
    layer.count++;
    const lift = style.lift ?? 0;
    if (props.layer === "trees") {
      treeGeometry(layer, linesOf(f.geometry)[0] ?? [], props, basis);
      continue;
    }

    for (const line of linesOf(f.geometry)) {
      pushSegments(
        layer.segments,
        line.map((p) => lifted(p, lift)),
        false,
      );
    }
    for (const rings of polygonsOf(f.geometry)) {
      const [outer, ...holes] = rings.map((r) =>
        openRing(r).map((p) => lifted(p, lift)),
      );
      if (!outer || outer.length < 3) continue;
      pushSegments(layer.segments, outer, true);
      for (const h of holes) pushSegments(layer.segments, h, true);
      if (!style.fill) continue;
      const start = layer.positions.length;
      const tris = triangulatePolygon(outer, holes);
      for (const p of [outer, ...holes].flat()) layer.positions.push(p);
      for (const i of tris) layer.indices.push(start + i);
    }
  }
  return [...layers.values()].map((l) => ({
    layer: l.layer,
    style: l.style,
    count: l.count,
    lines: Float32Array.from(l.segments.flatMap(toScene)),
    trunks: Float32Array.from(l.trunks.flatMap(toScene)),
    fill: l.indices.length
      ? {
          positions: Float32Array.from(l.positions.flatMap(toScene)),
          indices: Uint32Array.from(l.indices),
        }
      : null,
  }));
}

/** White paint strokes in sensor metres, sampled along the survey surface. */
export function createCrosswalkPaint(strokes, heightAt) {
  const positions = [];
  const indices = [];
  for (const [x0, y0, x1, y1, width] of strokes) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.hypot(dx, dy);
    if (!length || width <= 0) continue;
    const acrossX = (-dy / length) * width * 0.5;
    const acrossY = (dx / length) * width * 0.5;
    const steps = Math.ceil(length);
    for (let i = 0; i <= steps; i++) {
      const x = x0 + (dx * i) / steps;
      const y = y0 + (dy * i) / steps;
      const start = positions.length / 3;
      for (const side of [-1, 1]) {
        const sx = x + side * acrossX;
        const sy = y + side * acrossY;
        positions.push(toSceneX(sx), heightAt(sx, sy) + 0.06, toSceneZ(sy));
      }
      if (i > 0) {
        indices.push(start - 2, start - 1, start, start - 1, start + 1, start);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mesh.name = "crosswalk-paint";
  return mesh;
}

/**
 * A group holding every layer's lines and fills. Fills are drawn before the
 * boxes and write no depth, so a wall never hides a car behind it; lines
 * test depth against nothing but each other for the same reason.
 */
export function createVectorGroup(
  collection,
  { publicSurvey = false, wireframe = false } = {},
) {
  if (publicSurvey) {
    // Basemap centrelines connect street-network nodes. Keep them out of the
    // public replay, where their junction arms can be mistaken for lanes.
    collection = {
      ...collection,
      features: collection.features.filter(
        ({ properties }) =>
          properties?.layer !== "city_streets" &&
          properties?.layer !== "lane_proposals",
      ),
    };
  }
  const group = new THREE.Group();
  group.name = "vectors";
  for (const l of vectorLayers(collection)) {
    if (l.fill && !wireframe) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.BufferAttribute(l.fill.positions, 3),
      );
      geo.setIndex(new THREE.BufferAttribute(l.fill.indices, 1));
      const mesh = new THREE.Mesh(
        geo,
        sceneFade(
          new THREE.MeshBasicMaterial({
            color: l.style.colour,
            transparent: true,
            opacity: l.style.fill,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        ),
      );
      mesh.name = `${l.layer}:fill`;
      mesh.renderOrder = -2;
      group.add(mesh);
    }
    for (const [kind, positions, colour] of [
      ["lines", l.lines, l.style.edge ?? l.style.colour],
      ["trunks", l.trunks, SCENE_COLOURS.treeTrunk],
    ]) {
      if (!positions.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const lines = new THREE.LineSegments(
        geo,
        sceneFade(
          new THREE.LineBasicMaterial({
            color: colour,
            transparent: true,
            opacity: l.style.line,
            depthWrite: false,
          }),
        ),
      );
      lines.name = `${l.layer}:${kind}`;
      lines.renderOrder = -1;
      group.add(lines);
    }
  }
  for (const { kind, colour, positions } of savedLaneStrokes(collection)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const marks = new THREE.Mesh(
      geo,
      sceneFade(
        new THREE.MeshBasicMaterial({
          color: colour,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    marks.name = `street_use:${kind}`;
    marks.renderOrder = kind === "chevrons" ? -0.25 : -0.5;
    group.add(marks);
  }
  const saved = collection.surfaceAligned
    ? collection.features.filter(isSavedTravelLane)
    : [];
  if (saved.length)
    group.add(
      createHiddenLaneGuide(
        saved,
        horizonBasis(collection.placement?.up_sensor),
      ),
    );
  return group;
}

function createHiddenLaneGuide(features, basis) {
  const segments = [];
  for (const { geometry } of features)
    pushSegments(
      segments,
      geometry.coordinates.map((p) => liftReviewedLane(p, basis)),
      false,
    );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(segments.flatMap(toScene), 3),
  );
  // The dashed guide renders only where another surface wins the depth test.
  // The solid lane lines retain their normal depth and position.
  const guide = new THREE.LineSegments(
    geometry,
    new THREE.LineDashedMaterial({
      color: VECTOR_STYLE.street_use.colour,
      dashSize: 0.9,
      gapSize: 0.45,
      transparent: true,
      opacity: 0.9,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  guide.computeLineDistances();
  guide.name = hiddenLaneGuide;
  guide.renderOrder = 0;
  guide.visible = false;
  return guide;
}

/** Ground at its registered heights, independent of the street-geometry switch. */
export function createGroundGroup(collection) {
  const group = new THREE.Group();
  group.name = "ground";
  const ground = collection?.ground;
  if (!ground?.indices?.length) return group;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(
      Float32Array.from(ground.positions.flatMap(toScene)),
      3,
    ),
  );
  geometry.setIndex(ground.indices);
  const mesh = new THREE.Mesh(
    geometry,
    sceneFade(
      new THREE.MeshBasicMaterial({
        color: 0x1c2b32,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  mesh.renderOrder = -4;
  group.add(mesh);
  const wire = new THREE.LineSegments(
    new THREE.WireframeGeometry(geometry),
    sceneFade(
      new THREE.LineBasicMaterial({
        color: 0x2c4049,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    ),
  );
  wire.renderOrder = -3;
  group.add(wire);
  return group;
}

/** Reads a vectors file, gzipped or not; null when the scene has none. */
export async function loadVectors(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const raw = new Uint8Array(await res.arrayBuffer());
  const isGzip = raw.length > 1 && raw[0] === 0x1f && raw[1] === 0x8b;
  const text = isGzip
    ? await new Response(
        new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip")),
      ).text()
    : new TextDecoder().decode(raw);
  const collection = JSON.parse(text);
  if (
    !Array.isArray(collection.features) ||
    (collection.features.length === 0 && !collection.ground?.indices?.length)
  )
    return null;
  return collection;
}
