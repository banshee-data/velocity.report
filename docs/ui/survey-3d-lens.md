# Survey 3D: the Lens site page and picker

Status: built, apart from speed-band highlighting, which is in code but not offered on the page.

This records the 3D-first survey design chosen in a design review of the `/surveys/` pages. It
describes what each element shows and where the data comes from, so the implementation can be
checked against it without the design file.

## Chosen design

| Survey view                               | Layout                                                                                                    | Review                                                                                                                                                                                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile and tablet, viewport below 1024 px | The replay fills the width. The mobile sheet can collapse to the recording timeline.                      | **Dist.** switches between the track trace and the metric histogram. Tap an object in the scene to select it.                                                                                                                                |
| Desktop, viewport at least 1024 px        | The replay fills the viewport below the header. The recording overview and camera tools stay at the side. | The trace and its controls sit on the left. Dist. swaps the trace for the metric histogram. The overall distribution and vertical speed key share the upper right. Attribution sits above the trace and the compass sits on the lower right. |
| Fullscreen, any viewport width            | The replay uses the whole screen. The lower panel keeps the same metric, track and loop state.            | Wide fullscreen uses the desktop cards. Narrow fullscreen has one review panel with a picker for Trace, Tracks or Dist. Choosing a track returns to its trace.                                                                               |

The review panels are opaque so chart labels stay legible over the street. Desktop keeps a
low-profile, translucent recording timeline centred below the two cards. The scrim provides
contrast over bright scenery and leaves the middle of the scene available for orbit and selection.
At any width, the chevron folds the review away while leaving the recording timeline in view.
The recorded vehicle peaks card groups the median, percentiles and speed distribution. At 4K desktop sizes, the controls scale up to match their proportions at 1080p.
The reviewed Marina–Broderick car shows its crossing approach interval and closest estimated gap
on the fullscreen trace.

Choose **Min mph** or **Max mph** to change the measurement on the selected track,
in the track list and in the distribution. The Types filters set the population. The order
control can sort by the chosen measure or put clean tracks near the playhead first. Select a
track in the list or on the scene, then activate **Loop** to replay its recorded interval.
Selecting another track while Loop is active moves the loop to that track.

**Chase** shows the followed track and its ID in the speed chart. The camera interpolates between
continuous adjacent samples for the same track in the published replay and full-rate recordings.
Measurements use the recorded samples.

- **Picker.** `/surveys/` becomes one 3D overview of the city with a pin per site and a list
  beside it.
  - Each pin's stem height and speed colour follow the site's median (P50).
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
| Pin height and colour               | each site's latest P50 and its fixed speed band                            |

Every value is measured. Sites with no published recording get a neutral pin with no height. A
null P98 shows the existing insufficient-data wording instead of a number.

## Playlist flight

Repeat all starts warming the next recording and showing the countdown in the final 20 seconds of
wall time at the current replay speed. The viewer draws the next recording's first frame before
takeoff, then departs on the first available tangent. If the recording ends first, it loops while
the viewer waits. The camera follows the tangent for 4.2 seconds with a climb proportional to the
distance. On level ground the climb reaches a 15° grade. Camera pitch follows the two survey
viewing angles. The new route appears on landing with the next recording already playing.

When Google scenery is enabled, the flight streams through the active renderer and passes it to
the next survey when both recordings have checked placement. Attribution follows the visible
tiles during the flight. A full page load needs separate activation.

Under **Layers → Google 3D imagery**, **Corner view** shows imagery in a lower-right triangle
with the independent scene visible elsewhere. The divider starts beside the play/pause button
and rises to the right at 45° on screen until it meets the top or right edge. Both sides share
the same camera and replay clock. Corner view starts off on each survey.

Under **Layers → Google 3D imagery**, **Aerial cutaway** starts off at every site, including
Ashbury–Downey. Enable it to open a sightline through foreground building faces in the aerial
view, whether Fly is running or paused. The opening narrows towards the survey origin and ends
there. Façades beside that opening and across the street beyond the origin stay visible.

The flight uses the survey picker’s coastline and mapped positions. Both Next site and Repeat all
bring a stationary or non-aerial camera onto the aerial orbit before departure. Fly continues
orbiting after landing. With reduced motion, an active aerial orbit still carries through the
flight, while a stationary or non-aerial view uses a direct handoff. Sites without a mapped tangent
also use a direct handoff.

Wide desktop places a fixed north-up survey map above the viewport controls, with both at the same width. The
height bars show median speed and the current site's coin pulses every five seconds. Next site
shows the departure countdown while the destination loads. Choose a pin or activate Go on the
countdown to skip the wait. The camera eases onto the destination's orbit before the handoff.
See the [Fly motion constraints](../plans/ui-survey-flight-motion-plan.md).

