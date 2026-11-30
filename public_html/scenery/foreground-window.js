// A view through foreground scenery, bounded by the independent orbit target.
// This clips fragments during display without reading or editing tile data.
export function createForegroundWindow() {
  const viewport = { value: null };
  const focusDepth = { value: 0 };
  const installed = new WeakSet();

  return {
    update(size, depth) {
      viewport.value = size;
      focusDepth.value = depth;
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
            shader.vertexShader = shader.vertexShader
              .replace(
                "#include <common>",
                "#include <common>\nvarying float foregroundViewDepth;",
              )
              .replace(
                "#include <project_vertex>",
                "#include <project_vertex>\nforegroundViewDepth = -mvPosition.z;",
              );
            shader.fragmentShader = shader.fragmentShader
              .replace(
                "#include <common>",
                `#include <common>
              varying float foregroundViewDepth;
              uniform vec2 foregroundViewport;
              uniform float foregroundFocusDepth;`,
              )
              .replace(
                "#include <clipping_planes_fragment>",
                `#include <clipping_planes_fragment>
              if (foregroundFocusDepth > 0.0 &&
                  foregroundViewDepth < foregroundFocusDepth * 0.88) {
                float width = min(foregroundViewport.x * 0.82, foregroundViewport.y * 1.10);
                vec2 extent = width * vec2(0.5, 9.0 / 32.0);
                float radius = extent.y * 0.24;
                vec2 p = abs(gl_FragCoord.xy - foregroundViewport * 0.5) - extent + radius;
                float edge = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - radius;
                float aperture = 1.0 - smoothstep(-extent.y * 0.12, 0.0, edge);
                float nearMask = 1.0 - smoothstep(0.65, 0.88,
                  foregroundViewDepth / foregroundFocusDepth);
                // Stable screen-door coverage feathers the opening without
                // moving tile materials into the transparent render pass.
                float pixel = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy),
                  vec2(0.06711056, 0.00583715))));
                if (pixel < aperture * nearMask) discard;
              }`,
              );
          };
          material.needsUpdate = true;
        }
      });
    },
  };
}
