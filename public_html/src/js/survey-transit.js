import * as THREE from "../vendor/three/three.module.js";
import { createSurveyCity } from "./survey-city-scene.js";
import {
  smoothstep,
  SURVEY_TRANSIT_MS,
  surveyTransitPose,
} from "./survey-transit-model.js";

function animate(duration, alive, update) {
  return new Promise((resolve, reject) => {
    let previous;
    let elapsed = 0;
    function frame(now) {
      if (!alive()) {
        resolve(false);
        return;
      }
      // A stalled renderer or background tab must not skip the climb or
      // jump past the point where the city view covers the route change.
      if (previous !== undefined) elapsed += Math.min(now - previous, 125);
      previous = now;
      const t = Math.min(1, elapsed / duration);
      try {
        update(t);
      } catch (error) {
        reject(error);
        return;
      }
      if (t === 1) resolve(true);
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

function mapFlight(route, sites, coastlineURL) {
  const canvas = document.createElement("canvas");
  canvas.className = "sv-survey-transit";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  const controller = new AbortController();
  const { scene, ready } = createSurveyCity(coastlineURL, controller.signal);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 30000);
  const geometry = new THREE.CircleGeometry(28, 16);
  const marker = new THREE.MeshBasicMaterial({
    color: 0x668496,
    side: THREE.DoubleSide,
  });
  const endpoint = new THREE.MeshBasicMaterial({
    color: 0x38d9a4,
    side: THREE.DoubleSide,
  });
  for (const site of sites) {
    const point = new THREE.Mesh(geometry, marker);
    point.rotation.x = -Math.PI / 2;
    point.position.set(site.x, 2, -site.y);
    scene.add(point);
  }
  const ends = [
    new THREE.Vector3(route.x, 4, -route.y),
    new THREE.Vector3(
      route.x + route.distance * route.east,
      4,
      -route.y - route.distance * route.north,
    ),
  ];
  for (const position of ends) {
    const point = new THREE.Mesh(geometry, endpoint);
    point.scale.setScalar(1.8);
    point.rotation.x = -Math.PI / 2;
    point.position.copy(position);
    scene.add(point);
  }
  scene.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ends),
      new THREE.LineBasicMaterial({
        color: 0x38d9a4,
        transparent: true,
        opacity: 0.68,
      }),
    ),
  );
  let width;
  let height;
  return {
    canvas,
    ready,
    draw(pose) {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = Math.max(1, canvas.clientWidth);
        height = Math.max(1, canvas.clientHeight);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      canvas.style.opacity = pose.opacity;
      camera.position.set(pose.x, pose.height, -pose.y);
      camera.lookAt(
        pose.x + route.east * pose.lookAhead,
        0,
        -pose.y - route.north * pose.lookAhead,
      );
      renderer.render(scene, camera);
    },
    dispose() {
      controller.abort();
      const buffers = new Set();
      scene.traverse((obj) => {
        if (obj.geometry) buffers.add(obj.geometry);
        if (obj.material) buffers.add(obj.material);
      });
      for (const buffer of buffers) buffer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

/** Align both orbits to the route, then fly one continuous city camera. */
export async function flyBetweenSurveys({
  outgoing,
  incoming,
  route,
  citySites,
  coastlineURL,
  alive,
  arrive,
}) {
  let city;
  try {
    city = mapFlight(route, citySites, coastlineURL);
  } catch {
    return false;
  }
  const sourceStage = outgoing.node.querySelector(".scene-stage");
  const targetStage = incoming.node.querySelector(".scene-stage");
  const sourceLabels = sourceStage.querySelector(".scene-stage__labels");
  const targetLabels = targetStage.querySelector(".scene-stage__labels");
  let departure;
  let arrival;
  let arrived = false;
  try {
    await city.ready;
    if (!alive()) return false;
    departure = outgoing.playback.prepareSurveyOrbit(route.bearing, false);
    arrival = incoming.playback.prepareSurveyOrbit(route.bearing, true);
    arrival.align(1);
    const linedUp = await animate(
      340 + Math.abs(departure.turn) * 5,
      alive,
      (t) => departure.align(smoothstep(t)),
    );
    if (!linedUp) return false;
    const from = departure.measure();
    const to = arrival.measure();
    sourceStage.append(city.canvas);
    return await animate(SURVEY_TRANSIT_MS, alive, (t) => {
      const pose = surveyTransitPose(route, from, to, t);
      if (t >= 0.5 && !arrived) {
        // Move the already opaque city view into the staged route before
        // revealing that route and disposing of the outgoing renderer.
        city.draw(pose);
        targetStage.append(city.canvas);
        arrival.deferDraw();
        arrive();
        arrived = true;
        return;
      }
      if (t < 0.22) {
        departure.draw(pose.along + from.radius, pose.height, pose.lookAhead);
        if (sourceLabels) sourceLabels.style.opacity = 1 - pose.opacity;
      }
      if (t > 0.78) {
        arrival.draw(
          pose.along - route.distance + to.radius,
          pose.height,
          pose.lookAhead,
        );
        if (targetLabels) targetLabels.style.opacity = 1 - pose.opacity;
      }
      city.draw(pose);
    });
  } finally {
    if (sourceLabels) sourceLabels.style.opacity = "";
    if (targetLabels) targetLabels.style.opacity = "";
    if (!arrived) departure?.finish(true);
    if (arrived) arrival?.finish(false);
    city.dispose();
  }
}
