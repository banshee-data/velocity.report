import assert from "node:assert/strict";
import test from "node:test";
import { Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { createRoadPlacement } from "../../../scenery/google-tiles.js";
import { horizonBasis } from "../scene-horizon.js";
import {
  fitImageryHeight,
  fitReviewedRoad,
  imageryEye,
} from "../scene-road-alignment.js";

const basis = horizonBasis([0, 0, 1]);
const road = {
  features: [
    {
      id: "travel",
      properties: { layer: "street_use", kind: "travel_lane" },
      geometry: {
        type: "LineString",
        coordinates: [
          [0, 0, 0.2],
          [4, 0, 0.6],
        ],
      },
    },
  ],
};

test("lanes follow the measured surface while keeping horizontal geometry", () => {
  const result = fitReviewedRoad(road, basis, (x) => x / 10);
  const { features } = result.collection;
  assert.deepEqual(
    features[0].geometry.coordinates,
    [0, 1, 2, 3, 4].map((x) => [x, -0, x / 10]),
  );
  assert.equal(road.features[0].geometry.coordinates.length, 2);
  assert.deepEqual(result.ground, { stations: 5, unsupported: 0 });
  assert.deepEqual(result.imagery.controls, [
    [1, 0.1, 0],
    [3, 0.3, 0],
  ]);
});

test("missing ground and a separated deck are excluded from imagery controls", () => {
  const result = fitReviewedRoad(road, basis, (x) => (x < 2 ? null : 2));
  assert.deepEqual(result.ground, { stations: 5, unsupported: 5 });
  assert.deepEqual(result.imagery.controls, []);
  assert.equal(
    result.collection.features[0].geometry.coordinates.at(-1)[2],
    0.6,
  );
});

test("the overlay fit requires both broad support and a coherent height shift", () => {
  const match = fitImageryHeight([1.15, 1.18, 1.2, 1.21, 1.25, 1.28, 3, 8], 8);
  assert.equal(match.matches, 7);
  assert.ok(Math.abs(match.offset + 1.205) < 1e-9);
  assert.equal(fitImageryHeight([1, 1, 1, 1, 1], 10), null);
  assert.equal(fitImageryHeight([-2, -2, -2, 2, 2, 2], 6), null);
  assert.deepEqual(fitImageryHeight([-1, -1, -1, -1, -1], 5), {
    offset: 1,
    matches: 5,
  });
});

test("low Google orbits clear the same ground along the recording's up axis", () => {
  const tiltedBasis = horizonBasis([0.12, 0.09, 1]);
  const eye = tiltedBasis.fromLevel([4, -1, -2]);
  const raised = imageryEye(eye, tiltedBasis, () => 2);
  const actual = tiltedBasis.toLevel(raised);
  assert.ok(actual.every((v, i) => Math.abs(v - [4, 3.2, -2][i]) < 1e-9));
  assert.equal(
    imageryEye(raised, tiltedBasis, () => 1),
    null,
  );
  assert.equal(
    imageryEye(eye, tiltedBasis, () => null),
    null,
  );
});

test("the scenery mesh is fitted to the road, with depth left on and no accumulated shift", () => {
  const group = new Group();
  group.matrixAutoUpdate = false;
  const mesh = new Mesh(new PlaneGeometry(30, 30), new MeshBasicMaterial());
  mesh.rotation.x = -Math.PI / 2;
  group.add(mesh);
  const tiles = {
    group,
    visibleTiles: new Set([mesh]),
    raycast(ray, hits) {
      ray.intersectObject(mesh, false, hits);
    },
  };
  const baseline = new Matrix4().makeTranslation(0, 1.4, 0);
  const controls = Array.from({ length: 6 }, (_, i) => [i, 0, 1]);
  const placement = createRoadPlacement(tiles, baseline, {
    up: [0, 1, 0],
    controls,
  });
  group.updateMatrixWorld(true);
  placement.update(0);
  assert.deepEqual(placement.diagnostics, {
    state: "clear",
    controls: 6,
    matches: 6,
    masked: 0,
  });
  assert.ok(Math.abs(group.matrix.elements[13]) < 1e-9);
  assert.equal(mesh.material.depthWrite, true);
  placement.update(1600);
  assert.ok(Math.abs(group.matrix.elements[13]) < 1e-9);
  assert.equal(baseline.elements[13], 1.4);

  const next = createRoadPlacement(
    tiles,
    new Matrix4().makeTranslation(0, 2, 0),
    null,
  );
  assert.equal(group.matrix.elements[13], 2);
  assert.equal(next.diagnostics.state, "no-controls");
});

test("refining the road mesh gives the same fit as opening the close-up directly", () => {
  const controls = Array.from({ length: 28 }, (_, i) => [i, 0, 0]);
  function fitView(startWide) {
    const group = new Group();
    group.matrixAutoUpdate = false;
    const road = new Mesh(new PlaneGeometry(28, 4), new MeshBasicMaterial());
    road.rotation.x = -Math.PI / 2;
    group.add(road);
    const tiles = {
      group,
      visibleTiles: new Set([road]),
      raycast(ray, hits) {
        ray.intersectObject(road, false, hits);
      },
    };
    const placement = createRoadPlacement(tiles, new Matrix4(), {
      up: [0, 1, 0],
      controls,
    });
    function frame(time, x, height) {
      road.position.set(x, height, 0);
      group.updateMatrixWorld(true);
      placement.update(time);
      return group.matrix.elements[13];
    }

    if (startWide) {
      assert.equal(frame(0, 13.5, 1), -1);
      assert.equal(placement.diagnostics.matches, 28);
    }
    // Refinement drops one control. The other 27 still agree.
    const shift = frame(1600, 12.5, 1.25);
    assert.equal(placement.diagnostics.matches, 27);
    assert.equal(placement.diagnostics.state, "partial");
    // A subsequent sliver only covers four stations. Keep the last valid fit.
    assert.equal(frame(3200, -10.5, 2), shift);
    assert.equal(placement.diagnostics.state, "insufficient");
    return shift;
  }
  const direct = fitView(false);
  assert.equal(direct, -1.25);
  assert.equal(fitView(true), direct);
});
