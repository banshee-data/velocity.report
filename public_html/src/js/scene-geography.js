import { Matrix4, Vector3 } from "../vendor/three/three.module.js";

const radians = Math.PI / 180;
const semiMajor = 6378137;
const grs80F = 1 / 298.257222101;
const wgs84F = 1 / 298.257223563;

function geodeticToEcef(lat, lon, height, flattening) {
  const e2 = flattening * (2 - flattening);
  const n = semiMajor / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  return new Vector3(
    (n + height) * Math.cos(lat) * Math.cos(lon),
    (n + height) * Math.cos(lat) * Math.sin(lon),
    (n * (1 - e2) + height) * Math.sin(lat),
  );
}

// San Francisco is far from the poles. Iterating latitude here avoids an
// approximation in the displayed sensor coordinates.
function ecefToGeodetic({ x, y, z }, flattening = wgs84F) {
  const e2 = flattening * (2 - flattening);
  const p = Math.hypot(x, y);
  let latitude = Math.atan2(z, p * (1 - e2));
  let n;
  for (let i = 0; i < 8; i++) {
    n = semiMajor / Math.sqrt(1 - e2 * Math.sin(latitude) ** 2);
    latitude = Math.atan2(z + e2 * n * Math.sin(latitude), p);
  }
  return {
    latDeg: latitude / radians,
    lonDeg: Math.atan2(y, x) / radians,
    ellipsoidalM: p / Math.cos(latitude) - n,
  };
}

function cityToNad83Ecef(lat, lon, height) {
  const s = Math.sin(lat);
  const c = Math.cos(lat);
  const u = Math.sin(lon);
  const v = Math.cos(lon);
  const o = geodeticToEcef(lat, lon, height, grs80F);
  return new Matrix4().set(
    -u,
    -s * v,
    c * v,
    o.x,
    v,
    -s * u,
    c * u,
    o.y,
    0,
    c,
    s,
    o.z,
    0,
    0,
    0,
    1,
  );
}

// Same time-dependent coordinate-frame transform as Gerardus geo.rs and
// tools/s2-archive/city_frame.py. Use the pose review epoch as documented in
// the spike. ITRF2014 approximates the WGS84 family for this visual overlay.
function nad83ToItrf2014(epoch) {
  const dt = epoch - 2010;
  const arcseconds = radians / 3600;
  const rx = (0.0267814 + 6.67e-5 * dt) * arcseconds;
  const ry = (-0.0004203 - 0.0007574 * dt) * arcseconds;
  const rz = (0.0109321 - 5.13e-5 * dt) * arcseconds;
  const scale = 1 + (0.00037 - 7e-5 * dt) * 1e-6;
  return new Matrix4()
    .set(
      scale,
      rz * scale,
      -ry * scale,
      1.0053 + 0.0008 * dt,
      -rz * scale,
      scale,
      rx * scale,
      -1.9092 - 0.0006 * dt,
      ry * scale,
      -rx * scale,
      scale,
      -0.5416 - 0.0014 * dt,
      0,
      0,
      0,
      1,
    )
    .invert();
}

// NOAA NGS GEOID18, CONUS. NAVD88 zero in metres above the NAD83(2011)
// ellipsoid. One arc-minute nodes from 37°45′ to 37°49′ north (rows),
// 122°28′ to 122°22′ west (columns). Public domain. Source, grid fingerprint
// and comparison with PROJ in docs/ui/google-3d-scenery.md.
// prettier-ignore
const geoid18 = [
  [-32.6286, -32.5877, -32.5702, -32.5580, -32.5450, -32.5353, -32.5254],
  [-32.6101, -32.5741, -32.5547, -32.5418, -32.5278, -32.5161, -32.5052],
  [-32.5927, -32.5601, -32.5384, -32.5214, -32.5081, -32.4973, -32.4854],
  [-32.5668, -32.5429, -32.5206, -32.5002, -32.4895, -32.4783, -32.4660],
  [-32.5405, -32.5204, -32.5018, -32.4855, -32.4724, -32.4590, -32.4467],
];

export function localGeoidHeight(latDeg, lonDeg) {
  if (
    !Number.isFinite(latDeg) ||
    !Number.isFinite(lonDeg) ||
    latDeg < 37 + 45 / 60 ||
    latDeg > 37 + 49 / 60 ||
    lonDeg < -122 - 28 / 60 ||
    lonDeg > -122 - 22 / 60
  )
    return null;
  const x = (lonDeg + 122) * 60 + 28;
  const y = (latDeg - 37) * 60 - 45;
  const i = Math.max(0, Math.min(Math.floor(x), geoid18[0].length - 2));
  const j = Math.max(0, Math.min(Math.floor(y), geoid18.length - 2));
  const row = (r) =>
    geoid18[r][i] + (x - i) * (geoid18[r][i + 1] - geoid18[r][i]);
  return row(j) + (y - j) * (row(j + 1) - row(j));
}

