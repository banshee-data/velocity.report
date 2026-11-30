import * as THREE from "../vendor/three/three.module.js";
import { SCENE_COLOURS } from "./scene-colours.js";
import { readGeoJSONResponse } from "./scene-map.js";
import { cityXY } from "./survey-picker-model.js";

export async function loadCoastline(url, signal) {
  if (!url) return [];
  try {
    const geo = await readGeoJSONResponse(await fetch(url, { signal }));
    const rings = [];
    for (const f of geo.features ?? []) {
      const g = f.geometry;
      if (!g) continue;
      const polys =
        g.type === "Polygon"
          ? [g.coordinates]
          : g.type === "MultiPolygon"
            ? g.coordinates
            : g.type === "LineString"
              ? [[g.coordinates]]
              : g.type === "MultiLineString"
                ? [g.coordinates]
                : [];
      for (const poly of polys) for (const ring of poly) rings.push(ring);
    }
    return rings;
  } catch {
    return [];
  }
}

// The picker and the playlist flight share the same independently published
// city grid and coastline. The map never activates a scenery provider.
export function createSurveyCity(coastlineURL, signal) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_COLOURS.canvas);
  scene.fog = new THREE.Fog(scene.background, 9000, 24000);
  const grid = new THREE.GridHelper(24000, 48, 0x1a2f3b, 0x122029);
  scene.add(grid);
  const coast = new THREE.Group();
  scene.add(coast);
  const ready = loadCoastline(coastlineURL, signal).then((rings) => {
    if (signal?.aborted || !rings.length) return;
    const material = new THREE.LineBasicMaterial({ color: 0x3a5a6a });
    for (const ring of rings) {
      const points = ring.map(([lon, lat]) => {
        const { x, y } = cityXY(lat, lon);
        return new THREE.Vector3(x, 1, -y);
      });
      coast.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(points),
          material,
        ),
      );
    }
  });
  return { scene, ready };
}
