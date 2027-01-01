# S2 archive site index

See the [Broadway at Franklin correction](../../docs/lidar/operations/broadway-franklin-location-correction.md)
for the corrected junction position and the registration rerun still required.

Every site the sensor was parked at on `/Volumes/lidar/lidar/pcaps/s2`, across the
three recording days, with the captures each one spans and an approximate
position.

A site is a **static** stretch: the car drove between junctions with the sensor
running, so a day is one continuous recording and the sites are the stretches
within it where the platform was stationary. `site-index.json` is the output;
everything else here produces or feeds it.

| File                       | What it is                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `site-index.json`          | The index. Generated — edit `map-marks.json` and run `make render-scene-data`.     |
| `map-marks.json`           | Operator-named positions and optional orientation measurements.                    |
| `site-joins.json`          | Operator assertions that separated static fragments belong to one visit.           |
| `analysis-overrides/`      | Checked-in reanalyses of archived capture spans.                                   |
| `build-site-index.py`      | Stitches the segment analysis and attaches positions.                              |
| `deployments.py`           | Reconstructs recording blocks from capture filenames alone.                        |
| `publish-scenes.py`        | Rebuilds the web scene assets from the trimmed corpus.                             |
| `scene-vectors.py`         | Places Gerardus's street geometry in a scene, where the site's pose is accepted.   |
| `scene-trail-inventory.py` | Counts every indexed trail sample without a radius cutoff; prints aggregates only. |
| `city_frame.py`            | The city frame of Gerardus's city tiles, and each site's transform into it.        |
| `verify-corpus.py`         | Checks the trimmed corpus against the sizes and digests it published.              |
| `stage-label-sets.py`      | Publishes label sets into the dataset, joined to captures by digest.               |
| `clone-labels.sh`          | Clones one capture's labels from the dataset, for labelling, without the captures. |

