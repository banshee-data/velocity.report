# Marina–Broderick intersection movements

Two turning cars appear under successive tracker identities in the full survey. The offline
tracker recovers both passages. The capture provides evidence for the links, but no independent
vehicle identity labels with which to measure precision or recall.

## What the application calculates

Run the analysis on one unedited tracks part at a time, before the web review remaps any
IDs. The junction centre is in sensor metres. For Marina it comes from the
[reviewed intersection](../../../public_html/src/js/marina-review-geometry.js). The 13 m core
is a development choice for this junction. Check its extent at each new placement.

```sh
velocity scene movements --x 7 --y 14 --radius 13 "$part" > "$local_output"
MARINA_MOVEMENT_PART="$part" go test -tags=pcap ./internal/cmd/scene \
  -run '^TestMarinaMovements$' -count=1 -v
```

The [command](../../../internal/cmd/scene/movements.go) reads the header, index and every
chunk, checking time order, frame counts and duplicate IDs. It emits local JSON with
provenance, raw and derived movements, candidate decisions, counts and a review queue.
Keep that file on the attached LiDAR volume. No model or per-track prompt is involved.

1. [L5](../../../internal/lidar/l5tracks/passage.go) screens every observed ending within
   two core radii against births from 1 s before to 3 s after it. The search envelope is
   6 m plus the previous speed times absolute elapsed time. Overlapping observations
   remain separate. A link needs a positive gap of at most 0.8 s within the previous
   track's recorded lifetime, six or more observations per side, compatible body
   dimensions and a prediction residual within one body length. The gap vector and
   both three-metre path chords must agree pairwise with cosine above 0.8. Competing
   eligible predecessors or successors veto the link.
2. Partial views can bias the median extent of an entire fragment. If whole-fragment
   dimensions disagree, the alternative requires a gap of at most 0.4 s and residual
   at most 1 m. Each adjacent second must supply five or more observations and a
   car-sized median. Both dimension tests allow differences up to 1.2 m in length,
   0.65 m in width and 0.45 m in height.
3. [L8](../../../internal/lidar/l8analytics/intersection.go) measures the signed change
   between incoming and outgoing displacement in the right-handed sensor frame.
   Each leg outside the core needs at least four observations, 4 m of radial progress
   and directed motion within 2.5 core radii. A passage needs at least three samples
   from first to last core contact. A gap over 0.85 s or an excursion more than 2 m
   beyond the core between visits leaves the movement unknown. A change up to 25°
   either way is straight. A change of 50° to 135° is left if positive and right if
   negative. Intermediate angles and reversals remain unknown.
4. A car needs at least three observed car labels and more car votes than all other
   specific classes combined. Unlabelled and dynamic votes abstain. Car-sized
   paths without a majority are separate, with conflicting labels distinguished from
   absent labels. A turn describes the path. It does not establish vehicle type.

The method uses the observed tracker positions, excluding coasts even while the old box
is still visible. A link adds no samples or speeds. The original IDs, online tracker,
recordings, reviewed display, speed scores and published counts stay unchanged.

## Full survey

The 1,202.123505 s recording contains 12,021 rotations, 128,979 rows and 1,939 raw
IDs. Of the rows, 99,919 were observed. The audit considered 1,303 endpoint pairs.
It rejected 411 overlapping pairs, 822 outside the allowed coast, 58 with weak
body support, three beyond the prediction bound and one on direction. Eight links
left 1,931 derived identities.

| Car cohort          | Left | Right | Straight | Unknown |
| ------------------- | ---: | ----: | -------: | ------: |
| Raw, full rate      |    8 |    13 |      220 |      55 |
| Offline, full rate  |    9 |    14 |      225 |      42 |
| Offline, stride two |    9 |    14 |      222 |      44 |

Of 248 classified full-rate car passages, 23 turned (9.3%). The 42 unknowns include
17 outside the core, 19 partial passages and six gaps. Joining changes the number of
identities and can change the class vote. No survey population estimate follows from
the classified share. Two further right turns (`1bd`, `1f3`) were vehicle-sized with
no specific class. A third (`13s`) had 36 car, 35 cyclist and 15 pedestrian votes.
None of these three enters the car numerator or denominator.

### Handoffs

IDs here refer to the full-rate bumper run. Times are seconds from capture start.

