# Student-t association on Marina and 18 development sites

PR #1399 exposed Student-t association through a checked-in configuration. Its winning
Marina arm also enabled solid-body containment and full cluster membership. This follow-up
replayed Student-t on the shipped geometry to isolate the effect of the association cost.

The selected arm ships in `0.5.1-pre53`. See the [public survey refresh](student-t-survey-refresh.md)
for its replay settings, per-site statistics and verification.

## Marina passage score

The full Marina–Broderick capture was replayed with the merged executable at
`e4dadf8fba2df10fd0e80d9c87fed9ad34ca33ee`. Both attempts used the same source SHA-256
`1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`, the frozen passage
reference SHA-256 `33b028e1abbbe81fb743d391bf17c4333dd1ec3ee1b08309b791a4435812dcb5`,
UDP port 2369, a 40 s warm-up and 1,156 s of scoring. Both produced 11,559 scored rotations
and 715 confirmed tracks. A second attempt staged a verified scratch copy on another
directly attached drive. The five per-passage scores agreed byte for byte between attempts.

| Association arm               | 630–690 s (14) | 860–920 s (10) | 1120–1180 s (17) | Affected / complete | Observed reference rotations |
| ----------------------------- | -------------: | -------------: | ---------------: | ------------------: | ---------------------------: |
| Shipped baseline              |              0 |              2 |                4 |              6 / 41 |                3,150 / 3,202 |
| Gaussian with containment     |              0 |              2 |                0 |              2 / 41 |                3,176 / 3,202 |
| Student-t with containment    |              0 |              1 |                0 |              1 / 41 |                3,181 / 3,202 |
| Student-t on shipped geometry |              0 |              1 |                0 |              1 / 41 |                3,181 / 3,202 |