The corpus replays also read `state-estimation-phase01-corpus.json`, the cases, and
`continuity-coverage.json`, each case's sensor coverage for the continuity experiments.
`lidar-state-estimation-baseline -survey-coverage` measures and appends each declaration, with its
statistics in `continuity-coverage.survey.json`; kirk0's is the first. See the
[coverage survey](../../docs/lidar/operations/state-estimation-phase01-corpus-baseline.md#sensor-coverage-survey).

`python3 tools/s2-archive/scene-trail-inventory.py` inventories all indexed scene tracks without
filtering by range, class or support. It verifies counts and prints aggregate extents, never
individual track IDs or coordinates. It reads the exported frames, which may be sampled and may
lack observation-support metadata; see the [trail inventory](../../docs/lidar/operations/survey-trail-inventory-2026-11.md).

The scene catalogue being developed in [PR #569](https://github.com/banshee-data/velocity.report/pull/569) reads this index. Its map generator and `make render-scene-map` target are part of a later extraction, not this archive-tooling change. Each scene export is joined to a site
by the wall clock in its header and inherits that site's position, so a mark
corrected here moves the marker, the cell and the token on `/scenes/` once
`make render-scene-data` has run. A scene the archive does not cover, or whose
map reading is known to be wrong, is positioned in
`public_html/scene-overrides.json` instead, and the override wins.

## The two analyses, and why they differ

`velocity lidar pcap-split` classifies a capture into motion and static
segments. The multi-file CLI in [PR #569](https://github.com/banshee-data/velocity.report/pull/569) documents how to run a continuous analysis:

> Several `--pcap` flags analyse the captures as one continuous stream, which
> keeps one motion timeline across the file boundaries. The model refreshes
> on capture time; separate runs still lose context at each file head.

The archive's original analysis under `s2/analysis/` was run per file, so every
five-minute boundary interrupts a site: 9/2 and 9/3 arrive as 17 and 19
fragments rather than 9 and 8 sites. `build-site-index.py` stitches those back
together, bridging motion shorter than three minutes, which recovers exactly the
expected counts — and no more, since bridging five minutes starts merging
genuinely separate sites.

9/1 had no analysis at all. It was re-analysed as continuous streams into
`s2/analysis-continuous/`, one per recording block, and comes out clean: six
static stretches of 18 to 22 minutes with no stitching needed. Continuous analysis is not yet a replacement for the per-file inputs: a 9/3 run misses a recorded stop and starts two others late. Keep both inputs while the [classification investigation](../../docs/plans/continuous-classification-brief.md) is open.

The preserved per-file analysis used `pcap-split` 0.5.1-pre31 and the 9/1
continuous analysis used 0.5.1-pre32. Those historical `segments.json` files
predate embedded build provenance, so the index builder supplies the two known
versions according to the analysis population. New `pcap-split` output records
`build_version` directly, and the index builder prefers that value.

When captures are reanalysed, the compact segment report lives in
`analysis-overrides/` and names every source capture it replaces. The index
builder uses it in place of those preserved archive analyses. This leaves the
original NAS results available for comparison and makes an index correction
reproducible from the repository checkout. Each override records the source
revision of the classifier that produced it.

The Franklin–McAllister reanalysis covers captures `00008`–`00012`. It finds
one static period from 10:35:52.823 to 10:56:05.849 PDT (20 minutes 13 seconds).
The neighbouring captures `00006`–`00007` and the rest of `00012` confirm a
drive, stop, drive sequence. The original per-file reports incorrectly ended
the stop during `00010`; the old continuous classifier missed it entirely
because its locked drive baseline was never refreshed.
With the revised classifier, separate runs label `00008`–`00011` entirely
static. `00012` alone still starts as motion: only 11 seconds of that file are
parked, shorter than the 60-second settling requirement. Analysing the five
files continuously carries the parked state across that boundary and places
the departure at 10:56:05.849 PDT. This is why the checked-in reanalysis is a
continuous one rather than a collection of corrected per-file reports.

## Which captures a site spans

A per-file analysis names its one capture and nothing else. A continuous
analysis reports the whole block as one stream: it lists every capture in
`config.pcap_files` but attributes no segment to any of them, and its top-level
`input_file` is only the first. Reading that field per segment credits a whole
day to one capture, which is why 9/1 first came out as six single-capture
sites. Consecutive captures abut, so each one covers the clock from its own
start to the next one's, and a segment spans whichever of those it overlaps.

A site is roughly twenty minutes, which is four or more five-minute captures.
Fewer than four means the period was truncated, not that the site was short.

## Positions are approximate

`map-marks.json` holds positions read by eye from a photograph of a hand-marked
paper map, matched to sites by day and clock time. They are neighbourhood-level:
where a published scene gives an independent check, the map reading was about
450 m out. Treat them as a starting point for a survey, not as one — which is
why each carries a confidence and why a mark that could not be read leaves the
position null rather than guessed.

## Rebuild

The index is built from the analysis under `<archive root>/s2/`, which is mounted
differently on each machine. Pass it with `--archive` (default `$LIDAR_PCAP_DIR`).
A missing analysis directory stops the script without writing. To rebuild the
index, the map and the pages in one go, use `make render-scene-map-mac`
(`/Volumes/lidar/lidar/pcaps`) or `make render-scene-map-linux` (`/mnt/captures/lidar`);
override either path with `SCENE_ARCHIVE_MAC=` / `SCENE_ARCHIVE_LINUX=`.

A mark edit does not need the archive. The index copies each site's mark fields (`id`, `where`,
`lat`, `lon`, `position_confidence`, the azimuths) only because the archive tools and experiments
read the index alone; the join behind them needs only each site's start, which the index already
holds. `--marks-only` re-applies `map-marks.json` to the checked-in index and leaves the
analysis-derived fields as they are. `make render-scene-data` runs it and then rebuilds the scene
data, and CI (`make check-scene-data`) fails if the committed index or scene data differ from what
the marks produce. The posted speed limit is not copied into the index: nothing that reads the index
needs it, so the scene generator reads it from the marks directly.

```bash
python3 tools/s2-archive/build-site-index.py --archive /Volumes/lidar/lidar/pcaps   # after new analysis
python3 tools/s2-archive/build-site-index.py --marks-only   # after editing map-marks.json
python3 tools/s2-archive/deployments.py        # recording blocks from filenames
```

## Static PCAPNG release set

`export-static-pcaps.py` makes one PCAPNG and one provenance sidecar per indexed
site. It clips the original files to the exact indexed start/end and joins the
pieces in order. The export uses the complete operator-approved site interval,
including an asserted tripod nudge such as `van-ness-sacramento`; classifier
fragments remain in `static_parts` for audit but do not silently remove packets.
Each sidecar includes the approximate WGS84 latitude and longitude and the
`pcap-split` build version that produced the source segment analysis.

```bash
python3 tools/s2-archive/export-static-pcaps.py \
  --archive /Volumes/lidar/lidar/pcaps/s2 \
  --output /Volumes/lidar/lidar/pcaps/s2/static-huggingface
```

Use `--dry-run` to review paths, or repeat `--site van-ness-sacramento` for one
export. The command refuses to overwrite an existing PCAPNG or sidecar, so a
published artifact cannot be revised by accident.

To add those publication fields to an existing release set without rerunning a
split, clipping packets, or recalculating multi-gigabyte hashes, use the
metadata-only backfill:

```bash
python3 tools/s2-archive/export-static-pcaps.py \
  --output /Volumes/lidar/lidar/pcaps/s2/static-huggingface \
  --backfill-sidecars
```

The token-directory arrangement below is a **legacy staging layout**, used to
assemble and verify exports before the Hugging Face release. It is not the
publication layout: the latter is intentionally shallow and documented in
[the Hugging Face dataset layout](huggingface-dataset-layout.md).

```bash
node tools/s2-archive/organise-static-pcaps.mjs \
  --output /Volumes/lidar/lidar/pcaps/s2/static-huggingface \
  --apply
```

To place the complete web VRLOG export for every associated published scene in
the legacy staging layout, use the same tool's copy mode. It copies the scene's
entire `assets/` tree, including the manifest, part metadata and frame chunks:

```bash
node tools/s2-archive/organise-static-pcaps.mjs \
  --output /Volumes/lidar/lidar/pcaps/s2/static-huggingface \
  --copy-vrlogs \
  --apply
```

After the staging checks pass, the release migrator moves the PCAPNGs and scene
exports into the shallow dataset root and writes its `manifest.json`:

```bash
node tools/s2-archive/stage-huggingface-dataset.mjs \
  --output /Volumes/lidar/lidar/pcaps/sf-street-speeds \
  --apply
```

## Web scene assets

The point-cloud recordings behind the published scene pages are rebuilt from
the trimmed corpus — the per-site PCAPNGs `export-static-pcaps.py` produced,
as published in the dataset — rather than from the original rolling captures.
The corpus capture is already clipped to the site bounds, so a scene is one
file replayed whole: no offset derived from a filename stamp, no join across
five-minute boundaries, and the packets are the ones a reader can download.

Identity still comes from `site-index.json`. The corpus supplies the packets
and the duration; the index supplies the id, the title and the position, which
is what the scene pages and the map read.

A scene's points are measured spatial data in a frame centred on the sensor, at the recording
time. Its background layer is a settled, thinned snapshot and its tracks are estimates. Neither is
a survey, plan or specification of the street, and a feature with no points was not observed,
which is not the same as absent.
[Geometry priors: data purpose](../../docs/geometry-priors-data-purpose.md) says what the data is
for, and the dataset card's "What the geometry is" section carries the interpretation context for
the published copy.

The server must be running, with its replay directory pointed at the volume
that holds the corpus:

```bash
make dev-go-lidar LIDAR_PCAP_DIR=/Volumes/lidar/lidar/pcaps
```

Then, in another shell:

```bash
make scene-corpus-verify   # the captures are all there and all whole
make scene-assets-status   # what is outstanding, and roughly how long
make scene-assets          # rebuild it
```

| Target                | What it does                                                           |
| --------------------- | ---------------------------------------------------------------------- |
| `scene-assets`        | Rebuild every outstanding scene, then the pages and map that list them |
| `scene-assets-status` | Report published, outstanding and unresolved sites; no server needed   |
| `scene-assets-clean`  | Drop the `.rebuilt` markers so a rebuild does the work again           |
| `scene-corpus-verify` | Check the corpus against its manifest; `SHA=1` checks digests too      |

`SITES="laguna-eddy howard-6th"` limits any of them to named sites, and
`FORCE=1` rebuilds a scene that already carries a marker.

A rebuild is resumable: a finished scene carries a `.rebuilt` marker and is
skipped, so an interrupted batch costs only the scene in flight. The whole
corpus is about 506 minutes of recording, which at half speed is a long
evening — `scene-assets-status` prints the estimate before you commit to it.

Two settings are not the pipeline defaults, and the targets supply both:
replay runs at half speed, until perf0003 decides the speed; and the settling
pass is on. It replays each window once unrecorded to settle the background
model, so the recorded pass starts settled and the export keeps every rotation
of the capture, where an unsettled recording loses its first 40 s to the
model's transient. It doubles the replay. The reasoning is in
`publish-scenes.py`. Override them with `SCENE_SPEED_RATIO`, `SCENE_SETTLE`
and `SCENE_SPEED_MODE` if an experiment needs different ones.

### Reviewing a shorter interval

For an online track export with a matching filter record, pass
`--whole-tracks-before-ns` to `velocity scene export` with the absolute
nanosecond timestamp of the first rotation to withhold. Use a fresh output
directory. The [Laguna example](../../docs/lidar/operations/survey-end-motion.md#how-to-export-just-the-complete-tracks)
shows how to check the result. An optional `--start-frame` counts rotations
from zero. The command checks the entire recording before writing tracks.
Use stride one to retain all eligible observations. With a larger stride
an ID can disappear from view. The header counts IDs before sampling and
the timeline gives full-rate vehicle peaks only for IDs shown.

The option excludes tracks touching either boundary and keeps predictions
distinct from observations. It cannot be combined with a frame count,
smoothed trails, following estimates, clips or background export. Review
the background and lane windows separately before publication.

### Street geometry from Gerardus

Before refreshing a survey, set `GERARDUS_URL` to the intended Gerardus server
and check that it still has the published travel lane IDs.

```sh
python3 tools/s2-archive/scene-vectors.py --check-lane-sources
python3 tools/s2-archive/scene-vectors.py --check-lane-sources scott-clay
```

This read-only command compares the existing scene vectors with the site's
`street_use` GeoJSON. It lists missing IDs and counts those carrying a
non-empty `reviewed_lane_windows` array. Exit 1 means lanes are missing,
a site could not be checked or no site was checked. An unlocated demo with
no vectors is skipped. The command changes no files or Gerardus records.

An in-place vector refresh and the final asset swap also compare the output
with the live file. Both refuse a missing saved lane ID or the loss of a
`reviewed_lane_windows` array, including an empty one. Without the array the
viewer could draw a lane throughout the recording. An explicit empty array
still means that no interval is verified. If a previously populated array
becomes empty, the replacement stops for review too. The check does not
validate each interval. A staged
rebuild uses the live survey as the source of reviewed windows and checks
the proposed recording headers. A different recording fingerprint or part
start cannot inherit the old interval.

Run the source check before replaying. Even with `SCENE_VECTORS=auto` or
`off`, a rebuild without vectors cannot replace a survey with saved lanes.
After a failed swap, inspect `assets.new` before rerunning the batch, which
clears that staging directory. For an intentional removal, review the change
to the affected lanes and recording separately. To inspect only the paint,
[preview the saved crossings](#preview-saved-crossings-before-publication).

A match in the source check confirms ID presence only. Compare the placement, geometry and
recording windows separately. See the [survey comparison](../../docs/lidar/operations/survey-crosswalk-inventory.md#would-fresh-street-vectors-keep-the-public-lanes)
before replacing vectors to update a crossing. At [Embarcadero–Broadway](../../docs/lidar/operations/survey-crosswalk-inventory.md#what-did-the-full-broadway-recording-add)
the ground mesh and all three crossing arrays matched, yet the current
street layer would omit all ten published lanes. At
[California between Lyon and Baker](../../docs/lidar/operations/survey-crosswalk-inventory.md#how-many-stripes-cross-the-east-side-at-lyon-and-baker)
both reviewed lanes disappear even though the ground mesh agrees.
At [Polk–Jackson](../../docs/lidar/operations/survey-crosswalk-inventory.md#could-the-polk-boxes-be-reflections),
check both frontages before treating a box inside a building as a placement error.
[Check the last eight frames](../../docs/lidar/operations/survey-end-motion.md#did-the-scanner-move-at-polk-and-jackson)
before carrying the published peaks to another export.
The [five-site check](../../docs/lidar/operations/bryant-lanes-and-frontage-review.md#what-reached-the-five-public-sites)
compares the saved crossings with the public arrays and lists the outstanding observations.

A frozen `reviewed_lane_scope_v1` receipt can be attached to an existing export with
`python3 tools/s2-archive/scene-vectors.py <site> --lane-review <receipt>`. The exporter
carries review windows forward when the placement record, saved lane geometry and recording
part match. The `reviewed_lane_windows` array uses half-open Unix nanosecond intervals as
decimal strings. Each interval includes the part's start and recording SHA-256. An empty array
indicates supplied lane review metadata with no verified window for the exported recording.

See the [December survey scene review](../../docs/ui/december-survey-scene-review.md)
for the accepted poses, lane evidence and preparation of the Scott pre-bump export.
At Scott keep the [west crossing](../../docs/lidar/operations/survey-crosswalk-inventory.md#can-one-rotation-locate-the-western-kerb)
out of the export until a transverse profile resolves the kerb position.

The public survey overlay reads the saved `street_use` travel lanes used by the
VelocityVisualiser painter. Generate lane evidence from the complete recording with
`velocity lidar lane-field --recording ABSOLUTE_VRLOG --run SITE --out EVIDENCE_DIR`.
This uses the existing reducer for the whole recording and its halves. Gerardus fits
proposals from the placed fields. Review them over the complete trail inventory in the
painter, then export the saved revisions using `scene-vectors.py`. Keep each saved line's
full directed geometry and record intervals of observed support separately.

For the player, `backfill-track-peaks.py --replay --check public_html/src/scenes/*/assets`
checks peaks against the retained instantaneous frame speeds. Each scene part has its own
track IDs and peak table. The backfill preserves existing histogram and direction data.

Where a site has a pose an operator accepted in Gerardus, a rebuilt scene also
carries Gerardus's street geometry, `assets/vectors/vectors.geojson.gz`: kerbs,
building walls and roof planes where the site's bundle has them, building
footprints, and the city's street centrelines. Building walls, roofs, and footprints
and ground extend to 180 m where Gerardus has them; street lines and trees retain
their 90 m radius. The placement check also retains its original 90 m evidence
range. Trees retain their inferred crown dimensions and appear
with dark green foliage. Trunks and crowns follow the registered true vertical,
with their measured bases retained. Experimental lane markings, poles, signs, and registered
façade patches are excluded from public exports. The registered patches still
inform the placement check. `scene-vectors.py` places each
feature in the scene's sensor frame by the inverse of the accepted pose, so the
scene keeps its frame and gains nothing georeferenced, and checks the pose
against the new background first: walls and kerbs must lie nearer its points
at the pose than at the pose moved 2 m or turned 5 degrees. A site with no
accepted pose gets no file, and the eye-read position is never used in its
place. The file names each source and its terms and keeps only geometry,
layer, kind, evidence status, and Gerardus's state; OpenStreetMap layers are
never asked for. The scene page shows it under a "Street geometry" switch.

The file also carries the site's travel lanes (`layer` `street_use`, `kind`
`travel_lane`, source `operator`): the lanes the operator marked or approved in
the street painter, the ones velocity.report's lane snapshot copies, each with
its type, width, bound, direction name, street and posted limit as signed with
its source and effective dates. Parking spaces, driveways and surfaces stay in
Gerardus, and a lane's author, edit time and proposal id are left out.

`timeline.json`'s `vehicle_speed.directions[]` groups the summary's car
tracks by direction of travel, each with its track count, percentiles and
5 mph histogram: from the site's lane snapshot when `velocity scene export` is
given `--lanes-db` and `--lanes-site` (`source` `lanes`, each direction with
the limit in force at the scene's middle), else from the two opposed modes of
car headings (`source` `heading`, named by compass with `--sensor-y-bearing`,
else A and B, with no limit). A direction with fewer than five tracks is
folded into the headline and not listed, p98 and max are null under fifty,
and no track id or per-track speed is written. `publish-scenes.py` passes
neither flag yet, so published scenes carry the heading fallback until a site
has lanes.

Version 3 carries true vertical in `placement.up_sensor`, the site's vertical
axis expressed in sensor coordinates by the inverse accepted rotation. The
camera uses this axis for the horizon, rather than treating the tilted sensor's
plane or a sloping road as level. Its orbit follows a periodic ground-height
profile with continuous height and vertical speed at the loop boundary; narrow
smoothing removes cell noise, and gaps are interpolated between observed orbit
samples. A wholly unobserved orbit retains a constant height.

The same file carries the site's ground mesh, transformed by the same pose.
The "Ground" switch draws that mesh at its measured heights, with holes left
open; a scene without ground has no replacement flat grid. LiDAR background
points start hidden. Building footprints also mask boxes whose tracked position
or drawn centre lies inside a building. Trails stop at masked samples and at
segments crossing a footprint; polygon holes remain open courtyards. This is a
presentation filter against source footprints, not a correction to the tracker
or to the survey's aggregate statistics. Missing or misregistered footprints
limit the mask.

`publish-scenes.py` writes it as it builds each scene (`SCENE_VECTORS=auto`,
the default; `required` fails a posed scene that cannot have it, `off` skips
it). It needs Gerardus (`GERARDUS_URL`, default `http://127.0.0.1:50061`) and
`grpcurl`, which reads the pose with the vendored
`proto/gerardus/align/v1alpha1/align.proto`. Without them a scene publishes
without the file. To add or refresh it on published scenes without replaying:

```bash
python3 tools/s2-archive/scene-vectors.py --status            # which sites have a pose
python3 tools/s2-archive/scene-vectors.py columbus-broadway   # write one scene's file
```

Use the [roadside background tree audit](../../docs/lidar/operations/survey-background-tree-audit.md)
to compare thinned survey grids with archived settled snapshots, refresh the
derived tree vectors, and count independent trunk targets. The web renderer
keeps the fitted trunk width, lean and canopy centre in the survey frame.

### Crosswalk display check

Draw each crossing as one evenly spaced set of equal-width, equal-length stripes within
its reviewed footprint. Run the [crosswalk display check](../../docs/lidar/operations/survey-crosswalk-display.md)
against the saved Gerardus rows before refreshing the web export. It describes the
historical Marina round trip and the read-only check for other surveys.

### Preview saved crossings before publication

To inspect new paint without replacing the lanes or the ground, start with
the published survey files and the reviewed scan. Set `GERARDUS_URL` to the
reviewed service. Use only a scan already matched to the capture.

```bash
python3 tools/s2-archive/scene-vectors.py "$site" --scan "$scan" --crosswalk-preview
```

Open `/surveys/<site>/?debug=true&replay-source=published&replay-paused=1#evidence`.
Under **Camera**, select **Preview local paint…**, paste the JSON from
standard output and choose **Show preview**. The first crossing opens overhead.
Select each crossing in turn and check both views, including ordinary occlusion
before trying **Show paint through scenery**. Amber marks hidden portions of
the overlay. Check empty gaps against the receipt. **Clear preview** removes the
temporary mesh. The receipt stays in the tab. A shared URL omits it.

The command requires the same sensor and site frames and the same sensor-to-site
matrix at published precision. The two record IDs may differ. It checks the
primary published recording and refuses existing crossings, including Marina's
legacy overlay. The viewer checks the decompressed vectors digest and the ordered
replay hashes and part starts. Missing ground at a stripe vertex prevents display.
These checks catch accidental substitutions. They cannot authenticate a pasted
receipt or establish the physical fit. Keep the receipt local and check the
[independent evidence](../../docs/lidar/operations/survey-crosswalk-inventory.md#can-we-compare-new-paint-without-replacing-lanes)
and [compare stripe endpoints](../../docs/lidar/operations/survey-crosswalk-inventory.md#do-the-exported-stripe-ends-match-the-saved-paint)
before publication. At North Point and Lombard, compare the
[fixed controls](../../docs/lidar/operations/bryant-lanes-and-frontage-review.md#did-the-scanner-move-during-the-frontage-observations)
with the returns visible during each track.
For the [North Point obstruction](../../docs/lidar/operations/bryant-lanes-and-frontage-review.md#which-foreground-track-crossed-the-sightlines)
check all eight full-rate frames. The public export retains four.

Where coverage stops, check whether beams
[passed either side of the road surface](../../docs/lidar/operations/survey-crosswalk-inventory.md#why-did-a-longer-recording-miss-the-inland-paint)
or [stopped short of it](../../docs/lidar/operations/survey-crosswalk-inventory.md#which-bryant-positions-need-a-side-view).

### Placement in the city

Every scene also carries `assets/placement.json`, the only georeferenced file
it has. `publish-scenes.py` writes it after the vectors, from the record and
check they were placed by: the sensor-to-site pose (rotation and translation,
which the vectors file leaves out), and the site-to-city and sensor-to-city
transforms into the frame Gerardus's city tiles are drawn in. `city_frame.py`
computes those in double precision from the site's S2 L16 centre and the
tiles' fixed origin; clients multiply matrices and do no geodesy. A scene
without checked vectors is `not_placed`, with its eye-read position as a
marker only. `make render-scene-data` copies each sidecar into
`public_html/src/city/sites.json`, the city site index. The format of both is
in [the city view page](../../docs/ui/city-view.md#placement-files). To write
the sidecars of published scenes without replaying (fetches the pose only):

```bash
GERARDUS_URL=http://arrow-worker:50061 python3 tools/s2-archive/scene-vectors.py --placement
```

### Replay speed

Half speed costs a full rebuild about 18 hours, twice that with the settling
pass, and the evidence for it is one capture. The pipeline has changed under
that evidence: the L3 warm-up now runs on capture time, not wall clock, so the
stated reason may no longer hold. Until October 2026 a scaled replay also
substituted its own L3 settings for the tuning file's (closeness 2 against 3,
safety margin 0.30 m against 0.15, neighbour confirmation 5 against 3), so the
analysis-against-half-speed comparison it rests on compared two L3
configurations as well as two speeds. Every scene published before then ran
those substituted settings, though its header records the tuning file's hash;
since #782 every replay runs the file as written, and
[l3bg0023](../../data/experiments/l3bg/l3bg0023.md) decides, before the scenes
are republished, whether the defaults should carry any of the three keys so the
scenes do not lose real tracks. Whether analysis mode records every frame and
loses nothing, and if not which paced ratio is the fastest that does, is
[perf0002](../../data/experiments/perf/perf0002.md).

Its answer ([report](../../docs/lidar/operations/replay-speed-and-analysis-mode-2026-10.md)):
speed is not what changes a replay. On a new process analysis mode, 0.25x and 2x record the same
scene row for row, but two L3 states survive a replay: the settling convergence state `ResetGrid`
leaves in memory, which makes a new process settle at 6 s and a reused one at 30 s, and the region
snapshot a settled replay persists by source path and the next replay of that capture restores
from the database at frame 10. A batch replays every site on one server against one database, so
a published scene depends on whether its server was fresh and on what the database already held
for its capture, by up to a fifth of its tracks. Half speed stays until l3bg0021 clears both and
perf0003 asks the question again.

`replay-speed-sweep.py` runs that experiment's arms: one replay of a corpus
capture per arm, as `publish-scenes.py` replays it, with the VRLOG counted
(`vrlog-check`), summarised (`vrlog-analyse report`) and exported as a scene at
the published stride and start frame, and the server's log for the replay kept
beside them. `table` gathers the units into one table, taking total clusters
from the server's run record (the VRLOG holds only the clusters no track took),
and `compare` matches two exported scenes row for row. Every arm runs the L3 of
the tuning file it names.

`SCENE_SOURCE=archive` replays the original rolling captures instead, joined
and clipped the way the scenes published before the dataset existed were made.
Keep it for reproducing one of those; the corpus is the default.

The corpus root is `S2_CORPUS_DIR`, which defaults to
`$(LIDAR_PCAP_DIR)/sf-street-speeds`. It has to sit under `LIDAR_PCAP_DIR`:
the server resolves every replay path against that directory and refuses
anything outside it. `scene-assets-status` says so plainly rather than letting
the batch discover it one refusal at a time.

## Scene variant exports

The same window of a site, replayed once for each tuning config of a set and
exported each time as a web scene, so arms can be seen side by side rather than
only scored. The plan is
[lidar-scene-variant-exports-plan.md](../../docs/plans/lidar-scene-variant-exports-plan.md).

It is the scene-assets path with one field added. `export-scene-variants.py`
loads `publish-scenes.py` and calls its own replay with the variant's
`tuning_config` on the start request, the field the Tuning Config dropdown on
the LiDAR Status page's replay form sends, then the same exporter at the same
settings. Each
variant is written in a published scene's `assets/` layout, so the scene player
opens it unchanged.

```bash
make dev-go-lidar LIDAR_PCAP_DIR=/Volumes/lidar/lidar/pcaps   # in another shell
make scene-variants-status SET=tools/s2-archive/scene-variants/geometry-convergence.json
make scene-variants SET=tools/s2-archive/scene-variants/geometry-convergence.json
```

| Target                   | What it does                                                                    |
| ------------------------ | ------------------------------------------------------------------------------- |
| `scene-variants`         | Replay and export every outstanding variant of a set, then write its `set.json` |
| `scene-variants-status`  | Each variant made or outstanding, every config checked when the server answers  |
| `scene-variants-recipes` | One scene-capture recipe per variant from a base recipe (`RECIPE=`), for stills |

`SITES='1st-mission'` limits a run to some of the set's sites, `FORCE=1` remakes
every variant, and `COMPARE=1` adds `make vrlog-compare` against the baseline,
over each whole recording, warm-up included.

A set file in [scene-variants/](scene-variants/) names a baseline, the variants
by tuning config, each a path relative to the server's config directory as the
dropdown lists it, and the sites, each optionally with a window in seconds from
the capture's first packet. Every variant must name a file: "keep the current
parameters" would mean the previous variant's after the first replay. A window
is replayed from 40 s before it, the transient every export drops.

Before it replays anything the script checks the set, resolves the sites as
`scene-assets` does, reads the run records, and looks up every file in
`GET /api/lidar/configs`; a file that is missing or cannot be applied to the
running server stops the batch with the server's reason. After each replay it
checks the start echoed the listed fingerprint and takes only a run created
since the start. After the set it fails if two variants exported the same
`tuning_hash`, which means one file's changes never reached the pipeline, or if
the variants came from different builds.

The output is local and is never committed. It goes under
`SCENE_VARIANTS_DIR`, by default `$(LIDAR_DATA_DIR)/scene-variants`, outside
the checkout, and the script refuses a directory inside it:

```text
<SCENE_VARIANTS_DIR>/<set_id>/set.json                     the set manifest
<SCENE_VARIANTS_DIR>/<set_id>/<site>/<variant>/assets/     one scene export per variant
<SCENE_VARIANTS_DIR>/<set_id>/<site>/compare/<variant>.json
<SCENE_VARIANTS_DIR>/<set_id>/recipes/<site>/<variant>.json
```

`set.json` records the set file's digest, the build, the replay settings, the
config the server ran before and is left on after, and for each variant its
file, the fingerprint listed and echoed, the run, the VRLOG, the export's
`tuning_hash`, its frames and how long it took. A variant whose `.done` marker
carries its file's current fingerprint is skipped on the next run; an edited
file is made again.

The server is left on the last variant's parameters, and the run says which.

### Reading two trails of one recording

`scene-trail-stats.py` is the reader the l5est0002 spec names
(`data/experiments/l5est/l5est0002.md`, which PR #789 adds): it takes the
online and the smoothed export of one recording, pairs their tracks by
identifier and frame, refuses the pair if anything but x, y, vx, vy differs
(identifiers, frames, z, h, bx, by, spd, hdg, class), keeps the moving vehicle
tracks (20 samples or more, mean `spd` 3 m/s or more, median `h` 1.2 m or more)
and reports the spec's measures per track and pooled per site: departure from
constant velocity, the exported velocity against the trail and the step
residual, the lateral residual from the track's own line, the smoothed trail's
along-course offset from the online one, and the peak 0.5 s course rate kept.
It reads the exports only (`header.json`, `index.json`, the chunks under
`frames/`) and reports the header's `trail_estimator` and `trail_smoothing`
counts.

```bash
python3 tools/s2-archive/scene-trail-stats.py pair A/online/assets/part-000 A/smoothed/assets/part-000 --json a.json
python3 tools/s2-archive/scene-trail-stats.py set $SCENE_VARIANTS_DIR/smoothed-trail --json sites.json --markdown sites.md
```

`pair` reports one site; `set` walks a set's output, one row per site, and
`--tracks` adds every track's row to either. The Markdown goes to stdout unless
`--markdown` names a file; the exit code is 1 when a pair is refused.

## Rebuild inputs and publication state

The scripts read the local archive at `/Volumes/lidar/lidar/pcaps/s2`; the PCAPs and analysis JSON are not included in this PR. The committed index is an archive snapshot, not evidence that every linked recording is published on `main`. Its `published_as` fields record scene identifiers observed on the development branch. A rebuild on a checkout without those exports sets the corresponding fields to null.

`build-site-index.py` reads both analysis trees, checked-in reanalyses, the field marks, the operator joins, and any locally available scene headers. It writes only `site-index.json`. `deployments.py` prints a filename-based grouping; its eleven-minute grouping threshold is not the production replay continuity policy. The publishing launcher remains with PR #569 because it requires the new multi-file replay API.

## Scene alignment tools

Open a scene with `?dev=true` to reveal **Copy this view** and developer
alignment controls. This preference persists in local storage across scene
visits; `?dev=false` disables it. If storage is blocked, the query still applies
to the current page.

Use **Align from above** to stop the flight and compare the ground grid with
the kerbs. Adjust the grid azimuth and the sensor's clockwise bearing from true
north independently; the lower-right compass previews true north. Angles wrap into
0–360 degrees, zero is a measurement, and blank means unmeasured. These controls
adjust rotation, not a translation of the grid. Compass vantage labels preview
the north measurement; authored vantage positions stay in sensor coordinates.

The compass is available outside developer mode too. It follows the view bearing
and tilt, capped at 54.7 degrees from vertical (true isometric), and lies flat
in overhead views. Click it to stop flight and face north-up directly overhead,
keeping the current centre and zoom. This is another vantage: selecting it
clears the selection on every labelled vantage button. `N?` means north has not been measured; the fallback uses sensor zero.

**Save to map marks…** opens a file picker in Chrome or Edge on HTTPS or
localhost. Select the checkout's `tools/s2-archive/map-marks.json`; the viewer
updates only the two angle fields on the uniquely matching site ID, preserving
other marks and metadata. Cancelling leaves only a preview. Measurements are
not saved in local storage or in scene overrides. The page displays the site ID
and angles for manual transfer when direct file access is unavailable.

After saving, publish the canonical measurements through the existing pipeline:

```bash
python3 tools/s2-archive/build-site-index.py --archive <archive root>
pnpm s2-hilbert:scene-map
pnpm --dir public_html build
```

The index rebuild requires the local archive described above. **Copy this view**
continues to produce the sensor-relative camera JSON for that site's
`assets/vantages.json`; it does not change the orientation measurements.
