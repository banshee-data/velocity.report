import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  horizonBasis,
  createGroundSurface,
  groundOrbit,
} from "../scene-horizon.js";
import { createSceneCamera } from "../scene-camera.js";
import { applyCapturePose } from "../scene-capture.js";
const upSensor = [0.17, -0.23, Math.sqrt(1 - 0.17 ** 2 - 0.23 ** 2)];
const basis = horizonBasis(upSensor);
const height = (x, z) => 0.12 * x + 0.18 * z;
const sensor = (p) => {
  const q = basis.fromLevel(p);
  return [q[0], -q[2], q[1]];
};
const ground = {
  cell_m: 20,
  positions: [
    [-120, -120],
    [120, -120],
    [120, 120],
    [-120, 120],
  ].map(([x, z]) => sensor([x, height(x, z), z])),
  indices: [0, 1, 2, 0, 2, 3],
};
const element = () => ({
  style: {},
  addEventListener() {},
  removeEventListener() {},
});
const near = (a, b, eps = 1e-8) =>
  assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
test("accepted vertical creates an orthonormal horizon and round-trips positions", () => {
  const p = [12, 3, -8];
  const q = basis.fromLevel(basis.toLevel(p));
  p.forEach((v, i) => near(v, q[i]));
  near(new THREE.Vector3(...basis.up).dot(new THREE.Vector3(...basis.east)), 0);
  near(Math.hypot(...basis.up), 1);
  assert.deepEqual(horizonBasis(null).up, [0, 1, 0]);
  assert.deepEqual(horizonBasis([0, 0, 0]).up, [0, 1, 0]);
});
test("true-vertical ground sampling respects slope, triangle boundaries and holes", () => {
  const surface = createGroundSurface(ground, basis);
  near(surface.heightAt(12, -7), height(12, -7));
  assert.equal(surface.heightAt(130, 0), null);
  const sparse = createGroundSurface({ ...ground, indices: [0, 1, 2] }, basis);
  assert.equal(sparse.heightAt(-100, 100), null);
});
test("planar-flight camera keeps clearance and level roll around a complete tilted survey", () => {
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 2000);
  const controller = createSceneCamera({ camera, element: element(), THREE });
  controller.setGeometry({ placement: { up_sensor: upSensor }, ground });
  controller.frame({ centerX: 0, centerZ: 0, groundY: -2, span: 100 });
  const polar = 68,
    zoom = 0.25;
  const distance = (100 / 2 / Math.tan((52 * Math.PI) / 360)) * 1.25 * zoom;
  const clearance = distance * Math.cos((polar * Math.PI) / 180);
  const ys = [];
  for (let i = 0; i <= 128; i++) {
    controller.applyVantage({
      azimuth_deg: (i * 360) / 128,
      polar_deg: polar,
      zoom,
    });
    const p = basis.toLevel(camera.position.toArray());
    ys.push(p[1]);
    near(p[1] - height(p[0], p[2]), clearance, 0.025);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    near(right.dot(new THREE.Vector3(...basis.up)), 0);
  }
  assert.ok(
    Math.max(...ys) - Math.min(...ys) > 10,
    "camera must change true elevation on the hill",
  );
  near(ys[0], ys.at(-1));
  controller.dispose();
});
test("the planar flight closes with continuous height and vertical speed, including gaps", () => {
  const profile = groundOrbit(createGroundSurface(ground, basis), {
    radius: 35,
  });
  const eps = 1e-4;
  near(profile.heightAt(0), profile.heightAt(2 * Math.PI));
  near(
    (profile.heightAt(eps) - profile.heightAt(0)) / eps,
    (profile.heightAt(0) - profile.heightAt(-eps)) / eps,
    0.002,
  );
  const sparse = groundOrbit(
    { heightAt: (x, z) => (z < 0 ? null : x * 0.2) },
    { radius: 20 },
  );
  for (let i = 0; i < 360; i++)
    assert.ok(Number.isFinite(sparse.heightAt((i * Math.PI) / 180)));
  const absent = groundOrbit(null, { radius: 20, fallbackHeight: 7 });
  near(absent.heightAt(1), 7);
});
test("capture poses keep their sensor coordinates and use the same true horizon", () => {
  const camera = new THREE.PerspectiveCamera();
  applyCapturePose(
    camera,
    { x: 10, y: -30, z: 15 },
    { x: 0, y: 0, z: 0 },
    52,
    upSensor,
  );
  assert.deepEqual(camera.position.toArray(), [10, 15, 30]);
  near(
    new THREE.Vector3(1, 0, 0)
      .applyQuaternion(camera.quaternion)
      .dot(new THREE.Vector3(...basis.up)),
    0,
  );
});

