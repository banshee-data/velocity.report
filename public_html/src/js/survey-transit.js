import * as THREE from "../vendor/three/three.module.js";
import { createSurveyCity } from "./survey-city-scene.js";
import {
  smoothstep,
  surveyArrivalApproach,
  surveyFlightDuration,
  surveyOrbitJoin,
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

function connectSurveyCameras(departure, arrival) {
  if (!departure.geography || !arrival.geography) return () => {};
  const toSource = departure.geography.ecefToScene
    .clone()
    .multiply(arrival.geography.sceneToEcef);
  const toTarget = toSource.clone().invert();
  const toSourceRotation = new THREE.Quaternion().setFromRotationMatrix(
    toSource,
  );
  const toTargetRotation = toSourceRotation.clone().invert();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  return (from, to, progress) => {
    // The picker pins are approximate. Ease between the independently
    // registered endpoint frames, then share one world camera between them.
    const blend = smoothstep(progress);
    from.position.lerp(
      position.copy(to.position).applyMatrix4(toSource),
      blend,
    );
    from.quaternion.slerp(
      rotation.multiplyQuaternions(toSourceRotation, to.quaternion),
      blend,
    );
    to.position.copy(from.position).applyMatrix4(toTarget);
    to.quaternion.multiplyQuaternions(toTargetRotation, from.quaternion);
  };
}

function mapFlight(route, sites, coastlineURL) {
  const canvas = document.createElement("canvas");
  canvas.className = "sv-survey-transit";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.autoClear = false;
  const controller = new AbortController();
  const { scene, ready } = createSurveyCity(coastlineURL, controller.signal);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 30000);
  const geometry = new THREE.CircleGeometry(28, 16);
  const marker = new THREE.MeshBasicMaterial({
    color: 0x668496,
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
    new THREE.Vector3(route.endX, 4, -route.endY),
  ];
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
    draw(pose, join, departure, arrival, connectCameras, progress) {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = Math.max(1, canvas.clientWidth);
        height = Math.max(1, canvas.clientHeight);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      const approach = surveyArrivalApproach(route, arrival, pose, join);
      const horizontal = Math.cos(approach.pitch);
      const bearing =
        THREE.MathUtils.degToRad(route.radialBearing) - approach.yaw;
      const radial = departure.routeRadius + approach.cross;
      const x =
        route.x + radial * route.radialEast + approach.along * route.east;
      const y =
        route.y + radial * route.radialNorth + approach.along * route.north;
      camera.position.set(x, approach.height, -y);
      camera.lookAt(
        x - Math.sin(bearing) * horizontal,
        approach.height - Math.sin(approach.pitch),
        -y + Math.cos(bearing) * horizontal,
      );
      renderer.render(scene, camera);
      const from = departure.cameraAt(camera, approach.along, approach);
      const to = arrival.cameraAt(camera, pose.along - route.distance, pose);
      arrival.followArrivalOrbit(to, join);
      connectCameras(from, to, progress);
      departure.draw(renderer, from);
      arrival.draw(renderer, to);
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
  destinationTitle,
  citySites,
  coastlineURL,
  alive,
  departNow,
  showCountdown = outgoing.setCountdown,
  onAlignmentReady,
  startIncoming,
  transferScenery,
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
  let departure;
  let arrival;
  let arrived = false;
  try {
    await city.ready;
    if (!alive()) return false;
    outgoing.setPending?.(
      true,
      `Waiting for Fly to line up with ${destinationTitle}`,
    );
    onAlignmentReady?.();
    const linedUp = await outgoing.playback.waitForSurveyTangent(
      route.radialBearing,
      alive,
      showCountdown,
      departNow,
    );
    if (!linedUp) return false;
    departure = outgoing.playback.prepareSurveyOrbit(
      route.radialBearing,
      false,
      linedUp.immediate,
    );
    arrival = incoming.playback.prepareSurveyOrbit(route.radialBearing, true);
    const connectCameras = connectSurveyCameras(departure, arrival);
    const duration = surveyFlightDuration(departure);
    arrival.deferDraw();
    outgoing.setPending?.(true, `Flying to ${destinationTitle}`);
    sourceStage.querySelector("canvas").after(city.canvas);
    startIncoming();
    const landed = await animate(duration, alive, (t) => {
      city.draw(
        surveyTransitPose(route, departure, arrival, t, duration),
        surveyOrbitJoin(t, duration, arrival.turnRate),
        departure,
        arrival,
        connectCameras,
        t,
      );
    });
    if (!landed) return false;
    // Draw the same pose in the destination's ordinary viewer before
    // swapping the route, so the flight canvas can disappear in one paint.
    transferScenery();
    arrival.finish(false);
    targetStage.querySelector("canvas").after(city.canvas);
    arrive();
    arrived = true;
    return true;
  } finally {
    if (!arrived) {
      departure?.finish(true);
      arrival?.finish(false);
    }
    city.dispose();
  }
}
