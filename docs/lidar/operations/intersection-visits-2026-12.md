# What a pass or a minute at an intersection can tell us

Keep the capture sequence continuous. Treat each visit as a time window onto the measured street
geometry, with separate evidence for each approach. A short pass can show where a vehicle
was seen. A stable minute often gives enough context to see successive vehicles pass the
same line. Neither tells us what happened while the line was hidden.

- **Status:** Review on 16 December 2026, with a descriptive count from a fixed survey.
  The mobile export and metric extensions below are proposals.
- **Question:** Can one moving LiDAR put other vehicles on a map at the right time and
  support the same claims as a fixed roadside survey?
- **Scope:** Pandar40P, offline, LiDAR only. No new packet replay, perception settings,
  field calibration or public release. The archive volume was unavailable in this checkout.
- **Related:** [Route capture](../../plans/lidar-route-capture-plan.md),
  [sensor comparisons](../../research/lidar-traffic-sensor-comparisons.md) and
  [behaviour analytics](../../plans/lidar-behaviour-analytics-plan.md).

## What works

**Fixed surveys.** The [survey viewer][survey] already supports track playback and
directional speed comparisons. The [four-site reduction](following-corpus-four-sites-2026-11.md)
found 13,894 export samples with estimated following distances. Of 8,377 software tracks,
297 had an eligible minimum net time gap. That denominator includes tracks with no eligible
leader. The figures check data flow and coverage. Multiple tracks can describe one vehicle,
and the physical bumper positions still need independent checks.

**Moving sensor.** The [three September drives](route-slam-first-exports-2026-11.md)
produced timed returns. [Gerardus replayed the routes][routes]. Lombard–Laguna to
Columbus–North Point failed both parked fits. Marina to Lombard–Laguna passed a parked fit
but failed the independent terrain match. Broadway–Franklin to Laguna–Eddy had one anchor.
Forward and reverse odometry disagreed by 15.12 m over 2.64 km there. A [later control][control]
found the placed road 96.31 m above the local reference at 90 s. That is a vertical discrepancy.
Neither number estimates vehicle speed error. They rule out assuming lane-level placement
along the drive. The [route debugger][debugger] displays sensor paths and alignment checks.

**Tracking through motion.** The newer [offline replay][replay] transforms each return at
its acquisition time, tests foreground against separately reviewed stationary returns and
tracks centres in a common local frame. It needs evidence that the space occupied by a
candidate was previously clear. A separately observed quiet period can supply this evidence
with one sensor. A single pass through unfamiliar traffic may supply very little.

On the Scott at Clay disturbance, 251 of 490 rotations passed the timing and pose gates,
including 38 of 115 in the hold around the bump. These are rotations admitted to tracking.
The only demonstrated continuity through a bump in that report is a two-object simulation.
Scott was a disturbed roadside recording. The three drives were vehicle-mounted. None
establishes backpack accuracy.

The [motion output][output] contains session seconds, gaps and observed track ID, `x_m`,
`y_m`, `speed_mps`. The code computes speed from VX and VY and discards the components.
It also omits vehicle class and body endpoints. The fixed survey example below uses an earlier
revision. The motion implementation is pinned to `d44b70e5`.

## What a shorter view loses

At Columbus and Broadway I counted track crossings of one line on the north-westbound
Columbus approach, in the same 25 minutes of fixed observations. I split each minute into
six non-overlapping ten-second windows. I kept only intervals between successive crossings
in the same inferred lane and the same window.

| Window | Windows | Empty | Crossings per window, median (range) | Windows with a same-lane interval | Intervals | Intervals under 2.5 s |
| ------ | ------: | ----: | ------------------------------------ | --------------------------------: | --------: | --------------------: |
| 10 s   |     150 |    97 | 0 (0–3)                              |                                13 |        15 |                     6 |
| 60 s   |      25 |     1 | 3 (0–7)                              |                                18 |        37 |                     6 |

Both cuts contain **74 crossings**. Cutting at ten seconds loses 22 of the 37 intervals,
all relatively long in this example. The fraction under 2.5 s changes from 6/37 to 6/15
without changing a single vehicle observation. This is a reason to preserve continuity
through file boundaries and report truncated groups at visit boundaries. It also shows why
selecting only short visits with two sightings can exaggerate apparent grouping.

