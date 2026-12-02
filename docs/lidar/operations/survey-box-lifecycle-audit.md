# Survey box classes and replay peak speeds

This audit follows box class and speed from the LiDAR tracker to the public survey player.
It uses Columbus–Broadway to identify classification cases for review and checks the speed
symptom across five published recordings.

The figures below come from the pinned replay and player revisions. The public survey player
subsequently changed its box and label input to instantaneous speed. The
[lane-aware tracking and survey plan](../../plans/lidar-lane-aware-tracking-and-survey-plan.md)
carries forward the whole-track peak requirement and adds lane context, movements and approach
selection.

## What the exports show

The [read-only audit](../../../tools/s2-archive/audit-survey-boxes.py) read every indexed frame in
each recording's `part-000`. It reconciled each counted car ID, peak, bucket, and bucket count
against both the frame history and the timeline. Counts below are export-local track IDs. A
physical vehicle can produce more than one ID. Counts describe exported rows before the player's
camera, range fade, or building mask is applied.

| Recording          | Retained frames | All IDs | Car IDs in histogram | First row grey | First speed label below final displayed mph | First speed label in a lower 5 mph band |
| ------------------ | --------------: | ------: | -------------------: | -------------: | ------------------------------------------: | --------------------------------------: |
| Columbus–Broadway  |          10,165 |   8,994 |                1,173 |          1,173 |                                         957 |                                     752 |
| Embarcadero–Folsom |           6,064 |   4,669 |                  667 |            667 |                                         561 |                                     482 |
| 3rd–Folsom         |           6,008 |   5,376 |                  686 |            686 |                                         450 |                                     320 |
| Lombard–Broderick  |           6,009 |   6,433 |                1,249 |          1,249 |                                         994 |                                     760 |
| 1st–Mission        |           6,008 |   6,644 |                  741 |            741 |                                         589 |                                     466 |

The [site catalogue](../../../public_html/src/_data/scenes.json) has no published Market recording
under that name. The audit uses 1st–Mission as an additional downtown comparison and includes both
published Folsom recordings.

At Columbus, 466 of the 1,173 counted IDs also carried a class other than car or dynamic.
Pedestrian appeared on 360 IDs, cyclist on 142, bus on 31, and bird on 17. These counts
overlap. Thirteen IDs carried car in fewer than five exported rows. A rule that paints every
histogram member as a car would propagate these conflicts into the first frame.

### Why the colours and labels change

L6 starts classification when a confirmed track has enough observations, then periodically
re-evaluates it. The default minimum is five. The car rule looks for mean cluster length above
3.0 m or width above 1.5 m, and also needs mean height above 1.2 m, mean speed above 5 m/s, or
peak speed above 7.5 m/s. Brief, occluded, distant, and stopped passages can provide marginal
features. These are plausible miss mechanisms to check against source observations. The
[classifier](../../../internal/lidar/l6objects/classification.go) and
[pipeline](../../../internal/lidar/pipeline/tracking_pipeline.go) contain the rule and cadence.

