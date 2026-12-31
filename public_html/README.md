# velocity.report/public_html

Public site for the velocity.report traffic monitoring platform, built with Eleventy and Tailwind CSS.

**Location**: `public_html/`
**Framework**: Eleventy (11ty)
**Styling**: Tailwind CSS
**Package Manager**: pnpm

> **Note**: Internal project documentation (coverage analysis, feature specs, planning docs) is located in [`docs/`](../docs/).

## Prerequisites

- [Node.js](https://nodejs.org/) (v20.19 or higher)
- [pnpm](https://pnpm.io/) package manager (v10 or higher)

## Quick start

From the repository root, run `make install-public-html`, then `make dev-public-html`. The equivalent pnpm
commands from this directory are:

```bash
# Install dependencies
pnpm install

# Start development server with hot reload
pnpm run dev
```

This runs Eleventy in watch mode with Tailwind CSS compilation. The site will be available at `http://localhost:8090`.

## Build

```bash
# Build for production
pnpm run build
```

`make build-public-html` from the repository root runs the same build and outputs optimised files to
`public_html/_site/`. `make build-public-html-image` builds the Pi image's copy for `/public_html/`.

## Test

```bash
# Run the scene-viewer unit tests in src/js/__tests__/
pnpm test
```

From the repository root, `make test-public-html` runs the same suite and `make test` includes it. Pull requests that touch `public_html/` run it in CI.

The box-orientation tests compare transformed corners with data-space headings and exercise the
published Lombard–Broderick and Embarcadero–Broadway turn windows through `TrackVisual`.
The [yaw investigation](../docs/lidar/operations/published-scene-yaw-investigation.md) records the
mirrored-heading defect, exact playback times, provenance, and remaining physical-pose checks.
The [scene refresh report](../docs/lidar/operations/scene-export-refresh-2026-11.md) records the
subsequent replay/export coverage and rendered acceptance checks.
The [survey box audit](../docs/lidar/operations/survey-box-lifecycle-audit.md) gives exact
replay seeks for changing class and speed labels, plus a read-only check of the peak table.
The replay reads each part's `replay_vehicle_peaks_mps` at load time. It shows that peak from
first appearance and applies the corresponding speed colour on vehicle boxes. Trails and
selected-track charts use the speed at each displayed sample. The car histogram has its own recorded
population and peak table. The [Marina bumper speed study](../docs/lidar/operations/marina-bumper-stop-study.md)
records how the publication profile selects measured and fallback peaks.
A moving vehicle's trail stays connected through recorded stops and keeps its current
sample speed for ribbon colouring. Missing frames and changes in track identity still
leave a break. The [Marina–Broderick review](../docs/lidar/operations/survey-box-lifecycle-audit.md#marinabroderick-stop-continuity-and-lane-placement)
records the checked crossings and exact-zero samples.
The homepage replays Marina–Broderick. Its overlay includes four Marina Boulevard through
lanes, the observed turn into Broderick Street and both directions on Broderick. All 24 street
surveys carry saved lane overlays from the same Visualiser and Gerardus workflow.
The [lane-aware tracking and survey plan](../docs/plans/lidar-lane-aware-tracking-and-survey-plan.md)
proposes stable peak cues, density and turns by approach, and stacked speed distributions.

## Shared public scenes

The homepage hero, `/sf/` driving game and survey player use the same traffic and context
colours from [scene-colours.js](src/js/scene-colours.js). Eleventy publishes the CSS variables
from that module. The [game-design skill](../.claude/skills/game-design/SKILL.md#public-scene-design)
sets the object and outline treatments. The [driving view](../docs/ui/sf-driving-view.md#survey-traffic-replay)
describes the replay, survey placement and speed-card data.

## Street survey pages

`/surveys/` (`src/scenes/index.njk`) lists every survey site; each site page uses
`src/_layouts/scene.njk`. Both use the dark `survey.njk` layout and `src/css/survey.css`.

The [roadside tree audit](../docs/lidar/operations/survey-background-tree-audit.md)
checks the fitted trunk and canopy measurements carried by the survey exports.

Use the [local crossing preview](../tools/s2-archive/README.md#preview-saved-crossings-before-publication)
in camera diagnostics to compare new paint with the published recording, ground and lanes.
In a framed view with imagery enabled, **Show paint through scenery** highlights
hidden paint in amber and leaves visible paint white.

The [Google 3D scenery spike](../docs/ui/google-3d-scenery.md) documents the opt-in viewer,
browser-key configuration, registration provenance and five-site validation procedure.
For a [local height comparison](../docs/ui/google-3d-scenery.md#comparing-local-geoid18-with-the-city-height)
on a published recording, add `scenery-height=geoid18` in camera diagnostics.

- **Data.** `src/_data/surveys.js` reads each site's recordings at build time, so the speed
  figures do not wait for the 3D player. The original recording is `src/scenes/<site>/assets/`;
  further recordings go in `src/scenes/<site>/recordings/<name>/`. A recording directory holds
  either a scene export (`part-000/header.json` and `part-000/timeline.json`) or, for one with no
  3D playback such as a radar survey, a `summary.json` with `sensor_id`, `start` (ISO 8601),
  `duration_sec`, `build_version` and a `vehicle_speed` object shaped like the timeline's. A
  recording that reports no measurement is left out of the build with a warning. Two visits in one
  month take the day in their label; two starting in the same minute take the sensor in their id.
- **Speed limit.** Each site's posted limit is `speed_limit_mph` on its field mark in
  `tools/s2-archive/map-marks.json` (or in `scene-overrides.json` for a scene with no mark). It
  reaches `src/_data/scenes.json` through `make render-scene-data`, which needs no archive. Sites
  default to 25 mph, San Francisco's default, until each sign has been checked; a blank value means
  unknown, and the page then shows speeds without a limit line or an over-limit share.
- **Experimental DRAC.** A survey's card reads the reviewed headline table in the
  [three-site report](../docs/lidar/operations/survey-experimental-drac.md), keyed by site
  and published capture name. The static build uses those aggregates and the report link.
  Prepared recordings, review slices and replay output stay on the attached evidence drive.
- **Generated, never edited.** `src/_data/scenes.json` and `src/_includes/scene-map.svg` are
  written by `make render-scene-data` from the field marks, the overrides and the site index, and
  each published site's page is paginated from `scenes.json` by `src/scenes/survey-pages.11ty.js`.
  CI regenerates them (`make check-scene-data`) and fails if a committed copy differs.
- **Raw recordings.** Each site's data-and-methods section links the capture's PCAPNG in the
  [sf-street-speeds](https://huggingface.co/datasets/banshee-data/sf-street-speeds) dataset. The
  file name is derived from the site by `tools/s2-archive/capture-names.mjs`, the same rule the
  staging script uses, so `scenes.json` carries it as `capture.raw_path`. A later recording names
  its own file with `raw_path` in its `summary.json`.
- **What the 3D view shows.** The grey points are the street's static surroundings as the sensor
  measured them at the recording time: measured spatial data, not a survey, plan or
  specification. A feature with no points was not observed, which is not the same as absent.
  `src/_layouts/scene.njk` and `src/_includes/survey/provenance.njk` say so on each site page, and
  the listing and home page say it once each. Keep that wording consistent with
  [geometry priors: data purpose](../docs/geometry-priors-data-purpose.md).
- **Lens layout.** On a site with 3D playback the replay fills the first screen
  (`src/_layouts/scene.njk`, `.sv-lens` in `src/css/survey.css`). The header, the P50 headline
  with P85, P98 and the share above 30 mph, a speed card with a bins CSV, the layer and camera
  tools, and the timeline sit over it. A plain wheel scrolls the page;
  Ctrl or ⌘ with the wheel zooms, except in full screen. On phones the figures and timeline
  sit in a bottom sheet that folds to the timeline. Below the scene the speed and data-and-methods
  cards share two columns, and very wide displays get a third column for the DRAC card and the
  3D view's notes. Without a scene (a radar recording, or comparing recordings) the header
  returns to the page flow.
- **Survey map.** `/surveys/` opens on a single north-up map with local street and coastline
  data. The **OpenStreetMap** toggle adds the OSM basemap directly. Selecting a pin zooms in
  overhead and swaps the survey in without a reload. `src/js/survey-site.js` mounts the same
  player for in-place and direct navigation. Reduced motion uses a single zoom step.
- **Repeat all.** On a natural ending the playlist can fly from a still aerial view to the
  next recording. An active Fly orbit still aims for a tangent. Marina–Broderick takes 200
  seconds per Fly orbit. The other sites use 40 seconds.
- **Speed bands (off).** `vehicle_speed.track_peaks` in `timeline.json` lets the player dim every
  track outside one histogram band (`session.highlight`, `connectSpeedBands`). The page does not
  offer it while the tracker still splits tracks; older exports get the list from
  `tools/s2-archive/backfill-track-peaks.py`.
- **Comparing recordings.** A site with two or more recordings gets a recording menu and a
  compare view (`?recording=<id>`, `?compare=<id>,<id>&base=<id>`). Speed compares across radar
  and LiDAR; other measurements are LiDAR only.
- **New metric families.** Add the family to `FAMILIES` in `src/js/survey-model.js`, give
  recordings a summary for it in `surveys.js` (and add its id to the recording's `families`), and
  add a card at `src/_includes/survey/family-<id>.njk`. Filter chips and the measurement columns
  appear on the listing once more than one family exists.
- **Shared code.** `survey-model.js` (numbers and wording) and `survey-charts.js` (SVG charts) run
  both in the Eleventy build and in the browser, so static pages and the compare view match.
  `survey-page.js` adds the interactive parts.
- **Module URLs.** The browser modules and three.js are published under
  `/modules/<content hash>/`, so a page archived on the Wayback Machine keeps the modules it was
  built with. Templates name them through `modulesBase`, never `/js/`.
- **Archiving a survey.** Playback fetches frames as it reaches them, so a page save records only
  the first two. On [Save Page Now](https://web.archive.org/save), save the survey page, then its
  `/surveys/<id>/archive/` page, which fetches every scene file. **Save outlinks** is not enough:
  one save followed exactly 20 of a page's links. Open the archived copy of the archive page to
  check it: it fetches the files again and marks any the archive does not hold.

The 3D playback uses Gerardus's registered ground mesh in place of a flat grid.
The accepted pose supplies true vertical for the camera, tree trunks, and foliage.
The default flight fits one plane to the observed ground around its circuit: one uphill direction,
one inclination, a horizontal co-axis, and an elliptical path in 3D. This approximates
clearance at the vertices without following individual mesh bumps. Sparse coverage
falls back to a level path; local clearance can vary where the ground is not planar.
Building context and ground extend to 180 metres where Gerardus has them; other
context retains its 90-metre radius. Geometry and points fade by distance from the
sensor between 150 and 170 metres, independent of the camera's position.
The scene badge shows only the recording's pipeline version. Data & methods includes
both pipeline and Makefile-owned viewer versions, plus complete tuning and source
hashes on desktop (ellipsis is restricted to mobile). The timeline shows traffic counts by mode.
The speed histograms, car boxes and ribbons use blue below 20 mph, orange from
20 to under 30 mph, red from 30 to under 40 mph, and white from 40 mph.
Each timeline bucket uses the fastest recorded car in that interval for colour
and retains its mean concurrent motor-vehicle count for height. The vertical
speed marker follows a visible car at 30 mph or more and uses the same colour
as its outline. Median speeds and on-screen speed labels truncate their display
precision so a sub-threshold value never rounds across the 20 mph boundary.
Purple marks cyclists and motorcyclists, and birds and unclassified tracks
use different shades of grey. The Trails switch shows a translucent ribbon
from the rear of each car, fading over two seconds of connected recorded motion.
A white line marks the site's posted limit. The histogram shows P50, P85 and P98.
The hero summary reports the share strictly above 20 mph. The LAW result reports the share
strictly above the local posted limit. Both shares use recorded peak speeds when available.
If only a nonempty histogram bin containing the threshold is available, the share is unavailable.
A version-only Makefile change also triggers the public-site deployment.
Experimental poles, signs, painted-marking proposals, and registered façade patches are
excluded, while street centrelines, kerbs, and trees with dark green foliage remain.
Background LiDAR points start hidden. Source
building footprints mask boxes inside buildings and break trails at their boundaries;
this presentation filter leaves the survey's aggregate statistics unchanged. Its
coverage is limited by the available footprints and their accepted registration.
See the [scene export guide](../tools/s2-archive/README.md#street-geometry-from-gerardus).

### Reviewing track low points at Marina–Broderick

Open `/surveys/marina-broderick/` to see the mph chart and the type and minimum-speed
list in the timeline card. The chart's horizontal gridlines are 5 mph apart.
Choose a row to seek to its sampled minimum near the junction. Hover over a trail or box for its speed chart, or click to keep it selected.
Play advances along the recording. As they pass, it highlights continuous car
tracks whose lowest sampled speed near the junction was at least 5 mph. Scrub
the timeline to see clean tracks near the new playhead position.
With the 3D view focused, Space plays or pauses and Left and Right step two seconds.
Chase follows the inspected or looping track. Other camera views keep surrounding
boxes and trails at 70% opacity while a track is highlighted.
Open **Types** to show or hide cars, bikes, or other tracks and to change their
order. Sort by minimum speed to include short and discontinuous tracks. Use
**Loop** for one track or **Playlist** for the filtered list. The [continuity audit](../docs/lidar/operations/marina-broderick-track-continuity-audit.md)
describes the screen and the tracker changes to evaluate.

The legend applies to every track, including unclassified tracks. The boxes,
trails, track chart, and timeline use gold below 0.1 mph, green from 0.1
to under 5 mph, purple from 5 to under 10 mph, blue from 10 to under 20 mph,
orange from 20 to under 30 mph, red from 30 to under 40 mph, and white from
40 mph. The timeline counts each track ID with a prevailing mode once per
interval in the band of its highest retained speed estimate. Motor vehicles
appear above the line, with people and bikes below it.

The roughly 10 Hz capture was retained at roughly 5 Hz. The minimum-speed whisker
shows export rounding, with a dotted extension for the illustrative between-sample
allowance when sample coverage permits.

### Reviewing steady orbit elevations

Open `/surveys/camera-angles/` in a local public-site build. The page uses the newest
published LiDAR playback at each site and loads the rotating previews as they come into view.
The vertical slider sets the elevation above the horizon in 5° steps, from level at 0°
to overhead at 90°. The orbit keeps turning as the slider moves. Tick **Include in preset**
for each site to change together, choose an elevation at the top, and apply it.

Inspect the updated scene and tick **Reviewed**. Changing an elevation clears that site's
review. After every site has been reviewed, download `sceneOrbitElevations.json` and replace
`src/_data/sceneOrbitElevations.json` with it. The file sets the elevation for the steady
Fly orbit relative to the site's true horizontal where registration supplies it. Survey playback
uses the published vertical axis where that placement is unavailable. Every site starts at a
50 m camera-to-target distance, and sites without an elevation override start at 25°.
`src/_data/surveyViewerDefaults.json` also holds the cutaway defaults that take effect when
Google imagery is enabled. Add `?debug=true`
(or the shorthand `?debug-true`) to a survey URL to inspect the current elevation and distance.

When the experimental feature and browser key are configured, the page offers one
Google 3D imagery toggle. Opting in applies the layer to visible previews with accepted
placement and shares a single root session across those previews. The original Soma
recording has no accepted placement and uses the independent preview.

### Homepage imagery

With the Google 3D feature flag and browser key configured, the homepage streams imagery as
the Marina replay opens. **3D tiles** switches the current view back to the local vectors.
The 3D viewer shows the Google Maps logo and provider credits at the bottom of the scene.
The survey viewer and angle review use their existing remembered acknowledgment.

### Setting the homepage camera

Open the homepage with `?debug=true`. Drag to orbit, Shift-drag to pan, and scroll to zoom.
The **Camera debug** panel shows scene-local position and target, azimuth, downward tilt,
and distance to the scene centre. Copy the camera view JSON into the corresponding entry in
[`src/_data/homepageSurvey.js`](src/_data/homepageSurvey.js). The viewport stays pinned while
the first 2,000 pixels of page scroll pass through the three entries, with 1,000 pixels per
transition. A reduced-motion preference keeps the initial view still.

The homepage starts playing as soon as the scene is ready and loops the 26-second
car track `002r`. Switch **Loop** off to continue through the recording, or use
**Play/Pause** to control playback. Click or tap the speed graph to pause and seek to that
point. Select a speed card to inspect another track, then turn on **Loop** to repeat that
track during playback. Select **Grandma** to loop the 63-second pedestrian track `13`.
Select **Car** to return to the opening encounter. The white outline marks the selected
road user.

The amber timeline band highlights the approach while Grandma's tracked box still
intersected the independently sourced Marina Boulevard crosswalk. The car's sampled speed
rose from 1.27 to 10.71 mph in that interval. The dashed marker shows the closest estimated
gap, about 4.8 m between the two oriented LiDAR boxes in the sensor plane at a shared replay
sample. The boxes first intersected the crosswalk in sequence, with Grandma's final
overlap sampled at 56.02 s and the car's first overlap sampled at 56.62 s. The export
retains frames about 0.2 s apart and supplies tracker estimates. The gap describes the
recorded boxes and the exhibit does not calculate post-encroachment time.

The homepage hides tracks that last less than three seconds, including their boxes, labels
and trails. In the debug view, set **Minimum track duration** to a value from zero to 20
seconds. **Show filtered tracks in red** previews the affected trails and fills their boxes
red. The cutoff uses the time between a track’s first and last recorded samples.
**Full survey** is anchored to the lower right of the scene. Imagery credits wrap at the
lower left. The link opens the Marina survey
at Grandma’s track, then plays and loops the entire recording. The survey camera starts still
and can orbit with **Fly**.

Min marks the lowest usable speed inside the scoring box. Max marks the highest usable
speed across the whole track. Grandma’s track shows her speed and trace without extrema.
The homepage speed chart starts at 1.5 seconds to omit the initial speed ramp. Its times
remain relative to the start of the recorded track. The full survey chart starts at
zero. The map’s box positions and trails use the full replay in both views.
The scene labels follow their visible track for five seconds after Min and three seconds
after Max, then fade over 600 ms. Reduced-motion mode clears the labels without a fade.
The box is aligned with Marina Boulevard and extends 13.5 m before both approaches to the
estimated junction. The north edge follows the kerb step in the registered 3DEP ground. The
south edge follows the DataSF kerb returns (features 2072 and 4789), with the straight
high-station section aligned to the ground step. The box includes the mouth of Broderick
Street between the kerb returns. The teal outline shows the scoring box in the viewer.
Camera debug lists the boundary vertices in sensor metres. The separate lane minimum
used for Marina survey sorting also requires the sample to fall in a reviewed travel lane.
The footprint uses DataSF street axes and junction mouths. Lane widths and paths come from
the independent Gerardus lane review in #1396. Uninitialised zero speeds and explicitly
unsupported estimates do not contribute to either minimum.

The four Marina Boulevard through lanes in the legacy Gerardus export diverge near
Broderick. The public viewer uses a shared direction between sensor Y stations −4 m
and 28 m, with offsets from the saved approach centrelines. This is a display correction
for the original placed rows. An export with the same rows still receives it. The viewer
uses the updated paths when the stored rows or placement change. The Broderick paths,
the turn path and the lane data used for scoring and scenery registration retain their
source geometry.

For a durable lane update, edit the four existing `travel_lane` rows at site
`8085812b3` in VV’s lane painter and save them together to Gerardus using the current
row versions. Check the returned geometry after Gerardus snaps and drapes the vertices,
then re-export with `python3 tools/s2-archive/scene-vectors.py marina-broderick`.
The export already copies the saved paths into the sensor frame.
[Lane painter save workflow](../docs/plans/lidar-visualiser-lane-painter-plan.md)

The homepage aligns boxes for sustained straight vehicle passes to the reviewed Marina
and Broderick directions. The box keeps its recorded position, including lateral movement.
Turning tracks and tracks without enough straight motion retain the recorded heading.

**Play/Pause** sits to the left of the timeline. **3D tiles** switches between the vector view and
Google imagery without changing the playback time. The first click acknowledges the
optional stream. The browser remembers permission across supported viewers. Turning the
toggle off stops streaming for the current view. In the imagery view, trails are more opaque
and the lane markings have a thin black outline. Open **Layers** on a survey page and
select **Reset imagery permission** to clear the remembered choice.

## San Francisco driving game

`/sf/` streams the existing S2 L13 city tiles and opens the Richmond circuit by default.
The Modes dropdown offers the city emoji trial from an intersection start and
self-driving deliveries through three SoMa survey intersections. The Bay Bridge approach and baked overpasses load from the
same origin as the game. After an online visit, the browser can reopen the game and
play on previously downloaded tiles. Collected emojis and the three longest
landed jumps are saved on the device.
The engine includes a 350 hp Hot Hatch tune, a two-second crash spin before building/trunk
collision recovery, brake lamps, an emoji compass seeker for the current tile, a minimap
with S2 cell boundaries, the shoreline, parks and major roads, and personal best times saved on the device.
The fixed route has one distinct emoji at an intersection in each of 137 eligible tiles;
29 tiles without a playable signposted intersection remain visible on the map.
See [driving controls, route generation and rendering](../docs/ui/sf-driving-view.md).
The [road route audit](../docs/ui/sf-road-route-audit.md) records tested bridge,
tunnel and highway connections, including the John Daly exit and return
and both Bay Bridge carriageways to Oakland.
The touch pad captures held multi-touch input without selection or control gestures. The
compact driving HUD puts steering on the left and brake/accelerator on the right. Hold the
brake after stopping to reverse. The map, download sizes, records and trial setup are in a menu,
with the map also visible during desktop play. A narrow portrait compass and larger speed
numeral leave the road ahead visible. Kerb paint follows the ground, and crisp centre dashes are generated from the current
tiles without a bake; the [layered-road handoff](../docs/plans/ui-sf-layered-roads-plan.md)
separates those improvements from the Gerardus work needed for tunnels and bridge decks.
The camera starts zoomed out, with Overhead and In car options. A feathered cutout in buildings
and trees reveals the car in the external views. In car has a centred mirror and banks with turns. The
district-trial UI accepts optional boundary and pickup metadata; real district runs await
the [separate Gerardus data implementation](../docs/plans/ui-sf-district-trials-plan.md).

Game discussions and reviews use [World, Physics, Traffic, Goals, UI, and Data](../.github/knowledge/game-design.md)
through the shared [game-design skill](../.claude/skills/game-design/SKILL.md).
Run `make test-public-html` from the repository root for engine and route regression checks.

## Deployment

The site automatically deploys to GitHub Pages when changes are pushed to the `gh-pages` branch.

## Project structure

```
public_html/
├── _site/              # Build output (generated)
├── src/                # Source files
│   ├── _layouts/       # Nunjucks templates
│   ├── _includes/      # Reusable components
│   ├── guides/         # Markdown content
│   └── css/            # Styles with Tailwind
├── package.json        # Dependencies and scripts
└── README.md           # This file
```

## Architecture: Markdown + nunjucks pattern

The docs site uses the **modern Eleventy pattern**: **Markdown for content, Nunjucks for layouts**.

This gives you:

- ✅ **Easy content authoring** with Markdown
- ✅ **Flexible styling** with Tailwind CSS + Nunjucks templates
- ✅ **Syntax highlighting** for code blocks
- ✅ **Typography optimised** for readability
- ✅ **Component reusability** with layouts and includes

### Content flow

```
.md file (Markdown content)
    ↓
Front matter specifies layout
    ↓
Layout wraps content (Nunjucks)
    ↓
Base layout adds structure
    ↓
Final HTML with Tailwind styles
```

### File types

1. **`.md` files** - Your content (guides, docs, pages)
2. **`.njk` files** - Templates and layouts (structure + styling)
3. **`.css` files** - Global styles with Tailwind

## Creating new content

### 1. Markdown guide (recommended for most docs)

Create `src/guides/new-guide.md`:

```markdown
---
layout: doc.njk
title: Your Guide Title
description: Brief description for SEO and listings
section: guides
date: 2025-10-21
---

## Your Content Here

Write your content in Markdown. It will be automatically:

- Wrapped in the `doc.njk` layout
- Styled with Tailwind Typography
- Given syntax highlighting for code blocks

\`\`\`bash

# Code blocks work great

npm install something
\`\`\`

### Subsections

Use standard Markdown syntax.
```

### 2. Nunjucks page (for custom layouts)

Create `src/custom-page.njk`:

```njk
---
layout: page.njk
title: Custom Page
---

<div class="max-w-7xl mx-auto">
    <h1 class="text-4xl font-bold">{{ title }}</h1>

    {# You have full Tailwind control here #}
    <div class="grid md:grid-cols-2 gap-6">
        <div class="bg-white p-6 rounded-lg shadow">
            Custom layout content
        </div>
    </div>
</div>
```

## Available layouts

### `base.njk`

Minimal HTML structure. Use for landing pages with custom designs.

```markdown
---
layout: base.njk
---
```

### `page.njk`

Adds header and footer. Use for general pages.

```markdown
---
layout: page.njk
title: Page Title
---
```

### `doc.njk`

Full documentation layout with:

- Breadcrumb navigation
- Reading time estimate
- Prose styling (Tailwind Typography)
- Previous/Next navigation
- Help section with Discord/GitHub links

```markdown
---
layout: doc.njk
title: Documentation Page
description: What this page covers
section: guides
---
```

## Front matter variables

### Common to all pages

```yaml
---
layout: doc.njk # Which layout to use
title: Page Title # Required - page title
description: Brief summary # Optional - for SEO and listings
date: 2025-10-21 # Optional - publication date
---
```

### Documentation pages (doc.njk)

```yaml
---
section: guides # Creates breadcrumb (guides, reference, etc)
previousPage: # Manual prev/next navigation
  title: Previous Page
  url: /guides/prev/
nextPage:
  title: Next Page
  url: /guides/next/
---
```

## Tailwind typography (prose)

All Markdown content in `doc.njk` layout automatically gets beautiful typography:

```html
<article class="prose prose-lg max-w-none">
  <!-- Your Markdown content renders here -->
</article>
```

This styles:

- Headings with proper hierarchy
- Links in brand colours
- Code blocks with syntax highlighting
- Tables with borders
- Lists with proper spacing
- Blockquotes with left border

## Code syntax highlighting

Automatically enabled for all code blocks:

````markdown
```javascript
function hello() {
  console.log("Syntax highlighted!");
}
```

```bash
npm install package-name
```

```python
def calculate_speed(distance, time):
    return distance / time
```
````

## Collections

Collections group related content for navigation:

### Available collections

- `collections.guides` - All files in `/src/guides/`
- `collections.gettingStarted` - All files in `/src/getting-started/`
- `collections.reference` - All files in `/src/reference/`

### Using collections

In any `.njk` file:

```njk
{% for guide in collections.guides %}
  <a href="{{ guide.url }}">{{ guide.data.title }}</a>
{% endfor %}
```

## Custom filters

### `readingTime`

Estimates reading time from content:

```njk
{{ content | readingTime }} min read
```

### `dateDisplay`

Formats dates nicely:

```njk
{{ date | dateDisplay }}
<!-- Output: October 21, 2025 -->
```

## Styling components

### Using tailwind classes

In Markdown files, you can use HTML with Tailwind:

```markdown
## Standard Markdown Heading

<div class="bg-blue-50 border-l-4 border-blue-500 p-4 my-4">
  <p class="font-bold">Tip</p>
  <p>This is a custom styled callout using Tailwind classes!</p>
</div>

Back to regular Markdown...
```

### Custom components

Define reusable components in `_includes/`:

Create `src/_includes/callout.njk`:

```njk
<div class="bg-{{ type }}-50 border-l-4 border-{{ type }}-500 p-4 my-4">
  <p class="font-bold">{{ title }}</p>
  {{ content | safe }}
</div>
```

Use in Markdown:

```markdown
{% include "callout.njk",
   type: "blue",
   title: "Note",
   content: "This is a reusable callout!" %}
```

## Development workflow

### 1. Start dev server

```bash
cd public_html
pnpm start
```

Visit: http://localhost:8090

### 2. Edit content

- **Edit `.md` files** - Changes auto-reload
- **Edit `.njk` layouts** - Changes auto-reload
- **Edit `.css` files** - Tailwind rebuilds automatically

### 3. Build for production

```bash
pnpm run build
```

Output in `_site/` directory.

## Best practices

### ✅ DO

- Use Markdown (`.md`) for content-heavy pages (guides, docs, articles)
- Use Nunjucks (`.njk`) for structural pages (home, listings, custom layouts)
- Put reusable components in `_includes/`
- Use Tailwind utility classes for styling
- Use `prose` class for readable text content
- Create collections for related content groups

### ❌ DON'T

- Don't duplicate layouts - reuse existing ones
- Don't inline large styles - use Tailwind utilities
- Don't create `.njk` files when `.md` would work
- Don't forget front matter (layout, title, etc)

## Common patterns

### Pattern 1: simple guide page

```markdown
---
layout: doc.njk
title: Simple Guide
section: guides
---

Your Markdown content here...
```

### Pattern 2: landing page with custom layout

```njk
---
layout: page.njk
---

<div class="hero bg-blue-600 text-white py-20">
  <h1>Custom Hero Section</h1>
</div>

<div class="features grid grid-cols-3 gap-6">
  <!-- Custom layout code -->
</div>
```

### Pattern 3: index/Listing page

```markdown
---
layout: page.njk
title: All Guides
---

<div class="grid gap-6">
{% for guide in collections.guides %}
  <a href="{{ guide.url }}" class="feature-card">
    <h3>{{ guide.data.title }}</h3>
    <p>{{ guide.data.description }}</p>
  </a>
{% endfor %}
</div>
```

## Troubleshooting

### Layout not applying

Check front matter has `layout` key:

```yaml
---
layout: doc.njk # ← Must be present
title: My Page
---
```

### Styles not working

1. Ensure Tailwind is watching: `pnpm start`
2. Check `tailwind.config.js` includes your file type
3. Verify class names are correct

### Collection is empty

1. Files must be in correct directory (`src/guides/`)
2. Files must have `.md` extension
3. Check `.eleventy.js` collection definition

### Syntax highlighting not working

1. Ensure code blocks use triple backticks with language:

````markdown
```javascript
code here
```
````

2. Check `@11ty/eleventy-plugin-syntaxhighlight` is installed

## Next steps

1. **Create more guides** - Use `first-report.md` as template
2. **Add images** - Create `src/images/` with screenshots
3. **Build homepage** - Enhance `index.njk` with hero + features
4. **Add reference docs** - Create `/reference/` directory
5. **Community section** - Add case studies and contribution guide

## Resources

- [Eleventy Documentation](https://www.11ty.dev/docs/)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [Tailwind Typography](https://tailwindcss.com/docs/typography-plugin)
- [Markdown-it](https://markdown-it.github.io/)
- [Nunjucks Templating](https://mozilla.github.io/nunjucks/)

## Recorded scene coordinates

The scene player maps sensor `(x, y, z)` to Three.js `(x, z, -y)`.
Box length lies along local X, so a positive published yaw becomes a positive
Three.js Y rotation. Both take the length axis from east towards north.
The player uses `bh` when present (including zero), then `hdg`, then zero.
Seeking, playback, and deterministic capture share this box placement path.

The [yaw correction record](../docs/lidar/operations/scene-player-yaw.md)
contains the derivation, published examples, and validation limits. Run
`make test-public-html` from the repository root for the corner-transform and
published-heading regression tests.