These are intervals between exported track positions crossing a line. A track centre can
shift as different faces become visible. A front-bumper headway requires a supported front.
The windows used full-record tracking and selection, so the ten-second slice benefits from
context outside it. A moving viewpoint adds changing visibility, observer motion and drift.
This example isolates time cropping only. It describes one survey, with no inference
about typical flow, true platoon sizes or the detection rate of a walking rig.

### How to reproduce the count

Use checkout `3b33542c221827dcd95bbe30b270190e3e7bb3e2`, the [counting-line reader][reader],
the [static parts][parts] and the [export header][header]. The part directory has Git tree
`3a6114f4112d96e53fef7bed46b7f4a745ba3923`, build `0.5.1-pre52`, stride 2, 10,165 frames.
The header pins the source VRLOG, build and tuning hashes. The
[earlier headway report](sumo-columbus-broadway-headways-2026-10.md) used a different
export. I reused its line and direction as a diagnostic and did not refit the lanes.

1. Call `load("columbus-broadway")`, then `vehicles(tracks)` and
   `heading_to(vehicles, 103.3)`. This selects 125 of 832 motion-selected tracks
   from 8,994 IDs. Call `crossings(selected, -2, 103.3, -3.6, static)`. The first
   forward crossing is interpolated. The reader drops one same-lane repeat within
   0.8 s, leaving 91 candidates in eight static parts. Both interpolation samples
   were inside the same part for all 91, at most 0.201 s apart.
2. Clip each part to the export duration. From its clipped start take successive whole
   minutes, discarding the incomplete tail of each part. Use start-inclusive, end-exclusive
   intervals. This excludes 17 crossings. Keep windows with zero crossings.
3. Within each window, sort by lane and time. Difference successive times within each
   lane. Count differences strictly below 2.5 s. Repeat within each sixth of each minute.
   A second calculation from the exported positions checked all 91 crossing times and
   lane assignments and reproduced both rows by integer time binning.

## Proposed local replay and export

The [recording and export plan](../../plans/lidar-track-projection-plan.md) defines the
proposed common storage contract. The [admin browser](../../plans/lidar-track-browser-plan.md)
would apply these visit boundaries to track and interaction metrics.

