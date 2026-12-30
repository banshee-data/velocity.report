# Web scene export (v0.7.4)

- **Status:** Parked (D-32, October 20, 2026): survey publishing waits on the scene asset move and on which scene data may be public (D-34); revisit when v0.7.4 is next, or the owner settles the public scene data at D-34's step 2. Was: Phase 0 and Columbus at Broadway point-cloud overlay delivered; homepage use deferred
- **Layers:** LiDAR pipeline (L9 endpoints), Web frontend, CI
- **Target:** v0.7.4; publish one real recorded scene on the existing velocity.report Pages site, then generalise
- **Companion plans:** [lidar-scene-catalogue-publishing-plan](lidar-scene-catalogue-publishing-plan.md) owns ingest, indexing and archive-scale publishing
- **Canonical:** [VRLOG_FORMAT.md](../../data/structures/VRLOG_FORMAT.md) remains the source-of-truth recording format

An export is measured spatial data about a street at one time, not a survey, plan or specification;
see [Geometry priors: data purpose](../geometry-priors-data-purpose.md) and
[§12](#12-context-travels-with-the-export) for what its files must carry.

See the [higher-rate trails plan](lidar-higher-rate-trails-plan.md) for the playback spike, fixed-grid export and native acquisition options.

## Motivation

The [published-scene yaw investigation](../lidar/operations/published-scene-yaw-investigation.md)
records a correction to the viewer's heading transform, with Lombard–Broderick and
Embarcadero–Broadway examples. The export already preserves the stored heading: the correction
needs a site build, without replaying or re-exporting the source scenes. Physical-pose acceptance
remains separate from the viewer's coordinate contract.
The subsequent [scene refresh report](../lidar/operations/scene-export-refresh-2026-11.md)
records complete-source replays, export coverage, and rendered review under that correction.
The [Student-t refresh](../lidar/operations/student-t-survey-refresh.md) updates the public
trail and speed exports for `0.5.1-pre53`, with the existing placement and reviewed windows.
The [survey box audit](../lidar/operations/survey-box-lifecycle-audit.md) documents whole-track
speed display and Columbus classification follow-up across five exports.

A `.vrlog` directory is the single source of truth for what a run analysed and
logged, and it stays that way. What it is not is fetchable: it lives on a
Raspberry Pi or a removable volume, and the only reader is a macOS visualiser
speaking gRPC.

This plan defines the **web scene export**: a JSON view of a recording, derived
from a VRLOG (or from a PCAP through the existing perception path), small enough
to serve statically and simple enough that a browser needs no protobuf runtime,
no WASM, and no database. There is precedent in the repository already —
`cmd/tools/lidar-scene-extract` writes exactly this shape of JSON for the
homepage hero, and `hero-scene.js` consumes it. That flow is rebuilt to take
VRLOG as an input and to emit playable, seekable scenes.

The recording stays authoritative; the export is a derived, lossy-by-selection
view, regenerable at any time.

## Current state

| Fact                     | Value                                                   | Source                                                           |
| ------------------------ | ------------------------------------------------------- | ---------------------------------------------------------------- |
| VRLOG layout             | `header.json`, `index.bin`, `frames/chunk_NNNN.pb`      | `VRLOG_FORMAT.md`                                                |
| Frame encoding on disk   | protobuf `FrameBundle`, length-prefixed                 | `recorder/proto_codec.go`                                        |
| Chunk path is hard-coded | `fmt.Sprintf("chunk_%04d.pb", …)` at three call sites   | `recorder.go:228`, `:424`, `:720`                                |
| Existing JSON exporter   | PCAP → scene JSON, background + per-frame moving points | `cmd/tools/lidar-scene-extract/main.go`                          |
| Existing JSON consumer   | three.js, static background + per-frame points          | `public_html/src/js/hero-scene.js`                               |
| Site build               | Eleventy, copies JS; no bundler, no TypeScript step     | `public_html/`                                                   |
| Archive occupancy        | ~3 concurrent tracks, 4.41 s mean life                  | `sensor_data.db`, 119,738 tracks                                 |
| Archive foreground       | median 1.49% of 69,532 pts = ~1,036 pts/frame           | 118 `segments.json` on `/Volumes/lidar`                          |
| Rotation rate            | 9.95–10.03 Hz within a single capture                   | `segments.json` `frame_rate_10s`                                 |
| Reference capture        | `soma1-static-0.pcap`, 1.5 GiB, static sensor           | [reference-capture.md](../lidar/operations/reference-capture.md) |

Phase 0 has since landed: `velocity scene export` reads a VRLOG,
`public_html/src/scenes/soma1/` is a published page, and `scene-reader.js`,
`scene-camera.js`, `scene-timeline.js` and `scene-player.js` are the browser
side. The paragraph this replaced said none of that existed.

## Findings

Measured over 600 frames with realistic per-track variation — independent
positions, per-vehicle dimension jitter, mixed classes, evolving speed and
heading. Earlier figures using near-identical synthetic tracks flattered gzip
and are superseded.

| Encoding, ~3 concurrent tracks | raw      | gzip KB/min | 20-min gzip |
| ------------------------------ | -------- | ----------- | ----------- |
| NDJSON, unrounded float64      | 527.5 KB | 116.9       | 2,338 KB    |
| NDJSON, 3 dp (mm)              | 288.2 KB | 45.0        | 901 KB      |
| **NDJSON, 2 dp (cm)**          | 273.6 KB | **38.8**    | **776 KB**  |
| protobuf `FrameBundle`         | 344.6 KB | 46.2        | 924 KB      |

| 30-second foreground clip, 1,036 pts/frame | raw    | gzip        |
| ------------------------------------------ | ------ | ----------- |
| NDJSON, 3 dp                               | 7.9 MB | 3.08 MB     |
| **NDJSON, 2 dp**                           | 7.0 MB | **2.51 MB** |
| protobuf `FrameBundle`                     | 9.0 MB | 3.8 MB      |

| Area              | Current state                                                | Severity | Release view                                                         |
| ----------------- | ------------------------------------------------------------ | -------- | -------------------------------------------------------------------- |
| Rounding          | Unrounded float64 costs 3× the rounded equivalent            | High     | Round to 2 dp at export; it is the single largest lever              |
| Container choice  | JSON at 2 dp beats protobuf by 16% (tracks) and 34% (clips)  | Low      | JSON is not a compromise here; it also removes the browser toolchain |
| Browser toolchain | Protobuf would need generated stubs, a runtime and a bundler | Medium   | JSON needs none; plain ES modules work with the existing copy step   |
| Playback timing   | Rotation rate varies 9.95–10.03 Hz within one capture        | High     | Drive playback from recorded timestamps, never a fixed interval      |
| Frame stride      | "stride 2" and "5 Hz" are not the same statement             | Medium   | `frame_stride` means retain every Nth frame; Hz is an observation    |
| Multi-part scenes | 20 minutes is four ~5-minute captures, not one recording     | High     | A manifest composes parts into one logical timeline                  |
| Seeking           | Linear scan over thousands of frames is unacceptable         | Medium   | Binary-search the per-part timestamp index                           |

### Correction: gzipped chunks are not transparent to existing tooling

An earlier draft claimed a compressed VRLOG profile could be read by existing
tools without modification. That was **false**. The replayer builds chunk paths
with `fmt.Sprintf("chunk_%04d.pb", …)` at three call sites, so neither a
renamed nor a recompressed chunk would be found.

The web export sidesteps the problem rather than solving it: it is a separate
derived artefact in its own directory, not a VRLOG variant. No claim is made
that `vrlog-analyse` or the replayer reads it. The recorded VRLOG remains the
only thing those tools open, which is the correct boundary.

### Correction: index arithmetic

An earlier draft sized a 20-minute seek index at 14 KB. At 6,000 retained
frames and 24 bytes per entry that is **144,000 bytes (~141 KiB)** — the figure
was computed for 600 frames, not 6,000. Likewise a per-chunk figure of ~15 KB
should have been ~7.7 KB. Both are corrected in the sizing above, which uses
JSON and does not carry `index.bin` at all.

## Design / approach

### 1. Round at export; it is the whole game

Positions, velocities and dimensions are written at **2 decimal places (1 cm)**;
angles at 3 dp (~0.06°). The Pandar40P's range accuracy is ±2 cm, so 1 cm sits
at the sensor's noise floor and the rounding is lossless in any meaningful
sense. Going to 1 mm costs 16% for precision the sensor never had; leaving
float64 untouched costs 3×, because gzip cannot compress 17 significant digits
of arithmetic noise.

Timestamps are **never** rounded. They are the playback clock.

### 2. Shape: NDJSON frames, one small manifest

One line per frame keeps the export streamable, appendable, and trivially
seekable by line offset, without loading a 20-minute array into memory.

```text
frames.ndjson — one line per retained frame, newline-delimited

{"f":1204,"t":1756700123456789012,"tr":[{"id":"a7","x":-12.44,"y":3.08,"z":0.8,
"vx":11.62,"vy":-0.31,"spd":11.63,"hdg":-0.027,"l":4.41,"w":1.83,"h":1.52,
"bh":-0.027,"c":"car","cf":0.87}]}

(wrapped here for the page; it is a single line on disk)
```

Short keys are deliberate: at three tracks per frame and 6,000 frames, field
names are a material share of the bytes.

The manifest describes **composition only**, and does not restate what each
part's own header already says:

```jsonc
{
  "version": 1,
  "site": { "id": "soma1", "title": "SoMa 1" },
  "parts": [
    { "url": "./part-000/", "start_seconds": 0 },
    { "url": "./part-001/", "start_seconds": 300 },
  ],
}
```

Duration, frame count and time bounds are read from each part's `header.json`,
so the manifest cannot drift out of step with the data it indexes.

### 3. Timestamps are authoritative; stride is not a frame rate

`frame_stride: 2` means **retain every second source frame**. It does not mean
5 Hz. A capture measured between 9.95 and 10.03 Hz within a single file, and
inter-frame intervals are not uniform by design — a VRLOG frame is one sensor
rotation, not one tick of a clock.

The player therefore advances on `t[n+1] − t[n]` and must render correctly when
retained intervals are 198 ms, 203 ms, 201 ms. A `setInterval(200)` player is
wrong even though it would usually look right.

### 4. Chunking and compression

Frames are grouped at **100 retained frames per chunk** — about 20 seconds at
stride 2 — and each chunk is gzipped independently, so a chunk is a whole-file
fetch and seeking never needs a byte range. At the measured 38.8 KB/min a chunk
averages **~7.7 KB**.

Chunks are decompressed with the platform:

```js
const res = await fetch(url);
if (!res.ok) throw new Error(`${url}: ${res.status}`);
const text = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).text();
```

`DecompressionStream` has been Baseline since May 2023 for `gzip`. Brotli would
be ~17% smaller but is standardised only on Chromium, so it would need a WASM
polyfill on Firefox and Safari.

### 5. No browser toolchain is added

Because the payload is JSON, the browser needs no protobuf runtime, no generated
stubs, and no bundler. Plain ES modules work with Eleventy's existing copy step.
This removes an entire class of work — schema generation, drift gates, bundle
configuration — that a protobuf payload would have required.

The asset base URL is a parameter, not a constant, so heavy assets can later move
to object storage without touching the player.

### 6. Reading and seeking

Each part carries a small `index.json`: the first and last timestamp, frame
count, chunk count, and the first timestamp of each chunk. Seeking is a binary
search over chunk start times, then a binary search within the decoded chunk.
Never a linear scan.

Cache the previous, current and next chunk; prefetch forward during playback.
Do not download the whole scene before the first frame renders.

Every parse validates before trusting: chunk line counts, monotonic timestamps,
and numeric ranges. Downloaded data is untrusted input.

### 7. Privacy invariants

- **Track identifiers are re-keyed per part** and never reused across parts or
  sites, so a trajectory cannot be linked from one recording to another. They
  need only be stable enough for trail continuity within a part.
- **The `tracks` export carries no point cloud.** Gait and body shape live in
  point clouds; they are absent by construction.
- **No source paths, machine paths, usernames or private capture metadata** in
  published headers or manifests.
- Clips are 30 seconds and disjoint, not a continuous movement record.

### 8. A scene's vantages live in exactly one file

A vantage is a named viewpoint: `azimuth_deg`, `polar_deg`, `zoom`, and an
offset across the ground, all relative to the scene's own framing so a saved
angle survives a re-export. The labels are the point — "Eastbound Howard" tells
a reader what they are looking along, "From east" does not.

They are stored in **`vantages.json` at the scene root**, beside
`manifest.json`, and nowhere else. Vantages describe a place rather than a run,
so a scene split into several parts has one set of them, not one per part.

Four stores existed briefly, and the arrangement failed exactly as duplication
does: the viewer preferred the export header, so editing `vantages.json` looked
like it did nothing. Two of the four were never even wired up —
`Recorder.SetVantages` had no callers, and nothing copied the scene index's
column into an export, so editing that column in the web editor changed nothing
a visitor could see while looking authoritative.

| Former store                 | Why it is gone                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------- |
| Export part `header.json`    | Per-part copy of a scene-level fact; the viewer chose between it and the file    |
| VRLOG `header.json`          | A recording holds what the sensor measured; a viewpoint is a presentation choice |
| `lidar_scenes.vantages_json` | Never reached a published page (dropped in migration 41)                         |

The editing loop is the viewer itself: frame an angle, press **Copy this view**,
paste the JSON it emits into `vantages.json`. `velocity scene vantages FILE`
checks one before it is published, because a typo otherwise falls back to
compass bearings and mislabels an intersection without saying so.

Guards in both languages fail if a second store returns: an export writes no
vantages into any JSON it produces, a recording carries none, the scene table
has no such column, the player reads no header field and holds no fallback
chain, and no published asset but `vantages.json` mentions them.

### 9. Transport: one timeline, and it loops

The annotated strip **is** the scrubber. It carries traffic by mode diverging
from a zero line, peak speed, and the playhead; a bare range input underneath
said less and took more room, so the transport is `Play`, clock, strip,
duration, speed, in one row. Because a canvas answers to no keyboard by
default, the strip takes `role="slider"` and handles arrows, Page, Home and
End — the range input was the only pointer-free way to scrub and that could not
be silently dropped.

Playback wraps at the end rather than stopping. A scene is a loop of street,
not a film with an ending. Trails are dropped at the wrap and at any seek,
since a trail is accumulated motion and carrying one across a jump draws a line
between two unrelated moments.

Speeds are 1x, 4x, 8x and 16x. The frame-step clamp is on wall time, not scene
time, so 16x stays 16x and only a stalled frame is bounded.

### 10. The camera flies itself

A junction seen from one fixed three-quarter angle reads as a diagram. Seen
from a slow circle it reads as a place, and the same traffic is shown from
every approach without anyone touching a control. So the viewer opens with a
**virtual drone** on, circling on its own clock — it keeps turning while
playback is paused, and does not fly at sixteen times the speed when the
recording does.

The vantages are treated as **points on a circle, not stations to stop at**.
Flying vantage-to-vantage means accelerating, arriving, holding and setting off
again once per approach, and every one of those is a jolt. Instead one orbit is
fitted to the eligible vantages — a plain mean of their elevation, distance and
centre — and swept at a constant rate: no stops, no easing, no change of tilt
or zoom, one continuous turn at about 9 degrees a second, 40 seconds a lap.

The fit passes through every vantage's bearing exactly and through the vantage
itself only as closely as a single circle can. That is the trade, and it is
worth it: for a junction surveyed from four equivalent approaches the mean _is_
each of them, and `velocity scene vantages` reports the fit so a mismatched
elevation shows up before publication rather than as a lurch on the live page.

Two kinds of vantage are wrong to average into an orbit, so a scene marks them
`"fly": false`: an overhead plan view would flatten the circle onto the ground,
and a wide establishing shot would push it out past the scene. Everything else
joins by default.

The controls follow from one rule — a person always outranks the drone:

| Action                                      | Effect                                             |
| ------------------------------------------- | -------------------------------------------------- |
| Picking a vantage                           | Lands the drone, holds that view                   |
| Dragging, pinching, or an arrow key         | Lands the drone where the camera stands            |
| Dragging                                    | Rotates around the scene                           |
| Holding Shift while dragging                | Pans across the ground for that drag only          |
| The **Fly** switch, left of the vantage bar | Takes off again from the bearing already on screen |

Landing never moves the camera, and taking off resumes at the current bearing
rather than wherever the flight clock had drifted, so neither transition cuts
to an unrelated view. A drag that is overwritten by the next animation frame
reads as a broken control, which is why the camera reports human input
separately from its own motion.

A short, non-interactive tip beneath **Fly** gives the two mouse gestures where
they are needed: “Drag to rotate; Shift + drag to pan.” Touch keeps its
two-finger pan and pinch behaviour.

### 11. Columbus at Broadway gains a point-cloud opening

The selected 30-second foreground point-cloud clip belongs on the full
**Columbus at Broadway** scene (`columbus-broadway`, archive site `s14`). The
tracked pipeline is not yet visually steady enough to carry the homepage, so
`hero-scene.js` and its synthetic street remain there. This is a publication
quality decision, not a different data contract: the real clip and shared
player remain ready for reconsideration when the trails earn the job.

#### Select and publish one clip

1. Produce or locate the Columbus at Broadway VRLOG from the canonical capture.
   Record its source SHA-256 and pipeline version before export.
2. Rank disjoint 30-second windows with `velocity scene rank`. Prefer class
   diversity, complete tracks and sustained activity; reject implausible speeds,
   one-frame tracks and obvious foreground artefacts.
3. Review the highest-ranked windows in the existing player and choose one.
   Selection is a publication decision, so the manifest records the chosen
   source frame range and interest score.
4. Export at stride 1 with foreground points rounded to 2 dp. Publish one clip
   manifest, its chunks, the shared site background, timeline summary and the
   site's existing `vantages.json`.
5. Keep the VRLOG authoritative. The 30-second files are disposable, derived
   web assets and can be regenerated from the recorded source.

Delivered selection: source frames 400–700 from VRLOG fingerprint
`766b26a725de821e52dfcb55f83f4fc132ae5c7eba21a1a29114c7143747c3f0`. The
window ranked first for sustained vehicle, walking, and cycling activity. The
export retains 299 recorded rotations and caps each frame deterministically at
1,200 foreground points. Three independently compressed 10-second chunks keep
each request below 1 MiB and produce a 2.17 MiB clip in total.

#### Layer points over the authoritative tracked recording

`mountScenePlayer({ canvas, manifestURL, pointCloudManifestURL, ui })` remains
the scene-page entry point. The 33-minute track export owns the clock, boxes,
trails, timeline and statistics. The clip contributes only foreground points
over its matching opening 30 seconds; it must never replace the boxes.

The clip renderer should reuse one `BufferGeometry` and update its position and
colour attributes per frame. It must not create thousands of Three.js objects
or DOM nodes. Track boxes, trails, static background, camera, compass, flight,
timeline, recorded-time clock and error handling stay in the shared modules.

The player accepts an overlay only when both headers carry the same absolute
start time, source VRLOG fingerprint, sensor and coordinate frame. For each
tracked frame, fetch the point frame at that tracked timestamp. This makes the
boxes authoritative on both sides of the 30-second boundary and prevents a
one-frame disagreement between the stride-2 track export and stride-1 clip.

During the point clip's final five seconds, fade only the foreground points to
zero. Continue the boxes for the rest of the 33:14 recording. Seeking into the
opening 30 seconds restores the points immediately. When the full recording
loops, fade the points back in over two seconds; keep the background, boxes,
grid and controls steady.

The scene's top-left **Controls** disclosure is collapsed by default.
**Background**, **Grid** and **Boxes** appear on every scene and hide their
layers independently. Boxes include their trails and speed labels; Background
controls the settled points exported from the VRLOG's first background frame;
Grid controls only the ground-plane reference grid.
Columbus at Broadway adds **LiDAR** and **Loop opening** because it is the only
scene with a point-cloud clip.
**Loop opening** changes the playback boundary and timeline to the point-cloud
segment, returning to its start if the viewer enables it later in the full
recording. Switching it off restores the complete timeline. LiDAR, boxes, the
settled background and the grid start on, and the full recording remains the
default loop.

#### Keep the homepage honest

The homepage continues to link to the scene catalogue from its navigation and
research section, but does not present pipeline output as polished hero
material. Reconsider the real scene there only after a fresh visual review of
trail stability and a throttled-mobile load check.

#### Keep the homepage palette

The homepage palette wins. Move the reusable scene colours into one browser
module and matching CSS custom properties, then migrate the scene page to them:

| Meaning             | Colour    |
| ------------------- | --------- |
| Canvas and fog      | `#07090c` |
| Vehicle             | `#f2504b` |
| Cycling             | `#6aa9ff` |
| Walking             | `#10b981` |
| Primary control     | `#10b981` |
| Primary control ink | `#07090c` |

The timeline, point cloud, boxes, trails, labels and legend all read from those
tokens. Shape, text and position continue to distinguish classes, since colour
alone is not enough.

#### Loading and motion

Load the manifest, first chunk and background before revealing the scene. Fetch
later chunks only through the reader's existing look-ahead. Keep a static poster
or the first decoded frame behind the loading state so the page does not flash
an empty canvas. Autoplay and looping are player defaults. A reduced-motion
preference keeps the camera still, but recorded traffic still starts playing.

Before reconsidering the homepage, validate on a throttled mobile profile. The
selected clip is 2.20 MiB compressed, so first useful paint, decode time and
memory must be reported before the synthetic hero is removed.

### 12. Context travels with the export

An export is returns the sensor observed and tracks estimated from them, at one time. It is not a
survey, plan or specification, and a surface the sensor did not see is not asserted empty (see
[Geometry priors: data purpose](../geometry-priors-data-purpose.md)). A page can change or vanish
and a copied asset keeps only its files, so the context a reader needs belongs in the files
themselves.

| Context                    | Carried in the files                                                                                                                                                                                                  | Not yet carried                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Coordinate frame and units | `coordinate_frame` in the part header and the `background` file, with no georeferenced origin by design; X and Y are the sensor's own axes until a registration is accepted. `units`: `m`, `m/s`, `rad`               | A measured north and a georeference                      |
| Acquisition time           | Part header `start_ns` and `duration_sec`; `background` file `acquired_interval`, the source recording's capture span. `generated_at` is the export time in both                                                      | The narrower span over which each cell settled           |
| Observed or inferred       | `evidence` in both: a clip's points observed; tracks, the background's cell points and its `ground_z` inferred. `trail_estimator` names the trail's estimator                                                         | A per-point status                                       |
| Accuracy and coverage      | `coordinate_rounding_m` (0.01 m, a storage quantum, not an uncertainty); the background's `voxel_metres`, `azimuth_bin_deg` and `rings`; a clip caps each frame at 1,200 foreground points. Range accuracy ±2 cm (§1) | Positional uncertainty and coverage gaps                 |
| Version and provenance     | `version`, `build_version`, `build_git_sha`, `tuning_hash`, `source_vrlog_sha256` and `generated_at` in both                                                                                                          | Nothing                                                  |
| Source terms               | Nothing                                                                                                                                                                                                               | The licence and attribution statement, once D-34 sets it |

The vector file gives the default storage step. A single-ring building footprint may
override it with `properties.coordinate_rounding_m` of 0.001 m. This keeps the original
vertices when centimetre rounding collapses the outline or makes it cross itself in
sensor XY. Both the original projection and the finer ring must pass the same check.
The extra digit describes storage precision only. The clip, building heights, walls,
crossing paint and track positions keep their existing rules.

An export written before these members existed lacks them, and the published assets predate them
until they are re-exported; a reader treats a missing member as not recorded.

The scene page says the same in a plain line beside the player: what it shows is returns the sensor
saw at the capture time and tracks estimated from them. None of this adds geometry that is not
already exported, and the exporter still writes no material, finish, interior or use attribute.

### 13. Gerardus street geometry, where a pose is accepted

A scene whose site has a pose an operator accepted in Gerardus carries Gerardus's street geometry
beside its background: `assets/vectors/vectors.geojson.gz`, written by
[`scene-vectors.py`](../../tools/s2-archive/scene-vectors.py) as `publish-scenes.py` builds the
scene. Each feature is placed in the scene's sensor frame by the inverse of the accepted pose,
`p_sensor = R^T (p_site - t)`, so the export keeps its frame and gains no georeferenced origin; the
pose's heading travels in the file's `placement` member, the first measured north a scene file
carries. The pose is checked against the scene's own settled background before anything is
written, and a site with no accepted pose gets no file: the eye-read position is metres out
(pose0001), and a kerb drawn by it would present a guess as a measurement.

The file carries the context of §12 for its own layers: each source and its terms (USGS 3DEP,
public domain; DataSF, PDDL 1.0; the survey's own scans, terms not yet set by D-34), the CRS as the
sensor frame, units, the rounding quantum, per feature its evidence status and Gerardus state
(mostly `proposed`), and the placement check. Properties are limited to layer, kind, source,
evidence status, state, and height context for the supported public geometry. Experimental
markings, poles, signs, and registered façade patches are excluded; street centrelines, kerbs, and trees remain.
Tree foliage is dark green, with inferred crowns sized from the exported tree dimensions.
Registered façade patches remain evidence for the placement check, not public geometry.
OpenStreetMap layers are never requested. The player draws it as thin lines and faint fills under
the boxes, behind a "Street geometry" switch shown only where the file exists.

Version 2 also carries the registered ground mesh: measured cell heights triangulated without
bridging empty cells, transformed by the same accepted pose. The player's "Ground" switch replaces
the former flat grid; absent ground stays absent. Background LiDAR points start hidden. Building
footprints remain in the export even when walls replace their outlines: they mask boxes whose
tracked position or drawn centre lies inside a building, and break trails at masked samples or
segments crossing a building. Courtyards remain open. This presentation filter leaves measured
survey statistics unchanged and depends on footprint coverage and registration quality.

Version 4 retains `placement.up_sensor` from the accepted pose and
`building_clip_radius_m`, and adds `ground_clip_radius_m` (both 180 m by default).
Other context and placement-check evidence remain bounded by `clip_radius_m` (90 m).
The camera uses true vertical and fits the first harmonic of ground heights around
its circuit. This is one plane, represented by a single uphill direction and tilt
angle: its intersection with the horizontal circular footprint is an ellipse in 3D,
with a horizontal co-axis and no local height oscillations from mesh bumps. Least
squares approximates consistent clearance; it cannot maintain exact clearance over
non-planar terrain. Insufficient coverage falls back to a level path. Tree trunks
and inferred crowns use the same true vertical. Sensor-centred range fade covers
150–170 m for geometry, tracks, trails, and points, independent of camera depth.
Source coordinates and recording provenance stay in the sensor frame. The badge
shows the pipeline version only; Data & methods shows that and the Makefile-owned
viewer version. Provenance hashes are complete on desktop and may ellipsise on mobile.
The timeline's speed overlay is the maximum of the source speed buckets per five
minutes from recording start, drawn as steps (including the last partial interval);
traffic counts and seeking retain their original fine resolution.

## Scope

### Item 1: Export command

**Summary:** Rebuild the scene-export flow to read a VRLOG (or a PCAP through
the existing perception path) and write web scene JSON.

**Steps:**

1. Generalise `cmd/tools/lidar-scene-extract` into `velocity scene export` with
   a VRLOG input path alongside the existing PCAP path.
2. Implement the `tracks` export: NDJSON frames, 2 dp rounding, 100-frame gzip
   chunks, `index.json`, `header.json`, configurable stride.
3. Implement the `clip` export: foreground points at 2 dp, 30-second window.
4. Implement the `background` export: single downsampled static cloud.
5. Re-key track identifiers per part.
6. Refuse a source whose frame count disagrees with its capture's rotation
   count; record the source VRLOG SHA-256 in `header.json`.

**Milestone:** v0.7.4

### Item 2: Browser reader

**Summary:** A transport layer with no rendering in it.

**Steps:**

1. `SceneReader`: fetch `header.json` and `index.json`, resolve a timestamp to a
   chunk, fetch, decompress, parse, cache three chunks, prefetch forward.
2. `SceneSession`: compose multiple parts into one logical timeline; handle part
   boundaries without assuming track IDs survive across them.
3. Binary search by timestamp at both chunk and frame level.
4. Validate all downloaded structures; fail with a useful message when
   `DecompressionStream` is unavailable.
5. Unit tests against a small committed fixture — not against a large real asset.

**Milestone:** v0.7.4

### Item 3: Player and scene page

**Summary:** The page a person actually opens.

**Steps:**

1. New `scene-player.js` beside `hero-scene.js`; extract shared three.js helpers
   only where it genuinely reduces duplication. Do not refactor the hero first.
2. Render oriented boxes from `x/y/z`, `l/w/h`, `bh`; colour by class; show
   speed in mph in the UI while keeping m/s internally.
3. Accumulate trails client-side from recent frames.
4. Transport: play, pause, scrub, playback rate. Advance on recorded timestamps.
5. Load background first if present, then tracks over it.
6. Honour `prefers-reduced-motion`; verify at mobile widths.

**Milestone:** v0.7.4

### Item 4: Publish one real scene

**Summary:** Phase 0 — the milestone that proves the path.

**Steps:**

1. Use the reference capture, `soma1-static-0.pcap`. It is the longest real
   recording with a matching VRLOG and a static sensor throughout; see
   [reference-capture.md](../lidar/operations/reference-capture.md) for its
   provenance and observed characteristics.
2. Export the existing VRLOG for that capture. When a longer scene is wanted,
   compose several parts through the manifest rather than concatenating PCAPs
   to manufacture one large VRLOG.
3. Export `tracks` for all parts, one `clip`, and a `background`.
4. Commit the derived assets under `public_html/`; never the raw PCAPs.
5. Publish through the existing Pages deployment.
6. Record source capture, run configuration, build version, export command and
   resulting asset sizes in
   [reference-capture.md](../lidar/operations/reference-capture.md).

**Milestone:** v0.7.4

### Item 5: Columbus at Broadway point-cloud clip

**Summary:** Publish one reviewed 30-second point-cloud clip in the shared scene
player for Columbus at Broadway. Keep the homepage on its synthetic scene until
the tracked trails meet the publication-quality gate.

**Steps:**

1. Select and publish the clip with recorded source provenance.
2. Add foreground point rendering and the clip fade transition to the shared
   player.
3. Extract the homepage palette and migrate all scene colours to it.
4. Add independent LiDAR, box, settled-background and grid switches, plus
   opening-only and full-recording loop modes.
5. Keep the synthetic homepage canvas and link it to the scene catalogue.
6. Verify autoplay, wrap, fade, seeking, reduced motion, mobile loading and
   keyboard operation on the Columbus scene.

**Milestone:** v0.7.4

### Item 6: Interpretation context in the export files

**Summary:** Carry the context in §12 in the files an export is made of.

**Steps:**

1. Add the units, the evidence statuses and the rounding quantum to the part header. Done.
2. Give the `background` file its capture interval, frame, units, evidence, grid and build
   identity. Done.
3. Add the licence and attribution statement once D-34 settles it.
4. Exporter tests assert the members; the reader tolerates their absence in older exports. Done
   (`internal/scene/background_test.go`, `TestExportHeaderMetadata`).
5. Re-export the published assets so they carry the members.

**Milestone:** before any new scene asset is published

## Phasing

**Phase 0 — one real scene.** The reference capture,
[`soma1-static-0.pcap`](../lidar/operations/reference-capture.md), published
through the existing velocity.report Pages deployment: 11 minutes at stride 2,
1.2 MiB. `tracks` first, then a `clip` and a `background`. The browser must
render oriented boxes, play on recorded timestamps, and seek across the whole
recording with no backend, no database, and no separate repository. A small
JSON manifest composes several recording parts into one timeline. No S2 metadata,
archive importer, map or catalogue is required. Phase 0 is complete when a
public static URL renders the real site from published static assets.

**Phase 1 — the other five sites**, once Phase 0 has produced real numbers.

**Phase 2 — archive scale**, per the catalogue plan.

## Budget

Per site: 8 × 20-minute `tracks` segments at stride 2 (388 KB each) + 1 clip
(2.51 MB) + background (~0.2 MB) = **5.8 MB**. Against a 1 GB Pages site that is
roughly **176 sites**. Phase 0 is one site at about 3 MB.

## Risks

| Risk                                                      | Likelihood | Impact | Mitigation                                                                        |
| --------------------------------------------------------- | ---------- | ------ | --------------------------------------------------------------------------------- |
| Player written against a fixed frame interval             | Medium     | High   | Advance on recorded timestamps; fixture with non-uniform intervals                |
| Rounding applied to timestamps                            | Low        | High   | Timestamps are integers and explicitly excluded from rounding                     |
| Track IDs assumed to survive a part boundary              | High       | Medium | IDs are re-keyed per part; the session layer resets trail state                   |
| Whole scene downloaded before first paint                 | Medium     | Medium | Three-chunk cache, forward prefetch, index fetched separately                     |
| Export drifts from the recording it claims to represent   | Medium     | High   | `source_vrlog_sha256` and build version in every exported header                  |
| Tracks-only scene is spatially unreadable                 | Medium     | Medium | Background export is in scope for Phase 0, not deferred                           |
| Malformed or truncated chunk crashes the player           | Medium     | Low    | Validate structure and bounds on every parse; treat downloads as untrusted        |
| Point-cloud clip delays the homepage's first useful paint | Medium     | High   | Keep the synthetic hero until throttled-mobile and visual-quality gates pass      |
| Point and track exports drift at the layer boundary       | Medium     | High   | Require matching source metadata and sample points at the tracked frame timestamp |
| Loop fade hides boxes or leaves old trails behind         | Low        | Medium | Fade points only; keep boxes on the authoritative 33-minute track stream          |

## Checklist

### Outstanding

- [ ] Phase 1: the other five sites, once the surveyed coordinates arrive (`M`)
- [x] Interpretation context in the part header and the `background` file (§12) (`S`)
- [ ] Published assets re-exported with the context members, and the licence once D-34 sets it
- [ ] Gerardus street geometry in every scene (§13): written where the site's pose is accepted
      (columbus-broadway, embarcadero-folsom on October 28, 2026); the other 22 wait on accepted
      registrations
- [ ] Re-export soma1 from the VRLOG so the published assets carry the current exporter's output (`S`)
- [x] Select and publish one Columbus at Broadway 30-second clip (`M`) (see §11)
- [x] Render foreground clip points in `scene-player.js` (`M`) (see §11)
- [x] Fade the point cloud over its final five seconds and back in for two seconds after a loop (`S`) (see §11)
- [x] Add LiDAR, box, settled-background, grid and opening-loop switches to the Columbus scene (`S`) (see §11)
- [ ] Replace the synthetic homepage hero only after trail-quality and mobile gates pass (`M`) (see §11)
- [x] Migrate scene colours to the homepage palette (`S`) (see §11)
- [ ] Reassess the Columbus hero on throttled mobile and with reduced motion (`S`) (see §11)
- [x] Generalise the scene exporter to accept a VRLOG input (`M`)
- [x] `tracks` export: NDJSON, 2 dp, gzip chunks, index (`M`)
- [x] `clip` and `background` exports (`M`)
- [x] Per-part track-ID re-keying (`S`)
- [x] `SceneReader`: fetch, decompress, parse, cache, prefetch (`M`)
- [x] `SceneSession`: multi-part timeline and boundary handling (`M`)
- [x] Binary-search seek at chunk and frame level (`S`)
- [x] Exporter tests: stride, rounding, timestamps unchanged, chunk rollover, gzip round-trip (`M`)
- [x] Reader tests: malformed input, bounds, seek at start / boundary / end (`M`)
- [x] `scene-player.js`: boxes, class colour, trails, transport (`L`)
- [x] Named vantages in one file, with guards against a second store (`M`) — §8
- [x] Background point cloud, orbit/pan camera, mode toggle, timeline annotation (`M`)
- [x] Looping playback, single timeline, keyboard scrubbing (`S`) — §9
- [x] Constant-speed drone orbit, on by default, with a Fly switch (`M`) — §10
- [x] Publish the reference capture through existing Pages (`M`) — 11 min, 1.2 MiB
- [x] Document sources, commands and measured asset sizes (`S`) — [reference-capture.md](../lidar/operations/reference-capture.md)

### Deferred

- [ ] Committed fixture with non-uniform frame intervals: exporter tests build
      their VRLOGs through the real recorder, which already exercises uneven
      timestamps, so a checked-in binary fixture would add weight without cover
- [ ] Protobuf in the browser: JSON at 2 dp is smaller here and needs no toolchain
- [ ] Brotli chunks: ~17% smaller, but `DecompressionStream` supports `br` only on Chromium
- [ ] Compressed-chunk VRLOG variant: the replayer hard-codes `chunk_%04d.pb`; the web export is a separate artefact instead
- [ ] Cross-part track association: breaks the per-part identity invariant

### Accepted residuals (no action planned)

- [ ] Rounding to 1 cm discards precision below the sensor's ±2 cm accuracy
- [ ] The web export is not readable by `vrlog-analyse` or the replayer, and does
      not claim to be; the recorded VRLOG remains the only input to those tools
- [x] The selected 30-second clip is 2.20 MiB after a deterministic 1,200-point frame cap

## Vocabulary contract

The [published platform vocabulary](../platform/PLATFORM.md#platform-vocabulary) governs
this plan: capture is a static packet file; clip is an evaluation or annotation window;
run is a processing pass; labels are track verdicts; annotations are reviewed point masks.
Site means place, deployment means one sensor’s placement over a period, and survey means
one deployment’s measurement over a period. Scene is reserved for physical geometry.
Historical schema inventories describe their original state; implementation follows the
[D-31 cutovers](platform-vocabulary-and-data-model-plan.md#phase-1-under-d-31-three-renames)
and the [compatibility register](../platform/operations/compatibility-register.md).
New storage relationships remain Phase 2.
