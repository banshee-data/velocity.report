import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { crossingView, mountCrosswalkView } from "../scene-crosswalk-view.js";
import { createCrosswalkPaint } from "../scene-vectors.js";
import { createSceneCamera } from "../scene-camera.js";

const west = {
  id: "west",
  label: "West <span>",
  paint: [[-32, -45, -32, -38, 0.75]],
};
const east = { id: "east", paint: [[19, 2, 22, 3, 0.6]] };

function menu(crossings, requestedId, requestedView) {
  const calls = [];
  const doc = {
    createElement() {
      return {
        children: [],
        appendChild(child) {
          this.children.push(child);
        },
      };
    },
  };
  const select = Object.assign(doc.createElement(), {
    dataset: {},
    ownerDocument: doc,
    replaceChildren() {
      this.children = [];
    },
  });
  const through = { checked: true };
  const overlay = { hidden: false, querySelector: () => through };
  const view = mountCrosswalkView({
    select,
    overlay,
    markDirty: () => calls.push("redraw"),
    crossings,
    requestedId,
    requestedView,
    frame: (span, mode) => calls.push([span.id, mode]),
    reset: () => calls.push("sensor"),
    on: (el, event, action) => {
      el[event] = action;
    },
  });
  return { select, calls, through, overlay, view };
}

test("each saved span is independently selectable, including a return to the sensor", () => {
  const { select, calls } = menu([west, { paint: [] }, east], "west");
  assert.deepEqual(calls, [["west", "overhead"]]);
  assert.equal(select.children[2].label, west.label);
  assert.equal(select.children[3].label, "Crossing 2");
  assert.equal(select.hidden, false);
  assert.equal(select.dataset.crosswalkFocus, "overhead");
  assert.equal(select.children[0].textContent, "1 stripe · West <span>");
  select.value = select.children[3].children[1].value;
  select.change();
  assert.equal(select.value, "");
  assert.equal(select.dataset.crosswalkFocus, "oblique");
  select.value = "sensor";
  select.change();
  assert.equal(select.dataset.crosswalkFocus, undefined);
  assert.deepEqual(calls.slice(1), [["east", "oblique"], "sensor"]);
});

test("a break adds a paint segment without adding a stripe to the camera label", () => {
  const split = {
    ...east,
    label: "East",
    paint: [
      [1, 1, 2, 1, 0.6],
      [3, 1, 5, 1, 0.6],
    ],
    stripe_count: 1,
  };
  const { select } = menu([split], "east");
  assert.equal(select.children[0].textContent, "1 stripe · East");
  for (const stripe_count of [undefined, 0, 3, -1, 1.2, "1"]) {
    const { select } = menu([{ ...split, stripe_count }], "east");
    assert.equal(select.children[0].textContent, "2 stripes · East");
  }
});

test("no silent fallback to the first crossing for a stale, ambiguous or invalid link", () => {
  for (const rows of [undefined, [], [{ paint: [] }]]) {
    const { select, calls } = menu(rows, "west");
    assert.equal(select.hidden, true);
    assert.deepEqual(calls, []);
  }
  assert.deepEqual(menu([west, west], "west").calls, []);
  assert.deepEqual(menu([east], "west").calls, []);
  assert.deepEqual(menu([west], "west", "street").calls, []);
  assert.deepEqual(menu([east, west], "west", "oblique").calls, [
    ["west", "oblique"],
  ]);
});