| IDs         |   New birth | Observed gap | State separation | Offline result                                                         |
| ----------- | ----------: | -----------: | ---------------: | ---------------------------------------------------------------------- |
| `10 → 1s`   |   26.024321 |      0.100 s |           2.60 m | Left, +76.9°                                                           |
| `4l → 5i`   |  115.624161 |      0.200 s |           3.25 m | Straight                                                               |
| `55 → 5n`   |  117.624185 |      0.300 s |           4.05 m | Right, −71.6°                                                          |
| `7g → 7s`   |  174.624070 |      0.200 s |           4.36 m | Straight                                                               |
| `nm → o9`   |  495.924128 |      0.700 s |           3.84 m | Straight                                                               |
| `ow → pk`   |  515.723663 |      0.200 s |           3.70 m | Partial. A possible continuation to `pn` exceeds the prediction bound. |
| `xh → xq`   |  632.623615 |      0.500 s |           5.77 m | Straight                                                               |
| `1ej → 1es` | 1109.323799 |      0.100 s |           3.20 m | Straight                                                               |

The [prior review](marina-broderick-track-continuity-audit.md#reviewed-splits-and-false-detections-for-future-tracker-runs)
already identified the first turn. On rotations 12278–12281 its associated foreground
shrinks from 563 to 22 returns. The last cluster spans only 0.56 m along sensor Y.
The next rotation has 191 returns under a new identity, rising to 665 at 12284.
The cluster mean shifts from (10.13, −2.93) to (9.86, 0.35) m in one rotation.
This explains why an instantaneous velocity test is unreliable there.

At the second turn, 232 returns at 13192 fall to 68 at 13195. Rotations 13196 and
13197 show a prediction for `55` while nearby `58` remains observed on a different
path. At 13198 the new cluster has 111 returns, rising to 620 at 13201. Its mean
changes from the preceding fragment's (−3.19, 18.41) to (−6.57, 15.87) m.
The path and recovering extent support a handoff. Neither sequence establishes
which online association gate failed. Keep the online gate unchanged pending a
labelled replay of competing objects.

### Independent checks on coverage

A separate spatial screen found 98 observed IDs with at least one point on the
Broderick side (X below −5 m and Y between 8 and 19 m). All 26 turn paths touch
this strip. Of 36 IDs there with median length at least 2.5 m, the remaining ten
were the initial departure `0`, the short departure `hi`, stopped or limited-motion
tracks `3v`, `7c`, `86`, buses `pv` and `158`, and limited fragments `q0`, `qy`,
`1h1`. Shorter boxes travelling over 6 m included four pedestrian or cyclist
tracks and the three narrow IDs `15n`, `15p`, `15u` alongside the later bus.
These cases stay outside the turn count. A long occlusion, a second ID born
well before the original stops receiving observations, or a car never detected
on a leg can still evade this screen.

Matched selected observed positions to unique native filter records within 1 cm,
then used the [cluster witness](../../../scripts/lidar_track_defect_clusters.go)
with the recorded L4 settings. Of 137 checks, 136 reproduced, with maximum mean
error below 0.000002 m among matches. The exception was bus `pv` at rotation 17440. All 80 observations bracketing the eight links reproduced. Reproducing a
cluster establishes the assigned input, not exclusive ownership of the returns.

| Later ID | Rotations checked against foreground | Assessment                                                                    |
| -------- | ------------------------------------ | ----------------------------------------------------------------------------- |
| `ys`     | 18850, 18885, 18906                  | Right from Marina, dynamic votes dominate but car wins among specific classes |
| `13s`    | 20969, 21041, 21056                  | Right, disputed class                                                         |
| `17g`    | 21681, 21729, 21750                  | Right onto Broderick                                                          |
| `19d`    | 21986, 22040, 22061                  | Left from Broderick                                                           |
| `1bd`    | 22440, 22482, 22533                  | Right, no specific class                                                      |
| `1dp`    | 22883, 22984, 22986                  | Left, two checks near the apex. Later observed positions supply the exit.     |
| `1f3`    | 23290, 23344, 23371                  | Right, no specific class                                                      |
| `1ga`    | 23677, 23739, 23761                  | Right onto Broderick                                                          |
| `1gz`    | 23851, 23962, 23995                  | Left from Broderick                                                           |

The close pair `1b` and `1k` retained separate straight passages. The known shared
cluster remains a separate detection issue. The partial departure `0` and `3v`
both stayed unknown.

## Repeatability and next corpus

No new natural split was identified among the nine turning paths starting after
600 s. The regression therefore cuts each path in memory, masks two observations
at closest approach and supplies a coasting tail through the new birth. It keeps
all surrounding traffic. Whole-fragment dimensions recovered six of nine. The
bounded local comparison recovered the other three (`ys`, `13s`, `1dp`). Moving the
cut five observations later recovered nine of nine again with the same turn signs.
These are 18 controlled breaks in nine paths used for development. They provide no
independent accuracy estimate.

The original, shared-detection shadow and bumper passes agree on the full-rate
turns and counts. Rebinding by native rotation and exported X, Y, VX and VY
preserved all 26 turn decisions at stride two. Only 1,589 IDs there retained an
observation. The other 350 were prediction-only. The lower rate loses straight
passages `8b` and `1db` to gaps, `y8` to partial coverage and `nm → o9` to a
missed link. It gains `47 → 4u`. Use the full-rate source for comparisons.

For each further site, freeze the placement, core and full-rate part before
running. Review every proposed link and at least five distinct passages per
site. The application selects links and examples across available outcomes,
then fills from other car passages. A positive `spot_check_shortfall` requires more
evidence. The queue records selections, never completed reviews. Check entry,
apex and exit against returns and nearby identities. Record corrected direction,
false joins, missed splits, ambiguous cases and class disagreements separately.
Keep a new site out of tuning for an independent test. Do not promote identity
links to live tracking or public counts from one intersection.

## Reviewing splits in VelocityVisualiser

Open the full-rate recording as A in **Runs → Compare → Split review**. Use **Scan A** for
native pairs alone, or **A audit…** for the JSON from `velocity scene movements` above.
If the server's recording path is unavailable, choose **Open A Evidence…** first. Both
routes need the local filter sidecar. The report must match the start time and header
plus index digest, use stride one and carry the online estimator. Scene keys bind by
both observed lifetimes, gap, birth time and endpoint separation within 15 mm. Ambiguous
bindings stay unresolved. Use the same junction and radius for both reports.

1. Start with **Priority**. Search by native ID, audit key or reason. Use **Nearest** at a
   suspicious rotation or **Inspect first**, then **Next**. **Rejected** includes overlaps
   and competing links. **Outside audit** includes pairs absent from the movement screen.
   **All pairs** keeps short fragments and undecidable bindings visible.
2. **Last A**, **New A** and individual rotation rows pause and seek the main replay.
   The return strip shows observed samples in order, with a divider at the ID change.
   The labels give the actual gap and remaining old track lifetime. Hover over a row
   for the native ID, cluster and B match. Use **Other matches** to compare substantial
   rivals. **Identity Review** pins the old ID for a run with review support. No step
   writes an association.
3. Assigned clusters can be absent from recorded cluster lists. Use **Copy requests** on
   the filtered queue, save the JSON locally and run the cluster command below. **Load
   counts…** takes its NDJSON output. A star marks a reconstructed count. A dash means
   unavailable. VV checks the observed ID and position, time, rotation, cluster, match
   flag and reconstructed centre within 1 mm. Conflicting counts stay blank.
4. **Return drops only** uses loaded windows. Loss is one minus the last count divided
   by the peak of the four preceding-side samples, including that last sample.
   Recovery is the peak of the first six new samples divided by the first count.
   The review cue needs at least 70% loss and 3× recovery. These exploratory cut-offs
   came from the development cases. Missing observations never count as zero.
5. Open the candidate as B and choose **Load B audit…**. Compare the raw ID outcome
   with the offline decision. VV requires matching packets, rotation, timestamp, sensor
   and coordinates, one observed B neighbour within 1 m at every sampled rotation and
   a consistent ID for at least two samples on each side. A single nearby ID supports a
   continuity check at the sampled ends only. Inspect intervening rotations and other
   traffic in Overlap and Delta before accepting a correction. **Copy case JSON** preserves
   both fingerprints, source IDs, measures and samples.

### Repeat the VV review without a window

The [batch entry point](../../../tools/visualiser-macos/scripts/SplitReview.swift) uses the
same Swift scan, matching and export code. From the repository root, use the Debug
products of an existing macOS build with matching generated protobufs. Set `A` and `B`
to the local VRLOG directories and `work` to an existing directory on the attached
LiDAR volume containing the two audit files. Keep all output there.

```sh
(
  cd tools/visualiser-macos || exit 1
  D=DerivedData/Build/Products/Debug
  swiftc -profile-generate -parse-as-library -I "$D" VelocityVisualiser/Models/*.swift \
    VelocityVisualiser/gRPC/Generated/visualiser.pb.swift \
    VelocityVisualiser/Comparison/Comparison*.swift scripts/SplitReview.swift \
    "$D/SwiftProtobuf.o" -o /tmp/vv-splits
)
export LLVM_PROFILE_FILE=/dev/null
/tmp/vv-splits "$A" --audit "$work/bumper.json" --requests > "$work/vv-priority.json"
go run scripts/lidar_track_defect_clusters.go "$A" \
  < "$work/vv-priority.json" > "$work/vv-priority.ndjson"
/tmp/vv-splits "$A" --audit "$work/bumper.json" --counts "$work/vv-priority.ndjson" \
  --b "$B" --b-audit "$work/shadow.json" --drops > "$work/vv-drops.ndjson"
```

Omit `--drops` to keep controls. Use `--outside`, `--rejected` or `--all` on both
invocations to change the queue. Load a smaller request set if a counts file exceeds
64 MiB. Use the native source ID from a case to find it in VV. The optional
[Marina tests](../../../tools/visualiser-macos/VelocityVisualiserTests/SplitReviewTests.swift)
read `VV_MARINA_A`, `VV_MARINA_B` and `VV_MARINA_REPORTS` from the test environment.

### Bumper against shared detection shadow

A was the bumper run and B the shadow run in the table below. Both were existing
full-rate recordings of the same capture. The Swift scan considered births from 1 s
before to 3 s after an ending, within 6.1 m plus speed times absolute gap. It also kept
pairs within 15 m if each path had at least six observations and 3 m of displacement.
It found 2,604 pairs. Four of 1,303 audit decisions could not be bound uniquely.
Priority included offline links and ambiguous decisions, plus substantial forward
pairs within 1 s and 6 m prediction error.

Among 26 priority pairs, eight linked, three failed body checks, three failed distance,
two fell outside the coast and one failed direction. The other nine ended beyond the
26 m junction search radius. All 250 distinct requests reproduced with centre error
below 0.000006 m. B had two nearby IDs and the same offline outcome in all 26 cases.
The return cue retained all eight links and five rejections, including `1dk → 1eh`
outside the coast. This is a review workload on one recording, with repeated fragments.
It cannot establish join accuracy.

| Pair        | New birth (s) | Last four counts  | First new count | Prediction error (m) | Offline finding                 |
| ----------- | ------------: | ----------------- | --------------: | -------------------: | ------------------------------- |
| `10 → 1s`   |        26.024 | 563, 417, 195, 22 |             191 |                 2.58 | Left, +76.9°                    |
| `55 → 5n`   |       117.624 | 232, 214, 165, 68 |             111 |                 3.45 | Right, −71.6°                   |
| `47 → 4u`   |       105.524 | 334, 296, 196, 81 |               8 |                 4.99 | Distance, stride sensitive      |
| `nm → o8`   |       495.824 | 143, 120, 79, 41  |              27 |                 4.53 | Distance, gap points backwards  |
| `nm → o9`   |       495.924 | 143, 120, 79, 41  |              16 |                 3.22 | Straight, competing successor   |
| `pk → pn`   |       517.424 | 225, 202, 139, 31 |              63 |                 3.92 | Distance, follows `ow → pk`     |
| `17b → 17u` |       967.523 | 56, 47, 33, 15    |              11 |                 3.56 | Direction, gap points backwards |

### Next tracker experiments

- Start with `pk → pn` and `47 → 4u`. Both have all three native direction cosines
  above 0.95. In shadow mode compare the existing constant-velocity prediction with
  a fit to the last stable positions before the loss of returns. Check the first six
  observations after birth for consistent motion and body extent. Record both errors
  and all competing assignments before proposing a link.
- Retain the direction and uniqueness vetoes. On `17b → 17u` the two legs agree
  (0.992) but the gap opposes both (−0.972 and −0.935). Inspect simultaneous boxes
  and the change of visible vehicle face. On `nm → o8` the gap also opposes both
  legs while `nm → o9` passes all three checks. A wider distance gate alone would
  leave both problems unresolved. VV measures native three-metre chords within 64
  observations and breaks them at gaps above 0.85 s. The audit uses scene coordinates.
- Keep the two turns as recovery controls. Their last normalised innovation squared
  values differ markedly (15.34 and 2.06), so a high innovation threshold alone
  would miss one. Score false joins, missed recoveries and identity switches separately,
  repeat on held-out sites and review at least five distinct passages per site before
  changing production gates. The current review leaves the tracker untouched.

## Frozen inputs

All passes use `20260902T1003_80858-12c_marina-broderick.pcapng`, start
`1788368604602530330`, SHA-256
`1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`.
The analysis uses existing exports and changes no replay parameter. The
[paired recording provenance](marina-grandma-track-defect-audit.md) and
[bumper profile](marina-bumper-stop-study.md) identify the retained runs.

| Recording               | Producer    | VRLOG header and index SHA-256                                     |
| ----------------------- | ----------- | ------------------------------------------------------------------ |
| Original                | `4ea7b0af6` | `e89dfd2ba0f8c3135cd122c5124cee35c8d04698707e9fa902590cf63f1573ef` |
| Shared detection shadow | `4c30dc95b` | `26a91098a3ceb71c08d95d3c573a943577629b56f1ee907c067cb3cffa8496a6` |
| Bumper, both strides    | `26909640a` | `a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4` |
