// Tests for the street-geometry layer of the scene player. The geometry is
// plain arrays and three.js objects with no renderer, so it runs under Node.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { horizonBasis } from "../scene-horizon.js";

import {
  createCrosswalkHeight,
  createCrosswalkPaint,
  createGroundGroup,
  createVectorGroup,
  loadVectors,
  ringNormal,
  setRoadMarkingsOverImagery,
  triangulatePolygon,
  vectorLayers,
} from "../scene-vectors.js";

const feature = (layer, geometry, props = {}) => ({
  type: "Feature",
  geometry,
  properties: { layer, kind: "", evidence_status: "observed", ...props },
});

const square = (z = -2.5) => [
  [0, 0, z],
  [4, 0, z],
  [4, 2, z],
  [0, 2, z],
  [0, 0, z],
];

test("crosswalks keep sensor XY and sample the tilted road under both edges", () => {
  // The road is z = 0.16 y + 0.05 x. Its height changes along and across
  // the stripe, and the sensor's flat ground estimate lies well below it.
  const height = createCrosswalkHeight({
    positions: [
      [0, 0, 0],
      [8, 0, 0.4],
      [8, 10, 2],
      [0, 10, 1.6],
    ],
    indices: [0, 1, 2, 0, 2, 3],
  });
  const paint = createCrosswalkPaint(
    [[1, 4, 7, 4, 0.6]],
    (x, y) => height(x, y) ?? -5.47,
  );
  const points = paint.geometry.getAttribute("position");
  assert.equal(points.count, 14);
  for (let i = 0; i < points.count; ++i) {
    const x = 1 + Math.floor(i / 2);
    const y = i % 2 ? 4.3 : 3.7;
    assert.equal(points.getX(i), x);
    assert.ok(Math.abs(points.getZ(i) + y) < 1e-6);
    assert.ok(Math.abs(points.getY(i) - (0.16 * y + 0.05 * x + 0.06)) < 1e-6);
  }
  assert.equal(height(0, 0), 0);
  assert.equal(height(4, -2), null);
  assert.equal(createCrosswalkHeight(null)(0, 0), null);
  paint.geometry.dispose();
  paint.material.dispose();
});

