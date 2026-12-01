import * as THREE from "../vendor/three/three.module.js";
import { SCENE_COLOURS } from "./scene-colours.js";
import { readGeoJSONResponse } from "./scene-geojson.js";
import { cityLines, cityXY } from "./survey-picker-model.js";

export async function loadCoastline(url, signal) {
  if (!url) return [];
  try {
    const geo = await readGeoJSONResponse(await fetch(url, { signal }));
    return cityLines(geo);
  } catch {
    return [];
  }
}

function drawLines(scene, lines, color) {
  const vertices = [];
  for (const line of lines) {
    let previous;
    for (const [lon, lat] of line) {
      const { x, y } = cityXY(lat, lon);
      const point = [x, 1, -y];
      if (previous) vertices.push(...previous, ...point);
      previous = point;
    }
  }
  if (!vertices.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  scene.add(
    new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color })),
  );
}

// Coastline and streets are local geometry. The map never activates a provider.
export function createSurveyCity(coastlineURL, signal, arterialsURL) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_COLOURS.canvas);
  scene.fog = new THREE.Fog(scene.background, 9000, 24000);
  const grid = new THREE.GridHelper(24000, 48, 0x1a2f3b, 0x122029);
  scene.add(grid);
  const ready = Promise.all([
    loadCoastline(coastlineURL, signal).then((lines) => {
      if (!signal?.aborted) drawLines(scene, lines, 0x3a5a6a);
    }),
    loadCoastline(arterialsURL, signal).then((lines) => {
      if (!signal?.aborted) drawLines(scene, lines, 0x304c5b);
    }),
  ]);
  return { scene, ready };
}
