import geometry from "./marina-review-geometry.json" with { type: "json" };

// Local sensor metres. Reviewed Gerardus travel paths from the Marina lane
// painter export in #1396 (placement gms:01M8W5Y49HY92RYPMT2V2EE57R).
// Reviewed approach vertices shared by the lane paths.
const eastboundInnerNear = [6.75, -2.88];
const eastboundInnerFar = [5.33, 24.39];

export const marinaLanes = [
  [
    "Marina eastbound inner",
    3.05,
    [
      [4.13, 46.61],
      eastboundInnerFar,
      [5.85, 13.28],
      eastboundInnerNear,
      [7.92, -19.08],
    ],
  ],
  [
    "Marina eastbound outer",
    3.21,
    [
      [0.98, 46.93],
      [2.19, 24.7],
      [3.26, 13.67],
      [3.73, -2.58],
      [4.97, -18.79],
    ],
  ],
  [
    "Marina westbound outer",
    3.18,
    [
      [14.61, -18.74],
      [13.69, -3.58],
      [12.89, 9.56],
      [11.91, 25.74],
      [10.68, 45.96],
    ],
  ],
  [
    "Marina westbound inner",
    3.05,
    [
      [10.96, -18.38],
      [9.79, -3.19],
      [8.61, 9.83],
      [8.21, 26.11],
      [7.26, 46.3],
    ],
  ],
  [
    "Turn onto Broderick",
    3.05,
    [
      [9.4, 1.11],
      [8.27, 4],
      [6.21, 6.78],
      [3.39, 9.21],
      [0.15, 10.94],
      [-4.9, 12.45],
      [-10.05, 12.87],
    ],
  ],
  [
    "Broderick northbound",
    2.4,
    [
      [-18.57, 11.3],
      [-8.56, 10.95],
      [-6.56, 11.02],
      [-2.59, 11.76],
      [-0.64, 12.37],
      [1.34, 12.74],
    ],
  ],
  [
    "Broderick southbound",
    2.49,
    [
      [-4.85, 15.8],
      [-10.76, 14.35],
      [-16.72, 13.83],
    ],
  ],
];

function edges(points) {
  return points.slice(1).map(([x, y], i) => {
    const [startX, startY] = points[i];
    const dx = x - startX;
    const dy = y - startY;
    const length = Math.hypot(dx, dy);
    return { startX, startY, ux: dx / length, uy: dy / length, length };
  });
}

function offset(x, y, { startX, startY, ux, uy }) {
  const dx = x - startX;
  const dy = y - startY;
  return [dx * ux + dy * uy, dy * ux - dx * uy];
}

export const MARINA_MINIMUM_BOUNDARY_COLOUR = "#63f0db";
export const marinaMinimumBoundary = geometry.scoring;

export function scoringArea(corners) {
  const scoringEdges = edges([...corners, corners[0]]);
  return ({ x, y }) => {
    let inside = false;
    for (const edge of scoringEdges) {
      const [distance, lateral] = offset(x, y, edge);
      if (
        Math.abs(lateral) <= 1e-9 &&
        distance >= -1e-9 &&
        distance <= edge.length + 1e-9
      )
        return true;
      const endY = edge.startY + edge.uy * edge.length;
      if (
        edge.startY > y !== endY > y &&
        x < edge.startX + (y - edge.startY) * (edge.ux / edge.uy)
      )
        inside = !inside;
    }
    return inside;
  };
}

export const inMarinaMinimumArea = scoringArea(marinaMinimumBoundary);

const lanes = marinaLanes.map(([name, width, points]) => ({
  name,
  halfWidth: width / 2,
  segments: edges(points),
}));

export function marinaLaneAt({ x, y }) {
  // Match the nearest path inside its own width, including the rounded joins.
  let lane = null;
  let nearest = Infinity;
  for (const { name, halfWidth, segments } of lanes) {
    for (const segment of segments) {
      const [along, cross] = offset(x, y, segment);
      const outside = along - Math.max(0, Math.min(segment.length, along));
      const distance = Math.hypot(outside, cross);
      if (distance <= halfWidth && distance < nearest) {
        nearest = distance;
        lane = name;
      }
    }
  }
  return lane;
}
