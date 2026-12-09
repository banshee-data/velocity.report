# Marina–Broderick track continuity audit

This review screens every identity in the Marina–Broderick capture for jumps, erratic
boxes and speed steps. It uses the retained web export to identify visible problems and
the matched full-rate filter records to examine what the tracker accepted around them.

- **Scope:** Marina–Broderick, 2 September 2026, 1,202.124 s
- **Related:** [Lane-aware tracking plan](../../plans/lidar-lane-aware-tracking-and-survey-plan.md), [lane approval review](survey-lane-approval-review.md) and [track stitching plan](../../plans/lidar-lane-stitching-plan.md)
- **Evidence:** Recording `cef1edf5-eaaf-4667-8ed6-ac640629a163` on the directly attached LiDAR volume

## Coverage and method

The exact PCAPNG is `20260902T1003_80858-12c_marina-broderick.pcapng`. The source
VRLOG was recorded with `0.5.1-pre52` at `42c8b39d909e4b077aa355e3cc7a8fae1df77f18`.
The concatenated VRLOG header and seek-index SHA-256 matches the published export
`fc0863e951844b792aa012ce3a18be37c9c50f8bd16d4fcd25b7294761bb369f`.
The local `filter_record.ndjson.gz` SHA-256 is
`3f8165272e9d42115ef50fe61620f0891be1ece79a300f22f509889ddd93347c`.
The tuning fingerprint is
`c927ea3afe40a1be0fb1812083763d05a37269c7bfe6fe1098f91866fdec570d`.

- Read all 20 web chunks in index order. They contain 6,011 retained frames, 68,039
  rows and 1,908 track IDs, including 229 with one retained row. The full-rate
  trace contains 12,021 rotations, 136,021 state rows and 1,908 original IDs.
- Compared consecutive rows for each web ID when their time difference was positive
  and no more than 0.32 s. Position residual is the length of the difference
  between the state displacement and the mean endpoint velocity multiplied by
  elapsed time. Cross-track residual is the component perpendicular to the
  mean velocity for pairs moving at least 2 m/s. Box anchor change is the change
  in the difference between the rendered box centre and the state position.
- Flagged a pair for a position residual over 1 m, a box anchor change over 1.5 m,
  or an absolute speed step over 3 m/s. The junction subset includes pairs with
  either endpoint within 18 m of the mapped centreline junction at ENU
  (6.16 m, 14.08 m). These are review thresholds for the export.
- Joined flagged endpoints to the full-rate trace using capture time to the
  microsecond and one unique posterior position within 0.02 m of the web row.
  Inspected the five largest junction cases on distinct IDs for each of position
  residual, box shift, speed step and cross-track residual. The same pair can rank in two
  categories. The support columns refer to the two retained endpoints.

## Findings

| Web measure                         | Full recording | 18 m junction area |
| ----------------------------------- | -------------: | -----------------: |
| IDs with a retained row             |          1,908 |                868 |
| Same-ID pairs in the cadence screen |         66,131 |             19,593 |
| Position residual above 1 m         |          1,871 |                583 |
| Box anchor change above 1.5 m       |             87 |                 44 |
| Speed step above 3 m/s              |            233 |                  5 |
| Cross-track residual above 1 m      |            106 |                 50 |
| Pairs with any of the three flags   |          1,942 |                613 |
| Distinct IDs with at least one flag |            730 |                240 |

An independent pass over the full-rate posteriors compared 134,113 same-ID
pairs separated by at most 0.16 s. It found 1,654 position residuals above 1 m
across 765 IDs and zero speed steps above 3 m/s at that shorter interval.
The filter sidecar does not include rendered box anchors.

All 1,942 flagged endpoint pairs joined to the same underlying ID across the
pair. Of the 613 junction pairs, 276 go from coasted to observed, 120 have two
observed endpoints, 187 have two coasted endpoints and 30 go from observed to
coasted. An observation can occur between two coasted retained endpoints because
the web export keeps every second rotation. In 217 junction flags, the earlier
track was moving at least 2 m/s and the later endpoint fell within 1 m of
another displayed track's constant-velocity prediction. Nearby tracks make
those cases worth reviewing for association ambiguity.

