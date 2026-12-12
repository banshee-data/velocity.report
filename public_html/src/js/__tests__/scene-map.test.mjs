import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { clipVoronoiCell } from "../scene-map.js";
import { readGeoJSONResponse } from "../scene-geojson.js";

test("Voronoi cells cover the frame and divide nearest points at their bisector", () => {
  const bounds = { min: { x: 0, y: 0 }, max: { x: 100, y: 80 } };
  const points = [
    { x: 25, y: 40 },
    { x: 75, y: 40 },
  ];
  const left = clipVoronoiCell(points[0], points, bounds);
  const right = clipVoronoiCell(points[1], points, bounds);
  assert.ok(left.every(([x]) => x <= 50 + 1e-7));
  assert.ok(right.every(([x]) => x >= 50 - 1e-7));
  const area = (polygon) =>
    Math.abs(
      polygon.reduce((sum, point, index) => {
        const next = polygon[(index + 1) % polygon.length];
        return sum + point[0] * next[1] - next[0] * point[1];
      }, 0) / 2,
    );
  assert.equal(area(left) + area(right), 8000);
});

test("Voronoi handles dozens of coincident and nearby sites", () => {
  const bounds = { min: { x: 0, y: 0 }, max: { x: 1000, y: 1000 } };
  const points = Array.from({ length: 48 }, (_, index) => ({
    x: index < 2 ? 500 : 100 + (index % 8) * 100,
    y: index < 2 ? 500 : 100 + Math.floor(index / 8) * 120,
  }));
  for (const point of points) {
    const polygon = clipVoronoiCell(point, points, bounds);
    assert.ok(polygon.length >= 3);
    assert.ok(
      polygon.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)),
    );
  }
});

test("coastline reader accepts opaque gzip and host-decompressed GeoJSON", async () => {
  const geojson = JSON.stringify({ type: "FeatureCollection", features: [] });
  const compressed = new Response(gzipSync(geojson));
  const expanded = new Response(geojson);
  assert.deepEqual(await readGeoJSONResponse(compressed), JSON.parse(geojson));
  assert.deepEqual(await readGeoJSONResponse(expanded), JSON.parse(geojson));
});
