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

The follow-up batch read the other 19 complete recordings and wrote both halves for each.
All 19 whole-field digests matched their previous checks. Together the two batches now have
the whole field and both halves for all 24 verified recordings. The follow-up receipt in
`native-release-halves-01/status.ndjson` has SHA-256
`31b425162ad5bd718d523d28dbfacbd22a685bbd3a97230026ebaf4f4228944c`.

The historical Ashbury proposal
field and the published-recording rerun have different counts. Use the saved Ashbury rows as
reference and compare fitting methods with identical field, pose, map and solver versions.
Whole-run fields for surveys with multiple stationary placements still need capture-valid
poses for the respective windows before Gerardus can use them. Proposal grades, lane geometry
agreement and lane approval each have their own review evidence.

### Native fits for the 24 surveys

The release review used the same Gerardus proposal derivation as the VelocityVisualiser
painter. The isolated service used Gerardus `0.2.0+683b09dac4bc`, the prepared site bundles,
accepted registration records, the latest observed and saved layers from the local store, and
the standard derivation parameters. It left the source store and recordings read-only.

Ashbury's new full recording and halves reproduced the five historical proposal identities,
directions, widths and vertex counts. Of 36 proposal vertices, 21 matched exactly and the
largest 3D difference was 0.034 m. The separately exported 85 vertices in the 11 saved rows
remain the reference for painter-to-Web fidelity.

The first pass ran for all 24 surveys. It used the entire recording and both halves at Ashbury,
Columbus–Broadway, 3rd–Folsom and Lombard–Broderick. Raw static-return comparisons support
using the anchor placement across their recorded stationary windows. At Embarcadero–Folsom
the first pass used the five windows with checked relative placement and the accepted record
whose scan ties to window two. A separate whole-recording diagnostic at that pose also
tested the short final window. Each other survey initially used its registered stationary
window. The counts below are fits for review.

| Survey                | Stationary windows used / total | Proposed lines | Native high grade |
| --------------------- | ------------------------------: | -------------: | ----------------: |
| 1st–Mission           |                           1 / 4 |              5 |                 0 |
| 3rd–Folsom            |                           4 / 4 |              8 |                 2 |
| Ashbury–Downey        |                           1 / 1 |              5 |                 3 |
| Broadway–Franklin     |                           1 / 1 |              9 |                 0 |
| Bush–Powell           |                           1 / 4 |              5 |                 0 |
| California–Leon Baker |                           1 / 1 |              3 |                 0 |
| Columbus–Broadway     |                           8 / 8 |             22 |                 4 |
| Columbus–North Point  |                           1 / 4 |              4 |                 0 |
| Embarcadero–Bay       |                           1 / 4 |              3 |                 0 |
| Embarcadero–Broadway  |                           1 / 5 |              2 |                 0 |
| Embarcadero–Bryant    |                           1 / 5 |              4 |                 0 |
| Embarcadero–Folsom    |                           5 / 6 |              4 |                 0 |
| Franklin–McAllister   |                           1 / 1 |             12 |                 0 |
| Fulton–Divisadero     |                           1 / 1 |             11 |                 0 |
| Haight–Divisadero     |                           1 / 1 |              2 |                 0 |
| Howard–6th            |                           1 / 4 |              3 |                 0 |
| Hyde–O’Farrell        |                           1 / 4 |              5 |                 0 |
| Laguna–Eddy           |                           1 / 1 |              4 |                 0 |
| Lombard–Broderick     |                           4 / 4 |             10 |                 5 |
| Lombard–Laguna        |                           1 / 8 |             12 |                 0 |
| Marina–Broderick      |                           1 / 4 |              6 |                 0 |
| Marina–Webster–Beach  |                           1 / 4 |              0 |                 0 |
| Pierce–Haight         |                           1 / 1 |              5 |                 0 |
| Van Ness–Sacramento   |                           1 / 3 |              4 |                 0 |
| **All surveys**       |                     **41 / 83** |        **148** |            **14** |

Whole-recording fits with both halves at the six other single-window sites kept their first
pass line counts. The native high grades rose to six at Broadway–Franklin, two at California–Leon
Baker, one at Franklin–McAllister, three at Fulton–Divisadero and one at Laguna–Eddy.
Pierce–Haight kept five medium grades. The fit receipt in
`native-release-single-window-01/status.ndjson` has SHA-256
`c09dc89bfa29c625a7d915ecbae67cf43b27e856fd9fd4d9628a0bbca894f8d5`.

The 12 remaining multi-window sites also received a diagnostic whole-recording fit with
both halves at the anchor pose. These 121 proposals extend the review queue. For example,
Marina–Webster–Beach gained nine medium-grade proposals on Marina Boulevard in the whole
fit. The later windows need their own verified placement before the model can establish
coverage there. The injected-angle control exceeded 0.05° at both Marina sites and at
Columbus–North Point, so the checked windows at those sites remain separate. The diagnostic
receipt in `native-release-whole-unqualified-placement-01/status.ndjson` has SHA-256
`3e24afe18d2ac0a08e95cd9fbf0509ebf9775c9791e111e20f6433b8d44a7028`.

Gerardus's native pose evaluator then checked two static-return blocks from each of the four
windows at these three sites. Its refinements from the accepted pose were 0.864–0.874 m
at Marina–Broderick, 0.015–0.024 m at Marina–Webster–Beach and 0.025–0.045 m at
Columbus–North Point. Each block had at least one weakly constrained translation direction.
The Marina–Broderick result is a candidate correction requiring registration review. The
screen retained the accepted poses and the separate windows. The 24 block receipts are pinned
in `native-release-pose-check-01/summary.json`, SHA-256
`9c33ec247bc61fca0c9885a568ce247e81dfad2b9ca1cb95f092c2b07f21f11f`.

