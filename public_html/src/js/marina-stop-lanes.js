// Local sensor metres. Reviewed Gerardus travel paths from the Marina lane
// painter export in #1396 (placement gms:01M8W5Y49HY92RYPMT2V2EE57R).
// Only vertices needed near the junction are included. The footprint is drawn
// from their junction mouths and the DataSF street axes. The edges are estimates.
const MARINA_CAR_LENGTH_M = 4.5;
const MARINA_APPROACH_M = 3 * MARINA_CAR_LENGTH_M;
const marinaJunction = [
  [-8, 9.8],
  [14.4, 11.7],
  [14, 19],
  [-8, 17],
];

// Preserve the scoring box bearing while adding reviewed approach vertices.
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

const [{ ux: alongX, uy: alongY }] = edges([
  eastboundInnerNear,
  eastboundInnerFar,
]);
const along = (x, y) => x * alongX + y * alongY;
const across = (x, y) => x * alongY - y * alongX;
const junctionStations = marinaJunction.map(([x, y]) => along(x, y));
const near = Math.min(...junctionStations) - MARINA_APPROACH_M;
const far = Math.max(...junctionStations) + MARINA_APPROACH_M;
const broderickLimit =
  Math.min(...marinaJunction.map(([x, y]) => across(x, y))) -
  MARINA_CAR_LENGTH_M;

// Station and cross-road offset in metres. The north edge follows the step
// in registered 3DEP ground profiles (about 16.7 m at the low-station end,
// 16.3 m at the high-station end). The south corners follow the mapped curb
// returns (DataSF emxt-b6yg/2072 and /4789), with the high-station straight
// edge fitted to the current ground step near -1.9 m.
const scoringBoundary = [
  [near, 16.7],
  [far, 16.3],
  [far, -1.9],
  [25, -1.9],
  [22.8, -2.94],
  [21.21, -3.67],
  [20.1, -4.8],
  [19.44, -6.24],
  [19.3, -7.34],
  [19.27, broderickLimit],
  [7.45, broderickLimit],
  [7.49, -7.22],
  [7.17, -5.52],
  [6.23, -4.05],
  [4.81, -3.04],
  [2.96, -2.62],
  [near, -2.57],
];

export const MARINA_MINIMUM_BOUNDARY_COLOUR = "#63f0db";
export const marinaMinimumBoundary = scoringBoundary.map(
  ([station, offset]) => [
    offset * alongY + station * alongX,
    -offset * alongX + station * alongY,
  ],
);
const scoringEdges = edges([
  ...marinaMinimumBoundary,
  marinaMinimumBoundary[0],
]);

export function inMarinaMinimumArea({ x, y }) {
  const station = along(x, y);
  if (station < near - 1e-9 || station > far + 1e-9) return false;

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
}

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
