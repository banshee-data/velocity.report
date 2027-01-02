# velocity.report/web

Svelte-based frontend for real-time traffic data visualisation.

- **Location**: `web/`
- **Framework**: Svelte 5
- **Build**: Vite
- **Package Manager**: pnpm

## Tech stack

- **[Svelte 5](https://svelte.dev/)** - Fast, reactive UI framework
- **[@sveltejs/adapter-static](https://www.npmjs.com/package/@sveltejs/adapter-static)** - Static
  site generation
- **[Tailwind CSS 4](https://tailwindcss.com/)** - Utility-first styling
- **[svelte-ux 2](https://svelte-ux.techniq.dev/)** - UI components
- **[LayerChart 2](https://www.layerchart.com/)** - Data visualisation

## Getting started

Install [pnpm](https://pnpm.io/installation) if not already installed.

### Development

Start the dev server:

```sh
pnpm run dev
```

App runs at [http://localhost:5173](http://localhost:5173) (or next available port).

The dev server proxies every `/api` route, radar and LiDAR alike, to the Go server on
`http://localhost:8080`. To reach a server on another port, set `VELOCITY_API_URL`, for example
`VELOCITY_API_URL=http://localhost:18080 pnpm run dev`.

### Production build

Create an optimised build:

```sh
pnpm run build
```

Preview the production build:

```sh
pnpm run preview
```

## Maintenance

Update dependencies:

```sh
pnpm run up-deps
```

Format and lint:

```sh
pnpm run format
```

LiDAR evaluation windows are [clips](../docs/lidar/operations/clip-management-implementation.md).
The API uses `/api/lidar/clips` and `clip_id`; ordered capture rows supply each clip’s paths.

## LiDAR reference geometry and browser maps

The **Lane approvals** view at `/app/lidar/lane-approvals` reads saved lanes and proposal status
from the Gerardus address in Settings. Filter by site or by Done, Needs human review and Rejected. A
failed site request stays visible so missing data is distinguishable from an empty review queue.
Record approvals in VelocityVisualiser. See the
[survey lane approval review](../docs/lidar/operations/survey-lane-approval-review.md).

### Motion review

In **LiDAR → Captures**, expand a session and choose **Review route**. After a motion pass, each
amber period opens that segment directly. **Set range** lets you choose your own ends in session
seconds. **Start**, **End** and the stop buttons move both panes to the same time. Scrub the
timeline or step through the cloud in 100 ms increments.

The [review queue](../docs/lidar/operations/motion-capture.md#clocks-and-review-queue) links
provisional ends, drift, checks and packet delays to the source scan. The strongest available
outline set opens first in a fresh map fit. Select inferred edges explicitly. Receipt and validated
sensor time keep distinct drafts and trajectories. See the
[six-part browser check](../docs/lidar/operations/route-edges.md#reviewing-the-two-clocks) and the
[levelled sensor export](../docs/lidar/operations/route-sensor-clock.md#retained-motion-review).

Click the map to place the sensor, set the bearing of +Y clockwise from north and save the point.
Mark a stop or intersection if you recognise one. **Load local streets** accepts one or more
Gerardus street tiles from `data/streets/l13`. The built-in overview needs no network. See
[reviewing a moving capture](../docs/lidar/operations/motion-capture.md#reviewing-a-moving-capture)
for how the timeline works and what an exported draft can establish.

**Route & drift** compares the forward and reverse LiDAR traces. Load the local odometry export,
mark two positions per leg and withhold another crossing for a check. See
[fitting the route](../docs/lidar/operations/motion-capture.md#fitting-the-route) and the
[angled capture replay](../docs/lidar/operations/route-map-anchors-2026-12.md).

A [station review](../docs/lidar/operations/motion-capture.md#gerardus-stations) can also supply
matched Gerardus scans and withheld sites. Expand **Session search results** to jump to a rejected
match. A rejected location never enters the fit.

The [street crossing review](../docs/lidar/operations/motion-capture.md#street-crossings) compares a
fit to the park turns with one that also uses approach turns and selected Sunset crossings. Select
any timed intersection to see its scan and map separation. Load the
[building outline review](../docs/lidar/operations/route-outlines.md) to compare three selections of
building matches against the same withheld crossings. Expand **Compare** to jump to a check, or
select a violet anchor to inspect the nearby footprints.

The [road edge comparison](../docs/lidar/operations/route-edges.md) adds mapped kerbs, islands and a
separate park trial using assumed widths. The table keeps all four distances for each check.
[Road level and height](../docs/lidar/operations/motion-capture.md#road-level-and-height) lets you
inspect the detected plane and save a local adjustment for a near-level recording.

### SLAM route debug

Open **SLAM route debug** at `/app/lidar/slam`. Choose the folder written by Gerardus `slam run` and
add one or more `coverage.json` files from `slam coverage`. You can load a coverage report on its
own. Clear the session before opening a different run. Files are read in the browser. Enable street
tiles to share the current map extent with OpenStreetMap.

Choose a placement, toggle the odometry passes, then scrub session time or click a path. The
placement view aligns the odometry passes at a shared pose. The diagnostics show endpoint checks and
let you jump to skipped coverage intervals.

Choose a height band to colour the mapped wall faces by supported area. Each row gives supported
area, eligible area and their ratio. The nearest-sensor report measures height relative to the
nearest evaluated rotation that could see each wall cell. A mapped-ground report measures from
building ground and has empty denominators in its negative bands. Legacy reports show their original
bands at route level and retain the all-heights map. To filter individual faces by height, generate
a new report with Gerardus `slam coverage --height-datum nearest-sensor` or
`--height-datum mapped-ground`.

### Reference geometry

Gerardus-backed site views use city, aerial and measured scan geometry. They refuse OSM vector layer
requests and ignore retired geometry sent by older services. The capture locator keeps manual
position/heading placement, map tiles and address search; its OSM-outline Snap and Check fit actions
are removed. Browser map consent and the public scene viewer's cycle map remain.

The shared LiDAR scene player anchors trails to the published box centre and reconstructs separate
edges from capture time on every seek. Observed edges are solid; predicted edges are amber dashes
and unrecorded support is grey dashes. Explicit provisional/final estimates use cyan/purple, and
revisions never share a segment. The
[cloud validation report](../docs/lidar/operations/trail-support-cloud-2026-11.md) records the HTTP
contract and the native-client follow-up.
