import * as THREE from "../vendor/three/three.module.js";
import { toSceneX, toSceneY, toSceneZ } from "./scene-coords.js";

export const TRACK_OUTLINE_OPACITY = 0.95;
export const TRACK_FILL_OPACITY = 0.22;
export const SPEED_BEAM_STRIPE_SPACING_M = 8;

const viewForward = new THREE.Vector3();
const viewUp = new THREE.Vector3();
const viewSide = new THREE.Vector3();
const viewBasis = new THREE.Matrix4();

// Use a complete published box centre, or fall back to the track position.
export function trackBoxAnchor(track) {
  return Number.isFinite(track.bx) && Number.isFinite(track.by)
    ? [track.bx, track.by]
    : [track.x, track.y];
}

export function trackBoxSize(track) {
  // The minimum extent keeps small measurements legible at street scale.
  return [track.l, track.h, track.w].map((extent) =>
    Math.max(extent || 0, 0.9),
  );
}

/** Project only the survey view onto the independent terrain, in true vertical. */
export function createTrackGrounding(basis, groundHeightAt, trackBoxYaw) {
  function onGround(point) {
    const level = basis.toLevel(point);
    const height = groundHeightAt(level[0], level[2]);
    if (!Number.isFinite(height)) return point;
    level[1] = height;
    return basis.fromLevel(level);
  }
  return {
    onGround,
    pose(track) {
      const [x, y] = trackBoxAnchor(track);
      const base = onGround([toSceneX(x), toSceneY(track.z), toSceneZ(y)]);
      const override = trackBoxYaw?.(track.id);
      const yaw = override ?? track.bh ?? track.hdg ?? 0;
      const [east, , south] = basis.toLevel([Math.cos(yaw), 0, -Math.sin(yaw)]);
      const length = Math.hypot(east, south);
      const forward =
        length > 1e-6
          ? basis.fromLevel([east / length, 0, south / length])
          : basis.east;
      return { base, forward, up: basis.up, travelAligned: override != null };
    },
  };
}

export function createTrackBoxGeometry() {
  const fill = new THREE.BoxGeometry(1, 1, 1);
  return { fill, edges: new THREE.EdgesGeometry(fill) };
}

export function createTrackBoxMaterials(colour) {
  return {
    edges: new THREE.LineBasicMaterial({
      color: colour,
      transparent: true,
      opacity: TRACK_OUTLINE_OPACITY,
      depthWrite: false,
    }),
    fill: new THREE.MeshBasicMaterial({
      color: colour,
      transparent: true,
      opacity: TRACK_FILL_OPACITY,
      depthWrite: false,
    }),
  };
}

/** A striped extension of the box, in the box's local coordinate frame. */
export function createTrackSpeedBeam(geometry, height, phase = { value: 0 }) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      colour: { value: new THREE.Color() },
      baseColour: { value: new THREE.Color() },
      height: { value: height },
      opacity: { value: 1 },
      drift: { value: 0 },
      phase,
    },
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float height;
      varying float heightMetres;

      void main() {
        heightMetres = (position.y + 0.5) * height;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 colour;
      uniform vec3 baseColour;
      uniform float opacity;
      uniform float drift;
      uniform float phase;
      varying float heightMetres;

      void main() {
        float cycle = (heightMetres + phase * drift) / ${SPEED_BEAM_STRIPE_SPACING_M.toFixed(1)};
        float distanceFromStripe = abs(fract(cycle) - 0.5);
        float edge = clamp(fwidth(cycle), 0.01, 0.25);
        float stripe = 1.0 - smoothstep(0.18 - edge, 0.18 + edge, distanceFromStripe);
        gl_FragColor = vec4(mix(baseColour, colour, stripe), opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const beam = new THREE.Mesh(geometry, material);
  beam.name = "Track speed beam";
  return beam;
}

export function placeTrackBox(box, anchor, size, yaw, pose = null) {
  box.scale.set(...size);
  if (pose) {
    viewUp.fromArray(pose.up);
    viewForward.fromArray(pose.forward);
    viewSide.crossVectors(viewForward, viewUp);
    box.position.fromArray(pose.base).addScaledVector(viewUp, size[1] / 2);
    box.quaternion.setFromRotationMatrix(
      viewBasis.makeBasis(viewForward, viewUp, viewSide),
    );
    return;
  }
  // The recording's z is the box base. Positive ENU yaw takes +X
  // north, which is -Z after the conversion to Three.js.
  box.position.set(
    toSceneX(anchor[0]),
    toSceneY(anchor[2]) + size[1] / 2,
    toSceneZ(anchor[1]),
  );
  box.rotation.set(0, yaw, 0);
}