| Web ID and capture time         | Retained estimate                                                                         | Full-rate evidence and review priority                                                                                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `5t` 02:04.824                  | 2.96 m state residual in 0.200 s. Its new centre lies 0.11 m from `5p`'s previous centre. | A coasted row is followed by two observed cluster means. Check whether the new measurement belongs to the adjacent object or to a changed visible face.                               |
| `84` 03:18.824                  | 2.60 m cross-track residual while its speed estimate stays near 2.2 m/s.                  | The retained endpoints are coasted. The intermediate rotation accepted a cluster mean near the new position. This is a high-priority lateral handoff candidate.                       |
| `is` 07:39.624                  | 5.88 m relative box-centre shift. The length changes from 18.01 m to 1.83 m.              | The intermediate rotation accepted a new mean. Inspect paired returns for a change in cluster membership and inspect the published-box update independently.                          |
| `ke` 07:41.224                  | 3.55 m position residual in 0.200 s, the largest in the junction screen.                  | Three observed means walk south while the estimated length shrinks from 3.39 m to 1.09 m. Check whether the returns belong to a single moving object.                                 |
| `p7` 08:37.824                  | Speed rises from 0.81 to 4.61 m/s in 0.200 s.                                             | Three consecutive observations move by about 1 m per rotation. Inspect the support across the passage before attributing the apparent acceleration to the vehicle.                    |
| `s0` / `rw` 09:07.424–09:08.224 | `s0` length rises from 2.21 m to 18.20 m and `rw` width rises from 8.85 m to 16.91 m.     | The filter accepts nearby means during both sequences. This cluster and extent failure needs a return-level review even if a lane prior would keep the association inside a corridor. |
| `159` 15:41.523–15:41.924       | A 2.95 m position residual is followed by a 0.21 to 3.57 m/s speed step.                  | The track carries boxes roughly 0.1 m wide in both events. Review it as a possible fragment or clutter track before using its car label as evidence.                                  |

The screen covers every recorded ID. The source trace proves the reported
estimates and accepted observation sequence. Establishing which physical object
generated each return still requires independent point-level labels. The
published radius and sampled minimum also leave stop-line compliance unknown.

## Tracker changes to compare

First replay these time windows with the current baseline and compare the same
failure patterns. The recorded build predates this review. The current tracker
already offers optional extent and ambiguity checks on coasting rejoin, including
competition with live tracks. It also has a solid-body estimate that can refuse
extent updates. Compare those options before extending them. The merge and split
flags in the ordinary update path are computed after the matched motion update,
so they are too late to protect that update. The corresponding decision point is
after association and before the matched observation reaches the filter.
[Reacquisition options](../../../internal/lidar/l5tracks/continuity.go) and
[association and update order](../../../internal/lidar/l5tracks/tracking.go).