Use the [platform vocabulary](../../platform/PLATFORM.md#platform-vocabulary). The scene is
physical geometry. A visit is a selection within a survey. Reuse the clip and run references
and store the following relationships in the local SQLite index. Keep the capture sequence and
its evidence [on the attached volume](../../platform/operations/local-evidence-storage.md).

| Record                   | What to retain                                                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Place and scene revision | Stable intersection ID, approaches, observed or inferred boundaries, directed counting lines, units, local frame, registration, uncertainty and geometry validity dates. Allow an unplaced local frame.                  |
| Source and run           | Ordered packet-file hashes and ranges, deployment, acquisition clock and breaks, pose series and validity, stationary reference, software, tuning and geometry digests. Keep the operator path private.                  |
| Visit                    | Source interval `[start, end)`, intersection if placed, approach, pause and departure intervals, motion state, per-approach visibility and rejection reasons. Keep overlapping visits as references to the same samples. |
| Track estimate           | Original rotation, elapsed time, run-local track ID, revision, centre, planar velocity in m/s, uncertainty, class and support for each body endpoint. Preserve explicit gaps.                                            |
| Summary                  | Metric version, eligible seconds, observed passages or pairs, unknown seconds by cause, clipped encounters, counts and uncertainty. Deduplicate by source event and line across overlapping clips and processing runs.   |

For a private viewer export, use a versioned manifest referencing a geometry revision and
time-indexed chunks of track estimates. Keep the capture epoch as integer nanoseconds and
give the browser relative microseconds. Index by time for seeking. A chunk boundary must
never reset a track or split a following interval. Each visit selects one analysis revision.
Keep the source references so a revised pose can invalidate its dependent estimates.

For example, a pass on Tuesday and a stop on Friday can use the same intersection ID.
Friday's approach, stable minute and departure share one timeline. Save visible seconds
separately for each line. If a bus hides one line for 20 s of an otherwise supported
minute, that line contributes 40 s in two or fewer continuous stretches. Never count the
hidden 20 s as a break between platoons. Tuesday's traffic stays on Tuesday's timeline.

1. **Find visits from what the LiDAR can see.** Start when a relevant approach becomes
   observable, even before the rig enters the junction. Preserve context either side for
   tracking. A dwell needs evidence of a stable pose against static surfaces. The default
   [splitter][splitter] requires 60 s of stability to declare static. A minute-long pause
   can therefore disappear from a static-only inventory. Examine the continuous motion
   record as well. Protect stopped traffic from becoming part of a new background.
2. **Draw in local metres first.** At the replay cursor use the observed position and
   velocity at that time. A one-second velocity arrow has length equal to speed in m/s
   on a metre grid. Rotate both vectors into the reviewed street frame, translating the
   position only. Hide direction near zero and break trails at unsupported times. Keep
   stale, predicted or unclassified observations distinguishable. Never turn a map
   alignment correction into an apparent burst of acceleration.
3. **Require independent placement checks before drawing over streets.** Check unused
   static surfaces along the visit and compare lateral error with lane separation.
   Withhold lane assignment where more than one lane fits. A second visit can improve
   the geometry. Only concurrent, time-aligned observations can check the same passage.
4. **Separate private replay from sharing.** Retain exact times locally. For the
   [mobile publication policy][privacy], release only approved geometry and aggregate
   statistics with time bands, coverage and method after [publication review][purpose].
   Suppress sparse cells, precise trajectories, raw returns, exact visit times and
   linkable IDs. Never join a person's or vehicle's identity across visits.

## What to measure first

- **Speed and passage.** Show local speed estimates for supported tracks. At reviewed
  lines record direction, time and crossing speed. Report speed by distance to the
  crossing separately. For p85 or p98 take one maximum per eligible transit in the
  stated band, then compute across transits. Short visits should show sample size and
  visible seconds. Withhold population claims when support is thin or directionally biased.
- **Platoon size.** Group successive same-lane front crossings at a common line using
  a declared headway threshold. Start with the earlier 2.5 s convention and test
  sensitivity. Require clear observation on both sides of the group. Label a clipped
  group as partial and split at blind intervals. Separate queue discharge from arrivals.
- **Coherence.** Over common observed seconds report the spread of road-aligned speeds,
  change in adjacent gaps and fraction of initial neighbour pairs still adjacent at a
  stated later time. Show how many pairs remained observable. Exclude lost tracks from
  the separation count. Equal speeds at one instant are weak evidence for a lasting group.
- **Following.** Project leader rear and follower front onto the same path. Divide their
  positive separation by follower speed above the speed floor for net time gap. Show
  standing spacing separately. Mask ambiguous leaders, missing endpoints and coasting.
  Count supported pair-seconds. A short gap alone says nothing about closing speed.
- **Lateral movement.** Start with lateral variation around a smoothed path and its
  uncertainty. Reserve lane changes for continuous observations with credible lane
  boundaries and sustained occupancy before and after. Review repeated reversals
  separately from turns, merges, obstacle avoidance and pose wobble. Report observed
  movements and changes in surrounding gaps without assigning intent.

## First acceptance check

Use one reviewed fixed survey as a zero-motion control. Separate the stationary reference
from scored traffic. Run the same returns through fixed tracking, motion tracking with
identity poses, then motion tracking with estimated poses. Compare speeds on matched
passages, lost and extra tracks, visible seconds and residual motion of held-out surfaces.
Repeat on a short window near the Laguna–Eddy anchor only if local controls and timing
pass. Keep the remainder of Broadway in local coordinates. Before sharing mobile speeds
or gaps, check physical references independently. Agreement between two estimates from
one file cannot establish absolute speed error.

[survey]: https://github.com/banshee-data/velocity.report/pull/1398
[routes]: https://github.com/banshee-data/gerardus/pull/246
[control]: https://github.com/banshee-data/gerardus/pull/251
[debugger]: https://github.com/banshee-data/velocity.report/pull/1378
[replay]: https://github.com/banshee-data/velocity.report/blob/d44b70e5c6477920dfcefb4364c7e08a69d06a99/docs/lidar/operations/offline-motion-tracking.md
[output]: https://github.com/banshee-data/velocity.report/blob/d44b70e5c6477920dfcefb4364c7e08a69d06a99/internal/lidar/motiontrack/replay.go
[reader]: ../../../tools/sumo/lidar-counting-line.py
[parts]: ../../../tools/s2-archive/site-index.json
[header]: ../../../public_html/src/scenes/columbus-broadway/assets/part-000/header.json
[splitter]: ../../../internal/lidar/pcapsplit/timeline.go
[privacy]: ../../plans/lidar-route-capture-plan.md#privacy
[purpose]: ../../geometry-priors-data-purpose.md#publication-checklist