// The city pose already contains the surveyed height and Earth's curvature.
// Apply the geoid separation once along the local normal, before the Helmert
// transform. Keep the entire scene rigid, including the road and paint.
function localHeightTransform(sceneToCity, origin) {
  const nad83 = cityToNad83Ecef(
    origin.lat_deg * radians,
    origin.lon_deg * radians,
    0,
  ).multiply(sceneToCity);
  const sensor = new Vector3().setFromMatrixPosition(nad83);
  const { latDeg, lonDeg } = ecefToGeodetic(sensor, grs80F);
  const separation = localGeoidHeight(latDeg, lonDeg);
  if (separation === null) return null;
  const up = new Vector3(0, 0, 1).transformDirection(
    cityToNad83Ecef(latDeg * radians, lonDeg * radians, 0),
  );
  nad83.setPosition(sensor.addScaledVector(up, separation));
  return { nad83, separation };
}

function poseMatrix(rows) {
  if (
    rows?.length !== 4 ||
    !rows.every(
      (r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite),
    ) ||
    rows[3].join() !== "0,0,0,1"
  )
    return null;
  const axes = rows.slice(0, 3).map((r) => new Vector3(...r.slice(0, 3)));
  const [x, y, z] = axes;
  const tolerance = 1e-8;
  if (
    axes.some((a) => Math.abs(a.lengthSq() - 1) > tolerance) ||
    Math.abs(x.dot(y)) > tolerance ||
    Math.abs(y.dot(z)) > tolerance ||
    Math.abs(z.dot(x)) > tolerance ||
    Math.abs(x.clone().cross(y).dot(z) - 1) > tolerance
  )
    return null;
  return new Matrix4().set(...rows.flat());
}

/** Read the placement shipped alongside the selected recording's own vectors. */
export function sceneGeography(
  placement,
  vectorsPlacement,
  siteId,
  { useLocalHeight = false } = {},
) {
  const { record, frames } = placement ?? {};
  const city = frames?.city;
  const origin = city?.origin;
  const site = frames?.site;
  const epochMs = Date.parse(record?.reviewed_at);
  const sitePose = poseMatrix(placement?.sensor_to_site?.matrix);
  const sensorToCity = poseMatrix(placement?.sensor_to_city?.matrix);
  if (
    placement?.version !== 1 ||
    placement.export !== "placement" ||
    placement.site !== siteId ||
    placement.state !== "placed" ||
    !record?.record_id ||
    record.record_id !== vectorsPlacement?.record_id ||
    record.check?.passed !== true ||
    vectorsPlacement.check?.passed !== true ||
    !["registered", "manually_placed"].includes(record.registration_state) ||
    !sitePose ||
    !sensorToCity ||
    !Number.isFinite(epochMs) ||
    city?.format !== "gerardus-city-tiles-1" ||
    city.horizontal_datum !== "NAD83(2011)" ||
    city.vertical_datum !== "NAVD88" ||
    site?.horizontal_datum !== "NAD83(2011)" ||
    site.vertical_datum !== "NAVD88" ||
    origin?.navd88_m !== 0 ||
    ![origin.lat_deg, origin.lon_deg, city.navd88_zero_ellipsoidal_m].every(
      Number.isFinite,
    ) ||
    Math.abs(origin.lat_deg) >= 90 ||
    Math.abs(origin.lon_deg) > 180
  )
    return null;

  const year = new Date(epochMs).getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const epoch = year + (epochMs - start) / (Date.UTC(year + 1, 0, 1) - start);
  // Inverse of scene-coords.js: renderer [x,z,-y] back to sensor [x,y,z].
  const renderToSensor = new Matrix4().makeRotationX(Math.PI / 2);
  const sceneToCity = sensorToCity.multiply(renderToSensor);
  const local = useLocalHeight
    ? localHeightTransform(sceneToCity, origin)
    : null;
  if (useLocalHeight && !local) return null;
  const sceneToEcef = nad83ToItrf2014(epoch);
  if (local) {
    sceneToEcef.multiply(local.nad83);
  } else {
    sceneToEcef
      .multiply(
        cityToNad83Ecef(
          origin.lat_deg * radians,
          origin.lon_deg * radians,
          city.navd88_zero_ellipsoidal_m,
        ),
      )
      .multiply(sceneToCity);
  }
  // The camera, overlays and final tile model matrices remain close to zero.
  // Three composes this inverse with the tile transforms in JS double precision.
  const ecefToScene = sceneToEcef.clone().invert();
  const sensorLocalUpM = sitePose.elements[14];
  const siteToScene = renderToSensor
    .clone()
    .invert()
    .multiply(sitePose.invert());
  const controls = Array.isArray(placement.control_points)
    ? placement.control_points
    : [];
  const controlPoints = controls
    .filter(
      (point) =>
        typeof point?.id === "string" &&
        point.id &&
        typeof point.source === "string" &&
        point.source &&
        Array.isArray(point.site_enu_m) &&
        point.site_enu_m.length === 3 &&
        point.site_enu_m.every(Number.isFinite),
    )
    .map((point) => ({
      id: point.id,
      source: point.source,
      position: new Vector3(...point.site_enu_m).applyMatrix4(siteToScene),
    }));
  return {
    ecefToScene,
    sceneToEcef,
    sceneToCity,
    sensor: ecefToGeodetic(new Vector3().applyMatrix4(sceneToEcef)),
    cityOrigin: origin,
    localGeoidM: local?.separation,
    navd88ZeroEllipsoidalM: city.navd88_zero_ellipsoidal_m,
    sensorLocalUpM,
    controlPoints,
    epoch,
    record,
  };
}