At the primary 2.5 m matching distance, Student-t on shipped geometry left the same split
and duplicate pair of IDs on `w860p69`, with no missed or shared-ID passage among the 41.
That was still the only affected passage at 1.5 and 3 m and under the recurrent-support
rule. The censored entrant had 275 of 275 visible rotations observed. The additional
cohort of other sites was screened without passage labels. The
[original Marina report](marina-identity-spike.md#reserved-comparison) describes the frozen
windows and scoring rule.

## Development-site screen

The [pinned experiment](../../../data/experiments/l5id/l5id0025.md) compares three
tuning files on one registered capture at each development site. The test advances a
candidate to independent passage review when it reduces pooled overlapping pair-frames
and keeps at least 95% of the shipped baseline's observed vehicle-sized rows at every
site with baseline observations.

| Arm                        | Configuration                                                                                  | Tuning fingerprint |
| -------------------------- | ---------------------------------------------------------------------------------------------- | ------------------ |
| Shipped baseline           | [weekend-following-baseline.json](../../../config/experiments/weekend-following-baseline.json) | `ab0c4035780d`     |
| Student-t alone            | [association-student-t-only.json](../../../config/experiments/association-student-t-only.json) | `0cf5a46d7b9f`     |
| Student-t with containment | [association-student-t.json](../../../config/experiments/association-student-t.json)           | `68239850a5cc`     |

The worker built the merged revision with Go 1.27.4 on Linux AMD64 through
`make build-experiment-tools`. It verified the registered SHA-256 after staging one
capture locally, ran the three arms with a 40 s warm-up, 120 s of scoring and a settled
background, and compared their processed frame clocks exactly. Each completed arm
retained box rows, a summary and a checked observation database. The raw files and
input digests are in the worker evidence run `l5id0025-20261202-e4dadf8f`. Both
Marina replay results remain on the directly attached LiDAR drive.

## Eighteen-site results

Across 54 complete replays, each arm processed 21,591 rotations. Student-t on shipped
geometry and with containment gave the same screening counts at each site. Both passed
the screen at all 18 sites, with observed vehicle-sized row retention from 96.17% at
Columbus–Broadway to 209.70% at Pierce–Haight. Pierce had 433 baseline observed rows and
908 candidate rows.

| Arm                        | Vehicle-sized tracks | Observed vehicle-sized rows | Predicted vehicle-sized rows | Overlapping pairs | Overlapping pair-frames |
| -------------------------- | -------------------: | --------------------------: | ---------------------------: | ----------------: | ----------------------: |
| Shipped baseline           |                1,478 |                     111,973 |                       45,821 |               253 |                   7,801 |
| Student-t alone            |                1,487 |                     114,146 |                       37,986 |               138 |                   2,264 |
| Student-t with containment |                1,487 |                     114,146 |                       37,986 |               138 |                   2,264 |

Overlap fell by 70.98%, observed vehicle-sized rows rose by 1.94%, and predicted
vehicle-sized rows fell by 17.10%. The tracking expiry settings were common to all three
arms. The reduction in predicted rows is a measured outcome of the scoring change in this
comparison.

Both Student-t arms had the same values in the table below. Counts show absolute
observed rows and overlapping pair-frames for each site. Each window uses a
verified development capture. The five validation sites remained reserved.

| Site                  | Baseline overlapping pair-frames | Student-t overlapping pair-frames | Baseline observed rows | Student-t observed rows | Observed rows retained |
| --------------------- | -------------------------------: | --------------------------------: | ---------------------: | ----------------------: | ---------------------: |
| 3rd-folsom            |                              565 |                                77 |                  7,732 |                   7,641 |                 98.82% |
| ashbury-downey        |                               86 |                                 6 |                  1,818 |                   1,880 |                103.41% |
| broadway-franklin     |                              128 |                                34 |                  5,087 |                   5,232 |                102.85% |
| bush-powell           |                              615 |                                20 |                  6,475 |                   6,266 |                 96.77% |
| california-leon-baker |                               17 |                                 1 |                  1,098 |                   1,106 |                100.73% |
| columbus-broadway     |                            1,136 |                               403 |                 12,118 |                  11,654 |                 96.17% |
| embarcadero-bay       |                              224 |                               160 |                  7,604 |                   8,421 |                110.74% |
| embarcadero-bryant    |                            1,043 |                               334 |                 13,129 |                  13,592 |                103.53% |
| franklin-mcallister   |                              817 |                               232 |                 10,201 |                  10,590 |                103.81% |
| haight-divisadero     |                              137 |                                15 |                  1,921 |                   1,867 |                 97.19% |
| howard-6th            |                              636 |                               235 |                  6,318 |                   6,281 |                 99.41% |
| hyde-ofarrell         |                              303 |                               114 |                  5,465 |                   5,486 |                100.38% |
| laguna-eddy           |                              207 |                                61 |                  3,259 |                   3,425 |                105.09% |
| lombard-laguna        |                              635 |                               336 |                  9,000 |                   9,045 |                100.50% |
| marina-broderick      |                              638 |                                91 |                  6,517 |                   6,799 |                104.33% |
| marina-webster-beach  |                              108 |                                23 |                  4,144 |                   4,199 |                101.33% |
| pierce-haight         |                               13 |                                 2 |                    433 |                     908 |                209.70% |
| van-ness-sacramento   |                              493 |                               120 |                  9,654 |                   9,754 |                101.04% |

Howard–6th processed 1,190 rotations over 119.921 seconds from first to last, with an
identical clock across the three arms. The initial runner assumed an almost exact
1,200-frame count and refused it. The repeat checked the elapsed capture time and
matching processed timestamps across all three arms. Columbus–Broadway's first
containment run ran out of SQLite checkpoint space. Retrying with the database on a
separate worker-local filesystem completed the paired site. The full batch took about
2 h 54 min, including the build and retries.

## Decision

Take Student-t on the shipped geometry forward to independently labelled review. It
matched the containment arm on all 41 reviewed Marina passages, at all three matching
distances, and matched the candidate's development-site screening results. Continue
to track the split and duplicate at `w860p69` in the birth and reacquisition studies.
Overlap counts and observed rows on the 18 sites screen for regressions. A physical
identity error rate across the corpus requires reviewed passages from those sites.