## Speed bands

Frames carry `mspd`, a track's peak so far. Banding by it would put a track in a lower band until
it reached its peak. The scene exporter therefore writes `track_peaks` beside the histogram from
the same per-track maxima. Each entry's bucket comes from the unrounded peak, so counting entries
per bucket reproduces the histogram exactly. The Go test `TestTimelineTrackPeaksReproduceHistogram`
checks this.

Assets exported before the field existed were backfilled by
`tools/s2-archive/backfill-track-peaks.py`. It recovers the list from the published frames by the
exporter's rule and writes it only where the result reproduces the timeline's histogram and track
count exactly. All 25 published sites matched, and nothing else in their timelines changed. An
export without the list shows no band buttons.

The band buttons are the accessible control, and clicking a bar presses the same button. A
selected band outlines its bar and fades the others. A label dims with its box.

## Speed colours and traffic timeline

The homepage and survey views share one [speed scale](../../public_html/src/js/speed-harm.js) for
histograms, percentile markers, telemetry plots, speed badges, boxes and trails. Each colour
takes effect at its lower threshold. The posted speed limit remains an independent reference.
The operator dashboard reads the same scale for its P98 value. Single-series radar histogram
previews use the published bounds of each bar, converted to mph. Comparison series retain their
series colours so the two datasets stay distinguishable.

| Recorded speed     | Display tier                   | Colour                                   |
| ------------------ | ------------------------------ | ---------------------------------------- |
| 0 to below 5 mph   | Yield / stopped                | Emerald green (`#10B981`)                |
| 5 to below 15 mph  | Human-scale / bike pace        | Electric cyan (`#06B6D4`)                |
| 15 to below 20 mph | Neighborhood Vision Zero limit | Warm amber (`#F59E0B`)                   |
| 20 to below 30 mph | High injury risk               | Vibrant orange (`#F97316`)               |
| 30 to below 40 mph | Lethal danger                  | Neon crimson (`#EF4444`)                 |
| 40 mph and above   | Extreme danger                 | White edge (`#FFFFFF`) over crimson fill |

The public-site build counts each classified track once per published timeline bucket, using
its peak speed in that bucket. Vehicles are above the line and people on foot and on cycles
are below it. Incomplete buckets use the available aggregate counts in grey. The vehicle
histogram is available from the track review controls on every published speed survey. Each
vehicle eligible for the histogram contributes once, at its whole-track peak.

Trajectories are translucent, speed-coloured strips projected onto the independent road
surface. Each section keeps the colour of the speed observed at its start. Red marks the
parts travelled above 30 mph. The box outline, fill, badge border, roof beam and ground halo
follow the current observed speed. Boxes with no current observation use a neutral colour.
The caption on a selected or hovered box shows its current observed speed. During a brief gap
it holds the last observed speed for up to half a second of replay time, then disappears.
Above 30 mph the crimson stripes descend during playback and stay still with reduced motion. At 40 mph and above,
the stripes are steady grey and white. The extreme box fill breathes once every 3.6 seconds
during playback at those speeds and stays steady when paused or with reduced motion.
Google tile materials dim to 65% brightness and 40% saturation in the display pass.

### Track telemetry

The curve and the fill below it use the same speed colour at each point in time. The
bands run vertically from the curve to the baseline. They change where a chart segment
crosses a speed threshold, and gaps in the trace stay empty. The fill uses 78% opacity
on dark surfaces and 50% on light surfaces, with the axes and playhead drawn above it.
The dashed 20 mph guide remains unlabelled. Extrema use the corresponding speed colour, and the
extreme curve remains crimson. The homepage shows the speed trace without the encounter overlays.

The homepage plot starts 1.5 seconds into each track to omit the initial speed ramp.
Tick labels stay relative to the recorded start. Chart clicks and the playhead use
the same time scale, and extrema outside the chart’s visible interval stay off the plot.
The plot spans the page with the same side padding as the top toolbar. Play and loop
sit on the left, the imagery switch in the centre when available, and Car and Grandma
on the right. The site follows the browser’s system colour preference and defaults to
dark. The toolbar uses deep green in both themes. Controls over the scene keep their
dark panels.

The homepage opens on one continuous passage containing four Marina cars in recording
order, `000v`, `001b`, `002r` and `003a`. The chart stays on the current car through
any gap. When tracks overlap, it changes after the current car's last detected frame.
The scene keeps playing while the selection changes. Loop returns to the beginning
after the last car. With Loop off, the recording continues beyond the passage. Car
restarts the sequence and Grandma selects her own track.
All public 3D playback views use the same renderer and speed annotations. Speed labels appear
for selected or hovered subjects. Minimum callouts follow their boxes for five seconds and
fade over 600 ms. Track charts label both extrema. At Marina–Broderick the reviewed minimum
uses the scoring area. A chart uses the extrema of its displayed measurements where a
reviewed sample is outside the plot or unavailable.

