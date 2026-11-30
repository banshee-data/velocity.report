import {
  DataTexture,
  DoubleSide,
  FloatType,
  Mesh,
  MeshBasicMaterial,
  RGFormat,
  Vector3,
  Vector4,
} from "three";

const FOOTPRINT_EDGE_ALLOWANCE_M = 1.5;
const FLOOR_CLEARANCE_M = 1.1;

// Rasterise the independent vector footprints once for a per-fragment lookup.
// This is world-space building coverage and is never drawn onto the viewport.
function footprintCoverage(footprints, basis, groundHeightAt) {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  const polygons = footprints.map((rings) =>
    rings.map((ring) =>
      ring.map(([x, y, z = 0]) => {
        const [east, , south] = basis.toLevel([x, z, -y]);
        minX = Math.min(minX, east);
        minZ = Math.min(minZ, south);
        maxX = Math.max(maxX, east);
        maxZ = Math.max(maxZ, south);
        return [east, south];
      }),
    ),
  );
  const allowance = FOOTPRINT_EDGE_ALLOWANCE_M;
  minX -= allowance;
  minZ -= allowance;
  const width = maxX - minX + allowance;
  const height = maxZ - minZ + allowance;
  if (!(width > 0 && height > 0 && Number.isFinite(width + height)))
    return null;

  const metresPerPixel = Math.max(0.25, Math.max(width, height) / 512);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width / metresPerPixel);
  canvas.height = Math.ceil(height / metresPerPixel);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const sx = canvas.width / width;
  const sy = canvas.height / height;
  ctx.setTransform(sx, 0, 0, sy, -minX * sx, -minZ * sy);
  const pathRing = (ring) => {
    if (!ring.length) return;
    ctx.moveTo(...ring[0]);
    for (let i = 1; i < ring.length; i++) ctx.lineTo(...ring[i]);
    ctx.closePath();
  };
  ctx.lineWidth = 2 * allowance;
  ctx.lineJoin = "round";
  for (const rings of polygons) {
    // Allow a small alignment margin outside a building, keeping courtyards open.
    ctx.save();
    ctx.beginPath();
    ctx.rect(minX, minZ, width, height);
    pathRing(rings[0]);
    ctx.clip("evenodd");
    ctx.beginPath();
    pathRing(rings[0]);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    for (const ring of rings) pathRing(ring);
    ctx.fill("evenodd");
  }
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const samples = new Float32Array(canvas.width * canvas.height * 2);
  let hasGround = false;
  for (let row = 0; row < canvas.height; row++) {
    for (let column = 0; column < canvas.width; column++) {
      const index = row * canvas.width + column;
      if (pixels[index * 4 + 3] <= 127) continue;
      const ground = groundHeightAt(
        minX + (column + 0.5) / sx,
        minZ + (row + 0.5) / sy,
      );
      if (!Number.isFinite(ground)) continue;
      samples[index * 2] = ground + FLOOR_CLEARANCE_M;
      samples[index * 2 + 1] = 1;
      hasGround = true;
    }
  }
  if (!hasGround) return null;
  const texture = new DataTexture(
    samples,
    canvas.width,
    canvas.height,
    RGFormat,
    FloatType,
  );
  texture.needsUpdate = true;
  return { texture, bounds: new Vector4(minX, minZ, 1 / width, 1 / height) };
}

