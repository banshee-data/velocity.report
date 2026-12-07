import * as THREE from "../vendor/three/three.module.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";
import { CHASE_HISTORY_SECONDS, createChaseRig } from "./scene-chase.js";
import { horizonBasis } from "./scene-horizon.js";
import { imageryEye } from "./scene-road-alignment.js";

export function createSceneryCamera(orbit, controls, grounding) {
  const orthographic = new THREE.OrthographicCamera();
  const perspective = new THREE.PerspectiveCamera();
  const up = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const chase = createChaseRig(controls.upSensor, grounding);
  const basis = horizonBasis(controls.upSensor);
  let mode = "aerial";

  return {
    setMode(next) {
      if (mode !== next) chase.reset(true);
      mode = next;
    },
    get mode() {
      return mode;
    },
    get chaseSubjectId() {
      return mode === "chase" ? chase.subjectId : null;
    },
    get target() {
      if (mode === "aerial") return controls.target;
      if (mode === "chase") return chase.view?.target ?? controls.target;
      return target;
    },
    get historySeconds() {
      return mode === "chase" ? CHASE_HISTORY_SECONDS : 0;
    },
    observe(frame, partIndex, history, mask, playback, positions) {
      if (mode !== "chase") return;
      chase.observe(frame, partIndex, history, mask, playback);
      chase.interpolatePosition(frame, positions);
    },
    advance(seconds) {
      return mode === "chase" && chase.advance(seconds);
    },
    reset() {
      chase.reset();
    },
    current(imagery = false) {
      if (mode === "aerial") {
        const pos =
          imagery && controls.groundHeightAt
            ? imageryEye(
                orbit.position.toArray(),
                basis,
                controls.groundHeightAt,
              )
            : null;
        if (!pos) return orbit;
        perspective.copy(orbit);
        perspective.position.set(...pos);
        perspective.lookAt(controls.target);
        return perspective;
      }
      const [x, y, z] = controls.upSensor;
      up.set(toSceneX(x), toSceneY(z), toSceneZ(y));
      if (mode === "chase") {
        const view = chase.view;
        if (!view) return orbit;
        perspective.copy(orbit);
        perspective.position.copy(view.eye);
        perspective.up.copy(up);
        perspective.lookAt(view.target);
        return perspective;
      }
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

      eye.copy(target).addScaledVector(up, 1.65);
      target.copy(eye).addScaledVector(forward, 30);
      perspective.copy(orbit);
      perspective.position.copy(eye);
      perspective.up.copy(up);
      perspective.lookAt(target);
      return perspective;
    },
  };
}
