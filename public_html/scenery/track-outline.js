import { Group } from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";

export function createTrackOutline(edges, colour, width, foreground) {
  const geometry = new LineSegmentsGeometry().fromEdgesGeometry(edges);
  const group = new Group();
  const stroke = (color, order) => {
    const material = new LineMaterial({
      color,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const line = new LineSegments2(geometry, material);
    line.renderOrder = order;
    group.add(line);
    return material;
  };
  const casing = stroke(0x0f172a, foreground ? 1000 : 8);
  const front = stroke(colour, foreground ? 1001 : 9);
  const outline = {
    group,
    setColour: (color) => front.color.setHex(color),
    setWidth(pixels) {
      front.linewidth = pixels;
      casing.linewidth = pixels + (pixels >= 2.5 ? 2.2 : 1.1);
    },
    setOverImagery(overImagery) {
      casing.depthTest = front.depthTest = !(overImagery || foreground);
    },
    setOpacity(opacity) {
      casing.opacity = front.opacity = opacity;
    },
    dispose() {
      group.removeFromParent();
      casing.dispose();
      front.dispose();
      geometry.dispose();
    },
  };
  outline.setWidth(width);
  outline.setOverImagery(false);
  return outline;
}
