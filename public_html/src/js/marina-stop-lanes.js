// Local sensor metres. Reviewed Gerardus travel paths from the Marina lane
// painter export in #1396 (placement gms:01M8W5Y49HY92RYPMT2V2EE57R).
// Only vertices needed near the junction are included. The footprint is drawn
// from their junction mouths and the DataSF street axes. The edges are estimates.
const MARINA_CAR_LENGTH_M = 4.5;
const marinaJunction = [
  [-8, 9.8],
  [14.4, 11.7],
  [14, 19],
  [-8, 17],
];

export const marinaLanes = [
  [
    "Marina eastbound inner",
    3.05,
    [
      [5.33, 24.39],
      [5.85, 13.28],
      [6.75, -2.88],
    ],
  ],
  [
    "Marina eastbound outer",
    3.21,
    [
      [2.19, 24.7],
      [3.26, 13.67],
      [3.73, -2.58],
    ],
  ],
  [
    "Marina westbound outer",
    3.18,
    [
      [13.69, -3.58],
      [12.89, 9.56],
      [11.91, 25.74],
    ],
  ],
  [
    "Marina westbound inner",
    3.05,
    [
      [9.79, -3.19],
      [8.61, 9.83],
      [8.21, 26.11],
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

// Align the scoring box with the reviewed Marina Boulevard through lane.
// Retain the old 4.5 m side clearance while squaring off the approach ends.
const through = marinaLanes[0][2];
const [{ ux: alongX, uy: alongY }] = edges([through.at(-1), through[0]]);
const boxAxes = [
  [alongY, -alongX],
  [alongX, alongY],
];
const project = (x, y, [ux, uy]) => x * ux + y * uy;
const boxBounds = boxAxes.map((axis) => {
  const extent = marinaJunction.map(([x, y]) => project(x, y, axis));
  return [
    Math.min(...extent) - MARINA_CAR_LENGTH_M,
    Math.max(...extent) + MARINA_CAR_LENGTH_M,
  ];
});
const [[left, right], [near, far]] = boxBounds;
export const marinaMinimumBox = [
  [left, near],
  [right, near],
  [right, far],
  [left, far],
].map(([across, along]) => [
  across * alongY + along * alongX,
  -across * alongX + along * alongY,
]);

export function inMarinaMinimumBox({ x, y }) {
  return boxAxes.every((axis, i) => {
    const distance = project(x, y, axis);
    const [min, max] = boxBounds[i];
    return distance >= min - 1e-9 && distance <= max + 1e-9;
  });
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