The [exporter](../../../internal/scene/export.go) emits each frame's class `c`, instantaneous
speed `spd`, and running peak `mspd`. The [player](../../../public_html/src/js/scene-player.js)
uses `c` for the outline each frame, so an empty or `dynamic` class appears grey. Its speed label
uses `mspd ?? spd` and appears only for a motor class with at least 1 mph.
The [histogram reducer](../../../internal/scene/timeline.go) separately publishes the final peak
and band for counted car IDs under `vehicle_speed.track_peaks`. The player uses that table for
optional band membership but never uses it for the ordinary speed label. The
[survey design record](../../ui/survey-3d-lens.md#as-built) documents why the public histogram's
selection control is currently out of the page. Ordinary motor outlines use the class palette.

These seeks reproduce the difference. Times are seconds from the start of the exported part.
The first exported row of each example is grey and has no speed label.

| Recording          | Export ID | First box time | Early label and time | Late label and time   | Timeline peak and band |
| ------------------ | --------- | -------------: | -------------------- | --------------------- | ---------------------- |
| Columbus–Broadway  | `5qw`     |    1649.932299 | 4 mph at 1651.331921 | 26 mph at 1659.331639 | 25.99 mph, 25–<30      |
| Embarcadero–Folsom | `1ll`     |     570.966014 | 6 mph at 572.365553  | 26 mph at 579.764679  | 26.17 mph, 25–<30      |
| 3rd–Folsom         | `2wu`     |     878.156216 | 4 mph at 880.356405  | 26 mph at 884.956091  | 26.26 mph, 25–<30      |
| Lombard–Broderick  | `3fp`     |     820.407658 | 7 mph at 820.807828  | 26 mph at 824.607173  | 26.42 mph, 25–<30      |
| 1st–Mission        | `52l`     |    1183.376132 | 8 mph at 1183.976466 | 26 mph at 1187.380550 | 25.55 mph, 25–<30      |

Columbus `5qw` also labels 11, 15, and 25 mph at 1653.331802, 1655.531946, and
1658.731866 s. An early direct seek and a backward seek therefore show the same lower label.
The player reads the running value from the selected frame, independent of playback history.

Chromium 140.0.7339.186 loaded the repository player and assets in the deterministic capture
path. For each example it sought to the late frame first, then the first box, the early labelled
frame, and the late frame again. It reproduced the colours and labels above. A temporary
browser-only prototype using the existing peak list showed a red box and 26 mph at every seek
for all five examples. Columbus `6b` stayed grey at about 48 s. The prototype tested rendering
and loading order for the sampled single-part recordings. It used histogram membership as a
proxy for stable class, and leaves the production reliability criteria and speed accent for
implementation.

## Columbus classification cases

The audit screened for at least five retained rows with length of at least 2.7 m, width of at
least 1.25 m, and height of at least 0.95 m in the same row, plus at least 8 m of displacement from
the first row and a peak above 5 mph. This is a review queue built from drawn geometry and track
motion. The exported box can use L5's carried, inferred extents, including a length floor. The
screen does not label a car or measure precision or recall.

| Recording          | Screened IDs | Ever labelled car | Another class recorded, never car | Always grey |
| ------------------ | -----------: | ----------------: | --------------------------------: | ----------: |
| Columbus–Broadway  |        1,504 |             1,133 |                               179 |         192 |
| Embarcadero–Folsom |          832 |               643 |                                66 |         123 |
| 3rd–Folsom         |          786 |               613 |                                94 |          79 |
| Lombard–Broderick  |        1,505 |             1,187 |                               104 |         214 |
| 1st–Mission        |          914 |               712 |                               100 |         102 |

Start review with Columbus `6b` (40.000357–53.800428 s, peak 22.24 mph, 47 qualifying
size rows, roughly 105 m from the first position) and `6m` (42.000263–56.200334 s, peak
25.64 mph, 31 qualifying size rows). Both stay grey. Include `p` as a contrasting review case
with a wide box and peak of 6.20 mph. Inspect the original returns for each. The public Columbus
point clip ends at 30 s, so the source capture is needed for `6b` and `6m`.
The [annotation migration record](annotation-label-set-migration.md#results) identifies a
packet-bound Columbus proposal set. At the recorded revision it had 13 proposed objects and
zero reviewed masks. Use it to seed review alongside an unselected sample of passages.

## Proposed changes

| Anchor   | Change                                                                                | Expected effect                                                                                   |
| -------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Data, UI | Read the part's precomputed peak and band for survey replay labels and speed styling. | A 26 mph peak is visible from the first box and keeps its 25–<30 mph band on play, seek, or loop. |
| Data, UI | Add a separately recorded replay class with evidence and an abstention path.          | The replay shows the supported class during early or weak views of a resolved track.              |
| Data     | Compare L6 feature and classification changes on reviewed capture passages.           | Recover more true cars and measure what happens to vulnerable road users and large vehicles.      |

### Whole-track speed in the survey player

Reuse `track_peaks` for the existing counted-car speed label and styling. Attach the lookup
to the reader's recording and part, and load it before drawing a peak label. The current fetch
depends on timeline canvas markup and points at part 0. Give each part its own summary lookup
and discard it on recording changes. Export IDs may repeat across parts, recordings, or clips.
For a broader label population, add display peak entries for bus, truck, and cars excluded by
the histogram's 5 mph floor. Keep the histogram population explicit and check its counts.

For new windowed exports, compute the maximum from eligible source speed observations within
the exported time window before thinning. A carried `mspd` can include observations before a
clip starts. Match the frozen histogram semantics for existing full recordings. Use the
exported `start_mph` for 5 mph membership and the exported `mph` for the number. A rounded
label at a bucket boundary can look like the next bucket. Preserve the class-coloured outline and
use the speed band for a box accent with the survey chart's palette. Give a missing peak no
peak label or speed accent. Keep following-review colour and coverage rules, and keep
per-frame kinematics available to the operator and playback tools.

### Better classification from Columbus

1. **Isolate the presentation win.** In a survey preview, use consistent whole-track evidence to
   backfill empty or dynamic spans on an ID already supported as a car. Keep per-frame `c`
   for inspection. An ever-car flag in the current histogram can originate from one transient
   classification. Require sustained confirmed evidence and abstain on conflict or a suspected
   mixed identity before treating it as a published replay class.
2. **Collect a reviewed Columbus cohort.** Use the original PCAPNG and packet-bound label
   workflow in VelocityVisualiser. Review all road users in fixed development and held-out time
   windows. Include turning, slow and stopped, partially occluded, distant, and fragmented cars,
   plus cyclists, pedestrians, large vehicles, and static clutter. Sample both grey candidates
   and ordinary passages. Keep the same capture windows, labels, and identity correspondence
   for each replay. Use reviewed passage identity for scoring and a separate outcome for
   unmatched or split tracks.
3. **Test one classifier change at a time.** Pin the baseline and the parameter sets in
   [experiment configs](../../../config/experiments/README.md). Instrument `ClassifyFeatures` with
   its actual inputs and rejected conditions. Compare the baseline with robust dimensions from
   repeated, supported L4 observations and persistent motion across confirmed observations.
   Exclude coasting and detached or merged returns from feature support. Assess conditional
   dimension gates for partial sides and slow queues. Use corridor alignment as supporting
   evidence only where the placement is independently usable. Trace the remaining misses to
   classification, association, or foreground coverage before changing another layer.
4. **Choose on hold-out performance.** Maximise per-passage car recall at comparable car
   precision and vulnerable-road-user false-car rates. Report confusion counts, precision
   and recall with uncertainty, abstentions, and identity splits/merges by site and condition.
   Freeze the candidate after Columbus development, evaluate on its held-out windows, and
   repeat against reviewed samples from Folsom and Lombard–Broderick. Track changes to car
   counts and P85/P98 since better classification changes who enters the histogram.

## Validation and provenance

From the repository root, run the audit against the five published export parts. It compares
the audited player's running-peak label with the final peak in the timeline. Add
`--track 5qw` with the Columbus part to inspect the individual sequence. The second command
independently checks the peak lists against the original backfill rule.

```sh
python3 tools/s2-archive/audit-survey-boxes.py \
  public_html/src/scenes/{columbus-broadway,embarcadero-folsom,3rd-folsom,lombard-broderick,1st-mission}/assets/part-000
python3 tools/s2-archive/backfill-track-peaks.py --check \
  public_html/src/scenes/{columbus-broadway,embarcadero-folsom,3rd-folsom,lombard-broderick,1st-mission}/assets
```

Use the example table for browser regression checks, starting with a direct seek to the first
box, seeking past the peak, then seeking backward and crossing a chunk boundary. Check class,
label, and speed band together. Add cases for duplicate IDs in different parts, a missing
summary, a boundary rounded onto the next band, a clip that starts after the source peak, and an
unresolved grey passage. Preserve the existing histogram-to-track count check. After any renderer
change, inspect the survey and check the shared game replay and operator player paths.

The assets were read at repository revision `5e22508713274efcc9fb0484123add90676f1687`.
All five headers declare stride 2, producer `42c8b39d909e4b077aa355e3cc7a8fae1df77f18`,
and tuning fingerprint `sha256:c927ea3afe40a1be0fb1812083763d05a37269c7bfe6fe1098f91866fdec570d`.
The [scene refresh record](scene-export-refresh-2026-11.md) records each source VRLOG hash.
The capture, original labels, and future review output belong on the attached LiDAR volume.
The audit establishes exported playback behaviour. A reviewed replay is needed to measure
classifier accuracy and identity continuity.

## Public overlay and replay peak release

The first preview staged 72 selected directed corridors in 40 windows across 24 surveys.
Selected Web traces supplied the window evidence, and the browser hid the layer outside those
windows. All 72 exported geometries matched their saved rows. Ashbury accounted for the six
unselected duplicate records, and the other sites retained every row in their pilot snapshots.
The differences lay in the evidence used for review and when the overlay appeared. The public
branch reads the standard saved lane layer and keeps the pilot overlays in the local review batch.

VelocityVisualiser gets the whole recording's field from the velocity.report lane-field route.
Its upload sends that field and both halves through the accepted pose. The headless command and
HTTP endpoint share the velocity.report reducer. Gerardus derives proposals from the placed
fields and the operator saves reviewed marks in the painter. The viewer's saved geometry comes
straight from that authored `street_use` layer. Coverage and gaps belong to the full trail
review and travel separately from the line geometry. The canonical web exporter preserves the
saved points even where the full line is outside the street-context radius. Placed lanes use the
same stroke and direction chevrons as Ashbury–Downey.

Reprojecting the archived Ashbury–Downey saved layer through the accepted public placement
reproduced all 11 feature IDs and property sets and all 85 ordered vertices at export precision.
The 11 saved rows cite five Gerardus proposals, one for each distinct directed line. The
proposal rows date to two Gerardus builds, `af0af3b36950` and `a3dd0013ec62`. They reference
two stored full-run field revisions from the same clip and accepted pose, each with 11,740
cells and 136 contributing tracks. That lineage fixes which evidence and solver versions
produced the existing Ashbury marks. The 24 archived source fingerprints matched the published
recording headers.
The route and CLI regression compares the same stored run byte for byte. That establishes the
shared calculation and the saved-mark export. Corpus qualification also needs paired full
recording and app review under the [survey lane export plan](../../plans/lidar-survey-lane-exports-plan.md#ashbury-pilot-and-corpus-review-in-velocityvisualiser).

### Full-recording field check

The local `visualiser-lane-parity-20261202a` batch used the archived one-pass lane-field CLI,
stamped `v0.5.1-pre52` at `b5a55a8e7` with the reader optimisation subsequently recorded in
`e58fb6b04`. It matched each recording's source fingerprint against the Web header before
reading it. The field reader scans the complete recording and applies the same confirmation,
measurement and privacy rules as the Visualiser route. These figures count all class groups.

| Survey             | Source rotations | Full-run cells | Contributing tracks |
| ------------------ | ---------------: | -------------: | ------------------: |
| Ashbury–Downey     |           12,273 |         11,737 |                 138 |
| Columbus–Broadway  |           20,330 |         96,330 |               2,360 |
| 3rd–Folsom         |           12,016 |         56,762 |               1,282 |
| Embarcadero–Folsom |           12,128 |         53,241 |               1,067 |
| Lombard–Broderick  |           12,018 |         59,986 |               1,256 |

The batch accounted for all 24 surveys with a verified whole-recording field. It read nine
complete source recordings, including the five in the table, and verified the exact matching
archived fields for the other 15. The five whole fields in the table reproduced their archived
digests, and each has both half fields for the native review. The four newly completed whole
fields are 1st–Mission (70,586 cells), Embarcadero–Broadway (65,733), Lombard–Laguna (68,862)
and Van Ness–Sacramento (56,758). The attached batch's `status.ndjson` records the exact source
and field digests for all 24, with SHA-256
`6b9d97522a45268cbc899fd593a29c71a34f28eb15d310ab37ca092e9e4512f7`.

The historical Ashbury proposal
field and the published-recording rerun have different counts. Use the saved Ashbury rows as
reference and compare fitting methods with identical field, pose, map and solver versions.
Whole-run fields for surveys with multiple stationary placements still need capture-valid
poses for the respective windows before Gerardus can use them. Proposal grades, lane geometry
agreement and lane approval each have their own review evidence.

### Peak speed in the replay

Each replay part supplies one peak for each track with a recorded motor-vehicle class. The
replay uses instantaneous speeds from the frames the viewer can actually show. A running
maximum can include speed from before the part, so the display does not use it. A label can
appear on an unresolved first box if the same part later records a motor-vehicle class. An
explicit pedestrian or cyclist label keeps its recorded meaning. The published car histogram
keeps its original population and recorded speed table. Speed traces show the samples that
made up the movement, while the box's speed tier stays fixed once the class is motor vehicle.

The [published scene asset workflow](../../../tools/s2-archive/README.md#street-geometry-from-gerardus)
documents the shared field export, the saved lane source and the timeline backfill.
