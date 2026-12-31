# Google 3D imagery in the survey viewer

This spike adds an optional streamed backdrop to the public survey playback page. It checks
whether the existing Three.js scene and Gerardus placement can support qualitative visual
comparison across five San Francisco sites. The live desktop check covers street-level and
vehicle chase views. Absolute field accuracy and live performance measurements remain open.

## Implementation and alternatives

- The public `/surveys/` pages are built by Eleventy. `scene-player.js` owns one Three.js canvas,
  the scene camera, layer controls and the replay clock. The separate SvelteKit operator app
  also has a Three.js Gerardus view (`SiteScene3D.svelte`) and Leaflet map tools. This spike uses
  the public player, where the published captures, registration sidecars and vectors already
  travel together. The SF driving game and the operator app keep their existing renderer paths.
- With the browser key and feature flag configured, the homepage streams Google imagery when
  the Marina replay opens. **3D tiles** switches between imagery and the local vectors. The
  Google Maps logo, provider credits, terms and privacy links sit at the bottom of the scene.
- The survey viewer and angle review share a stable localStorage key,
  `velocity.scene.google-3d-tiles.acknowledgment`. An affirmative click stores the current
  acknowledgment version and enables imagery by default in those viewers on subsequent visits.
  Version 2 discloses automatic loading, so earlier acknowledgments prompt again. **Reset
  imagery permission** clears the saved choice and stops opt-in imagery across tabs.
  The homepage default does not write an acknowledgment for either viewer.
- NASA-AMMOS 3DTilesRendererJS v0.5.4 is Apache-2.0 and accepts Three.js ≥0.167. The public
  player already uses Three.js 0.186.1. Tile traversal uses the current Three camera and screen
  resolution, with a 20-pixel screen-space error target and a 96 MiB in-memory tile cache target.
  The library's Google plugin supplies dynamic credits from visible tiles. The spike owns the
  abortable, origin-checked transport and packages Draco and Basis decoders locally. Browser
  targets are WebGL 2 with Chrome 120, Firefox 124 or Safari 17.4 or later. The mock run covers
  Chromium only. [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS)
