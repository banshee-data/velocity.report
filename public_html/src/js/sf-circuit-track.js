import {
  BoxGeometry,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  BufferGeometry,
  Float32BufferAttribute,
  DoubleSide,
} from "../vendor/three/three.module.js";
import { SCENE_COLOURS } from "./scene-colours.js";

export const circuitHalfWidth = 14;

function direction(from, to) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length, length };
}

function offset(point, forward, side, distance, lateral = 0) {
  return {
    x: point.x + forward.x * distance + side.x * lateral,
    y: point.y + forward.y * distance + side.y * lateral,
  };
}

export function circuitTrack(points, solidTurns) {
  const legs = points.map((from, index) => {
    const to = points[(index + 1) % points.length];
    const forward = direction(from, to);
    return { from, to, forward, side: { x: -forward.y, y: forward.x } };
  });
  const barriers = [];
  const cones = [];
  for (const [index, { from, forward, side }] of legs.entries()) {
    const incoming = legs[(index + legs.length - 1) % legs.length];
    const cross =
      incoming.forward.x * forward.y - incoming.forward.y * forward.x;
    if (!solidTurns || Math.abs(cross) < 0.45) {
      for (const lateral of [-4, 4])
        for (const distance of [-4, 4])
          cones.push(offset(from, forward, side, distance, lateral));
      continue;
    }
    // Close the two unused arms. Place each barrier beyond the junction,
    // leaving the approach and the selected exit open in both directions.
    const back = { x: -incoming.forward.x, y: -incoming.forward.y };
    barriers.push({
      a: offset(from, back, forward, 10, 6.8),
      b: offset(from, back, forward, 6.8, 10),
    });
    for (const [unused, perpendicular] of [
      [incoming.forward, incoming.side],
      [{ x: -forward.x, y: -forward.y }, side],
    ]) {
      barriers.push({
        a: offset(from, unused, perpendicular, 10, -8),
        b: offset(from, unused, perpendicular, 10, 8),
      });
    }
  }
  return { legs, barriers, cones };
}

function segmentDistance(point, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const along = Math.max(
    0,
    Math.min(
      1,
      ((point.x - a.x) * vx + (point.y - a.y) * vy) / (vx * vx + vy * vy),
    ),
  );
  return Math.hypot(point.x - a.x - along * vx, point.y - a.y - along * vy);
}

export function hitsCircuitBarrier(barriers, before, after) {
  // A physics tick is much shorter than this clearance, including at top
  // speed. Let a car touching the barrier back away from it.
  return barriers.some(({ a, b }) => {
    const distance = segmentDistance(after, a, b);
    return distance < 1.65 && distance < segmentDistance(before, a, b);
  });
}

export function circuitScenery(track) {
  const group = new Group();
  const guide = new Mesh(
    new BufferGeometry(),
    new MeshBasicMaterial({
      color: SCENE_COLOURS.circuitTrack,
      side: DoubleSide,
    }),
  );
  group.add(guide);
  const barrierMaterial = new MeshLambertMaterial({
    color: SCENE_COLOURS.kerb,
  });
  const barriers = track.barriers.map(({ a, b }) => {
    const mesh = new Mesh(
      new BoxGeometry(Math.hypot(b.x - a.x, b.y - a.y), 0.9, 0.6),
      barrierMaterial,
    );
    mesh.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
    group.add(mesh);
    return { mesh, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  });
  const coneGeometry = new ConeGeometry(0.28, 0.72, 8);
  const coneMaterial = new MeshLambertMaterial({
    color: SCENE_COLOURS.circuitCone,
  });
  const cones = track.cones.map(({ x, y }) => {
    const mesh = new Mesh(coneGeometry, coneMaterial);
    group.add(mesh);
    return { mesh, x, y };
  });
  for (const { mesh } of [...barriers, ...cones]) mesh.visible = false;
  return {
    group,
    update(heightAt) {
      for (const { mesh, x, y } of [...barriers, ...cones]) {
        const height = heightAt(x, y);
        mesh.visible = height !== null;
        if (mesh.visible) mesh.position.set(x, height + 0.36, -y);
      }
      const vertices = [];
      for (const { from, forward, side } of track.legs) {
        // Two dashed guides sit inside the swept road corridor. Sample the
        // terrain at each end so the strips follow road grade.
        for (let s = 5; s + 2 < forward.length - 4; s += 4) {
          for (const lateral of [-3.6, 3.6]) {
            const positions = [
              offset(from, forward, side, s, lateral),
              offset(from, forward, side, s, lateral + 0.26),
              offset(from, forward, side, s + 2, lateral),
              offset(from, forward, side, s + 2, lateral + 0.26),
            ].map(({ x, y }) => [x, heightAt(x, y), -y]);
            if (positions.some(([, y]) => y === null)) continue;
            for (const i of [0, 1, 2, 2, 1, 3]) {
              const [x, y, z] = positions[i];
              vertices.push(x, y + 0.13, z);
            }
          }
        }
      }
      guide.geometry.dispose();
      guide.geometry = new BufferGeometry();
      guide.geometry.setAttribute(
        "position",
        new Float32BufferAttribute(vertices, 3),
      );
    },
  };
}

export function drawCircuitMap(canvas, points, leg, car, failed = false) {
  if (points.length < 2) return;
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs);
  const minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const scale = Math.min(
    (width - 36) / Math.max(1, maxX - minX),
    (height - 36) / Math.max(1, maxY - minY),
  );
  const project = ({ x, y }) => [
    width / 2 + (x - (minX + maxX) / 2) * scale,
    height / 2 - (y - (minY + maxY) / 2) * scale,
  ];
  const line = (a, b, colour, weight) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  };
  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = "round";
  const current = Math.max(0, Math.min(leg, points.length - 1));
  const a = points[current],
    b = points[(current + 1) % points.length];
  const forward = direction(a, b);
  for (const [index, p] of points.entries()) {
    const to = points[(index + 1) % points.length];
    line(
      project(p),
      project(to),
      index < leg ? "#55c793" : "#73929e",
      index < leg ? 5 : 3,
    );
  }
  if (leg < points.length) {
    line(project(a), project(b), failed ? "#ff6059" : "#fbbf24", 5);
    if (car) {
      const progress = Math.max(
        0,
        Math.min(
          forward.length,
          (car.x - a.x) * forward.x + (car.y - a.y) * forward.y,
        ),
      );
      line(
        project(a),
        project({
          x: a.x + forward.x * progress,
          y: a.y + forward.y * progress,
        }),
        "#55c793",
        5,
      );
    }
    const [sx, sy] = project(a),
      [ex, ey] = project(b);
    const angle = Math.atan2(ey - sy, ex - sx);
    const tip = [(sx + ex) / 2, (sy + ey) / 2];
    for (const delta of [-0.58, 0.58])
      line(
        tip,
        [
          tip[0] - 9 * Math.cos(angle + delta),
          tip[1] - 9 * Math.sin(angle + delta),
        ],
        "#fff",
        2,
      );
  }
  ctx.fillStyle = "#fff";
  ctx.fillRect(...project(points[0]).map((coordinate) => coordinate - 3), 6, 6);
  if (car) {
    const [x, y] = project(car);
    ctx.beginPath();
    ctx.arc(
      Math.max(5, Math.min(width - 5, x)),
      Math.max(5, Math.min(height - 5, y)),
      5,
      0,
      2 * Math.PI,
    );
    ctx.fillStyle = failed ? "#ff6059" : "#fff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#101923";
    ctx.stroke();
  }
}