// Keep the rounded opening invisible on the road and in clear views.
export function createForegroundWindow(cutaway) {
  if (!cutaway?.footprints?.length) return null;
  const { footprints, basis, groundHeightAt, groundGeometry } = cutaway;
  const coverage = footprintCoverage(footprints, basis, groundHeightAt);
  if (!coverage) return null;
  const viewport = { value: null };
  // Projected origin in pixels, view-space depth, and perspective flag.
  const focus = { value: new Vector4() };
  const viewOrigin = new Vector3();
  const frame = { value: new Vector3() };
  const east = { value: new Vector3(...basis.east) };
  const up = { value: new Vector3(...basis.up) };
  const south = { value: new Vector3(...basis.south) };
  const footprintBounds = { value: coverage.bounds };
  const footprintMask = { value: coverage.texture };
  const installed = new WeakMap();

  function forEachMaterial(model, visit) {
    model.traverse((object) => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) visit(material);
    });
  }

  function apply(model, isFloor = false) {
    forEachMaterial(model, (material) => {
      if (installed.has(material)) return;
      const compile = material.onBeforeCompile;
      const cacheKey = material.customProgramCacheKey;
      const originalKey = cacheKey.call(material);
      installed.set(material, { compile, cacheKey });
      material.customProgramCacheKey = () =>
        originalKey + (isFloor ? ":foreground-floor" : ":foreground");
      material.onBeforeCompile = (shader, renderer) => {
        compile.call(material, shader, renderer);
        shader.uniforms.foregroundViewport = viewport;
        shader.uniforms.foregroundFocus = focus;
        shader.uniforms.foregroundFrame = frame;
        shader.uniforms.foregroundEast = east;
        shader.uniforms.foregroundUp = up;
        shader.uniforms.foregroundSouth = south;
        shader.uniforms.foregroundFootprintBounds = footprintBounds;
        shader.uniforms.foregroundFootprints = footprintMask;
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
                varying float foregroundViewDepth;
                varying vec3 foregroundLevel;
                uniform vec3 foregroundEast;
                uniform vec3 foregroundUp;
                uniform vec3 foregroundSouth;`,
          )
          .replace(
            "#include <project_vertex>",
            `#include <project_vertex>
                foregroundViewDepth = -mvPosition.z;
                vec3 sceneryPosition = cameraPosition +
                  transpose(mat3(viewMatrix)) * mvPosition.xyz;
                foregroundLevel = vec3(dot(sceneryPosition, foregroundEast),
                  dot(sceneryPosition, foregroundUp),
                  dot(sceneryPosition, foregroundSouth));`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
              varying float foregroundViewDepth;
              varying vec3 foregroundLevel;
              uniform vec2 foregroundViewport;
              uniform vec4 foregroundFocus;
              uniform vec3 foregroundFrame;
              uniform vec4 foregroundFootprintBounds;
              uniform sampler2D foregroundFootprints;`,
          )
          .replace(
            "#include <clipping_planes_fragment>",
            `#include <clipping_planes_fragment>
              ${
                isFloor
                  ? ""
                  : `bool facesUp = false;
              if (foregroundFocus.z > 0.0) {
                // Preserve floor and ramp surfaces seen from above, even high
                // above the terrain. Walls and undersides can still be cut.
                vec3 facing = cross(dFdx(foregroundLevel), dFdy(foregroundLevel));
                facesUp = facing.y > 0.0 &&
                  facing.y * facing.y >= dot(facing, facing) * 0.5;
              }`
              }
              vec2 coverage = vec2(0.0);
              float edge = 1.0;
              float aperture = 0.0;
              if (foregroundViewDepth > 0.0 &&
                  foregroundViewDepth < foregroundFocus.z) {
                // Bound the cut by the window's sightlines. From halfway to
                // the origin, the cross-section tapers linearly in view space.
                float projectionDepth = foregroundFocus.w > 0.0
                  ? foregroundViewDepth : foregroundFocus.z * 0.5;
                aperture = min(1.0, (foregroundFocus.z - foregroundViewDepth) / projectionDepth);
                float halfWidth = max(foregroundViewport.x * 0.5 - foregroundFrame.x, 0.0);
                vec2 extent = aperture * vec2(halfWidth, min(halfWidth * 9.0 / 16.0, foregroundViewport.y * 0.38));
                float radius = min(aperture * foregroundFrame.y, extent.y);
                vec2 p = abs(gl_FragCoord.xy - foregroundFocus.xy) - extent + radius;
                edge = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - radius;
                if (edge < 0.0) {
                  vec2 uv = (foregroundLevel.xz - foregroundFootprintBounds.xy) *
                    foregroundFootprintBounds.zw;
                  if (all(greaterThanEqual(uv, vec2(0.0))) &&
                      all(lessThanEqual(uv, vec2(1.0)))) {
                    coverage = texture2D(foregroundFootprints, uv).rg;
                  }
                }
              }
              ${
                isFloor
                  ? "if (coverage.y < 0.5) discard;"
                  : `bool cutsScenery = coverage.y > 0.5 && foregroundLevel.y > coverage.x && !facesUp;
                   if (cutsScenery && edge < -foregroundFrame.z * aperture) discard;`
              }`,
          )
          .replace(
            "#include <opaque_fragment>",
            isFloor
              ? "#include <opaque_fragment>"
              : `if (cutsScenery) outgoingLight = mix(outgoingLight, vec3(0.16, 0.23, 0.27), 0.65);
                     #include <opaque_fragment>`,
          );
      };
      material.needsUpdate = true;
    });
  }

  // Draw surveyed ground behind the tile pass so an open shell never needs a
  // synthetic floor. Tiles with their own ground still paint over this mesh.
  const floor = groundGeometry
    ? new Mesh(
        groundGeometry,
        new MeshBasicMaterial({
          color: 0x1c2b32,
          side: DoubleSide,
          depthTest: false,
          depthWrite: false,
        }),
      )
    : null;
  if (floor) {
    floor.renderOrder = -100;
    floor.visible = false;
    apply(floor, true);
  }
  return {
    floor,
    apply,
    restore(model) {
      forEachMaterial(model, (material) => {
        const original = installed.get(material);
        if (!original) return;
        material.onBeforeCompile = original.compile;
        material.customProgramCacheKey = original.cacheKey;
        material.needsUpdate = true;
        installed.delete(material);
      });
    },
    update(size, camera, origin, sideInset, radius, stroke) {
      viewport.value = size;
      focus.value.z = 0;
      if (origin) {
        viewOrigin.copy(origin).applyMatrix4(camera.matrixWorldInverse);
        const depth = -viewOrigin.z;
        if (depth > camera.near) {
          viewOrigin.applyMatrix4(camera.projectionMatrix);
          if (Math.max(Math.abs(viewOrigin.x), Math.abs(viewOrigin.y)) <= 1)
            focus.value.set(
              (viewOrigin.x * 0.5 + 0.5) * size.x,
              (viewOrigin.y * 0.5 + 0.5) * size.y,
              depth,
              Number(camera.isPerspectiveCamera === true),
            );
        }
      }
      frame.value.set(sideInset, radius, stroke);
      return focus.value.z > 0;
    },
    dispose() {
      floor?.removeFromParent();
      floor?.material.dispose();
      coverage.texture.dispose();
    },
  };
}
