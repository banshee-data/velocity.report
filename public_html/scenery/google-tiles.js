// Bundled separately by Eleventy and imported only after acknowledgment.
import { TilesRenderer } from "3d-tiles-renderer/three";
import { LRUCache } from "3d-tiles-renderer/core";
import { GoogleCloudAuthPlugin } from "3d-tiles-renderer/core/plugins";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import {
  EdgesGeometry,
  Matrix3,
  Raycaster,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { createForegroundWindow } from "./foreground-window.js";
import {
  fitImageryHeight,
  IMAGERY_HEIGHT_LIMIT_M,
  LANE_CLEARANCE_M,
} from "../src/js/scene-road-alignment.js";

export function createRoadMarkingCasing(mark) {
  const perimeter = new EdgesGeometry(mark.geometry);
  const geometry = new LineSegmentsGeometry().fromEdgesGeometry(perimeter);
  perimeter.dispose();
  const material = new LineMaterial({
    color: 0x000000,
    // The colour pass covers the inner half of this two-pixel stroke.
    linewidth: 2,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const line = new LineSegments2(geometry, material);
  line.renderOrder = mark.renderOrder - 0.0625;
  line.visible = false;
  mark.add(line);
  return {
    line,
    dispose() {
      line.removeFromParent();
      material.dispose();
      geometry.dispose();
    },
  };
}

const googleOrigin = "https://tile.googleapis.com";
const rootPath = "/v1/3dtiles/root.json";
const rootURL = googleOrigin + rootPath;

// Use the visible meshes for display registration. The controls come from the
// independent survey, and the correction lives only in this renderer.
export function createRoadPlacement(tiles, ecefToScene, roadAlignment) {
  const group = tiles.group;
  group.matrix.copy(ecefToScene);
  group.matrixWorldNeedsUpdate = true;
  const controls = roadAlignment?.controls ?? [];
  let diagnostics = {
    state: controls.length ? "waiting" : "no-controls",
    controls: controls.length,
    matches: 0,
    masked: null,
  };
  const up = new Vector3().fromArray(roadAlignment?.up ?? [0, 1, 0]);
  const ray = new Raycaster(
    undefined,
    up.clone().negate(),
    0,
    2 * IMAGERY_HEIGHT_LIMIT_M,
  );
  ray.firstHitOnly = true;
  const hits = [];
  const normal = new Vector3();
  const normalMatrix = new Matrix3();
  let offset = 0;
  let lastFitAt = -Infinity;

  return {
    get diagnostics() {
      return diagnostics;
    },
    update(now) {
      if (
        !controls.length ||
        !tiles.visibleTiles.size ||
        now - lastFitAt < 1500
      )
        return;
      lastFitAt = now;
      const residuals = [];
      for (const point of controls) {
        // Follow the already-applied translation so each fit measures against
        // the original placement, with no accumulation on repeated updates.
        ray.ray.origin
          .fromArray(point)
          .addScaledVector(up, IMAGERY_HEIGHT_LIMIT_M + offset);
        hits.length = 0;
        tiles.raycast(ray, hits);
        const hit = hits[0];
        if (
          hit?.face &&
          normal
            .copy(hit.face.normal)
            .applyNormalMatrix(
              normalMatrix.getNormalMatrix(hit.object.matrixWorld),
            )
            .dot(up) >= 0.8
        ) {
          residuals.push(IMAGERY_HEIGHT_LIMIT_M - hit.distance);
        }
      }
      const fit = fitImageryHeight(residuals, controls.length);
      // A coarse overview can cover more stations than the detailed road.
      // Judge each visible mesh on its own support, keeping the previous
      // translation when this view cannot establish a coherent fit.
      if (fit && Math.abs(fit.offset - offset) >= 0.02) {
        offset = fit.offset;
        group.matrix.copy(ecefToScene);
        for (let i = 0; i < 3; i++)
          group.matrix.elements[12 + i] += offset * roadAlignment.up[i];
        group.matrixWorldNeedsUpdate = true;
        group.updateMatrixWorld(true);
      }
      const masked = residuals.filter(
        (value) => value + offset > LANE_CLEARANCE_M,
      ).length;
      diagnostics = {
        state: !fit
          ? "insufficient"
          : masked
            ? "occluded"
            : fit.matches < controls.length
              ? "partial"
              : "clear",
        controls: controls.length,
        matches: residuals.length,
        masked,
      };
    },
  };
}

function sessionFrom(tile) {
  const uri = tile?.content?.uri;
  if (uri) {
    const session = new URL(uri, rootURL).searchParams.get("session");
    if (session) return session;
  }
  for (const child of tile?.children ?? []) {
    const session = sessionFrom(child);
    if (session) return session;
  }
  return null;
}

// Keep the upstream visible-tile attribution collector. Own the transport so
// the layer can cancel the root as well as individual tiles, reject external
// URLs and report HTTP status without automatic paid retries.
class GoogleTransport extends GoogleCloudAuthPlugin {
  constructor(key, signal, reportError, session) {
    super({ apiToken: key });
    this.signal = signal;
    this.reportError = reportError;
    this.sharedSession = session;
    this.requestCount = 0;
    this.sessionActive = false;
  }

  #session;

  async fetchData(rawURL, options = {}) {
    this.signal.throwIfAborted();
    const url = new URL(rawURL, rootURL);
    if (
      url.origin !== googleOrigin ||
      !url.pathname.startsWith("/v1/3dtiles/")
    ) {
      throw new Error("Unexpected 3D Tiles content URL");
    }
    const root = url.pathname === rootPath;
    url.searchParams.set("key", this.apiToken);
    if (!root && !url.searchParams.has("session") && this.#session) {
      url.searchParams.set("session", this.#session);
    }
    const signal = options.signal
      ? AbortSignal.any([this.signal, options.signal])
      : this.signal;
    signal.throwIfAborted();
    this.requestCount++;
    const response =
      root && this.sharedSession
        ? await this.sharedSession.loadRoot(url)
        : await fetch(url, {
            signal,
            credentials: "omit",
            redirect: "error",
            referrerPolicy: "strict-origin",
          });
    signal.throwIfAborted();
    if (!response.ok) {
      this.reportError(response.status, root);
      throw new Error(`Google 3D Tiles HTTP ${response.status}`);
    }
    if (!root) return response;
    const json = await response.json();
    signal.throwIfAborted();
    this.#session = sessionFrom(json.root);
    this.sessionActive = Boolean(this.#session);
    if (!this.sessionActive)
      throw new Error("Google 3D Tiles returned no session");
    return json;
  }
}

export function clipSceneryToCorner(shader, cornerClip) {
  shader.uniforms.sceneryCornerClip = cornerClip;
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      "#include <common>\nuniform vec4 sceneryCornerClip;",
    )
    .replace(
      "#include <clipping_planes_fragment>",
      `#include <clipping_planes_fragment>
        if (sceneryCornerClip.x >= 0.0) {
          // Convert framebuffer pixels to CSS pixels, measured from the bottom left.
          vec2 offset = gl_FragCoord.xy * sceneryCornerClip.zw - sceneryCornerClip.xy;
          if (offset.x < max(0.0, offset.y)) discard;
        }`,
    );
}

function styleSceneryMaterial(material, cornerClip, dim) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${cacheKey}:scenery-corner:${dim}`;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    clipSceneryToCorner(shader, cornerClip);
    if (dim) {
      // Match CSS brightness(.65) saturate(.4) in display colour space.
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <colorspace_fragment>",
        `#include <colorspace_fragment>
          vec3 imagery = gl_FragColor.rgb;
          float grey = dot(imagery, vec3(0.213, 0.715, 0.072));
          gl_FragColor.rgb = 0.65 * mix(vec3(grey), imagery, 0.4);`,
      );
    }
  };
  material.needsUpdate = true;
}

/** Display-only layer interface used by the survey player. */
export function createSceneryLayer({
  key,
  session,
  scene,
  renderer,
  ecefToScene,
  roadAlignment,
  cutaway,
  onFatal,
}) {
  const lifetime = new AbortController();
  const tiles = new TilesRenderer(rootURL);
  let foreground;
  const viewport = new Vector2();
  const cornerClip = { value: new Vector4(-1, 0, 0, 0) };
  const shaded = new WeakSet();
  tiles.addEventListener("load-model", ({ scene: model }) => {
    model.traverse((node) => {
      for (const material of [node.material].flat()) {
        if (!material || shaded.has(material)) continue;
        shaded.add(material);
        styleSceneryMaterial(material, cornerClip, true);
      }
    });
    foreground?.apply(model);
  });
  const decoderBase = new URL("./decoders/", import.meta.url);
  const draco = new DRACOLoader().setDecoderPath(
    new URL("draco/", decoderBase).href,
  );
  draco.setWorkerLimit(2);
  const ktx2 = new KTX2Loader().setTranscoderPath(
    new URL("basis/", decoderBase).href,
  );
  ktx2.setWorkerLimit(2).detectSupport(renderer);
  // The Google content is self-contained GLB. Never let glTF subresources
  // bypass the request gate or escape onto an unexpected origin.
  tiles.manager.setURLModifier((uri) => {
    lifetime.signal.throwIfAborted();
    if (/^(blob:|data:)/.test(uri)) return uri;
    throw new Error("External glTF resources are unavailable in this layer");
  });
  const gltf = new GLTFLoader(tiles.manager)
    .setDRACOLoader(draco)
    .setKTX2Loader(ktx2);
  tiles.manager.addHandler(/\.(?:glb|gltf)$/i, gltf);

  let fatalMessage;
  let tileFailure = false;
  const fatal = (message) => {
    if (lifetime.signal.aborted || fatalMessage) return;
    fatalMessage = message;
    // Stop queued and active fetches now. Dispose outside renderer callbacks.
    lifetime.abort();
    queueMicrotask(() => onFatal(message));
  };
  const transport = new GoogleTransport(
    key,
    lifetime.signal,
    (status, root) => {
      if (status === 429)
        fatal("Google Maps quota or rate limit reached. Try again later.");
      else if (status === 401 || status === 403) {
        fatal(
          `Google Maps denied this request (HTTP ${status}). Check Map Tiles API access and the website restriction for ${location.origin}.`,
        );
      } else if (root) fatal("Google Maps could not start an imagery session.");
    },
    session,
  );
  tiles.registerPlugin(transport);
  tiles.addEventListener("load-error", ({ tile }) => {
    if (lifetime.signal.aborted) return;
    if (tile) tileFailure = true;
    else
      fatal(
        "Google Maps could not load imagery. Check the connection and try again.",
      );
  });

  tiles.errorTarget = 20;
  // Give this renderer its own in-memory working set. The library defaults
  // are shared between renderer instances and budgeted for larger scenes.
  tiles.lruCache = Object.assign(new LRUCache(), {
    unloadPriorityCallback: tiles.lruCache.unloadPriorityCallback,
    minBytesSize: 48 * 1024 ** 2,
    maxBytesSize: 96 * 1024 ** 2,
  });
  tiles.group.matrixAutoUpdate = false;
  let roadPlacement = createRoadPlacement(tiles, ecefToScene, roadAlignment);
  scene.add(tiles.group);
  let previousCamera;

  return {
    moveTo(target) {
      if (foreground)
        tiles.forEachLoadedModel((model) => foreground.restore(model));
      foreground?.dispose();
      foreground = undefined;
      cornerClip.value.x = -1;
      cutaway = target.cutaway;
      scene = target.scene;
      renderer = target.renderer;
      onFatal = target.onFatal;
      roadPlacement = createRoadPlacement(
        tiles,
        target.ecefToScene,
        target.roadAlignment,
      );
      scene.add(tiles.group);
    },
    update(
      camera,
      foregroundOrigin,
      frame,
      renderTarget = renderer,
      corner = null,
    ) {
      if (lifetime.signal.aborted) return;
      if (foregroundOrigin && foreground === undefined) {
        foreground = createForegroundWindow(cutaway);
        if (foreground) {
          tiles.forEachLoadedModel((model) => foreground.apply(model));
          if (foreground.floor) {
            styleSceneryMaterial(foreground.floor.material, cornerClip, false);
            scene.add(foreground.floor);
          }
        }
      }
      camera.updateMatrixWorld();
      const pixelRatio = renderTarget.getPixelRatio();
      const size = renderTarget.getDrawingBufferSize(viewport);
      if (corner)
        cornerClip.value.set(
          corner.x,
          corner.y,
          corner.width / size.x,
          corner.height / size.y,
        );
      else cornerClip.value.x = -1;
      const windowVisible = foreground?.update(
        size,
        camera,
        foregroundOrigin,
        frame.inset * pixelRatio,
        frame.radius * pixelRatio,
        pixelRatio,
      );
      if (previousCamera !== camera) {
        if (previousCamera) tiles.deleteCamera(previousCamera);
        tiles.setCamera(camera);
        previousCamera = camera;
      }
      tiles.group.updateMatrixWorld(true);
      tiles.setResolutionFromRenderer(camera, renderTarget);
      try {
        tiles.update();
        roadPlacement.update(performance.now());
        if (foreground?.floor)
          foreground.floor.visible =
            windowVisible && tiles.visibleTiles.size > 0;
      } catch {
        fatal(
          "The Google 3D renderer stopped. Survey playback is still available.",
        );
      }
    },
    get diagnostics() {
      return {
        sessionActive: transport.sessionActive,
        requests: transport.requestCount,
        visible: tiles.visibleTiles.size,
        queued:
          tiles.stats.queued + tiles.stats.downloading + tiles.stats.parsing,
        failed: tiles.stats.failed,
        cacheBytes: tiles.lruCache.cachedBytes,
        tileFailure,
        road: roadPlacement.diagnostics,
        credits:
          tiles.getAttributions().find((entry) => entry.type === "string")
            ?.value ?? "",
      };
    },
    dispose() {
      lifetime.abort();
      tiles.group.removeFromParent();
      tiles.dispose();
      foreground?.dispose();
      draco.dispose();
      ktx2.dispose();
    },
  };
}