test("crosswalk strokes keep their width and follow the ground between endpoints", () => {
  const mesh = createCrosswalkPaint([[0, 0, 3, 0, 1]], (x, y) => x + y);
  const points = mesh.geometry.getAttribute("position");
  assert.equal(mesh.material.color.getHex(), 0xffffff);
  assert.equal(mesh.material.depthTest, true);
  assert.equal(mesh.geometry.index.count, 18);
  assert.equal(points.count, 8);
  assert.deepEqual(
    [points.getX(2), points.getZ(2), points.getZ(3)],
    [1, 0.5, -0.5],
  );
  assert.ok(Math.abs(points.getY(2) - 0.56) < 1e-6);
  assert.ok(Math.abs(points.getY(3) - 1.56) < 1e-6);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("lane lines, arrows and crossing paint can draw over imagery at their surveyed positions", () => {
  const collection = {
    placement: { heading_deg: 0 },
    features: [
      feature(
        "street_use",
        {
          type: "LineString",
          coordinates: [
            [0, 0, 0],
            [0, 20, 0],
          ],
        },
        {
          kind: "travel_lane",
          evidence_status: "inferred",
          street: "TEST",
          bearing_deg: "0",
        },
      ),
    ],
  };
  const vectors = createVectorGroup(collection, { publicSurvey: true });
  const wireframe = createVectorGroup(collection, {
    publicSurvey: true,
    wireframe: true,
  });
  for (const mark of vectors.children) {
    const original = wireframe.getObjectByName(mark.name);
    assert.equal(mark.material.opacity, 1);
    assert.equal(original.material.opacity, 0.9);
    assert.notEqual(
      mark.material.color.getHex(),
      original.material.color.getHex(),
    );
    assert.deepEqual(
      mark.geometry.attributes.position.array,
      original.geometry.attributes.position.array,
    );
    original.geometry.dispose();
    original.material.dispose();
  }
  const paint = createCrosswalkPaint([[0, 0, 3, 0, 1]], () => 0);
  const marks = [...vectors.children, paint];
  assert.ok(marks.some(({ name }) => name === "street_use:chevrons"));
  const positions = marks.map((mark) =>
    Array.from(mark.geometry.attributes.position.array),
  );
  setRoadMarkingsOverImagery(marks, true);
  for (const [i, mark] of marks.entries()) {
    assert.equal(mark.material.depthTest, false, mark.name);
    assert.equal(mark.material.depthWrite, false, mark.name);
    assert.equal(mark.material.transparent, true, mark.name);
    assert.ok(mark.renderOrder < 0);
    assert.deepEqual(
      Array.from(mark.geometry.attributes.position.array),
      positions[i],
    );
  }
  setRoadMarkingsOverImagery(marks, false);
  for (const mark of marks) {
    assert.equal(mark.material.depthTest, true, mark.name);
    mark.geometry.dispose();
    mark.material.dispose();
  }
});

describe("vectorLayers", () => {
  test("maps the sensor frame to three.js axes: east x, up y, north -z", () => {
    const [l] = vectorLayers({
      features: [
        feature("city_streets", {
          type: "LineString",
          coordinates: [
            [1, 2, 3],
            [4, 5, 6],
          ],
        }),
      ],
    });
    assert.deepEqual(Array.from(l.lines), [1, 3, -2, 4, 6, -5]);
  });

  test("outlines a polygon once, without its closing repeat, and fills a filled layer", () => {
    const [l] = vectorLayers({
      features: [
        feature("wall_surfaces", { type: "Polygon", coordinates: [square()] }),
      ],
    });
    // Four edges, two endpoints each, three numbers per endpoint.
    assert.equal(l.lines.length, 4 * 2 * 3);
    assert.equal(l.fill.positions.length, 4 * 3);
    assert.equal(l.fill.indices.length, 2 * 3);
  });

  test("omits experimental layers even in old exports, retaining street lines", () => {
    const geometry = {
      type: "LineString",
      coordinates: [
        [0, 0, 0],
        [1, 1, 0],
      ],
    };
    assert.deepEqual(
      vectorLayers({
        features: ["lane_markings", "street_furniture", "city_streets"].map(
          (l) => feature(l, geometry),
        ),
      }).map((l) => l.layer),
      ["city_streets"],
    );
  });

  test("triangulates an upright wall in its own plane", () => {
    const wall = [
      [0, 5, -2.5],
      [6, 5, -2.5],
      [6, 5, 7],
      [3, 5, 9],
      [0, 5, 7],
    ];
    const n = ringNormal(wall);
    assert.ok(Math.abs(n[2]) < 1e-9, "a wall's normal is level");
    assert.equal(
      triangulatePolygon(wall).length,
      3 * 3,
      "a gable end is three triangles",
    );
    const [l] = vectorLayers({
      features: [
        feature("wall_surfaces", {
          type: "Polygon",
          coordinates: [[...wall, wall[0]]],
        }),
      ],
    });
    assert.equal(l.fill.indices.length, 9);
  });

  test("a polygon with no area is outlined but not filled", () => {
    const flat = [
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
      [0, 0, 0],
    ];
    const [l] = vectorLayers({
      features: [
        feature("wall_surfaces", { type: "Polygon", coordinates: [flat] }),
      ],
    });
    assert.equal(l.fill, null);
    assert.ok(l.lines.length > 0);
  });

  test("leaves out layers it has no style for", () => {
    const layers = vectorLayers({
      features: [
        feature("osm", {
          type: "LineString",
          coordinates: [
            [0, 0, 0],
            [1, 1, 0],
          ],
        }),
        feature(
          "observed",
          {
            type: "LineString",
            coordinates: [
              [0, 0, 0],
              [1, 1, 0],
            ],
          },
          { kind: "kerb" },
        ),
      ],
    });
    assert.deepEqual(
      layers.map((l) => l.layer),
      ["observed"],
    );
  });
});

describe("createVectorGroup", () => {
  test("the public replay draws saved lanes and kerbs without mapped junction arms or proposals", () => {
    const line = (coordinates) => ({ type: "LineString", coordinates });
    const collection = {
      features: [
        feature(
          "city_streets",
          line([
            [-10, -10, 0],
            [0, 0, 0],
            [10, 10, 0],
          ]),
        ),
        feature(
          "city_streets",
          line([
            [-10, 10, 0],
            [0, 0, 0],
            [10, -10, 0],
          ]),
        ),
        feature(
          "lane_proposals",
          line([
            [-8, 0, 0],
            [8, 0, 0],
          ]),
        ),
        feature(
          "street_use",
          line([
            [-8, 1, 0],
            [8, 1, 0],
          ]),
          { kind: "travel_lane" },
        ),
        feature(
          "observed",
          line([
            [-8, 3, 0],
            [8, 3, 0],
          ]),
          { kind: "kerb" },
        ),
      ],
    };
    assert.deepEqual(
      createVectorGroup(collection, { publicSurvey: true }).children.map(
        (child) => child.name,
      ),
      ["street_use:lines", "observed:lines"],
    );
    assert.ok(
      createVectorGroup(collection).getObjectByName("city_streets:lines"),
    );
  });

  test("draws fills and lines under the boxes, writing no depth", () => {
    const group = createVectorGroup({
      features: [
        feature("wall_surfaces", { type: "Polygon", coordinates: [square()] }),
      ],
    });
    const names = group.children.map((c) => c.name);
    assert.deepEqual(names, ["wall_surfaces:fill", "wall_surfaces:lines"]);
    for (const child of group.children) {
      assert.ok(child.renderOrder < 0);
      assert.equal(child.material.depthWrite, false);
      assert.equal(child.material.transparent, true);
    }
    assert.ok(group.children[0] instanceof THREE.Mesh);
    assert.ok(group.children[1] instanceof THREE.LineSegments);
  });
});

describe("loadVectors", () => {
  test("is null for a scene without the file", async () => {
    const saved = globalThis.fetch;
    globalThis.fetch = async () => new Response("", { status: 404 });
    try {
      assert.equal(await loadVectors("/missing"), null);
    } finally {
      globalThis.fetch = saved;
    }
  });

  test("keeps a crossing snapshot even after its last crossing is deleted", async () => {
    const saved = globalThis.fetch;
    const legacyEmpty = { type: "FeatureCollection", features: [] };
    const crossing = { paint: [[0, 0, 3, 0, 0.65]] };
    try {
      globalThis.fetch = async () => Response.json(legacyEmpty);
      assert.equal(await loadVectors("/vectors.geojson"), null);
      for (const crosswalks of [[crossing], []]) {
        const collection = { ...legacyEmpty, crosswalks };
        globalThis.fetch = async () => Response.json(collection);
        assert.deepEqual(await loadVectors("/vectors.geojson"), collection);
      }
    } finally {
      globalThis.fetch = saved;
    }
  });

  test("reads a gzipped file", async () => {
    const collection = {
      type: "FeatureCollection",
      features: [
        feature("city_streets", {
          type: "LineString",
          coordinates: [
            [0, 0, 0],
            [1, 0, 0],
          ],
        }),
      ],
    };
    const gz = await new Response(
      new Blob([JSON.stringify(collection)])
        .stream()
        .pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer();
    const saved = globalThis.fetch;
    globalThis.fetch = async () => new Response(gz, { status: 200 });
    try {
      let decoded;
      const got = await loadVectors("/vectors.geojson.gz", async (source) => {
        decoded = source;
      });
      assert.equal(decoded, JSON.stringify(collection));
      assert.equal(got.features.length, 1);
    } finally {
      globalThis.fetch = saved;
    }
  });
});

describe("registered ground", () => {
  test("keeps slope and sensor placement, without a synthetic fallback", () => {
    assert.equal(createGroundGroup(null).children.length, 0);
    const g = createGroundGroup({
      ground: {
        positions: [
          [10, 20, -3],
          [11, 20, -2],
          [10, 21, -3],
        ],
        indices: [0, 1, 2],
      },
    });
    assert.deepEqual(
      Array.from(g.children[0].geometry.attributes.position.array),
      [10, -3, -20, 11, -2, -20, 10, -3, -21],
    );
    assert.deepEqual(g.position.toArray(), [0, 0, 0]);
    assert.equal(g.children.length, 2);
  });
  test("footprints are mask data when full walls are present", () => {
    const geometry = { type: "Polygon", coordinates: [square()] };
    assert.deepEqual(
      vectorLayers({
        features: [
          feature("footprints", geometry),
          feature("wall_surfaces", geometry),
        ],
      }).map((l) => l.layer),
      ["wall_surfaces"],
    );
  });
});

describe("public trees and buildings", () => {
  test("omits registered facade patches while retaining building context", () => {
    const geometry = { type: "Polygon", coordinates: [square()] };
    const layers = vectorLayers({
      features: [
        feature("wall_planes", geometry),
        feature("observed", geometry, { kind: "facade" }),
        feature("wall_surfaces", geometry),
      ],
    });
    assert.deepEqual(
      layers.map((l) => l.layer),
      ["wall_surfaces"],
    );
  });
  test("draws dark green foliage with the measured crown dimensions", () => {
    const make = (points) =>
      vectorLayers({
        features: [
          feature(
            "trees",
            {
              type: "LineString",
              coordinates: points,
            },
            { crown_radius_m: 3, crown_base_m: 2, height_m: 10 },
          ),
        ],
      })[0];
    const a = make([
        [5, 5, -2.5],
        [5, 5, 0],
      ]),
      b = make([
        [5, 5, 0],
        [5, 5, -2.5],
      ]);
    assert.deepEqual(a.lines, b.lines);
    assert.deepEqual(a.fill, b.fill);
    assert.equal(a.style.colour, 0x245238);
    const ys = [];
    for (let i = 1; i < a.fill.positions.length; i += 3)
      ys.push(a.fill.positions[i]);
    assert.equal(Math.min(...ys), -0.5);
    assert.equal(Math.max(...ys), 7.5);
    assert.ok(a.fill.indices.length > 0);
  });
});

test("tree trunk and crown are gravitropic in a tilted sensor frame", () => {
  const up = [0.2, -0.3, Math.sqrt(0.87)],
    basis = horizonBasis(up);
  const base = [4, -3, -2];
  const top = base.map((v, i) => v + up[i] * 3);
  const [tree] = vectorLayers({
    placement: { up_sensor: up },
    features: [
      feature(
        "trees",
        { type: "LineString", coordinates: [base, top] },
        { crown_radius_m: 2, crown_base_m: 3, height_m: 11 },
      ),
    ],
  });
  const start = new THREE.Vector3(...tree.trunks.slice(0, 3)),
    end = new THREE.Vector3(...tree.trunks.slice(3, 6));
  const direction = end.clone().sub(start);
  assert.ok(
    direction
      .clone()
      .normalize()
      .dot(new THREE.Vector3(...basis.up)) >
      1 - 1e-10,
  );
  assert.ok(Math.abs(direction.length() - 3) < 1e-6);
  const heights = [];
  for (let i = 0; i < tree.fill.positions.length; i += 3)
    heights.push(
      basis.toLevel(Array.from(tree.fill.positions.slice(i, i + 3)))[1],
    );
  const baseHeight = basis.toLevel([base[0], base[2], -base[1]])[1];
  assert.ok(Math.abs(Math.min(...heights) - baseHeight - 3) < 1e-6);
  assert.ok(Math.abs(Math.max(...heights) - baseHeight - 11) < 1e-6);
});

test("draws the fitted trunk diameter and the off-axis canopy centroid", () => {
  const [tree] = vectorLayers({
    placement: { up_sensor: [0, 0, 1] },
    features: [
      feature(
        "trees",
        {
          type: "LineString",
          coordinates: [
            [1, 2, 0],
            [1.4, 2, 3],
          ],
        },
        {
          tree_method: "roadside-background-v1",
          dbh_m: 0.4,
          crown_radius_m: 2,
          crown_base_m: 3,
          height_m: 8,
          crown_centre_sensor_m: [2, 3, 5.5],
        },
      ),
    ],
  });
  const widthAtBase = Array.from(tree.trunks).filter(
    (_, i) => i % 3 === 0 && tree.trunks[i + 1] === 0,
  );
  assert.ok(
    Math.abs(Math.max(...widthAtBase) - Math.min(...widthAtBase) - 0.4) < 1e-6,
  );
  assert.ok(Math.abs(tree.trunks[3] - 1.4) < 1e-6);
  assert.deepEqual(Array.from(tree.fill.positions.slice(0, 3)), [2, 8, -3]);
});
