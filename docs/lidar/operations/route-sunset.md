# Checking the angled replay at Sunset crossings

The [park turns](route-park-check.md) give a plausible route through Golden Gate Park.
How well do they predict the intersections before the park and down Sunset Boulevard?

**Five withheld Sunset crossings missed their mapped junctions by a median 64.9 m
with four park controls. Adding approach turns and four Sunset controls reduced that
to 4.4 m.** The last two checks still missed by 13.3 and 21.4 m. These are distances
to inferred street nodes at scan times. They include lane offsets and timing error.
The [follow-up search](route-station-corridor.md) checked for overlapping stationary
scans and tested the effect of ambiguous wall positions separately.

## What Captures shows

Open [street crossings](motion-capture.md#street-crossings) on the whole session. Select
a group to frame the section, or a crossing to zoom to the scan. The orange line shows
the initially oriented path for the selected controls. The green line shows the fitted
path. Changing the controls also changes the initial orientation. Use the fit selector
to compare the two green paths at the same checks.

Both runs used the [planar graph](route-map-anchors-2026-12.md#how-the-fit-is-checked)
after two-way LiDAR odometry. The map controls are soft position observations with
a nominal 2 m weight. No headings were supplied. The fit uses the forward increments.
The reverse path supplies a separate interval comparison. The comparison below uses
the same 25 withheld observations in both runs. Removing them from the graph input
entirely reproduced every fitted pose in each run.

| Section              | Checks | Park turns only, median / worst | Additional controls, median / worst |
| -------------------- | -----: | ------------------------------: | ----------------------------------: |
| Approach to the park |     20 |                78.13 / 211.07 m |                      5.58 / 23.95 m |
| Sunset               |      5 |                64.90 / 162.05 m |                      4.44 / 21.38 m |

The four original controls were Transverse–JFK, JFK–Chain of Lakes, Chain of Lakes–MLK
and MLK–Sunset. Together with the extra controls their residuals were 9.78, 4.48, 2.43
and 12.48 m respectively. With only the park turns the largest residual there was
4.67 m. The additional controls expose a disagreement around both ends of the park.
A small residual at a fitted turn does not establish the accuracy of the rest of a road.

## Sunset Boulevard

We reserved alternate street names before fitting. Irving, Kirkham, Moraga, Ortega and
Quintara were eligible for the fit. The other six were reserved. Blank entries mean we
could not assign a reliable time. The columns give horizontal distance to the mapped
junction at that time. Times are seconds from the start of the session.

| Cross street |  Time (s) | Role in extended fit | Park turns only (m) | Extended (m) |
| ------------ | --------: | -------------------- | ------------------: | -----------: |
| Irving       | 1,280.787 | Control              |               22.48 |         5.39 |
| Judah        | 1,307.588 | Withheld             |               25.71 |         4.43 |
| Kirkham      | 1,326.087 | Control              |               29.81 |         1.03 |
| Lawton       | 1,345.288 | Withheld             |               40.13 |         2.75 |
| Moraga       | 1,375.988 | Control              |               50.07 |         1.99 |
| Noriega      | 1,391.988 | Withheld             |               64.90 |         4.44 |
| Ortega       | 1,425.889 | Control              |               80.48 |         4.55 |
| Pacheco      |         — | Map only             |                   — |            — |
| Quintara     |         — | Map only             |                   — |            — |
| Rivera       | 1,486.090 | Withheld             |              138.10 |        13.34 |
| Santiago     | 1,502.789 | Withheld             |              162.05 |        21.38 |

Ortega is the last fitted crossing. The next check is 622 m of travel away at Rivera.
Over those 622 m the two odometry displacements differ by just 0.87 m when aligned at
Ortega. Over the next 206 m they differ by 1.04 m. They can share a heading error.
Check Santiago independently before interpreting any inferred endpoint.

## Before the park

The overlapping road searches on the approach suggested a westbound run on Geary,
a left at 11th Avenue, a right at Anza, then Park Presidio towards Crossover and
Transverse. We inferred the turns from changes of heading, distances and the nearby
road network. The eastern end at Collins is particularly tentative. The five extra
turns were at about 318, 577, 614, 672 and 826 s. The final one is at Crossover and
Transverse. The group includes that approach to JFK.

All 20 side openings on the approach were withheld. The figures are the misses with
the additional controls, in street order.

| Road          | Cross streets                                 | Misses (m)                          |
| ------------- | --------------------------------------------- | ----------------------------------- |
| Geary         | Blake, Cook, Spruce, Parker, Jordan, Arguello | 11.53, 4.42, 4.25, 5.54, 5.81, 5.39 |
| Geary         | 2nd, 3rd, 4th, 5th, 6th                       | 5.47, 5.88, 5.58, 8.56, 5.59        |
| Geary         | 7th, 8th, 9th, 10th                           | 5.93, 3.05, 1.74, 1.98              |
| Anza          | 12th, Funston                                 | 6.51, 2.45                          |
| Park Presidio | Balboa, Cabrillo, Fulton                      | 11.06, 7.89, 23.95                  |

Beaumont, Commonwealth, Stanyan and Palm on Geary remain map-only locations.
Fulton warrants inspection. Its detected opening was 26.49 m farther along the path
than expected. A wrong association can look like drift. The first two legs precede
clock breaks and remain in local coordinates. No fit bridges a break.

## How we timed the openings

We replayed the six Pandar40P files from 10 December 2026 at 02:32:25 UTC using the
[85 cm recipe and 30 s wall estimate](route-map-anchors-2026-12.md#packet-replay).
The fresh solve retained 14,509 turns and rejected 538 on clock quality. Only leg
three had enough proposed controls. Its 11,732 poses span 303.574–1,504.690 s.

We read the raw packets separately for opening detection. The earlier review supplied
the sweep clock, horizontal distances and road normal during replay. All forward poses,
both clocks, the road normal, calibrations and capture hashes agreed exactly with the
fresh solve. Two reverse north coordinates differed by one micrometre in the serialised
samples. We retained the new reverse path.

1. Level the full scans at 305–747 and 1,249–1,505 s. Estimate the direction of travel
   as −88° from levelled sensor +X from the straight portions. Keep returns within
   25° of either sideways direction and between −1 and 5 m relative to sensor height.
2. Intersect each ray with a plane parallel to travel. Add its longitudinal offset
   to the distance travelled at firing time. Count one vote per sweep, side and metre.
   Smooth with a 3 m Gaussian and separate peaks by at least 36 m. Require three
   sweeps and twelve returns within seven bins. Use the median along-track position
   of those returns. These peaks have no street names.
3. Read the 344 frozen street and park tiles from Gerardus. Use shared endpoints,
   exclude side branches and project nodes along each candidate section from its
   first turn. Pair peaks and nodes only when each is the other's nearest neighbour
   within 35 m. Take the nearest forward sweep for the observed crossing time.
   Unmatched nodes provide neither a time nor a constraint.

The first search required lateral ranges of 38 m on the approach and 55 m on Sunset,
with projection planes at 22 and 39 m and a 120 m maximum. It found 92 peaks, including
multiple candidates per Sunset block. With 22 approach checks and six Sunset checks the
extended fit gave median misses of 5.58 and 20.47 m. It missed Irving altogether.

On Sunset the scans showed substantial returns from frontages around 55–70 m away.
The second search raised the Sunset minimum to 80 m, moved its plane to 62 m and
raised the common maximum to 175 m. It also found 92 peaks. Before matching, we
required 1,000 contributing returns on each side. This dropped one-sided candidates
including Pacheco and Quintara. The final fit used 13 controls and 25 checks.
The settings and accepted cases changed together. The comparison cannot isolate the
effect of range alone.

The accepted Sunset openings were 20–29 m earlier along the path than predicted from
the MLK turn. That consistent difference deserves a check on the turn time and map
geometry. The search used the proposed streets and a distance gate. Although the checks
did not influence the optimisation, the associations and settings were explored on this
recording. The misses are conditional on those choices. No surveyed accuracy, building
placement or new [station match](route-station-checks.md) follows from them.

## Reproduction

Use the [previous station review](route-station-checks.md) and the hash list from
the [park search](route-park-check.md). The retained local directory is
`route-sunset-20261223`. Use a fresh destination on the attached volume. Python 3.12.13,
KISS-ICP 1.3.0, NumPy 2.4.6 and SciPy 1.17.1 produced the local reviews. The graph
runs in Captures. Choose each fit on the whole session and export the fitted route.

```sh
L=/Volumes/lidar
P=$(mktemp -d "$L/evidence/route-sunset-repeat.XXXXXX")
C=config/experiments/route-slam
T=tools/route-slam
F=$L/lidar/pcaps/s2/Captures
O=$L/evidence/route-anchor-20261223/angled.motion.json
N=$L/evidence/route-park-20261223/search/last.json
S=$L/evidence/route-stations-20261223/angled.stations.motion.json
python3 "$T/motion_review.py" "$C" "$F" "$P/angled.motion.json"
python3 "$T/crossing_rays.py" "$C/crossing-rays.json" "$F" "$O" "$P/openings.json"
python3 "$T/crossing_rays.py" "$C/crossing-deep.json" "$F" "$O" "$P/deep.json"
python3 "$T/sunset_crossings.py" "$C/sunset-crossings.json" "$L" "$N" "$O" "$S" \
  "$P/openings.json" "$P/shallow.motion.json"
python3 "$T/sunset_crossings.py" "$C/sunset-bilateral.json" "$L" "$N" \
  "$P/angled.motion.json" "$S" "$P/deep.json" "$P/angled.crossings.motion.json"
```

| [Recipe](../../../config/experiments/route-slam/) or receipt | SHA-256                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| `crossing-rays.json`                                         | `d2b17cbff3d0d72f5741e5136f1a84086a2f7613c025b405fd84af9d7f6a16b1` |
| `crossing-deep.json`                                         | `652951f9e24c1c12ce073a0f1a2a85f33c72b39ed338a30cd6439ef2fb44a170` |
| `sunset-crossings.json`                                      | `0dd9a2a057df0727bd2a21f2912d099ef1a7ae57144e486fae63b1618eef93e6` |
| `sunset-bilateral.json`                                      | `8b0fd165931e69325657cd1f3aaad63ae42c469ed756bde18c3b44a50791238b` |
| `park-check.json`                                            | `f61a6dbe75ae25ce237b3686dadfa59fec057874f635b6417c5c7499b7d732d5` |
| `anchor-fit.json`                                            | `17a1533f638f081966ab11d164d81263847a5ac709fea1ffdfedafafb9a6660e` |
| Station review                                               | `4ea528e0fedcbbc278b8d61ecf22773d5659e009185fa93b0e0fe1b8d74b2a88` |
| Fresh odometry                                               | `0988e358627b6b2458084a3b3e10efcbbe977ac16fadabb4b3b8a91447a68724` |
| Combined review served to Captures                           | `04022e791a61fc4269c540d0908ff0eef35682758c7400215fefde1d70f01a3d` |
| Four-control route export                                    | `e2c0704a183f80b6bae84935b9c3b5c35153b218705ea5eae7a6aa574a43d2d5` |
| Extended route export                                        | `c9bd156b008e0241dc50c552f649529d25c39bff7c7fbc25c49cda74ebd548f3` |