- CesiumJS is Apache-2.0 and supports 3D Tiles, level of detail, credits and high-precision WGS84.
  Its engine package at 26.5.0 is 27.3 MB unpacked, compared with 3.75 MB for the selected npm
  package. These are installation sizes. Cesium would add a second scene, camera and render loop
  for the public viewer. The existing Three.js renderer has no native streamed tileset traversal
  or credits collector. [CesiumJS](https://cesium.com/platform/cesiumjs/),
  [Cesium's Google 3D Tiles guide](https://cesium.com/learn/cesiumjs-learn/cesiumjs-photorealistic-3d-tiles/)
- A display provider supplies `update(camera)`, diagnostics and `dispose()`. The only geometry it
  adds is a separate Three.js render group. The replay clock, measured road and background,
  physics, lane data, traffic metrics and scoring use their existing sources. The shared game
  engine and GBA renderer remain independent of visual providers.

## Registration and elevation

The recording's raw Cartesian frame is right-handed, in metres, with +Y at the sensor's zero
azimuth, +X at 90° clockwise from +Y, and +Z up. This local `ENU` label denotes the axis convention
of the encoding. Geographic north comes from the accepted pose. The player maps sensor XYZ to
Three.js `(x, z, -y)`. The inverse mapping is applied first when taking a render-space position
to ECEF. The site pose is `R p + t` with a unit quaternion and translation in metres. Geographic
heading is clockwise from true north about Up. It describes the sensor's +Y and differs from
recorded track yaw, which is in radians from sensor +X towards +Y. The old camera hint
`180° − north_azimuth_deg` is an initial search hint. The viewer uses the 3D rotation from the
placement, including pitch and roll. Mounting height is already represented in the translation.

The per-recording `placement.json` must be an accepted, checked sidecar and match its vectors'
record ID. The sequence is Three.js XYZ → sensor XYZ → Gerardus site ENU → Gerardus city ENU →
NAD83(2011) ECEF → ITRF2014 ECEF as the WGS84 approximation. The first two Gerardus transforms
are published as the row-major `sensor_to_city = site_to_city × sensor_to_site`. The site frame
origin is the centre of its S2 level-16 cell, at NAVD88 zero. The city origin is 37.76° N,
122.44° W, also at NAVD88 zero. The S2 token locates the site frame. Translation and rotation
come from the registration. [City placement contract](city-view.md#placement-files),
[Gerardus alignment interface](https://github.com/banshee-data/gerardus/blob/b6126e07f45bb1804e9924ded948bd36dac901cb/docs/INTERFACE-VISUALISER.md),
[PROJ topocentric conversion](https://proj.org/en/stable/operations/conversions/topocentric.html)

Gerardus's San Francisco road exports use NAD83(2011) / CS13 (EPSG:7131) horizontally and NAVD88
(EPSG:5703) for heights. For rendering this spike reuses the city export's approximate −32.2 m
ellipsoidal offset for NAVD88 zero, then applies the inverse time-dependent NAD83(2011) Helmert
transform at the pose-review epoch. The city-wide offset comes from the existing 3DEP-derived city
frame, where the root uses the local GEOID18 approximation. The city frame also includes Earth's
curvature. A per-site geoid evaluation with the correct USGS source geoid, control epoch and
horizontal datum is needed for a measured vertical claim. Orthometric heights require the geoid
undulation in `h = H + N`, including its sign. Directly substituting NAVD88 for ellipsoidal height
would give a vertical error of roughly 32 m at the city origin. The time-dependent horizontal
datum step matters at metre scale. [Gerardus city frame](https://github.com/banshee-data/gerardus/blob/b6126e07f45bb1804e9924ded948bd36dac901cb/docs/plans/CITY-VIEW-TILES.md),
[Gerardus road surface specification](https://github.com/banshee-data/gerardus/blob/b6126e07f45bb1804e9924ded948bd36dac901cb/docs/SPEC-ROAD-SURFACE.md)

The matrix inverse rebases the tiles' ECEF onto the existing sensor-local scene. JavaScript
composes tile and group transforms in double precision before Three.js sends local matrices to
the GPU. The camera and all survey features stay near the origin. This also avoids positioning
the existing data at million-metre magnitudes in Float32 buffer attributes. The unit suite checks
the transform against a Gerardus reference value, rejects a reflected or malformed placement, and
checks local round trips to within 0.1 µm. That last figure is numerical closure.

### Comparing local GEOID18 with the city height

At Scott–Clay the seven northern stripes appeared slightly displaced against
the road texture, particularly at 42°. A single city-wide height places the
sensor above the position given by a local datum conversion. The calculation
below measures that difference independently of the imagery. It cannot tell
us how accurately a streamed tile represents the road.

For a comparison, open the [Scott replay](https://velocity.report/surveys/scott-clay/?debug=true&replay-source=published&replay-paused=1&replay-time=1055.2&scenery-height=geoid18#evidence).
Check that **Camera** shows **GEOID18 −32.539 m**. Compare with the same URL
without `scenery-height=geoid18`. Use the [local crossing preview](../../tools/s2-archive/README.md#preview-saved-crossings-before-publication)
if the recording has no published paint. Keep time, camera, layers and
occlusion settings fixed. The comparison applies only to diagnostics on the
published replay. Outside the grid the comparison declines to load imagery.
The ordinary viewer retains the city approximation.

#### What changed in the conversion?

The city frame already includes the sensor height and the curvature from
the site to the city origin. For the comparison, form the NAD83(2011)
geocentric position from the city transform with zero ellipsoidal offset.
At the resulting sensor latitude and longitude, interpolate the geoid
separation on the four surrounding nodes. Apply it once along the local
GRS80 normal, then apply the existing inverse Helmert transform. Use one
translation per scene so the sensor, road and paint stay rigid. This leaves
the site pose, city coordinates and registration checks unchanged.

The [public-domain NOAA NGS grid](https://cdn.proj.org/us_noaa_README.txt)
is GEOID18 for the conterminous United States, NAD83(2011) and NAVD88.
The [PROJ distribution](https://cdn.proj.org/) names it `us_noaa_g2018u0.tif`.
The grid used here had SHA-256
`fa9a407ac7ee3f5a3694008e4bcd09ce9cc250452f0c3b11700a4960340abce2`.
The viewer includes only the 35 reference values needed locally, in metres
to four decimal places. Take the one-minute nodes from 37°45′ to 37°49′ N
and 122°28′ to 122°22′ W, inclusive, west to east in each south-to-north row.
To check a node, pass longitude, latitude, zero and the epoch to
`cct -d 8 +proj=vgridshift +grids=us_noaa_g2018u0.tif +multiplier=1`.

#### How close is the viewer to PROJ?

I used the 27 placed primary recordings at
`f6cd8c56e675c7fb8fbffff586dda95bb936abca` on 30 December 2026. For each
site, use the sensor origin and all eight combinations of sensor X and Y
at ±100 m and Z at 0 or 10 m. Separately, take the actual mesh vertices
of the [eight crossing previews](../lidar/operations/survey-crosswalk-inventory.md#can-we-compare-new-paint-without-replacing-lanes).
Use `createCrosswalkPaint` with `createCrosswalkHeight` on the public ground,
including its 60 mm display lift. Convert renderer coordinates back to
sensor coordinates before the independent check.

Apply `sensor_to_site`, then convert from the site's ENU origin to
geodetic coordinates with `city_frame.Enu.to_geodetic`. Evaluate GEOID18
at **each point** with the full grid, convert to geocentric coordinates on
GRS80 and use the inverse of EPSG:8970 at the fractional UTC year of
`reviewed_at`. Compare the viewer's `sceneToEcef` with that result along the
local east, north and up axes. Figures are median, p95 and maximum in mm.
Horizontal distance combines both horizontal axes. The table uses absolute
vertical differences. The city approximation was high at every sensor.

| Points                   | Count |      Horizontal, city |  Horizontal, local |           Vertical, city |    Vertical, local |
| ------------------------ | ----: | --------------------: | -----------------: | -----------------------: | -----------------: |
| Sensors                  |    27 | 20.46 / 28.24 / 29.69 | 0.61 / 0.66 / 0.67 | 317.16 / 353.18 / 371.93 | 0.55 / 0.61 / 0.62 |
| Sensors and test offsets |   243 | 20.60 / 28.54 / 30.28 | 0.78 / 1.33 / 1.39 | 317.32 / 355.27 / 373.87 | 1.20 / 2.87 / 3.16 |
| Paint vertices           |   786 | 16.43 / 26.99 / 27.01 | 0.62 / 0.72 / 0.74 | 333.05 / 338.23 / 338.32 | 0.48 / 0.66 / 0.71 |

The city vertical differences at the sensors ranged from 286 to 372 mm.
At Scott–Clay the median over the 84 stripe vertices was +338.23 mm,
falling to −0.58 mm in the local comparison. At Laguna–Eddy (338 vertices),
North Point (284) and Lombard–Broderick (80) the respective signed medians
went from +333.13, +296.30 and +335.90 mm to −0.53, −0.35 and +0.01 mm.

These are arithmetic checks against a reference conversion. Both calculations
share the recorded pose and datum assumptions. The figures exclude sensor
alignment uncertainty, survey error, the epoch of any surface in the imagery
and differences between reference frames used by imagery providers. A change
in what looks visible cannot justify moving the paint or accepting a pose.

## Five-site evidence

The checked-in public assets were inspected on velocity.report base `ef365c5c9` and the current
Gerardus contract on `b6126e07f`. Every row has a matching placed recording, tracked vehicles,
settled LiDAR background, ground triangles, streets and building geometry. Columbus also ships a
moving point-cloud clip in this export. Ashbury carries saved inferred travel lanes. The survey
background presents settled occupancy as sampled points. A volumetric occupancy grid,
independent control observations and simulated traffic are absent from these public recording
exports. When independently sourced controls are available, the viewer can display optional
placement `control_points` entries with `id`, `source` and `site_enu_m` fields. The entries use the
same site frame as the sensor pose and enable a dedicated switch. Keep those observations
separate from the accepted fit.

| Survey             | L16         | Placement       | Focus                                      | Ground NAVD88 within 50 m, min / median / max | Accepted-pose voxel agreement / best perturbation |
| ------------------ | ----------- | --------------- | ------------------------------------------ | --------------------------------------------- | ------------------------------------------------- |
| Columbus–Broadway  | `808580f47` | Registered      | Dense building edges and curved approaches | 16.1 / 21.7 / 27.9 m                          | 5.2% / 2.9%                                       |
| Lombard–Broderick  | `808580d49` | Manually placed | Turns, replay and street-level camera      | 7.3 / 10.0 / 13.3 m                           | 5.4% / 3.9%                                       |
| Ashbury–Downey     | `808580aab` | Registered      | Residential slopes and lane overlays       | 119.1 / 132.7 / 151.1 m                       | 4.2% / 2.1%                                       |
| Embarcadero–Bryant | `80858070d` | Manually placed | Wide, relatively flat waterfront road      | 3.0 / 3.4 / 4.0 m                             | 8.3% / 3.7%                                       |
| Bush–Powell        | `8085808c3` | Manually placed | Steep street and depth ordering            | 34.1 / 44.8 / 50.4 m                          | 2.2% / 1.4%                                       |

The ground column uses the published ground mesh vertices within 50 m horizontally in the
sensor frame and applies the sidecar's site transform before taking the statistics. It describes
terrain relief across the patch. Road grade requires distances down a named road profile.
Voxel agreement uses the publisher's independent 3DEP/DataSF street context against the settled
sensor background. It compares the accepted pose with six ±2 m / ±5° perturbations on 0.25 m
voxels. The local-fit sigmas in the Columbus and Ashbury sidecars are 3 mm horizontally and
0.005°/0.004° in heading. Those sigmas represent model-conditioned fit uncertainty. Manual
placements in this matrix carry no sigma. Spatially distributed control coordinates with known
horizontal and vertical datums, independent of the fit, were unavailable for these five
recordings. Horizontal, vertical, heading and grade error medians, p95 and maxima are unknown.

Numerical scene → ECEF → scene closure for the same ground vertices is below, rounded in
nanometres. This checks the implemented transform and its inverse using independently sourced
geometry. Absolute accuracy needs the separate control measurements above.

| Survey             | Vertices | Median / p95 / maximum |
| ------------------ | -------: | ---------------------- |
| Columbus–Broadway  |    7,845 | 1.3 / 2.0 / 2.8 nm     |
| Lombard–Broderick  |    7,850 | 0.9 / 1.5 / 2.3 nm     |
| Ashbury–Downey     |    7,914 | 0.7 / 1.3 / 2.0 nm     |
| Embarcadero–Bryant |    7,857 | 0.6 / 1.1 / 1.7 nm     |
| Bush–Powell        |    7,847 | 0.8 / 1.5 / 2.1 nm     |

Kirkham–9th (`8085875ef`, `kirk0`) has independently registered scans and locally restored
reference geometry. The exact focus capture has a private city index entry and lacks the
matching public survey page and placement in this checkout. Bush–Powell gives the public spike a
steep case without publishing a private recording. Harrison–Beale has independent lower/upper
road-level evidence and remains a candidate for a separate stacked-road visual check. The spike
found no matching published sensor replay or accepted placement for it. Cohort classifications
were preserved. [Kirkham capture inventory](visualiser/weekend-focus-recording-inventory.md#gerardus-disposition),
[Kirkham local city index](visualiser/mesh-and-following-readiness-2026-11.md),
[Harrison–Beale road evidence](https://github.com/banshee-data/gerardus/blob/b6126e07f45bb1804e9924ded948bd36dac901cb/docs/roads/SF-CITY-ROAD-LAYERS.md#beale-street-beneath-harrison-street)

## Live desktop comparison

On 29 November 2026, the public viewer reported build `0.5.1-pre52` during a desktop in-app
browser pass at 915 × 1673 CSS pixels and DPR 1. Each comparison used the default September 2026
recording. Playback and Fly were paused at the clock shown, then the street-level and vehicle
chase poses were paired with imagery off and on. Ground, street geometry, boxes and trails were on
for the paired views. The moving LiDAR layer at Columbus was disabled to expose the ground.
Google Maps and visible-provider credits appeared at each site. Imagery was enabled once per
site and turned off between visits.

| Survey and replay clock                                                          | Street level                                                                                                                                                                                                                                                           | Vehicle chase                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Columbus–Broadway](https://velocity.report/surveys/columbus-broadway/), 02:23   | The broad roadway and building edges read consistently with the survey view. Vehicle boxes sit over the carriageway, with some kerbside boxes drawn across blurred building and pavement edges.                                                                        | The 25 mph lead box sits within the textured roadway, beside a painted line. Hiding Ground removed the survey grid while the box stayed in place. Blurred markings and irregular kerbside shapes limit close inspection.                                             |
| [Lombard–Broderick](https://velocity.report/surveys/lombard-broderick/), 01:00   | Boxes and trails follow the broad paved approaches, including the bend towards the junction. The independent grid remains visible against the pavement.                                                                                                                | The lead and neighbouring boxes appear in separate traffic lanes. A large dark mesh overhang masks the right verge at 01:00. Advancing the chase to 01:04 clears most of the obstruction and exposes the crossing beneath the tracks.                                |
| [Ashbury–Downey](https://velocity.report/surveys/ashbury-downey/), 01:01         | A raised, broken sheet of streamed street surface crosses the view above the independent lane guides, with a dark gap below. Hiding Ground leaves the raised edge and gap visible. From the separate aerial view the junction and surrounding blocks are recognisable. | The 13 mph box projects over the paved area by the crossing. The live pavement hides most of the coloured lane guides that were visible in the independent view, which makes the road-to-track relationship hard to read at this height.                             |
| [Embarcadero–Bryant](https://velocity.report/surveys/embarcadero-bryant/), 01:08 | The traffic boxes group on the paved roadway, alongside the green strip and promenade. The cyclist and walking overlays are close to those edges in this view. Irregular kerbside mesh shapes obscure parts of the foreground.                                         | The 23 mph lead box follows the roadway beside the green strip, with another line of traffic boxes to the left. The ground grid is legible across parts of the pavement. Coarse trees and roadside shapes intrude at the edges while the carriageway stays readable. |
| [Bush–Powell](https://velocity.report/surveys/bush-powell/), 01:00               | The street corridor and grade are recognisable, with the grid visible across blurred crossing markings. The foreground box remains easy to see against the pavement.                                                                                                   | The 10 mph box and its trail project onto the sloping roadway. A large wedge of streamed geometry occupies the upper right of the low view. It persists with Ground hidden and obscures part of the roadside context.                                                |

The waterfront and Lombard samples were the easiest to read for traffic placement. Ashbury had
the clearest street-level depth conflict. In the chase views at Lombard and Bush, nearby
streamed geometry can obstruct the view even while the track outlines remain visible. The
comparisons are qualitative observations at selected frames. Lane offsets, wheel contact and
vertical error still need independent control data.

## Reviewed lane height and visibility

Ashbury–Downey's low-angle preview showed the underside of the Google road mesh. The approved
lane samples at Ashbury were already within about 8 cm of the independent survey surface before
display fitting. The survey player now samples each reviewed line at intervals no longer than
one metre and fits the display copy to the published survey ground along its up axis. It retains
the source height at gaps and where the ground differs by more than 0.6 m. The 0.18 m display
clearance keeps the solid marks above the independent surface. A low aerial camera with ground
support stays at least 1.2 m above the same surface while imagery is active.

The Google renderer uses a spread of supported lane stations as visual controls. It checks the
loaded mesh within four metres either side of each control, filters steep faces and requires a
consistent offset across at least 60% of the controls, with a minimum of five. It applies the
height correction to the scenery render group in memory. Lane and replay data use the survey
frame. In the overview with imagery visible, the solid lane marks, direction arrows and
crosswalk paint draw over the scenery at their survey positions. The **Lane geometry** and
**Crosswalk markings** switches continue to control their respective overlays. Approved
time windows still apply to the survey lanes.
The **Developer alignment** panel shows whether the imagery found a usable fit and how many
controls matched. Each fit is specific to a loaded set of tiles and a camera view.

### When a close-up loses a control

At [Polk and Jackson](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=985.902472&scenery-height=geoid18#evidence)
on 31 December 2026 the initial 50 m view matched all 28 controls. Framing
the east [local comparison](../../tools/s2-archive/README.md#preview-saved-crossings-before-publication)
at 42° and 14.9 m left 27 matches. Scenery hid all seven overlay stripes.
Cycling imagery at the same camera revealed all seven with 27 matches and
**Show paint through scenery** still off. Both views reported **occluded**.
That warning covers lane controls across the scene. It cannot identify an
obstruction at a particular crossing.

The renderer used to reject a valid fit whenever an earlier view had more
matches. A detailed view can lose a station as the visible tiles change.
The renderer now checks each fit against the same support and agreement
thresholds. It keeps the last translation when support fails or the change
is less than 2 cm. Each accepted translation starts from the registered
transform, so repeated adjustments cannot accumulate.

The [regression test](../../public_html/src/js/__tests__/scene-road-alignment.test.mjs)
uses a synthetic surface. The wide view needs a −1.00 m correction and the
close-up needs −1.25 m. Opening the close-up directly and going through the
wide view now give the same answer. A four-control view cannot replace it.
In a local browser with the published Polk replay, a copy of its ground
mesh shifted by those amounts and one control withheld in the close-up,
all seven bars were visible at 90° and 42°. Repeating the change of view
gave the same correction. The imposed shifts are test inputs. Recheck the
revised player with live tiles before drawing conclusions about the
obstruction at Polk. No imagery or fitted translation was saved.

### Marking draw checks

On 4 December 2026, the live preview on port 8091 loaded Google imagery after opt-in.
A wide Overhead camera in desktop Chromium checked 55 replay frames across the 24 registered
surveys. The browser recorded 1,452 arrow draws across those frames with the scenery depth
test disabled for the marks. The Marina homepage also drew its scoring outline, crossing paint
and lane marks over live imagery at its normal opening camera. The legacy SOMA replay has no
registered lane export.

The check covered mark visibility inside the camera frame at the sampled playback times.
It did not measure alignment against the imagery or assess every camera pose.

### Earlier alignment checks

The implementation uses saved `street_use` geometry from the native survey vector export.
The table records the earlier pilot, when the reviewed lanes were carried in separate files.

The earlier 24-site preview check used the `vectors.geojson.gz` and `reviewed-lanes.json` from
`becbe1dd8`. All 4,602 sampled lane stations across 24 sites had compatible ground. The live
check used the Google-enabled local preview in Chromium at 1,024 × 720 CSS pixels. Playback and
Fly were paused, the preview’s **Next reviewed lane window** selected a reviewed passage, and Overhead and
Street level were checked after tiles loaded. Ashbury used recording `2026-09-01T1925Z`.

**Clear** means every control matched and no sampled mesh face sat above the lane mark in that
view. **Partial** means some controls were unavailable. **Insufficient** means coverage or
agreement was too low to fit the displayed mesh. **Occluded** means at least one matched control
still had a face above the mark after registration. The counts are matched controls over the
site total. The checks describe the displayed mesh at sampled points in those views. Buildings,
parked vehicles, mesh artefacts and changes in tile detail can still cover parts of the solid
line between the controls. Sites with a status other than Clear remain open for visual review.

For the last column, the browser compared rendered pixels with **Lane geometry** off and on
while live imagery remained active. The check looked for changes in the survey layer's lane
colours. All 24 sites showed lane marks in at least one view. Three required an Overhead view
centred on the reviewed approach. The comparison checks for visible lane marks and returns a
result per view. It processes imagery in memory.

| Site                  | Lane stations | Overhead           | Street level       | Lane display confirmed    |
| --------------------- | ------------: | ------------------ | ------------------ | ------------------------- |
| 1st–Mission           |            44 | Clear 7/7          | Clear 7/7          | Street level              |
| 3rd–Folsom            |           235 | Insufficient 13/14 | Occluded 13/14     | Street level              |
| Ashbury–Downey        |           228 | Insufficient 18/35 | Occluded 34/35     | Street level and Overhead |
| Broadway–Franklin     |           155 | Occluded 35/35     | Occluded 35/35     | Overhead                  |
| Bush–Powell           |           257 | Occluded 26/28     | Occluded 26/28     | Street level              |
| California–Leon–Baker |           102 | Clear 14/14        | Clear 14/14        | Street level              |
| Columbus–Broadway     |           294 | Occluded 40/42     | Occluded 39/42     | Overhead                  |
| Columbus–North Point  |            34 | Occluded 6/7       | Occluded 6/7       | Centred overhead          |
| Embarcadero–Bay       |            67 | Clear 7/7          | Clear 7/7          | Street level              |
| Embarcadero–Broadway  |            35 | Clear 7/7          | Clear 7/7          | Centred overhead          |
| Embarcadero–Bryant    |           222 | Occluded 14/14     | Occluded 14/14     | Overhead                  |
| Embarcadero–Folsom    |           144 | Occluded 20/21     | Occluded 20/21     | Centred overhead          |
| Franklin–McAllister   |           361 | Partial 41/42      | Partial 41/42      | Street level              |
| Fulton–Divisadero     |           285 | Occluded 41/42     | Occluded 41/42     | Street level              |
| Haight–Divisadero     |            52 | Clear 7/7          | Clear 7/7          | Overhead                  |
| Howard–6th            |            97 | Occluded 6/7       | Occluded 6/7       | Street level              |
| Hyde–O'Farrell        |            39 | Clear 7/7          | Clear 7/7          | Street level              |
| Laguna–Eddy           |            29 | Occluded 6/7       | Occluded 6/7       | Street level              |
| Lombard–Broderick     |           463 | Occluded 35/35     | Occluded 35/35     | Street level              |
| Lombard–Laguna        |           613 | Insufficient 48/56 | Insufficient 48/56 | Street level              |
| Marina–Broderick      |           307 | Insufficient 21/21 | Occluded 21/21     | Street level              |
| Marina–Webster–Beach  |           307 | Clear 14/14        | Clear 14/14        | Street level              |
| Pierce–Haight         |            58 | Insufficient 0/14  | Clear 14/14        | Street level              |
| Van Ness–Sacramento   |           174 | Occluded 21/21     | Occluded 21/21     | Street level              |

Seven sites passed both control checks. Fourteen had at least one sampled occlusion, including
Ashbury–Downey, Columbus–Broadway, both Folsom sites and Lombard–Broderick. The other three had
partial coverage or insufficient agreement. At Ashbury a second Overhead check matched 34 of
35 controls and still found occlusion. Its lane marks were visible with imagery in both Street
level and Overhead. The change in coverage illustrates the effect of tile detail on the check.
Applying a larger blanket height adjustment would also move the surrounding scenery. Review
the affected approaches and camera poses before using a site-specific correction. The dashed
guide identifies the lane path where the mesh covers the solid mark.

## Framing a saved crossing

A survey can have more than one crossing on the same approach. To see the whole of one span,
open the survey with `?debug=true&replay-source=published#evidence`. In **Camera** choose
**Frame a crossing…**, then **Overhead** or **Oblique** under the span’s name.
The camera centres on the saved stripes. Its distance allows for the outer edges, the slope
of the survey surface and the narrower dimension of the window. **Return to sensor**
restores the opening view. The map and chart move out of the way while a crossing is selected.

In **Layers**, switch **Crosswalks** off and on without moving the camera. Turn off the boxes,
trails or lanes if they cover an end. A survey without paint has no crossing controls.
An editor’s temporary changes do not move the saved camera target.

With scenery visible, framing a crossing lets nearer surfaces hide the paint. Tick
**Show paint through scenery** to compare the whole paint layer from the same camera.
White shows paint that passes the ordinary depth test. Amber shows the portions
hidden by a nearer surface. Gaps in the saved paint stay empty. Foreground labels,
lanes and trails can still cover either colour. Switch those layers off to check.
The choice follows the selected crossing between Overhead and Oblique. Selecting a
different crossing clears it. **Return to sensor** restores the overview, where paint
draws over scenery. Hiding the paint or the scenery hides the comparison control.

I checked the comparison with the [Lombard–Broderick receipt](../lidar/operations/bryant-lanes-and-frontage-review.md#what-would-settle-the-five-sites)
at 548.608 s. The local player used the public recording, the saved eight stripes
and a synthetic obstruction on the survey ground. In scene metres the box measured
2.2 × 5 × 4.8 about (−1.85, −3, 38), with Y up. At 17.4 m, both 90° and 42°
showed amber on just the concealed portions of the middle four stripes. Unticking
the switch restored ordinary occlusion. Clearing the preview returned to 25° and
50 m. This checks the colour comparison. The synthetic box says nothing about
the real frontage or the height of streamed scenery.

A difference between views can come from an obstruction or from the two road surfaces
having different heights. Check the [survey ground](../lidar/operations/survey-crosswalk-inventory.md#does-any-paint-go-under-the-survey-surface)
and independent observations before deciding where an end belongs. Neither view
changes the saved geometry. The lane lines and vehicle trails keep their foreground
display in both views.

For the six stripes on the south-east bay side at Bryant, use
`/surveys/embarcadero-bryant/?debug=true&replay-source=published&replay-paused=1&replay-time=533&crosswalk=gms%3A01M9X9X2GD5YHB6JT3Q7W13CH4&crosswalk-view=oblique#evidence`.
Use the feature ID in the displayed export. On Marina’s historical layer this differs from
the replacement row in Gerardus. A missing or ambiguous ID leaves the opening view alone.
Selecting the published recording explicitly avoids switching to a paired diagnostic replay.

### Crossing display checks on 29 December 2026

I inspected both views for each of the following 22 spans. The local viewer used the survey
assets at `f7db1c6e7`, the proposed controls and the published recording. North Point and
Lombard–Broderick used local previews with only the crossing layer added. The
[revision list](../lidar/operations/survey-crosswalk-inventory.md#saved-revisions-and-public-paint)
identifies the 19 public spans and the three held ones.

| Survey               | Replay (s) | Approaches in menu order, with stripe counts  |
| -------------------- | ---------: | --------------------------------------------- |
| Embarcadero–Bryant   |        533 | NW bay 4, west 11, SE bay 6                   |
| Embarcadero–Broadway |         65 | SE bay 9, west 12, NW inland 7                |
| Embarcadero–Folsom   |         65 | NW bay 7, SE bay 9, NW inland 4, southwest 9  |
| Hyde–O’Farrell       |         65 | West 9, north 8, south 9                      |
| Lombard–Laguna       |         22 | North 6, east 14, south 6, west 14            |
| Marina–Broderick     |         65 | Broderick 7, Marina 12                        |
| Columbus–North Point |   1086.873 | NW 13, east 8 with the break after stripe two |
| Lombard–Broderick    |      0.608 | North 8                                       |

The local evidence set has 44 survey-only views at 1,265 × 712 pixels. Each file uses
`<survey-slug>-<zero-based menu index>-<overhead or oblique>.jpg`. The local index pairs
each image with its feature, saved revision and checksum. After these views I detached the
temporary framing mesh from the drawing path. With paint hidden I checked that moving
between all three Bryant spans left the stripes hidden. Restoring the layer showed six
stripes on the south-east span. A stale link at Ashbury–Downey left the sensor view intact.

The local imagery request returned HTTP 400. These checks cover framing, visible spacing
and overlay occlusion with imagery off. The [earlier imagery checks](../lidar/operations/survey-crosswalk-inventory.md#what-was-visible-in-the-browser)
covered whole scenes.

### Live crossing views on 30 December 2026

After the [viewer deployment](https://github.com/banshee-data/velocity.report/actions/runs/52707837389)
at `c6bccb77a`, I opened all 19 public spans (163 stripes) at velocity.report with Google 3D
imagery and **Crosswalks** on. I used the published recordings and times above in a
1,280 × 720 window. All 19 fitted in both Overhead and Oblique, giving 38 views. The 44
saved images above show only the survey layers. I retained no Google imagery.

| Survey               | What I could see                                                                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Embarcadero–Bryant   | All three groups were visible. A lane line crossed the north-west group and a tracked box overlapped the west one. Neither view settles the inland ends.                                       |
| Embarcadero–Broadway | All three groups were visible. The west group showed the clearest offset from the background with boxes, trails and lanes hidden.                                                              |
| Embarcadero–Folsom   | All four spans were distinct. Hiding boxes, trails and lanes cleared the north-west inland view. In Oblique, white stripes still drew across a dark foreground object near the south-west end. |
| Hyde–O’Farrell       | All three groups appeared offset from the background with the traffic layers hidden. The short terminal stripe on the east approach still needs review.                                        |
| Lombard–Laguna       | All four spans fitted, including both 14-stripe groups. Some ends appeared displaced. In Oblique the west stripes drew over a foreground structure that obscured the road.                     |
| Marina–Broderick     | Both groups on the historical layer were visible. Shadow obscured road detail on Broderick. The difference between the public and Gerardus placements remains open.                            |

At North Point and Lombard–Broderick the public player offered neither **Frame a crossing…**
nor **Crosswalks**. The three spans in the local previews remain unpublished.

That build drew paint over the scenery even in close views. A visible stripe
could therefore appear in front of an obstruction. The offsets call for checks against
dated observations and independent fixed controls before moving any paint. Use the
[measured surface checks](../lidar/operations/survey-crosswalk-inventory.md#does-any-paint-go-under-the-survey-surface)
for height.

### Checking the obstruction control

On 30 December 2026 I repeated the southwest Folsom and west Laguna views in the local
survey player, paused at 65 s and 22 s respectively. The scenery fixture placed an opaque
box, 3.3 m square and 2.7 m high, across part of each group. The browser used the published
survey vectors and no external imagery. In Oblique, the box hid the overlapping parts of
the stripes. **Show paint through scenery** revealed them without moving the camera.
I also checked the Laguna group from Overhead, changed spans at Folsom, turned the fixture
off and returned to the sensor. The comparison control followed the selected span and the
two layers. This checks the drawing order. It cannot resolve either physical placement.

After [#1544](https://github.com/banshee-data/velocity.report/pull/1544) reached the public
site, I repeated the comparison with Google 3D scenery at the same times. In Oblique at
[southwest Folsom](https://velocity.report/surveys/embarcadero-folsom/?debug=true&replay-source=published&replay-paused=1&replay-time=65&crosswalk=gms%3A01M9WMH2YBT39NP53N2CE9ZDKF&crosswalk-view=oblique#evidence)
and [west Laguna](https://velocity.report/surveys/lombard-laguna/?debug=true&replay-source=published&replay-paused=1&replay-time=22&crosswalk=gms%3A01M9WHWTVJ32M2ZYY6RTXASDD9&crosswalk-view=oblique#evidence)
the foreground hid the parts it covered. The switch revealed the full pattern from the
same viewpoint. I retained no Google imagery. The
[Street Painter comparison](../lidar/operations/survey-crosswalk-inventory.md#five-more-recordings-in-street-painter-on-30-december-2026)
checks the feature and revision identities independently.

## Configuration and quotas

After human approval for live API use, have the project owner enable billing and Map Tiles API
in a dedicated Google Cloud project. Use distinct development and production browser keys,
restricted to Map Tiles API and the exact authorised website referrers, such as
`http://localhost:8090/*` for an approved development server. The key is public browser
configuration and appears in the generated page. Set it through local environment or CI secret
injection. Keep server credentials, generated pages carrying a live key, and session URLs out of
commits and diagnostic attachments. A missing key leaves the scenery switch unavailable.
[Google key restrictions](https://developers.google.com/maps/api-security-best-practices)

```sh
export VELOCITY_EXPERIMENTAL_GOOGLE_3D=1
# Supply VELOCITY_GOOGLE_MAPS_BROWSER_KEY through the approved environment.
make dev-public-html
```

Clean output before building a package with the flag unset. The flag defaults off and the
standard build does not emit the provider bundle or decoder files. The browser requests the root
from `tile.googleapis.com` when the layer starts, then forwards the provider's session parameter
with content requests. A configured homepage starts the layer on each page load. The active renderer carries one root across camera changes.
In-page playlist flights between recordings with checked placement keep the active renderer and
root session. A full page load starts a new root when the layer is enabled. Disabling or revoking
aborts pending requests, removes the imagery group and disposes of the tile and decoder resources.
Quota and authorisation errors stop the layer and leave native playback available. Expiry or other
failures can be retried explicitly. Requests omit credentials such as cookies and send an origin-only
referrer.

The billable unit is a successful root tileset request. Google currently lists 1,000 free root
events per month and USD 6 per 1,000 in the first paid global tier. It lists 10,000 roots per
project per day and a renderer limit of 12,000 queries/minute. Tile requests within an active
root session of about three hours use renderer quota. Start the approved trial at 20 roots per
project per day where the console allows and set a billing alert. A daily limit of 20 implies up
to 620 roots in a 31-day month. For illustration, 250 five-site playlist passes use 250 roots if
each pass retains its initial session. Opening each site in a separate session uses 1,250 roots
and costs USD 1.50 for the 250 paid events, assuming the entire free allocation is available and
ignoring taxes. Track successful roots and paid usage separately from tile request
counts. [SKU and billing trigger](https://developers.google.com/maps/billing-and-pricing/sku-details/maps),
[Global pricing](https://developers.google.com/maps/billing-and-pricing/pricing#maps-3d-tiles),
[Quota and limits](https://developers.google.com/maps/documentation/tile/usage-and-billing)

## Visual and data boundaries

The official Google Maps logo is served locally from Google's attribution kit. The renderer
collects and sorts the visible tiles' provider credits, which appear in the same footer as its
logo. The diagnostics identify the independent survey overlays. Responses use the browser's HTTP
cache semantics and the renderer's working memory. The app adds no persistent imagery cache or
service-worker intercept and retains only the chosen acknowledgment version in localStorage.
Google tiles are used for visualisation. Export, extraction, tracing, model training or validation,
collisions and metric calculations remain outside this integration. Keep live imagery and tile
content out of test fixtures, the NAS and datasets. Check the applicable agreement and any
distribution permissions before recording or retaining screenshots. Review the applicable EEA
terms if the project's billing address is in the EEA. [Google Maps Platform terms](https://cloud.google.com/maps-platform/terms),
[Map Tiles API policies and attribution kit](https://developers.google.com/maps/documentation/tile/policies),
[Renderer attribution protocol](https://developers.google.com/maps/documentation/tile/create-renderer)

The imagery, survey ground and street geometry share a depth buffer. With imagery enabled,
high-contrast track outlines and trails draw in the foreground for legibility. Inspect
street-level occlusion, z-fighting and cases where independent ground is hidden. The camera and
track overlays keep their existing coordinates. Use the separate ground, building, lanes, settled background, moving LiDAR, boxes,
trails and axes switches to isolate a conflict where those layers are supplied. **Pause for
comparison** freezes both the recording and the drone. Alternate imagery at that pose with the
layer switch. An off/on comparison ends and restarts the imagery session.

## Reproducible verification

Mock tests run without a Google account. From the repository root, install the public site and
existing scene capture tool dependencies, install Playwright Chromium, then build with a fake key.
All non-local page requests are intercepted. The only rendered test tile is a generated triangle
with fictitious credits.

```sh
make install-public-html
pnpm --dir tools/scene-capture install --frozen-lockfile
pnpm --dir tools/scene-capture exec playwright install chromium
VELOCITY_EXPERIMENTAL_GOOGLE_3D=1 VELOCITY_GOOGLE_MAPS_BROWSER_KEY=mock-browser-key make build-public-html
node --test --test-timeout=120000 tools/scene-capture/google-scenery-browser.mjs
SCENERY_TEST_MEASURE=1 node --test --test-timeout=120000 tools/scene-capture/google-scenery-browser.mjs
```

After authorisation, run the following at each site on a desktop browser and a physical mobile
browser. Keep the machine, browser, cache condition, DPR, viewport and network profile with the
results.

1. Open the published survey under the approved build with `?dev=true`. Pause the timeline and turn off **Fly**.
   Record the clip and playback time. Read the accepted pose, origin, matrix and datum in **Developer alignment**.
   Check the source record matches the paused recording. With Google off, time navigation to the first complete
   independent draw.
2. Gather independent horizontal and vertical check points and directional controls in a declared
   CRS, height datum and epoch. Include a spread of azimuths, distances and a named road centreline.
   Keep control points separate from the pose fit. For each, compute horizontal Euclidean and
   signed vertical residuals, then report median, p95, maximum absolute error and sample count.
   Compare bearings by the shortest signed angular difference. Sample road elevations at matching
   chainages and compare grades as elevation change divided by horizontal distance. Report numerical
   round trips independently and keep the Google layer off for these checks.
3. Enable scenery once and confirm the logo and credits. Record time from enable to the first useful
   tile and time to a stable view. At the same frozen frame inspect orthographic, oblique, street
   and recorded-vehicle chase views. Drive the recorded chase through a turn. Describe apparent
   alignment, track appearance, camera motion, road visibility, occlusion and texture quality in
   words. Check that toggling the scenery with a static pose preserves the survey overlays and
   reported traffic values. Leave any mismatch as an observation for independent follow-up.
4. Use browser performance tools for a 30-second repeatable camera and replay pass per arm. Report
   FPS, p50/p95/max frame time, transferred bytes, root and tile request counts and GPU memory when
   observable. The Three.js geometry and texture counts and tile cache estimate are proxies.
   Retain aggregate numbers and observations without saving responses, live tile URLs or imagery.
5. Repeat from a fresh tab, cancel the first prompt, test a remembered reload, switch surveys, then
   select **Reset imagery permission** in **Layers**. Confirm there are zero provider requests while disabled. Check project quota telemetry
   against successful roots and keep any shortfalls in the five-site record.

## Performance findings

The public-site suite passed 728 tests. The headless Chromium run on arm64 macOS passed all
four browser checks, including the five sites in desktop and mobile-emulated viewports. The timing
arm used stationary cameras and 45 animation-frame intervals per site. Ranges below span the
five sites. The mobile Lombard run had one 460 ms start. The other four mobile starts were
68–71 ms.

| Viewport                           | First independent draw | Enable to first synthetic tile | FPS     | Frame p50 / p95 / maximum |
| ---------------------------------- | ---------------------- | ------------------------------ | ------- | ------------------------- |
| Desktop, 1280 × 800                | 649–876 ms             | 67–72 ms                       | 119–120 | 8.3 / 10.2–10.3 / 10.4 ms |
| Mobile emulation, 390 × 844, DPR 2 | 682–873 ms             | 68–460 ms                      | 120–121 | 8.3 / 9.0–10.3 / 10.4 ms  |

Each fixture used one root, one nested tileset and one small GLB, totalling 1,129–1,137
response bytes per site before headers. The renderer reported 17–153 geometries and one texture
across the views, with the triangle fixture's tile cache use rounding to 0.0 MiB. GPU memory
in bytes, live tile bandwidth and production decode times remain unmeasured. The mobile run
used the same Mac as the desktop run.

The optional bundle is about 186 kB minified, 63 kB gzip or 54 kB Brotli. It ships separately from
Three.js and is fetched after an affirmative activation only. Draco WASM and its wrapper total
about 251 kB uncompressed. The Basis transcoder and wrapper total about 585 kB. The decoder
files are loaded on demand by their respective codecs. Budget real-device performance against
actual viewport sizes, movement, texture uploads and asset sizes during repeatable live replay.

## Remaining work

- Commission independent, datum- and epoch-tagged site controls and street profiles, then add an
  authoritative per-site GEOID18 conversion and control-point overlay. Resolve accuracy before
  using the resulting transforms in other providers.
- Run the live performance pass on desktop and physical mobile devices, including sustained chase
  replay, cache behaviour, credits on small displays, WebGL context loss and session expiry.
- Evaluate same-document survey switching for one active root across sites, with cancellation on
  real navigation. Use Ashbury's raised pavement and the Lombard and Bush chase obstructions to
  evaluate a view-only depth comparison or a higher camera preset.
- Evaluate adding privately staged Kirkham, independently sourced control points, a separate
  occupancy layer and provider-independent simulated actors after deciding which data belong in a
  public viewer. Keep driving contact and the GBA assets on the existing independent pipeline.
