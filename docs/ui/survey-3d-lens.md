# Survey 3D: the Lens site page and picker

Status: in progress. Speed-band highlighting has landed; the Lens layout and the picker have not.

This records the 3D-first survey design chosen in a design review of the `/surveys/` pages. It
describes what each element shows and where the data comes from, so the implementation can be
checked against it without the design file.

## Chosen design

- **Site page, desktop (Lens).** The 3D replay fills the viewport below the site header.
  - The top left holds the site name, the breadcrumb `← Surveys · L13 <cell>` and chips for the
    recording (with its sensor), the research preview and sharing.
  - The bottom left shows one large figure, the P98 vehicle speed. Under it are the share at or
    above the posted limit, P85, the median and the track count.
  - A card at the top right holds the speed histogram, with links to the full distribution, data
    and methods, and a CSV of the bins.
  - Layers, Aerial and Fly controls sit under the card, and the timeline runs along the bottom.
- **Site page, mobile.** The scene is full-bleed. A top bar has back, name, recording and a menu.
  A vertical stack of scene tools sits on the right. A translucent bottom sheet holds the
  headline, the stat row, the histogram and the timeline; it collapses to the timeline alone.
- **Speed bands.** Selecting a 5 mph band highlights the tracks whose whole-track peak lies in it.
  The others dim; class colours stay as they are.
- **Picker.** `/surveys/` becomes one 3D overview of the city with a pin per site and a list
  beside it.
  - Each pin's stem height is the site's P85, and its colour shows whether P85 is under or over
    the posted limit.
  - Choosing a site flies the camera in, changes the address to `/surveys/<id>/` without a reload
    and brings in the Lens layout. `← Surveys` flies back out.

Not adopted: the HUD layout (cards floating over the scene) and the Rails layout (docked side
panels). Also out of scope for this work are the Ledger location page, the hybrid map and list
directory and the redesigned recording comparison, which are a separate direction.

## Data behind each element

| Element                             | Source                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------- |
| P50, P85, P98, maximum, track count | `vehicle_speed` in `part-000/timeline.json`, through `summariseSpeed`      |
| Share at or above the limit         | `shareAtOrAbove`; null, not estimated, when the limit is off a bucket edge |
| Posted limit                        | `speed_limit_mph` in `src/_data/scenes.json`                               |
| Band membership                     | `vehicle_speed.track_peaks` (id, peak mph, bucket start)                   |
| Breadcrumb cell                     | the L13 display token in `scenes.json`                                     |
| Imagery                             | opt-in Google 3D scenery, [documented separately](google-3d-scenery.md)    |
| Pin height and colour               | each site's latest P85 against its posted limit                            |

Every value is measured. Sites with no published recording get a neutral pin with no height. A
null P98 shows the existing insufficient-data wording instead of a number.

## Speed bands

Frames carry `mspd`, a track's peak so far. Banding by it would put a track in a lower band until
it reached its peak. The scene exporter therefore writes `track_peaks` beside the histogram from
the same per-track maxima. Each entry's bucket comes from the unrounded peak, so counting entries
per bucket reproduces the histogram exactly. The Go test `TestTimelineTrackPeaksReproduceHistogram`
checks this.

Published assets predate the field and need re-exporting from their VRLOGs (export only, no
replay). Until then a site shows no band buttons. On 1st at Mission, peaks derived from the
published frames under the exporter's rule matched the exported histogram in every bucket (741
tracks). A build-time derivation could therefore stand in if a re-export is delayed. That has not
been checked at other sites.

The band buttons are the accessible control, and clicking a bar presses the same button. A
selected band outlines its bar and fades the others. A label dims with its box.

## Remaining work

1. Re-export the published sites so `timeline.json` carries `track_peaks`.
2. Lens layout, desktop and mobile, in `src/_layouts/scene.njk` and `src/css/survey.css`.
   - The existing sections stay below the first screen.
   - Google's attribution must stay visible beside the card and gradient.
3. Picker: a three.js overview in the city frame of the
   [Google 3D scenery work](google-3d-scenery.md) (origin 37.76° N, 122.44° W).
   - Each site's data goes in a new `/surveys/<id>/survey.json`.
   - Use `pushState` and `popstate` for the address.
   - The Leaflet directory stays for browsers without WebGL and for reduced motion.
