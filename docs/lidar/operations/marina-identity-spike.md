# Marina tracker identity measurements

This report records the evidence for the [24-hour Marina–Broderick tracker spike](../../plans/lidar-marina-identity-spike-plan.md).
The screen measures discontinuities in stored tracker estimates. Independent passage-level
review supplies the denominator for a physical error rate.

**Student-t had the lowest measured passage error in the three reserved Marina windows.**
It affected 1 of 41 complete passages (2.4%), Gaussian affected 2 (4.9%) and each control
affected 6 (14.6%). One encounter separates the likelihood scorers. See the
[reserved comparison](#reserved-comparison) for the paired result and its limits.

## Discovery screen

Read the 20 published chunks in order. Group rows by part-local ID. Compare consecutive
estimates 0.15–0.25 s apart with both endpoints within 50 m of the sensor. For each pair,
subtract the mean endpoint velocity times elapsed time from the XY displacement. Flag residual
magnitudes above 2 m. Short IDs have under one second between their first and last retained row.

| Measure                            | Observed |
| ---------------------------------- | -------: |
| Retained frames                    |    6,011 |
| Distinct IDs                       |    1,908 |
| IDs lasting under one second       |    1,146 |
| Flagged steps                      |      282 |
| IDs with at least one flagged step |      209 |

The development leads include ID `2k` at 42.0 s (3.04 m), `ai` at 258.6 s (3.11 m) and `ke`
at 461.2 s (3.55 m). Times are elapsed from the export origin. The export carries inferred
states at about 5 Hz and omits per-row observation support. Each flag needs the surrounding
native rotations to distinguish a mistaken identity, an observation shift and a coast.

## Provenance

The source packet file is `20260902T1003_80858-12c_marina-broderick.pcapng`. Run
`cef1edf5-eaaf-4667-8ed6-ac640629a163` contains 12,021 rotations. Its header gives
start time `1788368604602530330` ns and producer commit
`42c8b39d909e4b077aa355e3cc7a8fae1df77f18`. The published VRLOG digest is
`fc0863e951844b792aa012ce3a18be37c9c50f8bd16d4fcd25b7294761bb369f`.
The initial replay tools were built at `50b6ee3f03c0b9210f7e6a269a4274e3037415e7`.

## First development pack

The packet file SHA-256 is
`1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`.
The seven-second development pack brackets the previously flagged `5t` transition near
124.824 s from the published origin. It contains 70 native samples and 111,555 foreground
returns with capture-relative return identities. Its digest is
`d4f09e0752f6ecaf658ecb69796c7a60173301063606fe5d1c9912b60e1600ec`.
The excerpt spans `1788368725626292330` to `1788368732526765330` ns and the largest sample
gap is 0.102 s. Foreground selection occurred before these returns were recorded. The original
packet file is required to investigate points lost before that stage.

## Control repeat

Both replays used `lidar-box-eval` from the build above, UDP 2369, the checked-in
`config/experiments/weekend-following-baseline.json`, a 40 s warm-up, 120 s of scoring
and tracker boxes only (`-variants none`). The tuning file SHA-256 is
`9ad7377fa5d356ba5f9d8756d48721708071da3295702350c835110b38b41675`.
Both scored 1,200 frames between 40.024 and 159.924 s from the original recording origin.
Each produced 13,204 rows from 94 confirmed tracks. All 94 trajectories matched across runs
after grouping by run-local ID and comparing the complete sorted rows with that ID removed.
The control had 62 vehicle-sized tracks, 6,517 observed vehicle-sized rows, 13 overlapping
pairs and 638 pair-frames. The overlap count screens boxes and can include a faulty extent
as well as duplicated identity.

## First point selections

An AI reviewer inspected an XY point-only sequence from the first pack. The clip location
was selected from the tracker screen. The nine views included samples 29, 33, 36–39, 41,
44 and 48. Across the transition one L-shaped surface moves towards increasing Y at the east
side of the crop while the nearer arc of a central return group moves towards decreasing Y.
Whether the other central returns share a body with that arc remains open.

Two provisional objects of unknown class have partial membership masks on eight samples each.
The isolated surface contributes 874 member returns and the central arc contributes 565.
The label journal verified at revision 1 for set `2ea442de-f23c-4e29-8026-a0af002fdb95`.
The masks were saved using the visualiser's capture-bound membership format after inspecting
the points independently of its rendering. They are development proposals and carry no stop,
speed, lane-change or physical identity verdict.

## Lateral jump near 198.724 s

A second pack covers 60 samples and 100,851 foreground returns centred on the published
`84` case. Its immutable digest is
`b26d2a8275537e05db8e8ea673a818a434ed77ea2cb0088c2616c985b1842113`.
The reviewer inspected XY views for samples 18, 22, 24–28, 31 and 35 and proposed partial
masks for two spatially separate moving surfaces. The dense surface has nine masks containing
7,352 member returns. The sparse surface has six masks and 808 returns, beginning at sample 25.
Earlier returns at a similar lateral position have unresolved identity. The two masks remain
disjoint. The label journal verified at revision 1 of `eff147c4-6d80-4e5e-831a-06c745b01076`.

The original filter last accepted an observation for `84` at 197.924 s, near (13.93, −2.99) m.
After 0.80 s it accepted (11.26, −1.82) m. At this rotation the two provisional selections
have 834 and 71 foreground returns. Three track IDs accepted distinct cluster means in the
same area. Minimum horizontal distances from those means to the selected returns are:

| Track in original recording (suffix) |  Mean XY (m) | Dense mask (m) | Sparse mask (m) |
| ------------------------------------ | -----------: | -------------: | --------------: |
| 3fd73 (web ID 84)                    | 11.26, −1.82 |           0.01 |            3.14 |
| 46133                                |  9.69, −0.92 |           0.05 |            4.91 |
| f6a89                                | 13.52, −4.55 |           3.43 |            0.02 |

Two simultaneous updates are supported close to different parts of the dense selection, while
a third is close to the sparse selection. Test whether one body supplied two accepted clusters
during reacquisition. A lane preference alone could still assign two fragments in the same
corridor. These distances do not assign full cluster membership or resolve identity across the
occlusion. Native masks are all marked proposed, partial and unknown class.

On the first development clip the latest control also differs from the published replay.
At 124.624, 124.724 and 124.824 s, two control tracks occupy the inspected region. One
coasts throughout and the other has 120, 129 and 143 supporting points. The control does
not reproduce the published abrupt handoff at that instant. Use each replay's own evidence
when counting regressions.

## Development comparison

Repeat the control recipe with `association-containment-control.json` and
`association-likelihood.json` from `config/experiments/`. Comparing the parsed files confirmed
that the sole differing key is `l5.cv_kf_v1.association.likelihood_cost` (false and true).
The file SHA-256 values are `667f40645b39554b1672761101dcdd0378016d3cd8fe19d5f9827ffefc666d31`
and `d20bcb35312a9ffd283d150777dbd23adfee563ebbf611bb4497c0c2262ed482`, respectively.
These are end-to-end replays so feedback from tracking into later detections is possible.

The Student-t arm uses the same containment control with the existing four-degree-of-freedom
robust association cost enabled. The checked-in parameter set is
[association-student-t.json](../../../config/experiments/association-student-t.json), SHA-256
`5180d6bace620ebf96cd925da546d1c612f86902517450ab08ca072c0afd89ef`. Its evaluator build was
`4421c4f560c3252c3324679ee901b36056eeb388`. Take the first 120 scored seconds of its longer
replay and apply the evaluator's rectangle-overlap function to the exported boxes. The same
calculation reproduces both earlier runs' headline overlap counts from their rounded CSV rows.

| Within the same 1,200 frames             | Matched control | Gaussian | Student-t |
| ---------------------------------------- | --------------: | -------: | --------: |
| Confirmed tracks                         |              94 |       96 |        93 |
| Tracks spanning under 1 s in scored rows |               0 |        1 |         1 |
| Confirmed track rows                     |          13,204 |   12,549 |    12,472 |
| Vehicle-sized tracks                     |              62 |       58 |        57 |
| Vehicle-sized rows                       |           8,809 |    8,364 |     8,334 |
| Observed vehicle-sized rows              |           6,517 |    6,792 |     6,800 |
| Overlapping vehicle-sized pairs          |              13 |        6 |         6 |
| Overlapping pair-frames                  |             638 |      105 |        91 |

A pair qualifies after at least five frames overlap by more than half the smaller box's
area. The pair-frame total also counts shorter overlaps. Both likelihood arms reduced this
total substantially. Student-t had 14 fewer overlapping pair-frames than Gaussian and
eight more observed vehicle-sized rows. These figures measure box overlap and observation
support. The reserved windows test whether either change preserves a road user's identity.

## Reserved-window passage reference

An AI reviewer traced people and vehicles from point returns with the candidate tracker IDs
hidden. The three one-minute windows had 15 seconds of context on each side. The review
used all 900 native rotations in each pack. A point-only proposal grouped occupied 0.27 m
cells and linked nearby surfaces across rotations. The reviewer inspected XY sequences and
time–position strips across six lateral bands, joined fragments of the same surface and
separated adjacent bodies where both remained visible. Object class played no part in
selection or scoring.

| Entry interval (s) | Entrants | Complete within context | Example review decision                                                                                |
| ------------------ | -------: | ----------------------: | ------------------------------------------------------------------------------------------------------ |
| 630–690            |       14 |                      14 | The sparse and dense surfaces around 690.5 s belong to one northbound passage.                         |
| 860–920            |       11 |                      10 | Two parallel bodies remain distinguishable around 886.4 s even when their foreground components touch. |
| 1120–1180          |       17 |                      17 | The returns at 1155.4 and 1155.6 s follow one body. A different surface passes to its side.            |

One slow entrant crossed into the area at 907.524 s. At 934.923 s it was still inside. A further
350 rotations show a nearly stationary surface around (−4, 21) m, intermittent after 939.8 s
and last traced around 950.9 s. Its departure could not be established. Retain its labels and
report its observed interval separately. The complete-passage denominator is 41. The first
three point packs have dataset IDs `ds_543d9b0748b2c184`, `ds_5fc13a8b390deaa1` and
`ds_aebacd3f20c06e06`. The extended pack is `ds_e91790c86f441d70`.

The capture-bound label sets verified at revision 1. In time order their IDs are
`d603e916-e016-4541-bd44-1e2b1eefac31`, `b96c5f62-7b8f-42bf-b5c9-19ab1ca21d7b` and
`9cc59071-5bfd-49da-97d5-37e46626fe20`. They contain 269, 257 and 371 partial masks,
respectively, with 64,909 selected returns in all. At the three window starts there were
2, 4 and 2 existing occupants. At their ends 3, 2 and 3 of the new entrants remained inside.
The local score reference SHA-256 is
`33b028e1abbbe81fb743d391bf17c4333dd1ec3ee1b08309b791a4435812dcb5`.

### Cross-check against the packet returns

Independently decode the original packets and retain maximum height in 0.4 m cells on every
third rotation. All 900 grids were readable, 300 per window including context. For each
cell with returns on at least ten grids, compare its height to the 20th percentile of its
observed heights in that window. Flag cells at least 0.4 m above that background inside the disc.
Inspect time–position strips and clusters of at least six such cells more than 3.8 m from
every reference centre. A 3 × 3 cell dilation joins neighbouring cells before counting them.

There were no six-cell exceptions during the three core minutes. Nine grid observations in
the second window's trailing context passed the screen, at 925.1–926.6 s and 934.1–934.7 s.
Both arose after the entry cutoff. The screen can miss a person with few returns, a small
road user beside a larger one, or an already stationary surface. Its purpose is to challenge
the foreground-based census. The uncompressed packet-height grid SHA-256 is
`e5d5583c0299e6f2aa322e748808560b124278a0af98df91648c09f64c65a423`.

### Score the published tracks

Use the [passage scorer](../../../scripts/lidar-passage-errors.py) on the three reserved
windows. The matching rule uses the closest labelled surface centre within 2.5 m of each
confirmed, observation-supported box centre on the same rotation (clock tolerance 25 ms).
The reference centre is the midpoint of the 10th and 90th percentiles on each horizontal
axis. Include adjacent context identities when resolving the nearest centre. Only rotations
with the reference inside the review disc contribute to its score. A coast contributes zero
observed coverage. Repeat at 1.5 and 3.0 m to expose dependence on the gate.

A supported ID needs five consecutive native rotations. A passage is missed if no ID meets
that requirement. Two IDs sustained on the same passage at the same time count as a
duplicate. Two IDs each sustained while the other is absent count as a split, including a
return to an earlier ID. An ID sustained on two different passages counts against both as
a shared ID. Each affected entrant counts once in the primary numerator. Also count observed
reference rotations and in-area unsupported tracks with five consecutive unmatched observations
during the core minute. The latter count screens for false tracks and includes positional
mismatches. These labels and rates describe AI-reviewed, sensor-visible passages.

The evidence directory on the attached volume is
`/Volumes/lidar/evidence/marina-identity-spike-20261202`. Open `reserved-630`,
`reserved-860` or `reserved-1120` as an annotation pack in Velocity Visualiser to inspect
the point selections. To reproduce the primary table from a finished replay, run:

```sh
evidence=/Volumes/lidar/evidence/marina-identity-spike-20261202
python3 scripts/lidar-passage-errors.py "$evidence/frozen-v1/passage-reference.json" \
  "$evidence/blind-association-student-t.csv"
```

When `lidar-box-eval` writes a rows CSV, its summary now records the clock and published-row
count for every scored rotation, including rotations without confirmed tracks. Keep the matching
summary alongside the CSV, or pass it with `--summary`. A processed rotation with no track
counts as zero observed coverage. A missing rotation or incomplete CSV fails the comparison.
The four original exports predate the clock field. Each has a published row corresponding to
every reference rotation, so the full window can also be verified from those files.

### Alternating updates in the matched control

The first completed arm had 6 affected passages out of 41 (14.6%). Its two apparent
misses each had an accepted observation on **every** labelled in-area rotation. At
892.424 s two IDs divided 85 rotations 44:41. Neither owned more than three in a row.
At 1171.723 s two IDs divided 75 rotations 38:37, with a longest run of two. Both
failures concern identity continuity. Calling either a disappearance would give the
wrong account of what the sensor saw.

Before opening the Gaussian or Student-t passage scores, add a diagnostic for this
failure mode. With `--recurrent-support`, an ID can also qualify on five of ten rotations.
Only bridge between its first and last supporting observations in such a window and
only while the reference remains visible. This admits interleaved updates to the same
body and leaves a clean handoff between two IDs as a split. The original five-consecutive
score remains the primary comparison. Report both on the same frozen references.

## Reserved comparison

Replay the same packet capture from its start, with a 40 s warm-up, 1,156 s scored,
UDP port 2369 and `-variants none`. All four runs produced 11,559 scored rotations. Their
published rows aligned to every one of the 2,700 reference rotations, including context.
The two controls and Gaussian used the baseline evaluator build recorded above. Student-t
used the build that exposes its existing likelihood through a checked-in configuration.
The four arms ran end to end, including feedback from tracking into later detections.

| Association arm             | 630–690 s (14) | 860–920 s (10) | 1120–1180 s (17) | Affected / complete | Observed reference rotations |
| --------------------------- | -------------: | -------------: | ---------------: | ------------------: | ---------------------------: |
| Original baseline           |              0 |              2 |                4 |      6 / 41 (14.6%) |       3,150 / 3,202 (98.38%) |
| Matched containment control |              0 |              2 |                4 |      6 / 41 (14.6%) |       3,150 / 3,202 (98.38%) |
| Gaussian                    |              0 |              2 |                0 |       2 / 41 (4.9%) |       3,176 / 3,202 (99.19%) |
| Student-t                   |              0 |              1 |                0 |       1 / 41 (2.4%) |       3,181 / 3,202 (99.34%) |

| Association arm             | No sustained ID | Split | Duplicate | Shared ID | Affected with recurrent support |
| --------------------------- | --------------: | ----: | --------: | --------: | ------------------------------: |
| Original baseline           |               2 |     3 |         1 |         0 |                          7 / 41 |
| Matched containment control |               2 |     3 |         1 |         0 |                          7 / 41 |
| Gaussian                    |               0 |     2 |         1 |         0 |                          2 / 41 |
| Student-t                   |               0 |     1 |         1 |         0 |                          1 / 41 |

Failure types can overlap. The remaining Student-t split and duplicate affected the same
passage. The ordering held at 1.5, 2.5 and 3.0 m. At the tightest gate each control had
five affected passages. Gaussian had two and Student-t one at every gate. Each arm had one
sustained unmatched track across the three core minutes (0.33 per minute) at the primary gate.
The censored entrant had observations on all 275 in-area rotations from entry to the end of
the original context, with one stable identity under each arm.

On paired passages, Gaussian resolved five matched-control errors and introduced one.
Student-t resolved the same five and introduced none. Relative to Gaussian, Student-t was
better on one passage, tied on 40 and worse on none. Its lead was 2.44 percentage points.
Resampling three whole windows with replacement gives 27 ordered draws. The Student-t
minus Gaussian rate difference runs from −10 to 0 points across those draws. With three
windows and one discordant passage, the capture supports taking Student-t forward for
independent replication. A general advantage over Gaussian remains unestablished.

### Which passages changed

These are all the passages affected by any arm under either support rule. The entry times
locate them on the recording clock. Each control produced the same case decisions.

| Reference   | Entry (s) | Each control                           | Gaussian            | Student-t           |
| ----------- | --------: | -------------------------------------- | ------------------- | ------------------- |
| `w860p46`   |   881.924 | Clear                                  | Split               | Clear               |
| `w860p63`   |   892.424 | Alternating IDs, no sustained ID       | Clear               | Clear               |
| `w860p69`   |   896.124 | Duplicate                              | Split and duplicate | Split and duplicate |
| `w860p67`   |   898.024 | Duplicate under recurrent support only | Clear               | Clear               |
| `w1120p81`  |  1158.124 | Split                                  | Clear               | Clear               |
| `w1120p92`  |  1167.323 | Split                                  | Clear               | Clear               |
| `w1120p105` |  1171.723 | Alternating IDs, no sustained ID       | Clear               | Clear               |
| `w1120p120` |  1177.124 | Split                                  | Clear               | Clear               |

**The deciding encounter was the parallel pair around 887 s.** Gaussian last updated its
first sustained ID on the eastern body at 887.124 s. A new ID took over at 887.524 s.
Those two IDs covered 50 and 59 rotations. Student-t retained one ID for 112 observed
rotations, from 881.924 through 893.324 s. Both arms retained one sustained ID on the
western neighbour for 66 rotations. Each also produced a one-rotation ID on the eastern
body at 887.124 s. The two independent point surfaces remain visible across the handoff.

**The outstanding failure is a duplicate on `w860p69`.** Student-t assigned 41 rotations
to one ID and 45 to another. They both received updates on ten rotations between 898.524
and 899.624 s. The nearest other reviewed road user was at least 6.03 m away on those
rotations. This is a target for testing whether new track creation admits a fragment of
a body that already has an owner.

Across the full replay the original baseline, matched control, Gaussian and Student-t
produced 716, 716, 713 and 715 confirmed tracks respectively. Their overlap screening
totals were 4,667, 4,667, 1,127 and 1,101 pair-frames. Only the reserved passages have
an independent denominator. The runs shared a busy evidence drive and overlapped in wall
time, so these runs do not measure relative processing speed. The reference has no
adjudicated lane crossings or independent speed measurements.

The local `frozen-v1/deciding-pair.png` shows the two point surfaces and the supported
centres on five rotations across the Gaussian handoff. The Student-t configuration and association tests passed on Kirk0.

## What the Kirk0 coast test measures

The six-second Kirk0 window (70–76 s, six seconds of warm-up) exercises a different part
of the tracker. With absence explanation enabled, 59 of 60 recorded frame comparisons changed.
The first difference was two predicted trail points marked `missed_unknown`. Grouping the
three specific absence reasons under `coasted` for comparison left all 60 frames identical,
including position, covariance, lifecycle and the distinction between prediction and observation.
The tracking summary was byte-identical. The pre-spike sources at `50b6ee3f0` failed the old
comparison too.

| Kirk0 measure      | Default | Absence explanation | Full continuity policy |
| ------------------ | ------: | ------------------: | ---------------------: |
| Observed instants  |     429 |                 429 |                    429 |
| Predicted instants |     379 |                 379 |                    245 |
| Tracks born        |      13 |                  13 |                     18 |
| Reacquisitions     |      33 |                  33 |                     28 |

Absence explanation attributed 94 predictions to inferred occlusion and 285 to an unknown
miss. The full continuity policy shortened prediction and started five more tracks. The
capture window has no reviewed ownership in this comparison to tell whether those starts
corrected a mistaken rejoin or split one road user. Keep the recorded reasons and evaluate
shorter coasts separately against passage labels.

The [development-site screen](../../../data/experiments/l5id/l5id0025.md) compares Student-t
alone on the shipped geometry, Student-t with containment and the shipped baseline. All use
the same coasting policy.

## Pilot at Haight and Divisadero

The first development-site check asked whether the extra solid-body settings were necessary
for Student-t's overlap result. The three parameter sets and the screening rule were pinned at
`208d22cfd` before the pilot. The first Haight–Divisadero segment matched the development
cohort's SHA-256, `3e92f3723bd8131d6e0c6865d00517df7c2f634856f2ac0cd2c8fd2fd463bb28`.
All three local replays used the same stamped evaluator, `0.5.1-pre52 d2e970a42`, UDP 2369,
a 40 s warm-up and 120 s of scoring with a settled background. Each produced 1,200 scored
rotations and 46 confirmed tracks. The pilot retained box summaries on the attached LiDAR volume.

| Arm (tuning fingerprint)                    | Vehicle-sized tracks | Observed vehicle-sized rows | Predicted vehicle-sized rows | Overlapping pairs | Overlapping pair-frames |
| ------------------------------------------- | -------------------: | --------------------------: | ---------------------------: | ----------------: | ----------------------: |
| Baseline (`ab0c4035780d`)                   |                   23 |                       1,882 |                          690 |                 3 |                     137 |
| Student-t alone (`0cf5a46d7b9f`)            |                   20 |                       1,868 |                          417 |                 1 |                      15 |
| Student-t with containment (`68239850a5cc`) |                   20 |                       1,868 |                          417 |                 1 |                      15 |

Both candidates retained 99.26% of the baseline's observed vehicle-sized rows. Overlapping
pair-frames fell by 89.05%. With the expiry policy fixed, there were 273 fewer predicted
vehicle-sized rows and 14 fewer observed rows. Both arms pass this site's observed-row floor.
Their aggregate counts agree, but this window has no independent passage labels to establish
which individual road users kept an ID. The simpler geometry remains a candidate for the
remaining sites and a labelled comparison.

In order, the local replays took 135, 223 and 235 seconds alongside other validation work.
The overnight budget needs a timed case on the worker with its evidence database enabled.
The [screen specification](../../../data/experiments/l5id/l5id0025.md#worker-and-pilot) records
the worker toolchain, disk requirement and verified Ashbury capture path.

The [completed development-site screen](student-t-development-sites-2026-12.md) includes
Student-t on the shipped geometry scored against the same frozen Marina passages, plus
the three-arm comparison across 18 development sites.

## Foreground labelling baseline

The follow-up measured how much foreground could be assigned to a point-only draft across
the same three native packs. The denominator includes every foreground return in each 90 s
pack, including the 15 s on either side of each core minute. The capture and run are recorded
under [Provenance](#provenance). The frozen passage reference has SHA-256
`33b028e1abbbe81fb743d391bf17c4333dd1ec3ee1b08309b791a4435812dcb5`.

The first pass expanded the sparse anchors of the 41 complete passages using the original
point-component memberships. The second included independently traced context identities.
Both passes used the same frozen reference clocks and pack digests. They retained returns
within 2.8 m of the visible reference centre and checked that the component's robust
centre matched the frozen one within 0.08 m. At the close parallel encounter around
886 s, they kept the reviewed lateral partition. They discarded contested claims unless a
single existing anchor resolved ownership. During a fully hidden interval they wrote no
point membership.

| Pack centre interval (s) | Native returns | Sparse anchors | Complete passages |  With context | Proposed coverage |
| ------------------------ | -------------: | -------------: | ----------------: | ------------: | ----------------: |
| 630–690                  |        847,632 |         17,779 |           419,123 |       715,487 |            84.41% |
| 860–920                  |      1,366,140 |         19,340 |           471,641 |     1,099,517 |            80.48% |
| 1120–1180                |      1,393,043 |         27,790 |           739,627 |     1,209,953 |            86.86% |
| **Total**                |  **3,606,815** |     **64,909** |     **1,630,391** | **3,024,957** |        **83.87%** |

Core-minute proposal coverage was 1,752,979 of 2,057,011 returns (85.22%). All new masks are
partial proposals. Of the 581,858 returns
still unassigned, 385,318 were outside the 35 m proposal search radius and 56,692 were
inside the central 18 m review disc. The busiest central residual seconds were 632,
934 and 1190 s in the three packs respectively. The last two are in trailing context.

Two more passes worked only on unclaimed returns. The moving component pass grouped
returns in 3D with a range-aware radius. It kept mutually nearest, unambiguous links, at
least eight consecutive observed rotations and at least 2 m of movement. The stationary
pass used 0.35 m voxels occupied in at least 240 rotations, with at least 45 hits in both
the first and last 150 rotations. It retained one fixed support group for foreground
review. Both passes left class and physical identity pending.

| Pack centre interval (s) | Extra moving proposals | Extra stationary proposals | Combined proposed returns | Proposed coverage |
| ------------------------ | ---------------------: | -------------------------: | ------------------------: | ----------------: |
| 630–690                  |                 67,833 |                          0 |                   783,320 |            92.41% |
| 860–920                  |                133,643 |                          0 |                 1,233,160 |            90.27% |
| 1120–1180                |                 75,635 |                     15,600 |                 1,301,188 |            93.41% |
| **Total**                |            **277,111** |                 **15,600** |             **3,317,668** |        **91.98%** |

There are 289,147 returns without proposals. Reaching 98% of these three packs requires
217,011 further assignments. The four passes added zero reviewed returns. They cover
270 s of the capture and leave the full-recording point coverage unmeasured.

Within the existing 18 m passage review disc, the same union covers 2,161,560 of 2,182,875
foreground returns (99.02%). For the three core minutes inside that disc it covers 1,246,915
of 1,251,293 returns (99.65%). These local figures are proposal coverage. The union census
verified that each assigned return had one proposed owner.

Tracker observation coverage uses visible reference object-rotations as its denominator.
In the point-only inspection of native samples 419, 421, 424, 426 and 429 of `reserved-860`,
the adjacent eastern and western masks stayed spatially distinct. At 887.424 s both surfaces
were visible. The Gaussian replay missed the eastern body
on that rotation and returned with a new ID. Student-t carried the same eastern ID through
the encounter. This event identifies a specific continuity failure to inspect and supplies
no identity evidence for intervals where both bodies are fully hidden.

The captures, native draft packs and per-window receipts live on the attached drive in
`/Volumes/lidar/evidence/marina-foreground-review-20261202`. The draft packs reuse the
source point data and have separate capture-bound label journals. Open `reserved-860` in the
Visualiser Annotation window for the close parallel case. The original frozen reference
and its sparse masks remain in the identity spike evidence directory.

### Native Visualiser review

After granting the Visualiser access to the generated capture-label folder, all three packs
opened with their revision 2 label sets. The Visualiser's native proposer generated additional
point masks for the uncovered foreground. The census took the union in each sample, checked
every point index against that sample and verified that its proposals did not overlap each
other or the saved masks. The denominator still includes every recorded foreground return.

| Pack centre interval (s) | Additional native draft returns | Combined draft returns | Draft coverage | More returns needed for 98% |
| ------------------------ | ------------------------------: | ---------------------: | -------------: | --------------------------: |
| 630–690                  |                          40,104 |                823,424 |         97.14% |                       7,256 |
| 860–920                  |                          97,916 |              1,331,076 |         97.43% |                       7,742 |
| 1120–1180                |                          70,143 |              1,371,331 |         98.44% |                           0 |
| **Combined**             |                     **208,163** |          **3,525,831** |     **97.75%** |                   **8,848** |

The combined target is 3,534,679 of 3,606,815 returns. Meeting 98% in each pack requires a
further 14,998 assignments across the first two packs. Before review, 248 saved objects and
17,691 saved masks all have proposed status. The native proposal layers have proposed status
as well. The reviewed return count is zero.

The progress ring showed 96%, 93% and 95% “agreed” for the three packs. The imported masks
lacked an algorithm name in their provenance, so the ring treated their saved points as
hand-labelled. Its denominator also excludes returns outside the tracker's height band.
The reviewed coverage comes from saved objects and masks carrying the reviewed status after
an operator has checked ownership in another view.

In `reserved-860`, the Checks panel flagged an 18-frame gap for `w860p100`. Native proposal 2
contains 7,202 returns over those same samples, 799–816. In top and side views of samples
798, 799, 807, 816 and 817, the supported surfaces are consistent with a single body that
remains visible. This is a candidate to join to the saved mask sequence. The comparison and
per-pack census are stored beside the local review packs.

### Draft queue for operator review

Revision 3 of each label set corrects the missing algorithm provenance on the imported
objects and masks. The correction identifies component propagation, residual component
linking and sensor-fixed occupancy by their original method. The same revision queues the
native proposal layers as saved draft masks. Their original algorithm names and versions
remain attached. The 7,202 returns in the checked 18-frame bridge are now queued on
`w860p100` as draft membership.

The 860–920 s pack gained 10,715 further returns. Each was within 0.48 m of the same draft
object, with two supporting neighbours in the same scan and corroboration within 0.42 m in
an adjacent scan after translating by the object's observed centre. A competing nearby
object prevented assignment.

The 630–690 s pack gained 1,906 returns by that rule, 2,405 corroborated by the settled
snapshot in force and one other snapshot, and 7,702 supported by recurrence. The recurrence
pass requires support within 0.22 m in at least three of six neighbouring scans, including
support before and after the current scan. It keeps returns away from already assigned
surfaces and groups them into short spatial patches. The scene-supported patches have
unknown class and await inspection alongside the road-user masks.

| Pack centre interval (s) | Draft returns saved for review | All foreground returns | Draft coverage |
| ------------------------ | -----------------------------: | ---------------------: | -------------: |
| 630–690                  |                        835,437 |                847,632 |         98.56% |
| 860–920                  |                      1,341,791 |              1,366,140 |         98.22% |
| 1120–1180                |                      1,371,331 |              1,393,043 |         98.44% |
| **Combined**             |                  **3,548,559** |          **3,606,815** |     **98.38%** |

An independent census of the saved ranges checked for duplicate claims and confirmed the
draft status and algorithm provenance on every object and mask. All three journals replayed
through revision 3. The revised masks are available in the Visualiser's Objects list. The
operator's second-view confirmation governs the reviewed coverage. At the revision 3
baseline, no returns in this queue had been reviewed. These point-level percentages do
not measure the share of tracks accepted by an operator and are not tracker ground truth.