| Priority | Change                                                                                                                                                                                                                  | Expected benefit and validation                                                                                                                                                                                                                                                                                                    |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Gate ambiguous or implausibly wide cluster updates. Keep the previous body extent while coasting, treat merged observations as shared or missing, and recover separate clusters after the split.                        | This addresses the oversized-body cases and protects motion estimates even when lane data are absent. Compare false associations, missed observations, speed-step errors and time to reacquire on labelled close passes.                                                                                                           |
| 2        | Add a bounded association term from versioned directed lanes. Use lateral offset, heading, longitudinal progress, observed lane history and pose uncertainty. Carry neighbouring, turning and free-motion alternatives. | This can resolve competing measurements across lanes once each observation passes the physical gate. Compare shadow rankings first, then bounded costs. Score genuine turns, lane changes, cyclists, pedestrians and off-lane objects separately.                                                                                  |
| 3        | Hold nearly tied assignments for a short fixed lag or maintain two hypotheses through a merge. Use an offline tracklet graph for public replay when both sides of an occlusion are available.                           | A later separated observation can resolve ambiguous identity. Compare splits and switches, as well as latency for the online arm. A tracklet graph also provides a separate offline baseline. [Global data association using network flows](https://www.cvlibs.net/projects/autonomous_vision_survey/literature/Zhang2008CVPR.pdf) |

The [lane approval review](survey-lane-approval-review.md) records six Marina–Broderick
proposals that needed endpoint and centreline review. Freeze the actual approved
corridors, pose uncertainty, capture window and revision before trying a lane-aware
arm on these cases. The separate
[bounded Ashbury experiment](https://github.com/banshee-data/velocity.report/commit/4343583f5bcd6f020987a7a35ebdeafeae35f61f)
already supplies a model for comparing identical measurements. It changed eight
assignments, five between the same two lane-keeping tracks. That is a candidate
identity sequence for labelling. Its observed-sample counts and alignment shares
cannot establish a precision or recall gain.

Use the flagged Marina cases to build a development set and freeze separate
time blocks for scoring. Include ordinary queue stops and close unflagged passes
to measure false suppression. Score association accuracy, identity switches,
fragmentation, speed error, track recall, and runtime on the target hardware.
Report detection and association separately alongside any aggregate metric.
[HOTA and its detection and association components](https://doi.org/10.1007/s11263-020-01375-2)

The preview screen requires a continuous single-ID passage, at least four
seconds and 12 m of movement, and a speed estimate in the junction area. The
capture yields 107 clean tracks under this screen, including 38 labelled cars.
The original ten examples had sampled minima from 0 to 7.58 mph. Continuous
playback now highlights the four eligible cars with sampled minima of at least
5 mph as they pass. A future replay comparison should preserve the complete
unscreened output for diagnosing the tracker.

### Confirmed shared detection on homepage track `001b`

The homepage's 29.19 mph peak and 1.65 mph minimum identify `001b` in the
[full-rate export](marina-broderick-full-rate-trails.md#frozen-inputs). That track starts
20.024342 s into the recording. The capture clock and native rotation bind the case across
replays. `1b` and its neighbour `1k` are compact IDs in this particular export.

| Native rotation and capture offset  | Detection and assignment                                                                 | Published geometry and speed                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 12298 · 27.624455 s                 | Separate clusters of 52 and 238 returns, assigned to `1k` and `1b`.                      | `1b` is 2.61 m wide and 4.60 m long. Its speed is 2.77 mph.                                                    |
| 12299–12304 · 27.724411–28.224295 s | One cluster is assigned to `1b` for six rotations. `1k` coasts.                          | The first box is 5.24 m wide and 7.47 m long. Its centre moves 1.33 m sideways along sensor X in one rotation. |
| 12301 · 27.924351 s                 | The joined cluster has 300 returns. Its mean matches `1b`'s recorded filter observation. | The chart takes its 1.65 mph minimum here, 7.900 s into the track.                                             |
| 12305 · 28.324180 s                 | Two clusters return. Both tracks reacquire on their original IDs.                        | `1b` returns to 2.60 m wide and 4.39 m long.                                                                   |
| 12311 · 28.923871 s                 | The two groups join again for one rotation. `1k` coasts and reacquires on the next.      | `1b`'s box widens to 5.06 m and its centre moves 1.90 m along sensor X.                                        |

Reapplying the recorded height band (−2.8 to 1.5 m) and XY DBSCAN (1 m radius and eight
points) to the foreground returns reproduced the cluster means in the VRLOG filter record.
The first joined cluster contains
292 returns and spans both groups counted separately in the previous rotation. Chromium on
the homepage confirmed that the ground ribbon joins successive box centres and stays about
1.2 m wide through the jump. The large shape is the published box covering the joined returns.
The [newer bumper replay](marina-bumper-stop-study.md) reproduces the same clusters in the
inspected window. All 123 shared rotations of `1b` have the same exported planar motion state,
box centre, yaw, dimensions and coast flag. The 1.65 mph sample is an update using the joined
cluster's mean. The vehicle's physical minimum is unresolved. Its displayed peak occurs
later at 38.324045 s capture time, outside both joined intervals.

The original replay is run `6f00dc2d-2eb4-4ff3-a06c-ee4c82d73128`, producer
`4ea7b0af661852cf66b4166e8bd82e10a82f8d7f`, with source VRLOG header and seek-index SHA-256
`e89dfd2ba0f8c3135cd122c5124cee35c8d04698707e9fa902590cf63f1573ef` and filter record SHA-256
`fb2b522e9e3ba884d1220cf44c81dc768677ea34f13532378f239a07cafcbbbd`. The bumper run is
`b3639a51-9d39-4b89-bdc8-1e56dbb69e24`, producer `26909640aeba8adfd3c9bdf9a3ebb8b9ec8b4361`,
with source digest `a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4`.
Both reports record the shared capture digest and the effective tuning fingerprint of their run.

### Proposed shared-detection guard

The [shadow replay](marina-shared-detection-shadow.md) records the implemented diagnostic,
its thresholds and the development comparison.

Start in L5 after prediction and candidate gating. Resolve shared-detection candidates before
assignment is finalised and before `updateMatched` can write state. Compare the cluster's
return support against the prior footprints of two established tracks in the same frame,
each with recent independent observations. Require material support in distinct portions of
both predicted footprints and an extent inconsistent with an isolated track's recent shape.
Treat a large box, overlapping uncertainty or a lane crossing alone as insufficient evidence.
Read both priors before updating either track. Keep eligibility and tie handling deterministic.

1. In a shadow arm, record which accepted assignments the guard would withhold, why, and what
   separate observations remained available. Confirm the signature on the two `001b` intervals
   and inspect false flags on single wide vehicles, close passes, turns and partial occlusions.
2. In an opt-in enforcement arm, remove the ambiguous cluster from the assignment and birth
   pools for that rotation. Run normal assignment on the remaining detections. If a track has
   no independent detection, advance it through the capture-time coast path with its last
   supported extents. Reacquire on newly separated detections under the existing gates. Keep the
   ordinary birth and expiry rules, and ensure an optional overlap-end policy has an independent
   live observation before terminating either track.
3. Record a specific reason such as `shared_detection` alongside the existing unobserved
   support. The influenced samples contribute no observational hit, geometry, velocity, bumper
   estimate, or classifier feature. Verify that speed extrema, survey charts and following
   analysis skip those frames as measurements. The short replay caption hold can still display
   a prior observation. [Filter evidence](../../../internal/lidar/l5tracks/filter_steps.go)
4. Consider a later L4 split only when labelled returns support a reproducible partition.
   Compare it separately from the guard so recovered observations and guarded misses are
   distinguishable.

Today `MergeCandidate` compares cluster area after `updateMatched`, and the box can still
expand to hold the frame's full associated returns. A box-only cap would leave the filter and
the public minimum exposed to the joined mean. Inspect existing candidate and containment
logic before choosing thresholds. [Tracker update order](../../../internal/lidar/l5tracks/tracking.go)

Treat `001b` as development evidence. Before running any arm, pin baseline, shadow and
enforcement parameter sets and freeze separate held-out windows. Pin the synthetic cases for
two-to-one-to-two recovery, a large isolated vehicle, an ambiguous observation with a nearby
valid detection, stale and tentative peers, and simultaneous competing assignments. The
`001b` regression should retain both identities through the split, avoid the merged box and
speed update, and leave independent observations eligible. Across held-out windows score false
withholds, supported observation recall, HOTA association and detection components, ID
switches, reacquisition time, lateral jumps, width spikes, extrema drawn from uncertain
samples, and L5 p99 on the target hardware. Use independently labelled speed where available.
Report raw and held-out denominators and thresholds before adoption. [Tracker change index](tracker-update-index.md)

## Reviewed splits and false detections for future tracker runs

These development cases refer to the later Marina–Broderick web export. Use the
first part with `start_ns` `1788368604602530330`, frame stride 2 and source
VRLOG digest `e8fad59d1262159ce3880b5efece6b9fe9763eecd1bbbf48820a51fae9e005d7`.
Times below are seconds from the start of that part. IDs belong to this export.

| Reviewed IDs      |             Time window (s) | Expected tracker outcome                                                                                                       |
| ----------------- | --------------------------: | ------------------------------------------------------------------------------------------------------------------------------ |
| `0010` and `001s` |                 16.22–36.62 | Keep one identity through the turn. The current replay switches to the later box at 26.224 s.                                  |
| `003a` and `003b` |                 67.82–85.62 | Keep one identity. The `003b` duplicate is fully inside the `003a` passage.                                                    |
| `003h` and `003f` |                 75.82–94.82 | Keep one identity from the earlier detection. `003f` starts one retained frame before `003h` and overlaps its birth.           |
| `001o` and `001z` |                 24.82–48.42 | Keep one identity. The narrow `001z` duplicate is fully inside the `001o` passage.                                             |
| `002r` and `002v` |                 44.22–70.22 | Keep one identity for the existing featured car. The `002v` duplicate is fully inside that passage.                            |
| `0033` and `0032` |                 60.42–81.62 | Keep one identity from the earlier detection. `0032` starts two retained frames before `0033` and overlaps its birth.          |
| `000s` and `001j` | 11.42–21.02 and 23.42–26.62 | Suppress both false tracks. They repeatedly appear near the same sensor position, about (7.0 m, 29.5 m), with little movement. |

The web replay applies these review decisions to this export. The captured
measurements and original track rows remain available for diagnosis. When a
displayed track changes source box, its trail and speed chart break at the
handoff. The correction is limited to this export. Return-level labels are
needed to establish which objects produced the detections.

The chart endpoint uses the coasting flags exported from the matching VRLOG’s
recorded miss counters. A stride-2 re-export matched every published timestamp,
track ID, and position before the coasting flags were copied into the 20 chunks.

For the next tracker comparison, label the returns and tracklets across each
window and score duplicate births, identity splits, switches and false stationary
tracks before any replay correction. Inspect association through the turn and
competition between the incumbent and newborn tracks in the overlapping cases.
Include genuine stopped vehicles and adjacent traffic as controls, so a candidate
keeps real stops and separate objects. Track the same physical passage by capture
time and position, since a new run assigns different IDs.

## Native Identity Review validation

The source on Hydra matches the first-part digest above. The full-rate read decoded the original
length-prefixed VRLOG records and checked their frame IDs and nanosecond timestamps against the
seek index. The export rows were matched by source frame, relative microsecond, position within
0.011 m on each axis, and recorded coasting status. Each compact ID below matched one raw ID
throughout the checked excerpt.

| Export IDs      | Raw source IDs (suffixes) | Full-rate finding                                                                                                                                                                                                                |
| --------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0010` / `001s` | `e2f5f9d6` / `3f1a3ef1`   | Frame 12281 at 25.924348 s has an observed `0010`, and the next frame begins the observed `001s` while `0010` coasts. The web handoff at frame 12284 has three misses on `0010`, an observed `001s`, and 3,043 recorded returns. |
| `0032` / `0033` | `947e928c` / `aad7c3e7`   | `0032` is observed on both retained prefix frames, 12626 and 12628. Both IDs are observed at frame 12630.                                                                                                                        |
| `003a` / `003b` | `e5cfad0a` / `65b9bdbe`   | Frames 12710–12720 contain 11 consecutive rotations with `003a` coasting and `003b` observed. The web retains six of those rotations. Return counts rise from 1,359 to 2,120 across the window.                                  |

The separate [Car 7 checkpoint](marina-broderick-annotation-checkpoint.md#early-roof-returns-on-the-north-approach)
was checked against its 90-second replay. Sample 101 is source frame 12124 with 421 recorded
returns. Sample 112 is frame 12135 with 628 returns. The north-approach tracker ID ending
in `f3c9ad8a` first appears on frame 12135. The independent roof assignment at sample 101
is recorded in the checkpoint’s annotation journal.

The [reviewed stop](survey-box-lifecycle-audit.md#marinabroderick-stop-continuity-and-lane-placement)
at 96.224206 s is a negative control. The raw ID ending in `bfd5be99` has an observed speed of
0.00235 m/s at frame 12984 and remains observed over all 45 rotations from 94.0 to 98.5 s.
For the close-pass control, tracks ending in `6fd2c6e8` and `00a43942` have separate sets of
returns inside their horizontal boxes on 30 consecutive rotations from 98.624118 to
101.523874 s. Their centres are 3.52 m apart in the final rotation, with 710 and 156 returns
inside the respective footprints. Keep both raw identities visible in review.

The frame checks establish raw support and timing. Physical ownership remains a separate
point-review decision. See [the native workflow](../../ui/visualiser/split-merge-repair.md#identity-review-in-tracked-objects).
