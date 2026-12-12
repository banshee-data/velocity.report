# Marina–Broderick track defects during the featured pedestrian passage

This audit separates instability in the assigned returns, filter state and rendered box. It
screens every native track during the homepage pedestrian's passage, checks the largest
excursion against capture-bound point annotations, and establishes repeatable prevalence
measures for later tuning runs.

- **Scope:** Native rotations 12192–12823 inclusive, 17.024–80.124 seconds from capture start.
- **Status:** Development evidence. The scanner is available for replay comparisons. The clustering probe covers selected recorded foreground slices.
- **Related:** [Native run comparison](../../plans/lidar-visualiser-run-comparison-plan.md), [continuity and identity review](marina-broderick-track-continuity-audit.md), [annotation checkpoint](marina-broderick-annotation-checkpoint.md), [shared-detection return audit](marina-shared-detection-shadow.md#return-level-review).

## Data and method

The full-rate, stride-1 export binds the display ID `13` to baseline track
`trk_e3c61765-10b0-484f-93f6-e41335cf5f09` across all 632 rows. The shadow replay uses
`trk_8d554771-ed46-4d6c-a5f4-41eeb22f6232`. The window includes all simultaneously
recorded tracks and the pedestrian's coasting rows. It starts at the first published native
row and ends at the last.

The scanner matches runs by native rotation and capture timestamp. It requires nonempty
ordered packet keys and matching sensor coordinates to verify a comparison. It makes
per-arm counts with explicit sample denominators and compares the multiset of track state,
velocity, box, class and support indicators at verified rotations. Track IDs remain local
to the run. The native Delta reader independently verified the 17-rotation window at the
largest pedestrian box excursion. Both recordings supplied the same 0.542 m horizontal
three-sample box residual and zero paired differences at its centre, rotation 12593.

The jitter screen uses the displacement of a middle sample from the time-weighted line
between its two neighbours. All three must have accepted observations on consecutive
native rotations, no more than 500 ms apart. The scanner reports horizontal magnitude
and, when the endpoint filter chord moves at least 0.1 m, signed along- and cross-path
components on that local chord. The viewer's directional axis uses its fixed comparison
window. Neither screen bridges a coast. The filter sidecar supplies observed support and
the accepted cluster observation. Reacquisition residual compares the first observed
posterior after a coast with a constant-velocity step from the last coast sample.

The annotation join uses each return's packet content key and firing ordinal at the exact
rotation and timestamp. Duplicate claims by different owners are unresolved. The screen
uses emitted foreground matches and keeps proposed and reviewed masks separate. For
coverage and continuity, a box must contain at least five of a mask's returns with 0.10 m
of padding on each axis. A sole-box change requires two consecutive eligible rotations.
Box coverage is spatial evidence. The candidate tests still need return-level decisions
about physical identity.

## Defect prevalence

Every one of the 632 rotations in the pedestrian interval verified equal capture inputs.
The baseline and shadow had identical screened output geometry and kinematics throughout
that interval. The baseline contained 7,169 live-track rows across 107 tracks, with support
recorded for every row. The full recording contained 128,979 rows across 1,939 tracks. The
shadow had the same per-arm screen totals. The full recording had 11,960 exact paired
rotations with the same screened outputs. The other 61 shared rotations lacked recorded
packet keys, so the scanner reports them as unverified.

| Screen and cutoff                           | During pedestrian passage |              Full capture |
| ------------------------------------------- | ------------------------: | ------------------------: |
| Accepted cluster mean jitter over 0.25 m    |       171 / 4,966 (3.44%) |    2,650 / 91,763 (2.89%) |
| Filter state jitter over 0.25 m             |        11 / 4,966 (0.22%) |      345 / 91,763 (0.38%) |
| Published box jitter over 0.25 m            |       171 / 4,966 (3.44%) |    2,455 / 91,763 (2.68%) |
| Box-to-state anchor step over 0.50 m        |        53 / 5,158 (1.03%) |      940 / 94,830 (0.99%) |
| Length or width growth over 0.50 m and 45%  |        80 / 5,158 (1.55%) |    1,299 / 94,830 (1.37%) |
| Speed step over 1.0 m/s in either direction |        80 / 5,158 (1.55%) |    1,232 / 94,830 (1.30%) |
| Reacquisition residual over 0.50 m          |         75 / 179 (41.90%) |      994 / 3,150 (31.56%) |
| Coasted track rows                          |    1,728 / 7,169 (24.10%) | 29,060 / 128,979 (22.53%) |

The same jitter triplet can trigger several outcomes. Interpret these as prevalence for
each screen. They serve as triage thresholds for this capture. The shadow diagnostic
reported 19 distinct flagged detections in the interval. The existing return audit assigns
seven to the confirmed `001b` joins, 11 to one vehicle, and one at rotation 12787 to
unresolved sparse returns. A policy that withheld all 19 would withhold 11 detections
attributed to one vehicle in this interval. The baseline arm had the diagnostic off.
[Shared-detection labels](marina-shared-detection-shadow.md#return-level-review)

Among proposed masks for objects other than noise, 5,957 reached the five-return minimum.
Of those, 699 had no observed box meeting the support rule and 138 met it in multiple
boxes. Six of 4,861 eligible consecutive sole-box pairs changed IDs. These counts depend
on draft annotation coverage and spatial box inclusion. Occlusions, partial masks, shared
clusters and true identity fractures require separate labels.

## Grandma's trajectory and visible box

Grandma had 574 accepted updates and 58 coasted rows. The 552 observed triplets give planar
RMS jitter of **6 mm** in the filter state, **18 mm** in the assigned cluster mean and
**56 mm** in the published box centre. Across the 574 co-timed accepted samples, the
median XY distance to the proposed body-mask median was 1.8 cm for the assigned mean,
3.0 cm for the filter state and 13.0 cm for the box centre. These describe agreement with a
view-dependent return sample. There is no independently measured body-centre trajectory.

All five box jitter flags fell between rotations 12589 and 12594, near 57 seconds. Re-running
the recorded height-band XY DBSCAN reproduced all 45 inspected, assigned detections to
within 0.002 mm of their sidecar means. The original members in Grandma's two largest box
expansions match draft point ownership by packet key and firing ordinal.

| Rotation | Assigned returns and labels          | Published width | Same-yaw raw width with fixed returns omitted |
| -------- | ------------------------------------ | --------------: | --------------------------------------------: |
| 12589    | 152 pedestrian                       |         0.618 m |                                       0.557 m |
| 12590    | 167 pedestrian and six fixed-surface |         1.517 m |                                       0.518 m |
| 12592    | 175 pedestrian                       |         0.618 m |                                       0.497 m |
| 12593    | 178 pedestrian and one fixed-surface |         1.411 m |                                       0.423 m |
| 12594    | 185 pedestrian                       |         0.618 m |                                       0.594 m |

At 12593 the fixed firing was at 1.335 m on sensor Z, above the walking return group, and
approximately one metre to its side on sensor Y. Revision 96's `marina-static-surface-15`
records the patch at the same world location across separated scans and in settled
background. A single firing expanded the fitted box to the full 1.411 m assigned width.
The accepted mean remained near the body. The table's last column is a geometric
counterfactual at the published yaw. A replay of the box estimator could retain a
different width through its extent history.

The masks contain at least five emitted pedestrian returns during six unobserved rotations.
These have five to seven directly attributed returns per rotation. The recorded DBSCAN
minimum is eight points. These are useful sparse-support examples with incomplete
neighbourhood evidence. The closest physical motion estimate across those gaps remains
an annotation question.

## Annotation feedback and tuning order

| Case                                                            | Feedback for the annotation and tracker                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grandma 12590 and 12593                                         | Preserve the separate fixed-surface label and the body-only mask. Treat these as L3/L4 return contamination with L5 box amplification. Check temporally persistent same-site returns or vertical separation before feeding extents from the cluster. Score retained limb and distant-body returns.                                                                                      |
| `001b` and `001k`, 12299–12304 and 12311                        | The previous return audit established two bodies. The proposed point mask assigns all 300 joined returns at 12301 to the `001b` object. Correct or withhold those merged masks before using them to tune. Keep both source identities and leave unresolved firings open. The pre-update diagnostic needs a distinct-body control and the single-vehicle veto tested before enforcement. |
| `10` / `1s`, `1o` / `1z`, `2r` / `2v`, `32` / `33`, `3a` / `3b` | Keep the reviewed handoff and overlapping births as identity cases, with packet-backed continuity through the turn and duplicate windows. The largest state jitter here, 0.597 m at 12628 on `32`, coincides with a 1.493 m assigned-mean residual from a 16-return observation. Check changing supported surfaces and the second birth before adjusting filter process noise.          |
| `t` and `1j`                                                    | Keep as stationary false-track review controls. In the passage window their XY span bounds are 0.022 m and 0.133 m. Pair them with a genuine supported stop to test that fixed-return suppression preserves stopped vehicles.                                                                                                                                                           |
| 12318–12329 and 12787                                           | Use the one-vehicle episode as a false-withhold control. Keep the sparse last case unresolved. Promote the relevant point masks only after comparing adjacent returns.                                                                                                                                                                                                                  |

Freeze these as development cases by capture digest and native rotation. Maintain
held-out sparse pedestrians, real stops, long and turning vehicles, close passes, and
genuine merges. A/B comparisons should report aligned coverage, valid observations,
fragmentation and tracking recall alongside jitter and shape defects. A smaller score
with fewer eligible observations can reflect suppression. Measure latency and memory
on representative hardware before changing defaults.

## Recorded-foreground radius probe

The baseline uses the 1.0 m radius in its recorded L4 configuration. The candidate uses
the checked-in [0.60 m radius arm](../../../config/experiments/marina-dbscan-radius-060.json).
The decoded L4 blocks agree on all other settings. The candidate acts on the same
recorded foreground rotations. For each baseline observation, candidate component
membership is matched by exact firing identity and the body/fixed labels where available.

| Selected case                                      | Recorded 1.0 m                                      | Probe 0.60 m                                                                                                               |
| -------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Grandma, 12590                                     | 167 body and six fixed returns                      | One component with all 167 body returns                                                                                    |
| Grandma, 12593                                     | 178 body and one fixed return                       | One component with all 178 body returns                                                                                    |
| Grandma, first acquisition and early reacquisition | Eight returns at 12192, nine at 12222               | The same eight and nine returns remain clustered                                                                           |
| Confirmed `001b` join, 12301                       | One 300-return component                            | Components retain 236 and 59 of the original returns                                                                       |
| Same join, 12299–12304 and 12311                   | Seven joined components                             | Each splits into at least two accepted components with eight or more original returns                                      |
| Sparse `32` vehicle observations                   | 16, ten and eight returns at 12628, 12629 and 12638 | Best overlapping component keeps nine at 12628. No accepted component keeps any of the original returns at 12629 or 12638. |

All seven labelled fixed returns drop out of Grandma's best matching component and
every labelled body return in those two scans remains. Across the 45 reviewed baseline
observations, 19 had a component with the identical return set, 12 split into at least
two accepted components each overlapping eight or more original returns, and two lost
all accepted component overlap. The sample deliberately overrepresents problem scans.
These are L4 outcomes on retained foreground, with no L5 association, coast, speed, or
reacquisition replay in the probe. The two lost sparse vehicle observations argue against
adopting the smaller radius globally. Prioritise a static-return or height-aware change
targeted at the mixed clusters, then compare complete tracker runs through the same
ground-truth and control windows before adoption.

## Reproduce

- **Capture:** `20260902T1003_80858-12c_marina-broderick.pcapng`,
  SHA-256 `1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`.
- **A:** VRLOG `6f00dc2d-2eb4-4ff3-a06c-ee4c82d73128`, producer `4ea7b0af661852cf66b4166e8bd82e10a82f8d7f`,
  header-plus-index SHA-256 `e89dfd2ba0f8c3135cd122c5124cee35c8d04698707e9fa902590cf63f1573ef`.
- **B:** VRLOG `f639f543-8326-4a15-8fb2-794a0efd66fa`, producer `4c30dc95bbc95702b814a31fe4197c27f7b81509`,
  header-plus-index SHA-256 `26a91098a3ceb71c08d95d3c573a943577629b56f1ee907c067cb3cffa8496a6`.
- **Radius arm:** `config/experiments/marina-dbscan-radius-060.json`, file SHA-256
  `78200cfa311b4afb3036ed3938914b940ab0383977dcfd0f45fffe792e3f61ac`. The changed key is
  `l4.dbscan_xy_v1.foreground_dbscan_eps`.
- **Labels:** `foreground-plus-north-approach-roof-90s`, pack
  `sha256:8669a0dc619f99baa53152e20d61bf616eb5d726e18330a1ddf46608149b9fab`.
  Label-set revision 96, state `sha256:1750ea382a16135ca9d314a17604c1659e35945dca241cfd6b7311ab793738dc`.
- **Local outputs:** `marina-grandma-defect-audit.zie8Ql` under the attached LiDAR volume's work area.
  The report carries the interpreted results. JSON and point rows stay in local evidence.

Run the [defect scanner](../../../scripts/lidar_track_defect_scan.py) with Python protobuf
and a descriptor built from the repository schema. Supply baseline and tuned candidate
VRLOGs from the same capture. Omit the bounds for a whole capture. Use the same bounds
and mask revision between tuning arms and follow up on the worst ranked rotations in
the native viewer. On the local workstation, the paired scan of the 632-rotation window
took 4.05 wall-clock seconds and peaked at 49 MB resident memory with annotations omitted.
The packet-label pass took 42 seconds while the whole-capture scan and native build
shared the disk.

```sh
protoc -I proto --include_imports --descriptor_set_out="$work/visualiser.fds" \
  proto/velocity_visualiser/v1/visualiser.proto
python3 scripts/lidar_track_defect_scan.py "$baseline" "$candidate" \
  --descriptor "$work/visualiser.fds" --rotations 12192 12823 \
  --labels "$label_set" --samples "$annotation_pack/samples.json" \
  --capture-sha "$capture_sha" \
  --focus marina-pedestrian-13 trk_e3c61765-10b0-484f-93f6-e41335cf5f09 \
  trk_8d554771-ed46-4d6c-a5f4-41eeb22f6232 \
  --output "$work/defect-summary.json"
```

The [L4 cluster witness](../../../scripts/lidar_track_defect_clusters.go) takes a JSON array
of `time_ns`, `cluster_id` and `measurement` pairs from the filter sidecar. It uses the
recording's frozen configuration to reconstruct the specified detections and verify their
means. Pass the named experiment config to write the accepted candidate components for
the same selected foreground frames. The packet identities support a mask or membership
join. The witness uses the recorded foreground and the stateless height-band DBSCAN path.
Observation parity and annotation measurements have separate denominators.

```sh
go run ./scripts/lidar_track_defect_clusters.go "$baseline" \
  < "$work/witness-requests.json" > "$work/baseline-witness.ndjson"
go run ./scripts/lidar_track_defect_clusters.go "$baseline" \
  config/experiments/marina-dbscan-radius-060.json \
  < "$work/witness-requests.json" > "$work/radius-060-witness.ndjson"
```
