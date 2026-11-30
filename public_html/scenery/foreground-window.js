import { CanvasTexture, NearestFilter, Vector3, Vector4 } from "three";

// Rasterise the independent vector footprints once for a per-fragment lookup.
// This is world-space building coverage and is never drawn onto the viewport.
function footprintCoverage(footprints, basis) {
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
  const width = maxX - minX;
  const height = maxZ - minZ;
  if (!(width > 0 && height > 0 && Number.isFinite(width + height)))
    return null;

  const metresPerPixel = Math.max(0.25, Math.max(width, height) / 1024);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width / metresPerPixel);
  canvas.height = Math.ceil(height / metresPerPixel);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const sx = canvas.width / width;
  const sy = canvas.height / height;
  ctx.setTransform(sx, 0, 0, sy, -minX * sx, -minZ * sy);
  for (const rings of polygons) {
    ctx.beginPath();
    for (const ring of rings) {
      if (!ring.length) continue;
      ctx.moveTo(...ring[0]);
      for (let i = 1; i < ring.length; i++) ctx.lineTo(...ring[i]);
      ctx.closePath();
    }
    ctx.fill("evenodd");
  }
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = NearestFilter;
  return { texture, bounds: new Vector4(minX, minZ, 1 / width, 1 / height) };
}

// Keep the rounded opening invisible on the road and in clear views.
export function createForegroundWindow(cutaway) {
  if (!cutaway?.footprints?.length) return null;
  const { footprints, basis } = cutaway;
  const coverage = footprintCoverage(footprints, basis);
  if (!coverage) return null;
  const viewport = { value: null };
  const focusDepth = { value: 0 };
  const inset = { value: 0 };
  const east = { value: new Vector3(...basis.east) };
  const south = { value: new Vector3(...basis.south) };
  const footprintBounds = { value: coverage.bounds };
  const footprintMask = { value: coverage.texture };
  const installed = new WeakSet();

  return {
    update(size, depth, sideInset) {
      viewport.value = size;
      focusDepth.value = depth;
      inset.value = sideInset;
    },
    apply(model) {
      model.traverse((object) => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) {
          if (installed.has(material)) continue;
          installed.add(material);
          const compile = material.onBeforeCompile;
          const originalKey = material.customProgramCacheKey();
          material.customProgramCacheKey = () => originalKey + ":foreground";
          material.onBeforeCompile = (shader, renderer) => {
            compile.call(material, shader, renderer);
            shader.uniforms.foregroundViewport = viewport;
            shader.uniforms.foregroundFocusDepth = focusDepth;
            shader.uniforms.foregroundInset = inset;
            shader.uniforms.foregroundEast = east;
            shader.uniforms.foregroundSouth = south;
            shader.uniforms.foregroundFootprintBounds = footprintBounds;
            shader.uniforms.foregroundFootprints = footprintMask;
            shader.vertexShader = shader.vertexShader
              .replace(
                "#include <common>",
                `#include <common>
                varying float foregroundViewDepth;
                varying vec2 foregroundLevel;
                uniform vec3 foregroundEast;
                uniform vec3 foregroundSouth;`,
              )
              .replace(
                "#include <project_vertex>",
                `#include <project_vertex>
                foregroundViewDepth = -mvPosition.z;
                vec3 sceneryPosition = cameraPosition +
                  transpose(mat3(viewMatrix)) * mvPosition.xyz;
                foregroundLevel = vec2(dot(sceneryPosition, foregroundEast),
                  dot(sceneryPosition, foregroundSouth));`,
              );
            shader.fragmentShader = shader.fragmentShader
              .replace(
                "#include <common>",
                `#include <common>
              varying float foregroundViewDepth;
              varying vec2 foregroundLevel;
              uniform vec2 foregroundViewport;
              uniform float foregroundFocusDepth;
              uniform float foregroundInset;
              uniform vec4 foregroundFootprintBounds;
              uniform sampler2D foregroundFootprints;`,
              )
              .replace(
                "#include <clipping_planes_fragment>",
                `#include <clipping_planes_fragment>
              if (foregroundFocusDepth > 0.0 &&
                  foregroundViewDepth < foregroundFocusDepth * 0.88) {
                float halfWidth = max(foregroundViewport.x * 0.5 - foregroundInset, 0.0);
                vec2 extent = vec2(halfWidth, min(halfWidth * 9.0 / 16.0, foregroundViewport.y * 0.38));
                float radius = extent.y * 0.15;
                vec2 p = abs(gl_FragCoord.xy - foregroundViewport * 0.5) - extent + radius;
                float edge = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - radius;
                if (edge < 0.0) {
                  vec2 uv = (foregroundLevel - foregroundFootprintBounds.xy) *
                    foregroundFootprintBounds.zw;
                  if (all(greaterThanEqual(uv, vec2(0.0))) &&
                      all(lessThanEqual(uv, vec2(1.0))) &&
                      texture2D(foregroundFootprints, uv).a > 0.5) discard;
                }
              }`,
              );
          };
          material.needsUpdate = true;
        }
      });
    },
    dispose() {
      coverage.texture.dispose();
    },
  };
}