Corner cues stay visible for the whole track. The homepage uses a neutral ≈0 cue for a
recorded speed below 0.01 mph in the minimum-speed area. This is a near-zero speed
observation, not confirmation of a stop at a verified line. The dedicated survey replay
uses a checkmark for the existing measured-speed cue. Its cue grows as the recorded
speed falls below the threshold, stays enlarged during a sustained near-zero reading
and settles slowly afterwards.
The top-right ⚠️ marks a track that reached 30 mph or more. It pulses at the first sample
that reaches the track's highest warning tier. Scrubbing replays each pulse at
the corresponding time, and reduced motion keeps the icons steady. The replay speed
legend shows all three icons and lists the measured-speed threshold below the green band.

The full survey starts its track chart at zero so the initial ramp is available for
inspection. When the export records coasting, both charts end before the final
predicted tail. Both views replay the complete track positions and trails.

## Track metric distributions

The viewer histogram counts one value per track matching the Types filters and uses 5 mph bins.
Both distributions require at least one usable speed sample at or above 5 mph.
Its caption names the measurement scope and gives the number of tracks with a usable value out
of the number included by the filters. The height is the share of tracks with a usable value.
Both metric choices share axes for the same population. The bins count retained observed
measurements. A partial recording is labelled.

Minimum speed at the reviewed Marina–Broderick recording uses retained speed estimates inside
its counted junction lanes. At other surveys it uses the lowest usable speed on the full
track. A qualifying track can contribute a zero minimum. Maximum speed uses the highest usable
speed on the full track at every survey and is unavailable below 5 mph. Slower tracks remain
selectable in the scene and retain their positions, trails and observed speed trace.

The recording overview and the histogram below the viewer describe exported vehicle peak
speeds. The lower histogram compares the selected approach with the overall recording
population. Track measures are defined in
[`TRACK_REVIEW_METRICS`](../../public_html/src/js/survey-stop-metrics.js).

## As built

- **Camera controls.** A plain wheel scrolls the page. Ctrl or ⌘ with the wheel, or a trackpad
  pinch, zooms. The wheel also zooms in fullscreen. The tools are Layers, Fly, the camera
  picker and fullscreen.
- **Below the scene.**
  - The cards share a grid that follows the width it is given. The speed card sits beside data
    and methods, with the DRAC card and the 3D view's notes under speed.
  - From 2000 px of content width those get a third column.
  - The side index is dropped on these pages because every section is already in view.
- **Speed bands.** They are not offered while the tracker still splits tracks, because a
  highlight would present fragments as whole vehicles. `connectSpeedBands` and the player's
  `session.highlight` stay, with their tests, for when they are switched on.
- **Not checked in a browser.** Compare mode and a recording without playback restore the
  ordinary header flow through CSS. No published site has a second recording or a radar-only
  recording, so neither path has been seen in a browser.

## Picker as built

- **Overview.** `/surveys/` opens on a three.js overview of the city (`src/js/survey-overview.js`).
  - Positions are metres from the city frame origin (37.76° N, 122.44° W). The projection is
    local equirectangular, which is ample for neighbourhood-level field-map positions.
  - The overview draws the coastline and one pin per located site. Pin height and speed colour
    follow the latest recording's P50.
  - Drag turns the view. The camera is offset so the pins sit clear of the list panel.
- **List.** Each row is an ordinary link to the site page. Rows and pins highlight each other.
  Search filters the rows.
- **Choosing a site.**
  1. The camera flies to the pin and the address changes with `pushState`.
  2. The site page is fetched. Its markup, styles and data are swapped in without a reload.
  3. `src/js/survey-site.js` mounts the player. The site page itself uses the same module, in
     place of its former inline script.
- **Back.** `← Surveys`, Back and Forward reverse the flight and dispose of the player. A move
  made mid-flight waits for the flight to end.
- **Fallbacks.**
  - Without WebGL, or when the reader prefers reduced motion, the picker stays hidden and the
    2D map and table remain.
  - A failed fetch loads the site page normally.
  - Sites without a published 3D recording keep a neutral pin and do not fly.
- **Tested.** `tools/scene-capture/survey-picker-browser.mjs` runs in the public-site CI
  browser job.
- **Not built.**
  - The camera does not carry over from the city overview into the site's own scene. The two
    use separate renderers, and the overview fades out as the camera lands.
  - City-scale Google imagery in the overview is not built. Per-site imagery still needs live
    validation first.