At 1st–Mission the same static-return check matched 80 rotations across all four windows.
The largest relative displacement bound within 55 m was 0.040 m, and late-block plane
residual p95 stayed between 0.072 and 0.074 m before correction. The whole-recording fit
at the anchor pose supplied 16 proposals across 1st and Mission. The trail audit found
101 uncovered runs and three repeat road-direction cues for the painter. The placement and
trail audit receipts in `native-release-first-mission-placed-01` have SHA-256
`1a3f0d2b19270be23cf992f0cf008182c581bc4fba5ab8f56833fbab49cbe07f`
and `1f9f9cf84e2c3c43d42d54e615b2482b62333fe66ce2a3debf36e52094aafaf1`, respectively.

At Embarcadero–Bay, the 80-rotation check across four windows bounded relative displacement
to 0.047 m within 55 m. The 15-line whole-recording fit left 120 uncovered runs and five
repeat road-direction cues. The two receipts in `native-release-embarcadero-bay-placed-01`
have SHA-256 `6c2b4807b0eaa75344e7cfb8eb75dc5f95bcdd229a6f069558eb991d1a9d18a1`
and `9a32a1ca44003bb3252fca7ceca19ba4a850c7d6ace134d33478aa74f6cdef84`.
The same check at Embarcadero–Broadway bounded motion to 0.046 m across the first four
windows. Its separate 8.3 s window contained zero vehicle cells and was too short for
both static sample blocks. At Embarcadero–Bryant the largest bound was 0.192 m. Those
placement receipts in `native-release-static-01` have SHA-256
`07246e2ab151957121bb284a9742f7d689c60e3b32e296e3b6112afcef1ced21` and
`474d6bea4cfccbd7358223f017df1974634f3e8067e99f539c17a776fd57eaac`, respectively.

The existing full-scene trail audit read 154,370 Web frames and 98,595 part-local software track
IDs. Its gap screen identified 113 road-direction cues with repeated traces potentially beyond
the saved or candidate corridors. These cues include crossing movements, competing alignments
and coverage outside the measured lane ends. The screen queues directions for review.

- At **3rd–Folsom**, the complete fit found two northeast Folsom Street lines of 37.0 m and
  35.0 m. Each independently fitted half reproduced both centrelines within 0.20 m at every
  sampled point in both directions along the lines, and the biggest width difference was 0.05 m.
  Neither crossed the frozen mapped kerbs or building walls. Each had a forward pass covering
  at least 80% of the line and at least five uniquely aligned track IDs in all four stationary
  windows. The native painter saved both in the isolated review store with unchanged endpoints,
  direction and width. The save reported a missing lane speed limit for each. Unresolved Folsom
  approaches still require separate review.
- At **Embarcadero–Folsom**, the five-window fit and the full-recording diagnostic each found
  four lines on the Embarcadero and zero on Folsom Street. The full trail screen found two
  repeat passages with 42.9 m of overlap on Folsom reference block `5650000`. The original
  tracker records contain 47 applied measurements across 51 retained rows on the first
  passage and 32 across 32 on the second. Restricting to continuous measured spans leaves
  14.3 m of overlap between the source positions. This confirms the passage direction on
  the shared span and leaves the lane width and endpoints unresolved.
- At **Haight–Divisadero**, the whole recording and both halves gave one eastbound and one
  westbound proposal. The proposal audit retained one pending candidate for review.
- At **Marina–Webster–Beach**, both separately tested stationary windows yielded zero native
  proposals against the current reference bundle. Two earlier approved saved lanes remain
  visible in the review, alongside lane-coverage cues on Marina Boulevard for further inspection.
  The four-window static check matched all archived packet keys across 80 sampled rotations.
  Its injected pose control recovered translation within 0.017 m but missed the 0.05° angle
  tolerance by 0.050°. This check leaves the later windows' common placement unconfirmed.