test("flight resumption can retain the exact camera pose rather than rounded editor values", () => {
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 2000);
  const controller = createSceneCamera({ camera, element: element(), THREE });
  controller.setGeometry({ placement: { up_sensor: upSensor }, ground });
  controller.frame({ centerX: 0, centerZ: 0, groundY: -2, span: 100 });
  controller.applyVantage({
    azimuth_deg: 31.23456,
    polar_deg: 68.12345,
    zoom: 0.254321,
    offset_x: 1.2345,
    offset_y: -3.4567,
  });
  const before = camera.position.clone();
  const exact = controller.currentVantage({ precise: true });
  assert.notEqual(exact.zoom, controller.currentVantage().zoom);
  controller.applyVantage(exact);
  near(camera.position.distanceTo(before), 0);
  controller.dispose();
});

test("locking Fly to a framed view keeps the target, elevation and distance over sloping ground", () => {
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 2000);
  const controller = createSceneCamera({ camera, element: element(), THREE });
  controller.setGeometry({ placement: { up_sensor: upSensor }, ground });
  controller.frame({ centerX: 0, centerZ: 0, groundY: -2, span: 100 });
  controller.applyVantage({
    azimuth_deg: 61,
    polar_deg: 67,
    zoom: 0.37,
    offset_x: 3,
    offset_y: -7,
  });
  const eye = camera.position.clone();
  const target = controller.target;
  const distance = eye.distanceTo(target);
  const up = new THREE.Vector3(...basis.up);
  const elevation = camera.getWorldDirection(new THREE.Vector3()).dot(up);
  controller.lockOrbitToView();
  controller.turnAzimuth(0);
  near(camera.position.distanceTo(eye), 0);
  for (let i = 0; i < 8; i++) {
    controller.turnAzimuth(Math.PI / 4);
    near(controller.target.distanceTo(target), 0);
    near(camera.position.distanceTo(target), distance);
    near(camera.getWorldDirection(new THREE.Vector3()).dot(up), elevation);
  }
  controller.dispose();
});

test("the configured orbit distance preserves the camera safety minimum", () => {
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 2000);
  const controller = createSceneCamera({ camera, element: element(), THREE });
  const bounds = { centerX: 0, centerZ: 0, groundY: 0, span: 100 };
  const vantage = { polar_deg: 65, level_orbit: true };
  for (const [configured, expected] of [
    [1, 3],
    [4, 4],
    [200, 200],
  ]) {
    controller.frame({ ...bounds, orbitDistanceM: configured });
    controller.applyVantage(vantage, { distanceM: configured });
    near(camera.position.distanceTo(controller.target), expected);
  }
  controller.dispose();
});

test("a reviewed orbit holds its elevation above the true horizon on sloped terrain", () => {
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 2000);
  const controller = createSceneCamera({ camera, element: element(), THREE });
  controller.setGeometry({ placement: { up_sensor: upSensor }, ground });
  controller.frame({ centerX: 0, centerZ: 0, groundY: -2, span: 100 });
  const up = new THREE.Vector3(...basis.up);
  for (const elevation of [0, 25, 60, 90]) {
    for (const bearing of [0, 90, 180, 270]) {
      controller.applyVantage({
        azimuth_deg: bearing,
        polar_deg: 90 - elevation,
        zoom: 0.25,
        level_orbit: true,
      });
      const direction = camera.getWorldDirection(new THREE.Vector3());
      near(-direction.dot(up), Math.sin((elevation * Math.PI) / 180));
      assert.equal(controller.currentVantage().level_orbit, true);
    }
  }
  controller.dispose();
});

test("rough terrain produces one planar ellipse with only one inclination", () => {
  const radius = 40;
  const profile = groundOrbit(
    {
      heightAt: (x, z) =>
        8 + 0.2 * x - 0.1 * z + 3 * Math.sin(7 * Math.atan2(x, z)),
    },
    { radius },
  );
  near(profile.centre, 8);
  near(profile.tilt, Math.atan(Math.hypot(0.2, 0.1)));
  const [ux, uz] = profile.uphill;
  // Uphill/downhill vertices and horizontal co-vertices have equal clearance
  // over the underlying planar grade; higher mesh harmonics never enter flight.
  for (let i = 0; i <= 360; i++) {
    const t = (i * Math.PI) / 180,
      x = radius * Math.sin(t),
      z = radius * Math.cos(t);
    near(profile.heightAt(t), 8 + 0.2 * x - 0.1 * z);
    near(
      profile.heightAt(t) - profile.centre,
      Math.tan(profile.tilt) * (ux * x + uz * z),
    );
  }
  const phase = Math.atan2(ux, uz);
  near(
    profile.heightAt(phase + Math.PI / 2),
    profile.heightAt(phase - Math.PI / 2),
  );
});
test("insufficient terrain coverage yields a level path without an arbitrary incline", () => {
  const profile = groundOrbit(
    { heightAt: (x, z) => (x === 0 && z === 20 ? 3 : null) },
    { radius: 20, fallbackHeight: 7 },
  );
  near(profile.tilt, 0);
  near(profile.heightAt(0), 3);
  near(profile.heightAt(2), 3);
});
