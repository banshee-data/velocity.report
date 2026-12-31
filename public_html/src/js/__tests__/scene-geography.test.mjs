import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "../../vendor/three/three.module.js";
import { localGeoidHeight, sceneGeography } from "../scene-geography.js";

const record = {
  record_id: "test-pose",
  reviewed_at: "2026-01-01T00:00:00Z",
  registration_state: "registered",
  check: { passed: true },
};
const placement = {
  version: 1,
  export: "placement",
  site: "fixture",
  state: "placed",
  record,
  frames: {
    site: { horizontal_datum: "NAD83(2011)", vertical_datum: "NAVD88" },
    city: {
      format: "gerardus-city-tiles-1",
      origin: { lat_deg: 37.76, lon_deg: -122.44, navd88_m: 0 },
      horizontal_datum: "NAD83(2011)",
      vertical_datum: "NAVD88",
      navd88_zero_ellipsoidal_m: -32.2,
    },
  },
  sensor_to_site: {
    matrix: [
      [0, 1, 0, 18],
      [-1, 0, 0, -40],
      [0, 0, 1, 23],
      [0, 0, 0, 1],
    ],
  },
  sensor_to_city: {
    matrix: [
      [0, 1, 0, 250],
      [-1, 0, 0, -180],
      [0, 0, 1, 22],
      [0, 0, 0, 1],
    ],
  },
};

test("survey viewer axes, multiplication order and datum agree with independent reference", () => {
  const g = sceneGeography(placement, record, "fixture");
  const scene = new Vector3(1, 3, -2); // Sensor XYZ [1,2,3].
  assert.ok(
    scene
      .clone()
      .applyMatrix4(g.sceneToCity)
      .distanceTo(new Vector3(252, -181, 25)) < 1e-10,
  );
  const ecef = scene.clone().applyMatrix4(g.sceneToEcef);
  // Calculated with Gerardus city_frame.py's GRS80 root and inverse Helmert.
  const expected = new Vector3(
    -2708094.776722,
    -4261163.714024,
    3884270.492702,
  );
  assert.ok(ecef.distanceTo(expected) < 0.001, `ECEF ${ecef.toArray()}`);
  assert.equal(g.sensorLocalUpM, 23);
  assert.ok(g.sensor.ellipsoidalM < 0);
  for (const p of [scene, new Vector3(), new Vector3(150, -40, 80)]) {
    const recovered = p
      .clone()
      .applyMatrix4(g.sceneToEcef)
      .applyMatrix4(g.ecefToScene);
    assert.ok(recovered.distanceTo(p) < 1e-7);
  }
});

test("placement requires a matching reviewed pose and a known right-handed datum", () => {
  assert.equal(sceneGeography(placement, record, "other"), null);
  assert.equal(
    sceneGeography(
      placement,
      { ...record, record_id: "other-pose" },
      "fixture",
    ),
    null,
  );
  assert.equal(
    sceneGeography({ ...placement, state: "not_placed" }, record, "fixture"),
    null,
  );
  for (const change of [
    (p) => {
      p.record.check.passed = false;
    },
    (p) => {
      p.frames.city.vertical_datum = "unknown";
    },
    (p) => {
      delete p.frames.city.navd88_zero_ellipsoidal_m;
    },
    (p) => {
      p.sensor_to_city.matrix[0][1] = -1;
    },
    (p) => {
      p.sensor_to_city.matrix[0][3] = Infinity;
    },
    (p) => {
      p.sensor_to_city.matrix[3][0] = 1;
    },
  ]) {
    const candidate = structuredClone(placement);
    change(candidate);
    assert.equal(sceneGeography(candidate, record, "fixture"), null);
  }
});

test("independent controls use the inverse sensor-to-site pose", () => {
  const g = sceneGeography(
    {
      ...placement,
      control_points: [
        { id: "c1", source: "synthetic monument", site_enu_m: [20, -41, 26] },
        { id: "incomplete", site_enu_m: [20, -41, 26] },
      ],
    },
    record,
    "fixture",
  );
  assert.equal(g.controlPoints.length, 1);
  assert.equal(g.controlPoints[0].id, "c1");
  assert.ok(
    g.controlPoints[0].position.distanceTo(new Vector3(1, 3, -2)) < 1e-10,
  );
});

test("local GEOID18 height uses NAD83 latitude and west longitude without extrapolation", () => {
  assert.ok(
    Math.abs(localGeoidHeight(37 + 45 / 60, -122 - 28 / 60) + 32.6286) < 1e-9,
  );
  assert.ok(
    Math.abs(localGeoidHeight(37 + 49 / 60, -122 - 22 / 60) + 32.4467) < 1e-9,
  );
  assert.ok(
    Math.abs(localGeoidHeight(37 + 47.5 / 60, -122 - 25.5 / 60) + 32.52015) <
      1e-9,
  );
  for (const [lat, lon] of [
    [37.74, -122.4],
    [37.83, -122.4],
    [37.79, -122.47],
    [37.79, -122.36],
    [NaN, -122.4],
    [37.79, null],
  ])
    assert.equal(localGeoidHeight(lat, lon), null);
});

test("local height moves the imagery anchor once and leaves the survey rigid", () => {
  const ordinary = sceneGeography(placement, record, "fixture");
  const local = sceneGeography(placement, record, "fixture", {
    useLocalHeight: true,
  });
  assert.equal(ordinary.localGeoidM, undefined);
  assert.deepEqual(local.sceneToCity.elements, ordinary.sceneToCity.elements);
  assert.equal(local.sensorLocalUpM, ordinary.sensorLocalUpM);
  assert.ok(Math.abs(local.localGeoidM + 32.56663) < 0.0001);
  // PROJ with us_noaa_g2018u0, GRS80 and inverse EPSG:8970 at epoch 2026.
  const point = new Vector3(1, 3, -2);
  const at = point.clone().applyMatrix4(local.sceneToEcef);
  const expected = new Vector3(
    -2708094.621976,
    -4261163.468351,
    3884270.269663,
  );
  assert.ok(at.distanceTo(expected) < 0.001);
  assert.ok(
    at.clone().applyMatrix4(local.ecefToScene).distanceTo(point) < 1e-7,
  );
  const shifted = structuredClone(placement);
  shifted.frames.city.navd88_zero_ellipsoidal_m = -28;
  assert.deepEqual(
    sceneGeography(shifted, record, "fixture", { useLocalHeight: true })
      .sceneToEcef.elements,
    local.sceneToEcef.elements,
  );
  shifted.frames.city.origin.lat_deg = 36;
  assert.equal(
    sceneGeography(shifted, record, "fixture", { useLocalHeight: true }),
    null,
  );
  assert.ok(sceneGeography(shifted, record, "fixture"));
  assert.equal(
    sceneGeography(
      placement,
      { ...record, record_id: "unrelated" },
      "fixture",
      { useLocalHeight: true },
    ),
    null,
  );
});
