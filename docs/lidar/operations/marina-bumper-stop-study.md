# Bumper-referenced speed at Marina–Broderick

Two previously reviewed stops show how much apparent motion remains in the tracker at rest.
A sensor-facing end estimate cut the residual speed before any zero-speed constraint. The two
passages through closest approach show why choosing a fresh nearest bumper each rotation
introduces a much larger velocity error.

## What the tracker reports

The original pre53 replay uses the L5 constant-velocity Kalman filter and supplies a distinct
centre for the published box. Its configured measurement path uses the L4 cluster representative
point. Each associated measurement corrects the state position and velocity through the Kalman gain.
The exported speed is the magnitude of the state velocity. The rendered box centre and dimensions
can move independently of that state. A shift in visible returns can move both estimates, but a
change in the box alone does not feed the velocity calculation.
[Measurement selection](../../../internal/lidar/l5tracks/measurement.go),
[filter update](../../../internal/lidar/l5tracks/tracking_update.go),
[speed accessor](../../../internal/lidar/l5tracks/tracking_metrics.go).

The stationary clock advances on an observed update when the state moves at or below 0.5 m/s
and stays within its drift allowance. It does not set the velocity to zero. The chart's three
rotations remain on the same tracker ID with zero misses. Small residual speeds can therefore
coexist with a continuous observed stop. [Stationary clock](../../../internal/lidar/l5tracks/stationary.go),
[Marina lane and stop review](survey-box-lifecycle-audit.md#marinabroderick-stop-continuity-and-lane-placement).

| Reviewed stop | Source frame | Capture time (s) | State range (m) | Estimated bumper midpoint range (m) | Recorded speed (mph) |
| ------------- | -----------: | ---------------: | --------------: | ----------------------------------: | -------------------: |
| 3p            |        12982 |        96.024229 |          26.123 |                              25.293 |                0.059 |
| 3p            |        12983 |        96.124279 |          26.135 |                              25.315 |                0.017 |
| 3p            |        12984 |        96.224206 |          26.138 |                              25.307 |                0.005 |
| 1cy           |        22970 |      1094.923605 |          15.778 |                              15.245 |                0.021 |
| 1cy           |        22971 |      1095.023672 |          15.779 |                              15.222 |                0.015 |
| 1cy           |        22972 |      1095.123801 |          15.780 |                              15.238 |                0.010 |

The bumper range includes the fitted longitudinal surface coordinate and the box's lateral midpoint.
The three ranges for each stop span under 2.4 cm. This is repeatability to within the measurement
resolution, rather than a claim that three LiDAR returns give identical distances. The current
Web export has different compact IDs from the historical lane review. This study joins the cases by
capture time, source frame and position. Current raw track suffixes are `bfd5be99` and `1c214ed580`.

## What changed in the measurement

The diagnostic fixes a longitudinal body axis and length from observed rotations preceding each
window. A sensor-facing end enters the estimate after three consecutive supported rotations.
A narrow strip near the centreline supplies returns for the end plane. The diagnostic takes the
median within 8 cm of the 95th percentile toward the sensor, requiring at least six plane returns
covering 35 cm across the body. The two lane-reviewed stops use a track-conditioned return gate.
The separately labelled distant stop and the two moving passages use revision 96 mask membership
joined by packet key and firing index. These masks are draft or tracker-assisted. The fitted end is a
return-derived bumper proxy, with no independent measurement of its absolute location.

The body reference is the fitted end coordinate minus the signed half-length. A five-rotation
trailing fit estimates longitudinal velocity in capture time. A separate continuity guard rejects
a same-end innovation over 18 cm plus 30% of predicted travel, using the previous tracker course
component as a coarse prediction. An unsupported rotation clears the speed window.

The stop constraint holds the median position once three consecutive bumper observations span
no more than 4 cm and the five-rotation fit is within 0.06 m/s of zero. It releases at more than
8 cm of measured displacement. At 10 Hz the three observations span about 0.2 s, and the five
observations span about 0.4 s. Equal range alone is insufficient near closest approach, where a
moving car can have very small range rate. The fit uses signed along-path displacement and
requires a visible end. A controlled 0.10 m/s creep remains moving under the same rule.

## Stop results

| Scored window (capture seconds) | Native / valid bumper rotations | Tracker RMS residual (mph) | Five-rotation box-centre fit (mph RMS) | Bumper fit before guards (mph RMS) | Bumper with guards (mph RMS) |
| ------------------------------- | ------------------------------: | -------------------------: | -------------------------------------: | ---------------------------------: | ---------------------------: |
| 3p, 95.7–96.7                   |                         10 / 10 |                      0.099 |                                  0.117 |                              0.047 |                        0.000 |
| 1cy, 1093.7–1095.4              |                         17 / 17 |                      0.122 |                                  0.027 |                              0.047 |                        0.000 |
| Draft distant stop, 77.8–80.1   |                          23 / 0 |                      0.100 |                                  0.073 |                                  — |                            — |

The unlatched bumper fit reduced RMS residual speed by 53% and 61% relative to the recorded
tracker. The equally smoothed box centre was steadier on the second car. The guards held the
bumper reference during both scored plateaux. The unlatched bumper positions cut the longitudinal
peak-to-peak spread from 7.7 to 3.6 cm on 3p and from 3.4 to 2.9 cm on 1cy. The constraint held
position through each scored plateau, then released at 96.824 and 1095.624 s. These window
measurements assess repeatability and departure timing. They do not provide physical error bounds
for the bumper midpoint or quantify lateral accuracy.

The 1cy approach exposed a same-end failure outside its scored plateau. Two rotations at 1092.623
and 1092.724 s jumped from the previous surface. Before the continuity guard, the five-rotation
fit reached 9.64 mph while the recorded tracker peaked at 3.13 mph in the approach excerpt.
The guard rejected those samples. Its speed output covered seven of 19 approach rotations
instead of 13 for the unguarded fit. This is a loss of coverage, and continuous output requires
the fallback state to be visible to downstream consumers.

The distant draft car ending `f2320d42` has tracked and packet-labelled returns at about 73 m.
None of the 23 scored rotations supported the tested bumper fit. The raw labels preserve the
body evidence for review even when the low central strip cannot identify an end.

## Passing the sensor

Taking a difference across the front-to-rear switch counts roughly a vehicle length as motion
in one rotation. Re-expressing both ends relative to the same body datum removes that step,
subject to the accuracy of the length estimate. The position test below uses the same recorded
boxes for both differences, which isolates the coordinate change.

| Passage                 | Box switch (source frame / seconds) | Naive difference at switch (mph) | Difference with body offset removed (mph) | Actual return-supported speed through switch                     |
| ----------------------- | ----------------------------------- | -------------------------------: | ----------------------------------------: | ---------------------------------------------------------------- |
| Southbound, `a1454642`  | 12197 / 17.524269                   |                           −98.81 |                                    +20.61 | Unavailable from 17.124 s until the rear fit resumed at 18.324 s |
| Northbound, `2cdf17462` | 12306 / 28.424132                   |                          −101.21 |                                     −1.16 | No qualifying speed in the 27.2–30.0 s scored window             |

The recorded tracker read 17.39 and 4.50 mph at those switches. The box-only comparison
shows the artificial jump from changing the point. Neither it nor the sparse return-derived
passage fits establishes moving-speed accuracy. On the southbound pass the front estimate was
supported at 17.024 s, the rear position qualified at 17.924 s, and the speed fit accumulated
five rear observations by 18.324 s. The northbound rear first qualified at 30.524 s. Each
tracker kept its source identity across the side-on interval.

## Tracker change to evaluate

1. Reuse the existing L5 near-edge observation and facet support for associated returns.
   Estimate the end plane and intersect it with a temporally stable body axis to obtain the
   bumper midpoint. Give partial width, occlusion and uncertain axis an uncertainty or an
   explicit unavailable state. A stable lateral midpoint needs its own evidence.
2. Maintain a single position and velocity for the body. Use the front or rear end as an
   observation of that state with a signed length offset. Hold the body length through the
   handoff and learn it only when the geometry supports it. Require sustained end evidence
   before re-admission. During a side-on gap keep the same track and carry the estimate with
   its support status. Leave coasted or ambiguous samples out of measured speed extrema.
3. Use an observed stationary constraint only when displacement and uncertainty support it.
   Expose source, stop confidence and uncertainty. Compute signed approach/recede rate by
   projecting the same body velocity onto the sensor line of sight. Use horizontal body velocity
   for road speed. A stop holds the trajectory and leaves on renewed motion without an ID reset.
4. Replay paired, checked-in tuning configurations across independent physical references and
   held-out sites. Score signed speed error, stationary position jitter, false zero during creep,
   stop-to-departure latency, heading and length error, end-handoff overshoot, valid-measurement
   coverage and track continuity. Include side-on moving vehicles, occlusion, sparse distant
   stops, reversals and turning vehicles before enabling the estimator beyond the Marina publication.

The production path is described in the [near-edge tracked-state plan](../../plans/lidar-near-edge-tracked-state-plan.md)
and the [state-estimation plan](../../plans/lidar-state-estimation-plan.md). This diagnostic does
not rerun or retune the pipeline. Its estimates are separate reads of the same frozen replay.

## Marina publication replay

The publication uses the opt-in [Marina profile](../../../config/profiles/marina-bumper-motion.json).
It adds the bumper estimate after association and the box update. The tracker retains its raw
positions, speed, lifecycle and observation support. The sensor-facing end contributes an observation
of one body centre, using the signed half-length along a stable axis. The lateral coordinate uses a
three-sample box-centre median. A box holds the supported stationary position until the measured end
moves by more than 8 cm along the axis or 12 cm across it. Side-on and lost observations clear
support. The same tracker ID can then reacquire an end and resume measured speed.

The Web replay uses the highest supported observed bumper speed across native rotations for an
eligible vehicle. A vehicle with no qualified bumper samples can use its highest observed tracker
speed. The replay records which estimate supplied the peak and gives coasted samples no vote.
The player uses the same part-local peak for the first and subsequent boxes. Its speed chart and
ribbon still use the sampled speeds, including an observed 0 mph during a supported stop.
The clean passage screen evaluates the observed span. It excludes interior support gaps
and retains terminal coast rows in the replay.

The replay retained 6,011 Web frames from 12,021 native rotations. It uses the same start,
duration and coordinate frame as the previous publication. The 308 vehicle peaks all agree with
the selected source's native-rotation maximum within the Web export's 0.01 m/s resolution.
Of these, 293 use supported bumper measurements and 15 use observed tracker fallback. As one
first-box check, track `1b` enters at 20.024 s with a 0 mph raw sample. Its box displays 29.23 mph
from that first appearance.

| Reviewed stop (new Web ID) | Supported zero / scored rotations | Tracker to bumper speed RMS (mph) | Raw to displayed box-centre span (cm) | Resumed measured motion (capture s) |
| -------------------------- | --------------------------------: | --------------------------------: | ------------------------------------: | ----------------------------------: |
| 3p (`3t`)                  |                           10 / 10 |                     0.099 → 0.000 |                            11.5 → 0.0 |                              96.824 |
| 1cy (`1ds`)                |                           17 / 17 |                     0.122 → 0.000 |                             2.8 → 0.0 |                            1095.624 |

Each stop stayed on one observed source ID through release. Box span is the largest pairwise
horizontal distance in the scored window. In the southbound passage, the same ID carried
22 supported observations over 32 rotations. The last supported incoming sample at 17.224 s had
a −3.68 m/s range rate. Support resumed at 18.324 s at +8.89 m/s, with no bumper velocity
reported through the side-on gap. The northbound ID had no qualifying bumper speed near its
28.424 s handoff and resumed support at 30.324 s. It had 14 supported observations over the 47
compared rotations.

The [existing identity review](marina-broderick-track-continuity-audit.md) follows the same
physical rows. All 14 source IDs used in its six merges and two exclusions were compared across
their full retained lifetimes using the capture clock, raw state, dimensions, heading, class and
coast flag. Three compact IDs needed a new binding, `2r` to `2s`, `3f` to `3g` and `s` to `t`.
Grandma's track `13` also matched throughout. The survey derives lane-aligned display yaw from
its own rows.

The captured PCAP SHA-256 is
`1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`.
The settled production replay recorded run `b3639a51-9d39-4b89-bdc8-1e56dbb69e24` from
producer `26909640aeba8adfd3c9bdf9a3ebb8b9ec8b4361`. The VRLOG header and index SHA-256 is
`a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4`. The checked-in profile
file SHA-256 is `f4aa6e7cee5462af1c7460f0f72b61a3d2269e9a64f7ec604ec7f452561b087f`.
The native execution tuning hash is
`sha256:f0ec48390e82b7e05ae3923c59a5578e89ae8922d4a037218aa853cc7734defe`.
The Web part was exported by `a2f7b2f5bb1f824fb4110d18a1ec7f228cd7d739` at stride two.

The release verifies repeatability on this recording. It contains no independent speed reference.
Near-end support varies with viewpoint, range and occlusion, so the estimator remains opt-in.

### Full-rate homepage replay

The homepage uses the same bumper recording at stride one. All 12,021 capture timestamps
matched the earlier homepage replay. The four opening cars, Grandma and every source used
in the reviewed joins and exclusions matched across their complete retained lifetimes by
timestamp, position, velocity, box dimensions, heading, class and coast flag. Their compact
IDs carried over. The separate track used in the homepage chart interaction fixture matched
the earlier `29` and is now `2a`.

The homepage charts use the observed samples from that full-rate replay. For the four opening
cars in order, the chart maxima are 31.60, 29.23, 21.09 and 31.20 mph. The full-rate timeline
supplies 293 supported bumper peaks and 15 observed tracker fallbacks. The original
`replay-source/stride-1` asset remains the frozen cadence comparison and the reference for
the survey's previously reviewed crossing callout.

## Reproduce

- **Source:** `20260902T1003_80858-12c_marina-broderick.pcapng`, captured in the native VRLOG
  at approximately 10 Hz. Its header plus index SHA-256 is
  `e8fad59d1262159ce3880b5efece6b9fe9763eecd1bbbf48820a51fae9e005d7`.
- **Producer:** `8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`, pre53. Frozen execution config
  SHA-256 `9cb609c6d0892d56cf9453a3b067897f03719107df055bfdeec4c11de6d01a4a`.
- **Membership:** stop-continuity pack digest
  `sha256:dadf8749601f98ebc49bfe9b47667e2579135dbfeff83e9c5957b07a6cc873bb`,
  label-set revision 96 with state
  `sha256:1750ea382a16135ca9d314a17604c1659e35945dca241cfd6b7311ab793738dc`.
- **Diagnostic:** [native trace and plot](../../../scripts/lidar_bumper_stop_study.py) and
  [synthetic controls](../../../scripts/test_lidar_bumper_stop_study.py). Use NumPy, matplotlib
  and protobuf 6.33.0. Keep the JSON and plot on the attached evidence volume.

```sh
protoc -I proto --include_imports --descriptor_set_out="$work/visualiser.fds" \
  proto/velocity_visualiser/v1/visualiser.proto
python scripts/lidar_bumper_stop_study.py "$source_vrlog" "$stop_continuity_pack" \
  "$work/visualiser.fds" "$work/native-trace.json" --plot "$work/marina-bumper-stop-study.png"
```