The first local preview for all 24 surveys used Ashbury's scene export and lane switch for the
frozen saved lanes and the two staged Folsom lines. Release requires checking each observable
approach's directed lanes and endpoints in the painter. Record unresolved approaches and the
evidence needed to settle them in the
[corpus review](../../plans/lidar-survey-lane-exports-plan.md#ashbury-pilot-and-corpus-review-in-velocityvisualiser).

The attached `visualiser-lane-parity-20261202a/native-release-review-01` input and fit receipt
`status.ndjson` has SHA-256
`163c3f8726e5b4d0ce50fe4d876900fbfa230cbaf67a3ec1ab57c89bf655d6a9`.
The Web trail audit has SHA-256
`8ee3882f4fd8a2445a2deca35cc999947c58c1596b90fb8d312988d231e85998`.
The Embarcadero–Folsom source-measurement read-back in `embarcadero-folsom-pass-support.json`
has SHA-256 `c07e587d30ace846f84aedfa43251320552800b9ecfe1ead5d1ac5661382c7aa`.
The half-window and priority diagnostics in `native-release-priority-01` have a receipt
SHA-256 of `4e62ad2996768039d9301a03faa5a33f302bce882d6c9be0e31cbee3a7ae6ac6`.
The two Folsom saves and their painter read-back are in `native-release-third-folsom-stage-01`.
Its summary has SHA-256 `ee8299cb006d6edf3a947358c8da1da040fc9f558d5d4b43c75fe1bad9298569`.

### Embarcadero–Folsom reference recovery

An input comparison found that the isolated Gerardus reference lacked active Folsom Street
segment `5650000`. The segment was present in both the checked Web reference and the local
DataSF street cache dated 29 October 2026. The native fitter only visits active road
segments in its prepared reference. The earlier absence of a Folsom Street proposal was
therefore a result from an incomplete reference. A whole-recording replay alone could
have repeated that omission.

The standard offline Gerardus reference refresh increased the site's street features
from 17 to 25 and restored the active Folsom Street segment. The measured aerial cut's
fingerprint stayed the same. The accepted survey-date registration and the published
Web registration differ by 0.6 mm in translation. The original prepared reference and
both registration records were retained.

The existing gap audit then used all applied LiDAR measurement positions and their
recorded motion. It found 504 qualifying runs across the site's road axes and a pair
of independently measured Folsom Street passages with 21.5 m of overlap in stationary
window two. The Folsom Street axis also had 834 usable moving measurements in 75
track, direction and window groups. The strongest pair establishes repeated movement
along one section of that road. Width and full endpoints still require lane-fit and
paint or kerb checks.

The refreshed whole-recording run proposed nine lines on The Embarcadero, up from four.
The independently fitted halves proposed seven and eight, all on The Embarcadero.
The restored Folsom Street segment yielded zero automatic proposals in all three runs.
That result leaves a manual placement decision on Folsom Street.

The Visualiser's **Lane Centre** tool snapped between the yellow centre marking and the
adjacent lane line. Five independently checked paint locations measured widths from 3.60
to 3.71 m. Four forward passages in three stationary windows supported both endpoints
of the initial 20.75 m mark. The same native feature was then extended to 55.5 m as the
paint and trails allowed. One measured passage covered that entire span continuously.
A passage in another window covered both ends and 80.7% of the span in three measured
sections. Two more windows support the near portion. The resulting 3.69 m southwest
mark on segment `5650000` stayed clear of mapped kerbs and walls. The painter preserved
its feature identity and moved the revised endpoints by less than 0.01 mm. It reported
a missing posted lane limit.

The two strongest near-junction northeast passages share about 16 m of travel. That
span has no paired paint width, and the paired paint farther along lacks repeated
measured traces there. The junction connection, ends beyond the southwest mark, and
northeast lane placement remain open.

Three automatic proposals on The Embarcadero also passed the half-fit and placed-trail
checks. The painter saved one southeast line 3.03 m wide and two northwest lines 2.78
and 2.79 m wide. The southeast line's endpoint moved 0.42 m on save. Both northwest
lines retained their endpoints. The painter reported a missing posted limit for each.

The same reference census identified missing Web road-segment IDs at Haight–Divisadero,
Pierce–Haight, California–Leon Baker, Marina–Broderick, Van Ness–Sacramento and
Embarcadero–Broadway. The Embarcadero–Broadway refresh restored active segments `12554101`
and `12554201`. Its first fit exceeded the 15-minute request deadline while building
the observed layer. A restart also exceeded its startup deadline while the attached
volume was busy. The updated reference is available for a native refit once the volume
can service it. Haight–Divisadero and Pierce–Haight reached the offline preparation
step. California–Leon Baker, Marina–Broderick and Van Ness–Sacramento remain in that
preparation queue.

The local `individual-lane-review-20261202/embarcadero-folsom` directory contains the
reference and applied-measurement receipts. The SHA-256 of
`prepared-reference-receipt.json` is
`a00a22a9e0ede4c0f62a758956a94f1e402c2c8faf56b42812baeb9044683ad5`.
The SHA-256 of `all-applied-folsom-passes.json` is
`ae0bce86fa3242082eb4b0badf7899452c2da972293f8f5d7d51b17e9fb8d3a3`. The SHA-256 of
`refit-status.json` is `654a7089588084c10acaa65a918dd0d9368b3f61397f382090165b87bb7fd045`.

### Remaining placement and painter review

All 24 recordings now have whole and two independent half fits through the same Gerardus
service. At sites with unresolved placement, the half fits are diagnostic at the frozen
anchor pose. The six other sites with reference gaps are recorded above.
At Hyde–O’Farrell, Bush–Powell and Howard–6th, the 80-rotation check bounded relative
displacement within 55 m to 0.036, 0.049 and 0.045 m, respectively, over the four windows.
At Embarcadero–Bryant, Lombard–Laguna and Van Ness–Sacramento, at least one window still
needs placement review. The largest relative displacement bounds were 0.192, 0.286 and
0.220 m, respectively. Gerardus's native evaluator requested different angular corrections
for the accepted and displaced windows at all three sites. For example, both blocks of
Lombard–Laguna window eight requested 0.38–0.39°, compared with 0.15–0.16° in window one.
The affected windows remain separate for registration review, as do both Marina sites
and Columbus–North Point after their angle-control results.

Automatic candidates for isolated saves had at least 80% bidirectional centreline overlap with each
independent half fit within 0.20 m, with a width difference of at most 0.25 m. Each also
had at least five aligned track IDs and an observed forward pass spanning 80% of the line
in at least two reviewed stationary windows. The plan-view review checked kerbs, walls,
duplicates and approach ends. A Broadway line carrying a turn towards Columbus stayed
pending after its plan-view review.

A separate westbound Broadway proposal on segment `3154000` disagreed across the two
half fits, and its proposed width was 2.48 m. In the painter, four paired paint locations
measured 3.28–3.38 m. Five original measured passages in four stationary windows
supported both ends of the 15.0 m painted portion. The painter saved that portion as a
3.35 m westbound line and preserved its endpoints to within 0.01 mm. It reported a
missing posted lane limit.

The painter saved and read back 25 lane marks across eight sites in this pass. The local
review includes 99 lane records across all 24 surveys, counting the 72 frozen marks and two
previous 3rd–Folsom saves. The same exported trail rows were scored against the saved geometry
before and after the edits. The table counts in-corridor moving rows with compatible heading
as a share of all moving rows in the stationary windows.

| Survey             | New saved marks | Compared moving rows | Aligned before | Aligned after |
| ------------------ | --------------: | -------------------: | -------------: | ------------: |
| 1st–Mission        |               3 |               52,225 |          10.9% |         27.2% |
| Bush–Powell        |               1 |               39,790 |          50.0% |         65.8% |
| Columbus–Broadway  |               8 |               87,577 |          25.3% |         51.0% |
| Embarcadero–Bay    |               2 |               36,470 |           6.8% |         16.1% |
| Embarcadero–Folsom |               4 |               45,342 |          16.8% |         41.3% |
| Howard–6th         |               3 |               36,683 |          15.9% |         27.9% |
| Hyde–O’Farrell     |               3 |               25,872 |          10.6% |         40.9% |
| Lombard–Broderick  |               1 |               88,145 |          49.5% |         51.8% |
| **Total**          |          **25** |          **412,104** |      **26.7%** |     **42.7%** |

Across the eight sites, 66,051 additional exported moving rows aligned with a saved lane.
The audit is a geometry and heading screen using software tracks. Independent object labels
are still needed to measure car precision and recall. In Columbus–Broadway, the count of
unresolved tracks with predominantly aligned rows rose from 17 to 70 as the saved geometry
covered more of the roadway. These cases are candidates for class review.

The final manual Folsom edit receipt, `embarcadero-folsom/staged/extension-save.json`
under the local review directory, has SHA-256
`16ffee3acc0064205894a5f52fc0a1cca8334a58c2c33bbc7c0f7d55e4e611e3`.
The manual Broadway save receipt, `placed-review/staged/columbus-broadway/manual-broadway-save.json`,
has SHA-256 `5d7357fb99eb05768d7157efa336de8e92ed434db964cecfad56d8d2712319f5`.
The two matched trail receipts in `saved-view-audits`, `columbus-broadway.after-extended.json`
and `embarcadero-folsom.after.json`, have SHA-256
`5c94bd0774157a4ab7c3df114253e614a7247b44ef6fd06bbe00a8517cc4dcda`
and `5201aca9a202d9e4d26516a85bac394296f954f3fab4df32287aa5720949a542`.

Release still requires reviewed references, capture-valid placement and coverage for the
remaining directions. The outstanding checks follow the [corpus review](../../plans/lidar-survey-lane-exports-plan.md#ashbury-pilot-and-corpus-review-in-velocityvisualiser).

### Marina–Broderick stop continuity and lane placement

**Data and UI.** The September 2 Marina recording contains 6,011 Web frames. Reviewing
the 338 part-local tracks assigned a motor-vehicle class during their lifetime found
43 continuous stop-and-restart cases. Each had at least two consecutive samples under
1 mph with faster travel on both sides. The original filter archive has an applied
measurement at 42 of the 43 sampled minima. Two cars recorded 0 mph, one at
96.224 s and one at 1,095.124 s. Both retained the same track identity across the
crossing, and all 13 and 17 respective low-speed samples had applied measurements.
Within the 18 m intersection review area, one motor track's last applied sample
was below 1 mph. No other motor track started within 1.6 m and 1.5 s of that endpoint.
The endpoint screen found no candidate identity handoff at a stop under those bounds.

The normal survey player cleared the trail at the 1 mph display threshold. It now
keeps the connected path through stopped samples, holds the last travel direction
for the rear of a stationary box, and resumes from the same sequence. A stationary-only
history draws no ribbon until the vehicle moves. Sample gaps, changed identities,
invalid anchors and discontinuous estimates still break the rendered path. The track
review in [PR #1395](https://github.com/banshee-data/velocity.report/pull/1395) uses the
same capture-time samples and defines its own reported minimum.

**World.** The older prepared reference omitted both active Marina Boulevard segments
west of Broderick, `8708101` and `8708201`. The offline Gerardus refresh preserved the
measured aerial cut and restored both. The native submissions using the published
anchor and the full field then produced 15 proposals, up from 12 at the old reference.
Seven of the 15 name a restored segment. Both independent half fits returned proposals
on those segments. These fits include alternatives attached to the two city axes of
the same divided road.

A native placement refinement from one early static block improved all seven held-out
blocks. Their native point-to-plane RMSE fell from 0.266–0.284 m to 0.207–0.233 m.
Inlier fractions improved in each block. The isolated painter accepted that pose as
a new revision of the same capture scan. The published registration remains the frozen
comparison. The settled export's aggregate wall check has weak discrimination here.
The alignment review also used separate blocks and the measured road paint and ground
across the junction.

The corrected placement resolved four repeated through paths. The painter renewed the
three existing through marks, added the missing inner westbound mark and saved each
through lane as one continuous line across the junction. Independent scans and paint
support the directions and widths. The native Lane Centre tool measured 3.17–3.23 m
between paired eastbound outer markings and 3.14–3.20 m on the east side of the
westbound outer lane. The inner widths use the repeated fits and adjacent-lane spacing.
DataSF kerb `2067` crosses the westbound paint corridor on the map. The aerial ground
samples show a continuous slope there. The first painter save snapped the outer
centreline to that mapped edge. A checked revision kept the line on the measured
corridor, and its read-back cleared the mapped-edge crossing check.

| Saved through lane |  Length |  Width | Original tracks measured across the junction |
| ------------------ | ------: | -----: | -------------------------------------------: |
| Eastbound outer    | 126.6 m | 3.21 m |                                           57 |
| Eastbound inner    | 126.6 m | 3.05 m |                                           43 |
| Westbound inner    | 131.7 m | 3.05 m |                                           27 |
| Westbound outer    | 146.9 m | 3.18 m |                                           49 |

All four lane crossings have original applied samples from all four capture windows.
Every line also has samples near its farthest saved end in at least two windows.

Three westbound tracks turned south into Broderick from the inner westbound path.
One provided applied samples across the full 24.4 m turn, and two in another window
covered a combined 92.1% of it, including both ends. The painter saved that branch
as a turn connector. The measured through paths and paint support four parallel lanes
on the approaches. The turning path branches inside the junction, where it crosses
the eastbound paths. The painter reports a missing lane speed limit on all five marks.

The canonical scene exporter produced the five saved lanes with the same recalibrated
walls, ground and placement sidecar for the local hero preview. The placement check
evaluated 8,000 wall and kerb samples. The accepted pose scored 0.017, compared with
0.013 for the best displaced pose. The corrected native full and half reruns also
reproduced eastbound and westbound candidates west of Broderick. The through joins
and turn connector come from the painter review of the original passages.

The attached `individual-lane-review-20261202/marina-broderick` directory retains the
frozen native and original-measurement receipts. The reference reset and native refit
receipts are `prepared-reference-receipt.json` and `refit-status.json`, with SHA-256
`43d88ee9e25e5cea99d3ec6d01dc69162c9e0c92d579ae34aab499f5e5fcfa91`
and `b2b185b5e5e6002a1134f221f75602b0b02c599a16a65721d031e1e9accc1077`,
respectively.

| Receipt                              | SHA-256                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| `marina-measured-track-support.json` | `c29a4dbec3d5aa599e3929ae4eb5421307972acad24cf50626c1fbdafbb764b5` |
| `stop-endpoint-cues.json`            | `e4aae6f4c805144f49edf3730ed57971295f35c27d66ee9654281ecf572fee72` |
| `isolated-placement-revision.json`   | `fe4b8854f2b025db45d22e4effbc6d56850222cf9a3a5ab706b484dd59f6fb0a` |
| `corrected-fit/refit-status.json`    | `2466c807d4298627417390b676d40f6c2619951312ea744a670b2f93223e508a` |
| `staged/measured-readback.json`      | `0a266f5e91d9d2144b74f06b11b8004b5d7112314edac79c63d702fb7a7a761a` |
| `staged/web/preview-receipt.json`    | `fc8238d90c4dd6d6b93994732c2694858c6df02df42f4a138ebe66165903b5e5` |

### Broderick approaches and the featured survey

The corrected full-capture Visualiser fit found two Broderick Street centrelines south
of Marina Boulevard. The painter returned both with their original fitted direction,
width and endpoints. Applied track measurements in each direction covered both ends
of the saved line in three separate capture windows. The southbound line shares the
entry corridor with the measured westbound turn connector. The northbound line ends
at the junction where the observed paths branch towards Marina Boulevard.

| Broderick direction |  Length | Fitted width | Windows with both ends and at least 80% of the saved line | Along-line coverage in those windows |
| ------------------- | ------: | -----------: | --------------------------------------------------------: | -----------------------------------: |
| Northbound          | 24.16 m |       2.40 m |                                                         3 |                           95.6–98.8% |
| Southbound          | 23.16 m |       2.49 m |                                                         3 |                           92.2–95.9% |

The lane review checked the exact stop frame and the moving frames on each side against
the saved centrelines. The source positions stayed in one directed lane throughout each
excerpt, using that lane's fitted half-width. Each excerpt used one original part-local
tracker ID and retained measured positions through zero. Two excerpts establish continuity
for the reviewed cars in this capture.

| Track | Lane                   | Replay excerpt (seconds) | Stop (seconds) | Applied samples | Farthest centreline distance |
| ----- | ---------------------- | -----------------------: | -------------: | --------------: | ---------------------------: |
| `3p`  | Marina eastbound outer |            94.024–98.424 |         96.224 |              23 |                      0.587 m |
| `1cy` | Marina westbound outer |      1,092.123–1,097.124 |      1,095.124 |              26 |                      0.197 m |

The separate [stop-review build](https://github.com/banshee-data/velocity.report/pull/1395)
was exercised with the final lane overlay. Scrubbing both selected tracks displayed the
same ID before, at and after zero, with a continuous trail across those frames. Track
`3p` also reports zero as its in-zone minimum. The stop for `1cy` is outside the
review's minimum-speed zone and is visible by scrubbing its full track chart.

The featured survey publishes the seven lane paths with the revised walls, ground and
placement sidecar. Its placement record is `gms:01M8W5Y49HY92RYPMT2V2EE57R`. The lane
limits remain unspecified. The page retains the posted limit already recorded for the
survey itself. The local painter read-back lives under `staged/broderick-directions/` in
the attached Marina review. Its `summary.json` SHA-256 is
`491d4b68a75703b2edc1b19833da4b9bbe93040b361b68be2c5a0bf965afa588`.

### Saved lanes in the public survey corpus

Before the priority junction review, the public exports carried 103 saved lanes across the 24 street surveys. The export read-back
matched the original frozen painter selection and the later exact saved revisions. Each
centreline uses the site's registered sensor frame and metres. The scene metadata carries
the recording date, source list, placement and inferred evidence status. The Web files
carry lane geometry and measurement context. The painter logs and measured tracks stay on
the directly attached evidence volume. Ashbury–Downey's five distinct geometries and
attributes are preserved after collapsing six identical rows. The separate SoMa calibration
scene is outside this street-survey corpus.

The existing lane audit compared the frozen 72-line review with the final 103-line overlay
on 967,389 moving rows in stationary capture windows. Both arms read the same 154,370
published frames and used the same lane-width and heading rules. A row counted as aligned
when it fell inside exactly one direction-compatible corridor. The later arm also used the
refined placement at Marina–Broderick. The table measures geometric agreement of replay
tracks, with coverage bounded to the saved corridors.

| Street survey         | Saved lanes | Moving rows | Aligned before | Aligned after |
| --------------------- | ----------: | ----------: | -------------: | ------------: |
| 1st–Mission           |           4 |      52,225 |          10.9% |         27.2% |
| 3rd–Folsom            |           4 |      52,138 |          28.3% |         42.1% |
| Ashbury–Downey        |           5 |       8,418 |          67.6% |         67.6% |
| Broadway–Franklin     |           5 |      28,601 |          48.3% |         48.3% |
| Bush–Powell           |           5 |      39,790 |          50.0% |         65.8% |
| California–Leon Baker |           2 |       7,478 |          49.7% |         49.7% |
| Columbus–Broadway     |          14 |      87,577 |          25.3% |         51.0% |
| Columbus–North Point  |           1 |      21,587 |           4.6% |          4.6% |
| Embarcadero–Bay       |           3 |      36,470 |           6.8% |         16.1% |
| Embarcadero–Broadway  |           1 |      49,566 |           3.2% |          3.2% |
| Embarcadero–Bryant    |           2 |      68,652 |          23.3% |         23.3% |
| Embarcadero–Folsom    |           7 |      45,342 |          16.8% |         41.3% |
| Franklin–McAllister   |           6 |      55,183 |          58.7% |         58.7% |
| Fulton–Divisadero     |           6 |      34,445 |          43.8% |         43.8% |
| Haight–Divisadero     |           1 |       7,325 |          34.6% |         34.6% |
| Howard–6th            |           4 |      36,683 |          15.9% |         27.9% |
| Hyde–O’Farrell        |           4 |      25,872 |          10.6% |         40.9% |
| Laguna–Eddy           |           1 |      15,608 |           7.7% |          7.7% |
| Lombard–Broderick     |           6 |      88,145 |          49.5% |         51.8% |
| Lombard–Laguna        |           8 |     111,762 |          55.6% |         55.6% |
| Marina–Broderick      |           7 |      39,438 |          32.6% |         64.7% |
| Marina–Webster–Beach  |           2 |      25,266 |          28.5% |         28.5% |
| Pierce–Haight         |           2 |      12,947 |          23.2% |         23.2% |
| Van Ness–Sacramento   |           3 |      16,871 |          30.3% |         30.3% |
| **Total**             |     **103** | **967,389** |      **31.8%** |     **40.7%** |

The final overlay aligned 85,910 more rows. Ten sites gained aligned rows and fourteen
retained their previous counts. The audit queued 802 unresolved tracks with vehicle-sized
boxes and predominantly aligned rows, up from 655. Their classes still need review.
The attached `corpus-export-1396-522cf557` receipts were generated by
`lidar-survey-lane-audit` at revision `8f6f93403`. Their SHA-256 digests are
`c66cac92df70ecef38d8d4639bf380fc6905f5f2ae6a2f28143ae421ddef5e85` for `baseline.json`
and `d954b6fe30b9ef462730493891d24542ecc6a0572371c0d30fcd97e65033cd10` for `reviewed.json`.

Repeat the Marina review on each approach using the same Visualiser passage population,
Gerardus fit and painter read-back. Validate the pose against independent static windows.
For a through lane, use repeated directed support near both ends and across the junction.
For a turn or short approach, compare the measured path across independent windows. Check
against kerbs, walls, road paint and continuous measured ground, with local review where
the frozen map and measured scene disagree. Use the accepted width and path of each lane.
At a stop, carry the same observed track through the stationary samples and use its moving
samples on either side to check the lane direction. A tracker ID change or a gap requires
its own review. The public lane geometry checks exercise the same rendering contract at
every included survey.

Coverage follows the reviewed recording. Missing directions, unresolved placement windows
and unsupported lane ends remain open in the corpus review. Measuring classification
precision and recall still needs independent vehicle labels.

### Priority junction gap review

The follow-up used the same whole-capture and independent-half Visualiser fits, followed by
Gerardus painter review and read-back. The source check joined the exact part-local track IDs
and frame times to applied tracker measurements. It matched 47,290 source measurements at
Embarcadero–Broadway and 21,125 at Columbus–North Point. The painter review used the saved
centreline, local kerbs, walls, paint where available and repeated directed passages. A proposed
span needed support in at least two capture windows, with five or more measured tracks in each.

At Embarcadero–Broadway, the prepared reference restored active Embarcadero segments `12554101`
and `12554201`. The complete fit on that reference produced eleven proposals. The two high-grade
southeast proposals had at least 89% bidirectional overlap with both half fits within 0.20 m.
Both lines originally touched a mapped edge at the start. The reviewed paths begin 8 m later,
where original passages support the full corridor. The painter saved two southeast and two
northwest approaches south of Broadway, both directions on Broadway, and two northwest paths
north of the junction, including the revision of the original mark. Two northwest connections through the junction measure 33.0 and 25.7 m. Each had a single-car
forward passage covering over 90% of its length in every one of the four supported windows.

At Columbus–North Point, the four North Point Street approaches across the two blocks now have
reviewed spans in both directions. Five paint measurements on the west leg gave a 3.49 m median
width. On Columbus Avenue, the northwest approach continues across North Point on the matching
measured path. The existing fit supplies the southeast lane south of the junction. The southeast
approach north of North Point has only one window with five measured passages along the reviewed
extent, and remains pending. The relative-placement screen failed its injected-angle
control for the first-window anchor. The reviewed marks stay in the published site placement,
with exact local lane support verified separately across the capture windows.

The two further approved proposals cover 21.1 m westbound on Broadway at Columbus and
28.0 m northwest on Third Street at Folsom. The Broadway span passed in eight original
stationary windows. The Third Street span passed in three.

| Survey               | Marks before | Marks after | Moving samples | Aligned before | Aligned after | Road-direction cues before | Road-direction cues after |
| -------------------- | -----------: | ----------: | -------------: | -------------: | ------------: | -------------------------: | ------------------------: |
| Embarcadero–Broadway |            1 |          10 |         49,566 |           3.2% |         53.1% |                          6 |                         6 |
| Columbus–North Point |            1 |           7 |         21,587 |           4.6% |         48.1% |                          9 |                         8 |
| Columbus–Broadway    |           14 |          15 |         87,577 |          51.0% |         52.0% |                         10 |                        10 |
| 3rd–Folsom           |            4 |           5 |         52,138 |          42.1% |         46.6% |                          5 |                         5 |
| **All 24 surveys**   |      **103** |     **120** |    **967,389** |      **40.7%** |     **44.6%** |                    **127** |                   **126** |

Both previews rendered their saved lane layers at the existing published poses. The replay
agreement audit used the same moving rows and speed and heading rules as the preceding corpus
comparison. The road-direction screen ranks overlapping trail runs outside saved corridors.
A cue can describe an uncovered end, a separate lane, a turn or an ambiguous alignment. The
Ashbury–Downey control still has two cues. Verify each candidate against the scene and its
original passage evidence before approving it.

The native corpus recheck found recurrent replay support for 77 proposals. Nine also cleared
that screen's independent-half, mapped-edge and overlap checks. The candidates at
Embarcadero–Bryant, Lombard–Laguna and Van Ness–Sacramento still need their capture-window
placements resolved. The remaining corpus review is open.

The attached `release-gap-review-20261202` directory retains the native fits, source replay
joins, painter revisions, export hashes and audit receipts. The fit and audits used the published
placement sidecars at the preceding PR revision `dad4b600c`. The lane audit ran at velocity.report
revision `8f6f93403`. The isolated painter and native fit reported Gerardus `0.2.0+683b09dac4bc`.

| Attached receipt                           | SHA-256                                                            |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `embarcadero-broadway/refit-status.json`   | `52406b6706b481acb98f3c6fd0eb4ca1001b6d3faccd78ab1e9b5bae9d268644` |
| `embarcadero-broadway/saved/after.geojson` | `257a5f06acfb4525c7ec9dda4e40d526019ed56a073d46199d7f017dd6008a75` |
| `columbus-north-point/saved/after.geojson` | `57056be5abddfd1e02e6cf2520301007426f7848a8f4ce5ae39a57b8a87fca91` |
| `columbus-broadway/saved/after.geojson`    | `351bb5ddcde75d96e1ac56af950058c27e55a3372fee0c153a7e8664e385c72d` |
| `3rd-folsom/saved/after.geojson`           | `edf5fb275da55f57348d956ad386000c1b37ab6fdc4ab5df0f7304415b0b1ef0` |
| `new-overlay-agreement.json`               | `e126f5d539ba0d42a2461470e88e1841ee65ca02607ca75c61bef4d169d8e1cd` |
| `new-overlay-open-directions.json`         | `49bd26e178fd3740c60a09bdc97cb19df6dbd63f2328edbd7305391c7e454235` |
| `native-corpus-screen.json`                | `efca2d5ef7a55ceedef6f8aa7c2918bb20df56b3f3c53d6f259ecd95201a5a4b` |

### Capture-window placement at three priority sites

The placement follow-up joined the archived packets to the published recording by exact packet
keys. Each static block used ten rotations from the early or late part of a stationary window.
The candidate from the first early block was scored against all other blocks. Every stationary
window also had an independent test of its own early candidate on its late block. Both residual
RMSE and inlier fraction had to improve on the held-out block. The Gerardus registration and
lane-field fit used the same local service build as the preceding painter review.

| Survey              | Held-out blocks improved by a shared pose | Held-out windows improved by their own pose |
| ------------------- | ----------------------------------------: | ------------------------------------------: |
| Embarcadero–Bryant  |                                       4/9 |                            4/5 (1, 2, 4, 5) |
| Lombard–Laguna      |                                      5/15 |                                  2/8 (1, 8) |
| Van Ness–Sacramento |                                       5/5 |                                         3/3 |

Embarcadero–Bryant retained its published anchor. Four stationary windows now have separate
accepted placement records in the isolated review store. In window 3, the inlier fraction rose
from 76.76% to 78.01%, with RMSE effectively flat at 0.26392 m versus 0.26394 m. That result left
window 3 out of the corrected-window refit. The existing reviewed lanes retain their original
geometry and saved playback windows.

Lombard–Laguna also retained its published anchor. The early and late static checks put the
relative displacement of windows 1–7 within 0.042 m at 55 m. Window 8 reached 0.286 m. The local
review saved a separate pose for window 8, with a 0.383° rotation and a 0.037 m translation
relative to the published anchor. Its late-block RMSE fell from 0.28566 m to 0.28259 m and its inlier
fraction rose from 69.60% to 75.00%. The eight frozen lane windows in the public export remain
bound to the accepted original placement. At 03:35 in the 2026-09-02T1758Z recording, four
paths are active by the saved window metadata.

Van Ness–Sacramento supported one corrected placement across its three windows. The
0.326° rotation and 0.145 m translation improved the static RMSE by 0.0035–0.0156 m and
the inlier fraction by 0.96–4.84 percentage points across the five held-out blocks. The three
saved lanes preserved the required measured support in their original review windows after
reprojection. In the separate directed-passage check across all three stationary windows, the
existing three paths matched 3,455 of 9,329 moving observations at the corrected pose, compared
with 3,473 at the original pose. The settled-background edge check still passed at both poses
and fell from 5.0% to 4.7% at the corrected pose. Static improvement alone provides insufficient
evidence for widening the coverage or replacing the public overlay.

The Visualiser painter saved one northbound path at Embarcadero–Bryant and one path in each
direction at Van Ness–Sacramento. The saved centreline matched both independent native fit
halves and had qualifying measured forward passages after the painter read-back. Bryant's
52.1 m path cleared windows 1, 2, 4 and 5. A proposed southbound path overlapped an existing
mark by 75% and stayed in review. The Van Ness paths measure 42.1 m northbound and 55.5 m
southbound. Each cleared windows 1 and 2. Their added coverage improved measured agreement
with the corrected Van Ness pose in the published scene. The existing Bryant street context
kept its original placement. Van Ness retained its published reference geometry and ground
triangles, reprojected to the corrected frame, so the lane update did not replace the newer
public reference bundle with an older local copy.

| Survey              | Saved paths | Directed observations | Geometry matches before → after | Matches with reviewed windows before → after |
| ------------------- | ----------: | --------------------: | ------------------------------: | -------------------------------------------: |
| Embarcadero–Bryant  |       2 → 3 |                26,490 |                 12,504 → 13,510 |                                2,777 → 3,667 |
| Van Ness–Sacramento |       3 → 5 |                 9,329 |                   3,473 → 4,922 |                                1,000 → 2,235 |

Geometry matches used the same measured observations inside the stationary windows. An
observation matched when it was inside a saved corridor and its velocity agreed with the
lane heading within 45°. The second comparison also applied each path's saved playback
windows. The count describes agreement with reviewed lane corridors. It does not measure
whole-survey vehicle classification accuracy. Both local previews loaded the updated assets
and rendered the lane layer.

A follow-up in the corrected Lombard–Laguna fit found a 17.4 m common westbound section
within 0.20 m of both independently fitted paths. The painter saved the section after
qualifying passages in windows 2, 3 and 6. It stays outside the 03:35 playback window,
where the same four previously reviewed paths remain active. The complete eastbound
proposal remained in review for its approach layout and playback scope. At Van Ness,
trimming five metres from the unsupported end of the remaining southbound proposal left a
40.5 m path with qualifying passages in windows 1 and 2. The painter preserved its measured
width, street, heading and extent on read-back.

| Survey              | Saved paths | Directed observations | Geometry matches before → after | Matches with reviewed windows before → after |
| ------------------- | ----------: | --------------------: | ------------------------------: | -------------------------------------------: |
| Lombard–Laguna      |       8 → 9 |                59,303 |                 39,554 → 40,087 |                                5,550 → 5,781 |
| Van Ness–Sacramento |       5 → 6 |                 9,329 |                   4,922 → 5,661 |                                2,235 → 2,756 |

The attached `placement-release-20261202` evidence retains exact static block identifiers,
local placement revisions and the Van Ness lane recheck joined to the original filter trace.
These are replay measurements of placement and trajectory agreement. Physical lane location
and coverage still depend on the reviewed street edges, paint and passages available in each
scene.

| Survey              | Held-out static receipt SHA-256                                    | Placement revision receipt SHA-256                                 |
| ------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Embarcadero–Bryant  | `8c61ddb1aacdd61ba07d51bdb99af37f456648923789ba514d0941ccb636e915` | `2b62ae3f78c696b0a31b7b5711ada3f35772540f02e0e3a750c29c4ef55b7a86` |
| Lombard–Laguna      | `b3183e09a296fea4a53de0501d4004ea482d4a56b3e7dc41f09b8abb515e796d` | `ffdb48d62488a4a23af36c4e762a4d2a6eada32f858cffb32afdf75af26e4515` |
| Van Ness–Sacramento | `09dfba4c5180b0d8c1a99a875093aa9d4ebe56828b6d5bcaa91e30c5f2f08fd4` | `0d97fe96c67a5f6bec11d886cd67def5dd99c81444fb287c90690a20097e8dbc` |

The joined Van Ness overlay recheck (`corrected-overlay-recheck.json`) has SHA-256
`a4551498ce49890f5dc955d0158e1e8adefe9131d5499de6243e03b8c9428f4e`.

The published-overlay comparison receipts (`viewer-agreement.json`) have SHA-256
`ac3335b788bd3de336ee4b71b64f931b443a6cf0b02d712b896f7b6e7a9f116a` for Bryant and
`a65f241b39a3a42a3e35ed4850cf32062aca9360924bff8b99fbf048ba7e3a04` for Van Ness.

The Lombard native fit summary (`placed-native-fits/fit-status.json`) has SHA-256
`89d8adb67ed9618ff56da43a7d19e5de2875007b36fd779039dc4536ed90e0ba`. The follow-up
comparison receipts (`viewer-agreement-follow-up.json`) have SHA-256
`d8c7dd535fa26aa5c75d958949a70fd5617f0e1766d5797e1f18fe551f3fcf8a` for Lombard and
`bba2cc95c996c89adc5d5a16bdebdb91da5404f9bcca4547353042181fd9e58d` for Van Ness.

The final corpus pass counted 125 saved paths across 24 surveys. On the same 967,389
moving rows, 438,306 (45.31%) aligned to a saved corridor and its heading. The 120-path
export aligned 44.6%. The road-direction screen returned 125 cues, down from 126. Ashbury–Downey
aligned 67.58% of its 8,418 moving rows and returned two cues. Differences in road layout,
turns and the visible extent of the recording make these screening counts a triage measure.
The remaining cues still require the Visualiser review.

The final corpus agreement and direction receipts have SHA-256
`08248b8c8857376194345a456f56145eff4563d349f7f50b87460369c5bdc792` and
`a230893cbab70620b67d7e09cb857cab7c605bbab85eee4517ecc9a031f7e258`.

The [24-survey lane review completion plan](../../plans/lidar-survey-lane-review-completion-plan.md)
uses this frozen corpus to set the review standard and the follow-up queue for each site.

### Peak speed in the replay

Each replay part supplies one peak for each track with a recorded motor-vehicle class. The
replay uses instantaneous speeds from the frames the viewer can actually show. A running
maximum can include speed from before the part. An unresolved box uses the indexed speed label
and speed-tier colour from its first frame if the same part records a motor-vehicle class
for that track. Explicit classes such as pedestrian, cyclist and noise keep their recorded
colours. The published car histogram reads its recorded aggregate speed table. Speed traces
show the samples that made up the movement.

Across the 24 scene exports, 14,717 part-local tracks became eligible for speed-tier colouring
on an unresolved first sample. Their indexed peaks cover 268,480 unresolved samples before
camera and occlusion checks. That includes 1,300 first samples at Columbus–Broadway, 738 at
3rd–Folsom, 711 at Embarcadero–Folsom and 1,321 at Lombard–Broderick. These counts measure
replay presentation of tracks with recorded motor-vehicle evidence. Classifier recall still
depends on reviewing the tracks whose recording never assigns a motor-vehicle class.

The [published scene asset workflow](../../../tools/s2-archive/README.md#street-geometry-from-gerardus)
documents the shared field export, the saved lane source and the timeline backfill.
