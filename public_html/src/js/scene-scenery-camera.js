import * as THREE from "../vendor/three/three.module.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";

export function createSceneryCamera(orbit, controls) {
  const orthographic = new THREE.OrthographicCamera();
  const perspective = new THREE.PerspectiveCamera();
  const up = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  const forward = new THREE.Vector3();
  let track = null;
  let part = -1;
  let mode = "aerial";

  return {
    setMode(next) {
      mode = next;
    },
    get mode() {
      return mode;
    },
    observe(tracks, partIndex) {
      if (mode !== "chase") return;
      const vehicle = (t) =>
        ["car", "bus", "truck", "motorcyclist"].includes(t.c) &&
        [t.x, t.y, t.z, t.hdg].every(Number.isFinite) &&
        t.spd > 1;
      const previous =
        part === partIndex &&
        tracks.find((t) => t.id === track?.id && vehicle(t));
      track = previous || tracks.find(vehicle) || null;
      part = partIndex;
    },
    current() {
      if (mode === "aerial" || (mode === "chase" && !track)) return orbit;
      const [x, y, z] = controls.upSensor;
      up.set(toSceneX(x), toSceneY(z), toSceneZ(y));
      target.set(...controls.groundPoint);
      forward
        .set(0, 0, -1)
        .applyQuaternion(orbit.quaternion)
        .projectOnPlane(up);
      if (forward.lengthSq() < 1e-8) forward.copy(orbit.up).projectOnPlane(up);
      forward.normalize();

      if (mode === "ortho") {
        target.copy(controls.target);
        const halfHeight =
          orbit.position.distanceTo(target) *
          Math.tan(THREE.MathUtils.degToRad(orbit.fov / 2));
        orthographic.top = halfHeight;
        orthographic.bottom = -halfHeight;
        orthographic.right = halfHeight * orbit.aspect;
        orthographic.left = -orthographic.right;
        orthographic.near = orbit.near;
        orthographic.far = orbit.far;
        orthographic.position
          .copy(target)
          .addScaledVector(up, Math.max(80, halfHeight * 2));
        orthographic.up.copy(orbit.up).projectOnPlane(up);
        if (orthographic.up.lengthSq() < 1e-8) orthographic.up.copy(forward);
        orthographic.lookAt(target);
        orthographic.updateProjectionMatrix();
        return orthographic;
      }

      if (mode === "chase") {
        target.set(toSceneX(track.x), toSceneY(track.z), toSceneZ(track.y));
        forward
          .set(Math.cos(track.hdg), 0, -Math.sin(track.hdg))
          .projectOnPlane(up)
          .normalize();
        eye.copy(target).addScaledVector(up, 3.4).addScaledVector(forward, -7);
        target.addScaledVector(up, 1.4).addScaledVector(forward, 7);
      } else {
        eye.copy(target).addScaledVector(up, 1.65);
        target.copy(eye).addScaledVector(forward, 30);
      }
      perspective.copy(orbit);
      perspective.position.copy(eye);
      perspective.up.copy(up);
      perspective.lookAt(target);
      return perspective;
    },
  };
}