test("inspection depth tests paint against scenery and can show the full span without reframing", () => {
  const { select, calls, through, overlay, view } = menu(
    [west, east],
    "east",
    "oblique",
  );
  const mesh = createCrosswalkPaint(east.paint, () => 0);
  const points = Array.from(mesh.geometry.attributes.position.array);
  function draw(scenery, visible) {
    mesh.visible = visible;
    view.updatePaint(mesh, scenery);
    assert.equal(mesh.material.depthTest, true);
    assert.equal(mesh.material.depthFunc, THREE.LessEqualDepth);
    assert.equal(mesh.material.color.getHex(), 0xffffff);
    return mesh.children[0];
  }
  assert.equal(draw(true, true), undefined);
  assert.equal(overlay.hidden, false);
  assert.equal(through.checked, false);
  through.checked = true;
  through.change();
  assert.deepEqual(calls, [["east", "oblique"], "redraw"]);
  const hidden = draw(true, true);
  assert.equal(hidden.geometry, mesh.geometry);
  assert.equal(hidden.material.depthTest, true);
  assert.equal(hidden.material.depthFunc, THREE.GreaterDepth);
  assert.equal(hidden.material.depthWrite, false);
  assert.equal(hidden.material.color.getHex(), 0xffb020);
  for (const key of [
    "side",
    "polygonOffset",
    "polygonOffsetFactor",
    "polygonOffsetUnits",
  ])
    assert.equal(hidden.material[key], mesh.material[key]);
  assert.equal(hidden.renderOrder, mesh.renderOrder);
  assert.equal(draw(true, true), hidden);
  assert.equal(mesh.children.length, 1);
  let disposed = 0;
  hidden.material.addEventListener("dispose", () => disposed++);
  let geometryDisposals = 0;
  mesh.geometry.addEventListener("dispose", () => geometryDisposals++);
  assert.equal(draw(false, true), undefined);
  assert.equal(disposed, 1);
  assert.equal(overlay.hidden, true);
  assert.equal(draw(true, false), undefined);
  assert.equal(overlay.hidden, true);
  const restored = draw(true, true);
  assert.ok(restored);
  assert.equal(overlay.hidden, false);
  select.value = "1-overhead";
  select.change();
  assert.equal(draw(true, true), restored);
  select.value = "0-overhead";
  select.change();
  assert.equal(draw(true, true), undefined);
  assert.equal(through.checked, false);
  assert.deepEqual(Array.from(mesh.geometry.attributes.position.array), points);
  assert.equal(mesh.material.depthWrite, false);
  view.dispose();
  assert.equal(geometryDisposals, 0);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("preview replacement and clearing release only the comparison material", () => {
  const { through, view } = menu([west], "west");
  const first = createCrosswalkPaint(west.paint, () => 0);
  const next = createCrosswalkPaint(east.paint, () => 1);
  through.checked = true;
  let disposed = 0;
  for (const mesh of [first, next]) {
    view.updatePaint(mesh, true);
    const [comparison] = mesh.children;
    assert.equal(comparison.geometry, mesh.geometry);
    comparison.material.addEventListener("dispose", () => disposed++);
  }
  assert.equal(first.children.length, 0);
  assert.equal(disposed, 1);
  view.updatePaint(null, true);
  assert.equal(disposed, 2);
  view.updatePaint(next, true);
  through.checked = false;
  view.updatePaint(next, true);
  assert.equal(next.children.length, 0);
  through.checked = true;
  view.updatePaint(next, true);
  view.dispose();
  assert.equal(next.children.length, 0);
  assert.equal(through.checked, false);
  for (const mesh of [first, next]) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

test("the overview keeps paint legible and no comparison leaks into another visit", () => {
  const { select, overlay, through, view } = menu([west], "missing");
  const mesh = createCrosswalkPaint(west.paint, () => 0);
  view.updatePaint(mesh, true);
  assert.equal(mesh.material.depthTest, false);
  assert.equal(overlay.hidden, true);
  select.value = "0-overhead";
  select.change();
  view.updatePaint(mesh, true);
  assert.equal(mesh.material.depthTest, true);
  through.checked = true;
  view.updatePaint(mesh, true);
  assert.equal(mesh.children.length, 1);
  select.value = "sensor";
  select.change();
  assert.equal(through.checked, false);
  assert.equal(overlay.hidden, true);
  assert.equal(mesh.children.length, 0);
  view.updatePaint(mesh, true);
  assert.equal(mesh.material.depthTest, false);
  view.updatePaint(mesh, false);
  assert.equal(mesh.material.depthTest, true);
  select.value = "0-oblique";
  select.change();
  view.updatePaint(mesh, true);
  assert.equal(mesh.material.depthTest, true);
  assert.equal(overlay.hidden, false);
  view.dispose();
  assert.equal(select.hidden, true);
  assert.equal(select.dataset.crosswalkFocus, undefined);
  assert.equal(overlay.hidden, true);
  assert.equal(menu([]).overlay.hidden, true);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("frame the full draped stripe mesh on portrait and landscape screens", () => {
  for (const aspect of [0.5, 1.8])
    for (const mode of ["overhead", "oblique"]) {
      const camera = new THREE.PerspectiveCamera(52, aspect, 0.5, 2000);
      const control = createSceneCamera({ THREE, camera, inputEnabled: false });
      control.frame({ span: 100, groundY: -1 });
      const strokes = [...west.paint, [-27, -45, -27, -38, 0.75]];
      const mesh = createCrosswalkPaint(strokes, (x, y) => x * 0.1 - y * 0.08);
      const vertices = mesh.geometry.getAttribute("position");
      let released = 0;
      for (const resource of [mesh.geometry, mesh.material]) {
        resource.addEventListener("dispose", () => released++);
      }
      const view = crossingView(mesh, mode, 35);
      assert.equal(released, 2);
      assert.equal(view.azimuth, 145);
      assert.equal(view.polar, mode === "overhead" ? 0 : 48);
      control.frameSphere(view);
      camera.updateMatrixWorld();
      for (let i = 0; i < vertices.count; i++) {
        const p = new THREE.Vector3()
          .fromBufferAttribute(vertices, i)
          .project(camera);
        assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1);
      }
      assert.deepEqual(control.groundPoint, [0, -1, 0]);
      assert.deepEqual(control.target.toArray(), view.point);
    }
  assert.equal(crossingView(null, "overhead"), null);
  assert.equal(
    crossingView(
      createCrosswalkPaint([], () => 0),
      "overhead",
    ),
    null,
  );
});
