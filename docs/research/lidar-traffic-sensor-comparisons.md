# What can one LiDAR tell us about traffic, and what does a second view buy?

With one Pandar40P, **compare processing methods on the same returns**. First measure what a
stationary sensor reports when we know its motion is zero. Then let the same unit move and
ask whether unused parts of the street still appear stationary. A vehicle that passed yesterday
cannot supply today's reference speed. A second LiDAR earns its place when it sees something
the first missed, or when it supplies a check the estimator has never seen.

- **Status:** Research proposal. No field measurements or algorithm adoption.
- **Scope:** Range and intensity from spinning time-of-flight LiDAR, native acquisition times,
  no IMU, camera, radar, GNSS pose, surveyed map or external vehicle telemetry assumed.
- **Related:** [Backpack landscape](backpack-lidar-traffic-landscape.md),
  [search record][search],
  [intersection visit evidence](../lidar/operations/intersection-visits-2026-12.md),
  [route plan](../plans/lidar-route-capture-plan.md) and
  [L7 plan](../plans/lidar-l7-scene-plan.md).

## Evidence

The strongest direct evidence for the existing hardware is a stationary Pandar40P speed
study. Wearable studies measure the path of the sensor. Concurrent roadside studies measure
visibility, detection, tracking and, in a few cases, speed. The table summarises what those
results justify testing here. The numerical results and their limits follow each design.

| Recording                 | What to compare                                                                                                                     | Strongest useful output under these assumptions                                                                                                 | What remains unknown                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| One, rigidly fixed        | Existing stack, edge matching and crossing times on the same passes. Unlock the pose solver on the same data as a negative control. | Counts at a section, passage times, visible 3D tracks, estimates of speed and supported gaps in a local frame.                                  | Vehicles hidden throughout, unseen bumpers and absolute speed bias.                     |
| One, worn                 | Same walk with a frozen starting map, odometry alone and the two combined. Hold back the return to the start.                       | Ego motion where static structure constrains it, stop-based observations, local moving tracks, relative separation and conditional road speeds. | Common drift during lost support, true shake spectrum and per-vehicle speed error.      |
| Several, all fixed        | A alone, B alone, separately associated observations, then fusion. Repeat leaving one sensor out.                                   | Same-pass disagreement, opposite faces, fewer blind intervals, longer tracks and potentially better counts.                                     | Which view is right on a disagreement, common errors and targets hidden from all views. |
| Fixed and moving together | Fixed alone, mobile alone, mobile using only the fixed map, then both live views.                                                   | Separate gains from a better pose and from new traffic observations. Check the moving rig itself where visible.                                 | Accuracy outside the overlap and errors shared through maps, clocks or calibration.     |

Three different things can serve as a reference. A **coordinate frame** tells us where a return
is. Choose the first stable scan as the local origin. A **clock** lets us compare events. One
stream needs reliable elapsed time. Two streams need a relation between their clocks to compare
instantaneous states. **Independent evidence** tells us how wrong an estimate is. Sharing a map
and a clock makes a comparison possible. It supplies no independent vehicle speed.

## 1. One stationary LiDAR

Start with a rigid tripod at roughly the intended wearable height, a quiet interval and a
straight section with good visibility. Record the angle, height, scan mode and self-occlusion.
Preserve packets even when the detector falls behind. Repeat near a junction with queues and
partial views. An elevated mounting is a separate experiment because it changes the surfaces
and rings visible on a vehicle.

**Establish a control on the actual traffic.** Run the current L3 polar background, L4 clusters
and L5 tracker with fixed pose. On the identical log, run the mobile foreground and tracker
with pose fixed to identity. Finally, keep that mobile pipeline and let it infer all six pose
coordinates without a zero-motion constraint. The first comparison isolates the cost of replacing
the foreground and tracker. The second isolates the cost of estimating motion unnecessarily. A bus
filling the view is especially revealing. Record apparent sensor travel, spurious motion of
held-out structures, dropped tracks and changes in speed for the same pass. Independently mark
mount nudges and exclude them from the zero-motion control.

**Obtain two speed estimates from different observations.** Define two narrow transverse
sections fixed in the street frame. Use the same physical feature, for example the leading
edge, crossing each one. Estimate the crossing interval directly from timed raw returns in the
two strips, checking the intervening path and identity by review. Fit a trajectory to observations
outside those strips. Compare its mean progress over the same interval with the crossing estimate.
For a straight pass at constant heading, with path distance D between sections and crossing times
t₁ and t₂, the strip estimate is D / (t₂ − t₁). A changing orientation, a lane change, a curved
path or an uncertain leading edge can break the correspondence. Flag these separately.

For example, 20 m in 1.50 s gives 13.33 m/s. If the only evidence brackets each crossing to
±0.05 s and the distance is exact, the extreme speeds are 20/1.60 to 20/1.40, or **12.50 to
14.29 m/s**. Propagate the actual brackets and path uncertainty. A finely interpolated timestamp
does not create a new observation. This measures an interval mean. A peak over the whole track
and a single instantaneous speed answer different questions. Both methods share range scale,
clock rate and some visibility errors. Report their difference as a consistency check.

**Try these changes one at a time.**

1. Compare the existing adaptive grid with a frozen quiet-period background. Where vegetation
   or fence gaps give multiple ranges, test a beam-wise Gaussian mixture. Where the rays shift
   slightly, try a 3D grid of spatial distributions. Score false foreground on static surfaces,
   recall on reviewed visible road users, stopped vehicles absorbed and time to recover.
2. Freeze cluster membership and associations. Compare the current body anchor, a centroid
   diagnostic and a fitted rectangle with corresponding edges. Carry a stable corner through
   view changes only when supported. Also test a persistent distribution over body dimensions.
   A flat side constrains distance normal to the side well. Sliding along a uniform side may
   leave exactly the same fit. Withhold longitudinal updates when the ends disappear.
3. For two visible vehicles record front-to-front passage time at one section separately from
   simultaneous bumper separation along a shared path. The project's
   [net time gap](../plans/lidar-behaviour-analytics-plan.md#83-following-behaviour) divides
   the latter by supported follower speed above its floor. Count unsupported pairs and intervals.

### Evidence for the fixed case

- [Hong and Park, 2026, §§ 3–4 and Tables 4–6](https://www.mdpi.com/2076-3417/16/5/2513)
  are the closest hardware match. A **single Pandar40P** at about 6 m fed background removal,
  DBSCAN and Hungarian assignment. They fitted rectangles and aligned two representative points
  across frames. Straight-run mean absolute errors against the car's CAN speed ranged from
  0.76 to 1.38 km/h, rounded from Table 4. On the turn the error was 1.04 km/h versus 1.42
  for the centroid. Each speed setting had one run, up to two other vehicles and continuous
  coverage by at least two rings in the scored region. At 70 km/h the error was 0.98 km/h
  against CAN and 3.11 against differentiated RTK. Even the choice of reference mattered.
- [Schäfer et al., § 6](https://arxiv.org/abs/2509.20009) used a Bayesian dimension grid and
  a state filter. Across 19 test-vehicle passes, the reported 0.52 m position and 0.46 m
  dimension RMSE were coupled by the box centre. Shaking the mount produced vegetation false
  positives. Look for the same failure before increasing the complexity of the motion model.
- [Iglesias et al., ICVES 2025, §§ 3–4](https://arxiv.org/abs/2510.22390) test spatial Gaussian
  background cells on RCooper, including a need for background-only training scans.
  [Baumann et al., 2026](https://arxiv.org/abs/2608.14868) compare statistical models per beam.
  Both evaluate segmentation. A clean foreground can still have a sliding vehicle centre.
- [MR-LiDAR, Cui et al., 2026, §§ III–V](https://arxiv.org/abs/2605.24777) used four sensors
  sequentially on the same 1.5 m bracket, with controlled repeated passes, and a separate
  1.5 versus 2.5 m comparison. Count beams intersecting the target, measure occlusion and
  stratify by distance. This is a useful design for one recorder and changing configurations.

## 2. One LiDAR in motion

**Carry the static scene forward.** In one uninterrupted recording, start on the tripod, move
the rig, stand still while wearing it, walk out and back with pauses and turns, then place the
rig on a stable support again. Mark the handling intervals. Recover the transform after each
lift from overlapping geometry or start a new local frame. A tripod position does not transfer
through a change of mount. Revisit the first scene from a different angle. Repeat with the
sensor worn throughout to separate handling from walking. Log the fixed intervals independently
of the estimated trajectory. A stationary wearer can sway.

On a short walk, **localise against a frozen stop map** made from the initial quiet interval.
This avoids map updates during the traffic encounter. Compare with **rolling odometry** and
with a third method that adds verified stop-map matches where available. Reserve entire poles,
corners and facade sectors for scoring. Put their initial returns in a separate scoring map.
Exclude them from registration, map updates and loop detection.
Hold out the final revisit until after scoring drift. A later loop-corrected replay is a
separate result. A single sensor can collect several static anchor maps on different visits,
with a new alignment and change check each time.

### What survives a poor pose

For a physical point measured at time t, let p be its sensor coordinate, R the sensor rotation
and s the sensor position. Its local world coordinate is x = R p + s. Then

```text
world velocity = sensor velocity + angular velocity × (R p) + R dp/dt
x₂ − x₁       = R (p₂ − p₁)                       at a common instant
|x₂ − x₁|     = |p₂ − p₁|
```

If the pack walks forward at 1.5 m/s and a vehicle moves in the same direction at 13.5 m/s,
a straight, aligned, purely translating sensor sees 12 m/s relative motion. No object tracker
can recover the missing 1.5 m/s from that vehicle alone. Static returns constrain it. A road and
one long parallel wall can still leave along-road translation weak. A second moving vehicle by
itself does not resolve the common velocity.

Two simultaneously observed points have a separation independent of common rigid pose. Its
rate of change also survives common motion if the same points remain identifiable. This makes
**pair separation and closing rate** valuable diagnostics during a walk. Two ranges from the
sensor alone do not give that separation. Use the 3D coordinates. A rotating head sees the
vehicles at different times, so align observations to a common instant with bounded uncertainty.
At 15 m/s, a 40 ms skew alone can move a feature 0.60 m. A changing visible face, a bend,
a poor road tangent or different pose errors at the two acquisition times break the simple
cancellation. Euclidean separation alone establishes neither a bumper gap along a path nor net
time gap. Keep these diagnostics separate from reportable following measurements.

### A local speed check without a route trajectory

Try a smaller estimation problem on a straight stretch. This is a proposed geometric check.
Pick two persistent landmarks A and B whose connecting line follows the road, such as the bases
of two poles on the same straight kerb. Fit their axes and common ground intersections, so each
observation refers to the same physical points. The nearest returns on the poles will change
as the wearer walks. Track a consistent vehicle feature P. At each epoch, express all three
in the same instantaneous sensor frame, with a short local deskew if necessary.

```text
D = |B − A|                     u = (B − A) / D
s(P) = (P − A) · u               projected distance along the landmark baseline
v_parallel ≈ [s(P₂) − s(P₁)] / (t₂ − t₁)
```

A common translation cancels in each difference. A common rotation preserves the dot product,
even if that rotation changes between epochs. For example, let the pole coordinates along the
sensor axis start at 0 and 20 m, with the vehicle feature at 5 m. One second later the poles
are at −1.5 and 18.5 m and the feature at 15.5 m. The feature advanced 10.5 m in sensor
coordinates and **12 m relative to the street**. No accumulated route pose enters this estimate.

Fit a robust slope over multiple observations. Check that D stays constant within uncertainty.
Use a long, well-resolved baseline because endpoint error rotates a short axis easily. Reject
swapped landmarks, occlusion, a changed vehicle anchor or excessive within-sweep time spread.
The method estimates a component of velocity. A bend or a misaligned baseline changes its
meaning. Compare it with the full estimator projected onto the same axis over the same interval,
with A and B excluded from that estimator. Shared point timing, deskew or vehicle observations
still limit independence. This check can also compare separate days using the same road axis,
but only concurrent, matched passes support a comparison for an individual vehicle.

### Separate shake, pose and tracking

| Same observations, one change                                                                                               | Readout                                                                                                                                        | Interpretation                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Apply a known time-varying inverse pose to the stationary log at each return time, then estimate and undo it                | Recovered motion, incremental speed change per original pass, lost detections and gate responses by frequency and range                        | A paired test of transforms and motion sensitivity. The original rays, incidence, shadows and sampling persist.    |
| Render a timed scan of simple synthetic surfaces and rigid moving boxes with known paths, occlusion, drops and clock faults | Recovery error, false acceptance, visible-target recall and retained intervals                                                                 | A physical sampling model under declared assumptions. Keep synthetic accuracy separate from field evidence.        |
| Replay a real walk with no correction, centred two-pass deskew, fixed-lag smoothing and a continuous-time alternative       | Unused surface displacement and apparent velocity by direction, stop drift, start-return misclosure, rank, repeated track coverage and latency | Which model explains unseen static observations at equal coverage. No ground-truth shake or vehicle speed follows. |
| Freeze the pose and vary foreground or tracking, then rerun end to end                                                      | Edge versus centre shifts, held-out return prediction, lost identities, unsupported time                                                       | Whether the remaining error follows geometry, association or ego motion.                                           |

Perturb the calibrated sensor coordinates before deskew. Preserve ring, time and ray provenance,
and use a test interface that accepts transformed coordinates. Feeding altered XYZ back as if
they were native beams would invalidate a polar background test. For realistic resampling use
the synthetic arm. For real walks, score signed point-to-plane errors and their change over time
on surfaces with different normals. Record missing correspondences and shadowed intervals.
A wall parallel to travel can look perfect during longitudinal drift. Test the return position
before aligning it to the answer. Treat frame-rate shake spectra as estimator output.

### Candidate algorithms for motion

- Start with the [route two-pass baseline](lidar-route-slam-oracle-comparison.md), then compare
  [FORM and RESPLE](backpack-lidar-traffic-landscape.md#evidence) using the same point times
  and static masks. Prefer a more complex trajectory only where it predicts held-out surfaces
  better without suppressing hard intervals. Compare causal and retrospective outputs separately.
- [GeLiFiSH, 2026, §§ III–IV](https://arxiv.org/abs/2611.30402) tests persistence by sequential
  likelihood updates, with ground and moving-point removal. Use persistent landmarks during
  repeated stops. Its use of ground-truth poses in key tests makes estimated-pose replay essential.
  [LoRa-MOS, 2026](https://arxiv.org/abs/2612.10538) couples logarithmic bird's-eye bins with a
  range-view branch. Consider it when distant movers are misclassified as static. It requires
  training and pose alignment. Evaluate near and far movers separately.
- [ICP-Flow, 2024, § 3](https://arxiv.org/abs/2402.17351) clusters two ego-aligned sweeps and
  initialises rigid cluster alignment with a displacement histogram. Compare with edge matching
  when corners disappear. Its supplied ego transform can be replaced by LiDAR odometry.
  [Cellina et al., 2025](https://arxiv.org/abs/2501.14502) offer multiple L-shape hypotheses
  and variable-step tracking. Their racing platform uses known vehicle geometry and RTK/IMU ego
  pose. Transfer the association and shape ideas only.
- [Gupta et al., 2026, § IV-C](https://arxiv.org/abs/2607.13516) compare revisits with fixed
  point correspondences across competing solutions. They have reference loop pairs. Here an
  operator can preselect distinctive stable surfaces before comparing solutions, with weaker
  evidence. [Uni-Mapper, Kang et al., 2025](https://arxiv.org/abs/2507.20538) uses dynamic
  filtering, cross-session descriptors and pose graphs. It needs initial scans and poses.
  Use its approach to join stop maps after verifying overlap, independently of traffic identity.

## 3. Several fixed LiDARs recording together

Place A where it performs best alone. Put B where it can see past the most frequent obstruction,
for example diagonally across the junction or farther along the approach. Retain shared views
of several well-separated static features and a stretch of traffic. A second unit beside A
mostly tests repeatability and density. An offset view can reveal the far side of a queue,
help distinguish two adjacent vehicles or see the hidden end of a long body. If the problem
is early loss of a track, optimise for usable seconds of overlap and coverage down the road.

### Establish a common frame and time from local evidence

1. **Geometry first.** Build quiet static clouds separately. Use A as origin, propose rigid
   alignments from distinctive corners, poles and differently oriented surfaces, then refine
   with robust generalised ICP. Reject repetitive solutions and check on different surfaces
   at the ranges of interest. With three or more units, test transform cycles and leave out
   whole links. Fix the transform until a mounting change is detected. No surveyed coordinates
   are required for local overlap.
2. **Time separately.** Static walls carry no clock-offset information. With free-running
   clocks, pair distinctive shared events such as a deliberately moved board that pauses and
   changes direction at irregular intervals in a safe area. Use events spanning the recording
   to fit t_A = a t_B + b per continuous clock segment. Hold out other events near the beginning
   and end. Bound the acquisition instant by actual beam times. Restart after clock jumps.
   Shared timing hardware, if available, still needs an acquisition check on each head.
3. **Test ambiguity.** A vehicle at constant velocity v makes a time shift δt resemble a
   translation v δt along the road. Repeated identical traffic patterns admit several lags.
   Use independent static alignment plus turns, stops or varied speeds. Traffic-derived
   calibration needs separate calibration and evaluation passes. If the offset or alignment
   remains ambiguous, keep independent views. With only spatial alignment, compare maps.
   With only temporal alignment, compare independently recognisable events or passage intervals.
   Without either, compare coverage profiles separately and do not add overlapping counts.

   One useful exception to needing an offset is an independently identifiable test pass across
   the same two physical sections. Each head can measure its own elapsed crossing time.
   A constant clock offset cancels in each interval. Check the two clock rates and event
   correspondence. This cannot synchronise the two point streams.

4. **Check the scale of the error.** At 15 m/s, 20 ms gives a 0.30 m along-track displacement.
   A 20 ppm relative drift contributes 24 ms over 20 minutes, another 0.36 m if uncorrected.
   A 0.2° yaw error at 50 m gives about 0.17 m transversely. These are separate illustrative
   sensitivities. Derive allowable errors from the intended task and range. Packet arrival
   order, equal frame indices and matched revolution rates cannot establish simultaneity.
   See the [Pandar40P timing design](../lidar/architecture/portable-capture-timing.md).

### Compare views before combining them

Keep A-only and B-only estimates intact. On the same traffic, classify each reviewed event as
visible to both, only A, only B or ambiguous. Where possible identify a single physical edge
and the time it crosses the same road section. Otherwise compare the same body anchor, path and
time window. Opposite views can see opposite bumpers. Aligning the two visible centroids can
move a track by metres or create two false tracks.

Test these in order, using the same offline resources and reporting costs separately.

- **Track association across views.** Transform local estimates to A and predict to their
  observation times. Gate on position uncertainty, path, direction, extent and visibility.
  Keep ambiguous matches separate. Use one episode ID for a supported continuous encounter
  and count each pass once. Test an explicit handoff with both views, then mask the overlap
  to measure false joins. Never link across visits.
- **Combine timed observations.** For an agreed identity, fit one trajectory and body to
  the separately timestamped visible faces. Maintain separate rays and origins for occlusion.
  An unseen region behind a truck supplies no free-space vote. Carry shared pose and clock
  uncertainty. If only track estimates remain with unknown cross-correlation, compare a
  conservative covariance-intersection estimate with selecting one supported view. Both
  estimates must describe the same state at the same time with credible covariance. Neither
  approach repairs bias or a wrong association.
- **Combine points before detection as an offline comparison.** Correct acquisition times,
  move supported dynamic points to a common time or use a time-aware likelihood, and retain
  sensor IDs. Test whether extra points rescue sparse riders that neither view detected alone.
  A strict late merge cannot do that. Check ghost objects, duplicate births and merged adjacent
  targets. Early fusion here is a research comparison outside the planned L7 interface.

For a third sensor C, compare A+B predictions with **withheld C returns**, then rotate the
held-out sensor. Predict which surfaces C should see, accounting for occlusion and time.
With two sensors use the same principle by predicting B from A and reversing roles, or reserve
sectors and time blocks before fusion. Never score a fused result against an input as though the
input were independent. For matched scalar estimates A and B, the variance of their difference
is Var(A) + Var(B) − 2 Cov(A,B). Shared biases disappear from the difference. A third view adds
checks, especially under occlusion, but does not establish absolute truth.

### Evidence for multiple fixed views

- [Multi-LiCa, MFI 2024, January 2025 preprint](https://arxiv.org/abs/2501.11088) uses local
  geometric features, robust coarse alignment and generalised ICP over connected overlaps.
  The EDGAR comparison used static captures on a rigid rig. Transfer to separated roadside
  heads needs testing under viewpoint changes. [TrajMatch, 2023](https://arxiv.org/abs/2302.02157)
  estimates pose and time offset from common trajectories. Its sub-2 ms result is from the
  simulated offset sweep. Table IV includes real translation components up to 19.3 cm.
  Treat trajectory matching as a fallback and test clock drift separately.
- [Kloeker et al., 2020, §§ III–IV, Tables III–IV](https://arxiv.org/abs/2006.12140) compare
  **one view with four fixed OS1-64s** at 20 Hz and 2 m on a test crossing. Real vehicle
  position deviation fell from 0.97 to 0.65 m, velocity deviation from 0.57 to 0.50 m/s.
  For vulnerable road users the respective changes were 0.80 to 0.29 m and 0.28 to 0.12 m/s.
  The study used a drone reference, smoothed trajectories longer than 10 m and over 50 frames,
  two cars, two cyclists and two pedestrians. The eight-head results are simulated. The modest
  vehicle velocity gain argues for measuring coverage and speed separately.
- [Nayak et al., 2025, Figs. 2–4 and limitations](https://arxiv.org/abs/2507.13073) placed
  two OS1-128s on opposite corners, then counted by ingress and egress zones. Their concurrent
  inference and logging reduced stored 10 Hz data to 3–5 Hz. Test capture throughput first.
  [Kim, 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13568145/) studies crosstalk on a
  multi-LiDAR vehicle. Compare A alone firing with A and B firing on a quiet scene. Software
  removal of B's packets cannot test optical interference.
- [SA-ZTrack, Yang et al., 2026, §§ 2–3](https://pmc.ncbi.nlm.nih.gov/articles/PMC13862046/)
  uses seven fixed sensors at each of two sites, surveyed alignment and a common clock. The
  tracker varies association and track lifetime between parking and driving zones. Test queue
  and through-lane rules on frozen detections. Its shared detector comparison isolates tracking,
  with no single-versus-seven estimate.
- [CDKF-Track, 2026, Table II](https://arxiv.org/abs/2609.25668) shows the value of removing
  redundant detections before association in a two-vehicle dataset. Try the clustering step
  separately from learned filtering and smoothing. Challenge it with adjacent bicycles.
  [Entropy-guided visibility, 2025](https://arxiv.org/abs/2504.06772) and
  [RSLaA, 2026](https://arxiv.org/abs/2611.29294) rank placements using traffic occupancy and
  visibility in simulation. Use them to shortlist a second position, then measure its unique
  contribution and check for blind areas absent from the first sensor's occupancy history.

## 4. Fixed and moving LiDARs recording together

**The fixed sensor can play three different roles.** It can provide only a static map, make a
separate traffic estimate, or contribute to the joint tracker. Record once, then change its role
in replay. The transform from backpack to street varies throughout the recording. A single rigid
alignment between heads works only while their relative pose stays constant.

| Replay                | Inputs available to the estimator                                                     | Question answered                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| F                     | Fixed stream only                                                                     | What can the best stationary deployment see and sustain?                                                                      |
| M                     | Wearable stream only, including its own stops                                         | What can the pack deliver without infrastructure?                                                                             |
| M + map               | M plus a frozen static map from a disjoint interval of F, with no live F traffic      | How much does a better spatial prior improve localisation and mobile coverage? This can also use an earlier one-sensor visit. |
| F and M kept separate | Independent local trajectories, brought into a common frame and time only for scoring | Where do the two views disagree on the same passes? Which view supplies missing observations?                                 |
| M + rig observations  | M with separately timed positions of the rig from F, excluding fixed traffic tracks   | Does direct rig observation reduce drift during weak geometry?                                                                |
| F + M                 | Both sets of timed observations, with the chosen pose source held fixed               | Does the extra traffic view help beyond the map or rig correction alone?                                                      |

For the simplest mixed trial, **keep the rig observations out of the pose solver**. Place a
passive, distinctive target rigidly on the pack, clear of its beams, and record its offset from
the LiDAR origin. The fixed head can observe the target while the mobile head observes the
street. Given mobile pose (R,s) and lever arm d, compare the fixed target position with s + R d
at the fixed return time. Align the two frames using separate static geometry. Include lever
arm, target extraction, scan timing and alignment uncertainty. A single target constrains a
position, with rotation and translation coupled. Three individually resolved, non-collinear
points on a rigid fixture can constrain orientation if their spacing, timing and visibility
permit it. Sparse sampling or a moving strap can make this unusable. The wearer's torso
centroid is a poor proxy. A target crossing once per revolution cannot verify arbitrary
within-sweep shake. In a separate replay, feed these observations back as pose factors and
reserve other times or another view to check the result.

For live overlap, start with independently tracked traffic and static-map registration. Match
vehicles only in the valid shared space-time window. If a common translation persists across
many reliable matches, test a slowly varying correction after removing timing error. A yaw error
produces a range-dependent residual, and a clock error produces a velocity-dependent one.
Check both before adjusting translation. Withhold the vehicles used to fit corrections from
the score. On leaving the fixed field of view, age the last constraint, propagate uncertainty
and revert to the mobile-only gate. Report overlap, exit, outage and reacquisition separately.

### Evidence for mixed views

- [CoInfra, Ning et al., 2025, revised 2026, Tables 5–6](https://arxiv.org/abs/2507.02245)
  separates two questions particularly well. At the eight-node roundabout, vulnerable road
  user detection AP at 0.5 overlap was 0.128 for merged local LiDAR detections and 0.615
  for a shared representation before detection. **Both used multiple sensors.** In the
  clear-weather shuttle subset, with a pedestrian or cyclist waiting while the shuttle was in
  the ring, the fraction of 185 frames with all relevant users supported rose from 33.0% on
  board to 85.9% combined. During entry with users crossing, both reached 100% over 156 frames.
  The criterion was ten points per vulnerable road user in annotated boxes after map-based
  ground removal. This is visibility evidence, separate from track or speed accuracy.
- [UrbanIng-V2X, 2025, §§ 3.1–3.4](https://arxiv.org/abs/2510.23478) provides 34 selected
  20-second scenarios across three junctions. Despite clock and phase control, different
  sampling instants can yield a reported 0.7 m within-frame displacement at 50 km/h. The
  study uses surveyed calibration and vehicle navigation, with labels from fused observations.
  Reuse the LiDAR subset to test association and induced time offsets. Exclude supplied
  vehicle poses when testing autonomous wearable localisation.
- [V2I-Calib, 2024, Table II](https://arxiv.org/abs/2407.10195) proposes a transform from
  common 3D boxes. Its calibration success criterion permits translation error below 2 m.
  Use such matches for initialisation only. [Jiang et al., 2024](https://arxiv.org/abs/2407.08384)
  use fixed LiDAR observations of a known vehicle body in simulation to help localisation.
  The passive fixture proposed above adapts the principle to a pack. The paper did not test it.
- [CoMET, Sun et al., 2026, Table 14](https://arxiv.org/abs/2611.09121) filters a common
  translation of roadside messages from co-visible detections. Even at zero added delay, 38.2%
  of validation messages had no anchor in that test. It assumes a planar translation, whereas
  a walking head rotates. Its comparison with annotation-assisted offsets illustrates leakage
  when the labels and the calibration use the same information.
- [LET-VIC, Table I](https://arxiv.org/abs/2411.14927) appeared as a preprint in 2024 with
  a 2025 journal DOI. It fuses LiDAR features across space and time. On V2X-Seq-SPD the reported
  tracking score AMOTA was 0.467 for the vehicle alone and 0.640 for cooperation at zero added
  delay, falling to 0.570 at 300 ms.
  [TraF-Align, 2025](https://arxiv.org/abs/2503.19391) predicts feature trajectories for
  delayed fusion. Reserve these learned comparisons for a measured gap in timely detections.
  For offline logs, process by acquisition time first. A network delay and an incorrect
  acquisition timestamp require different remedies.

## What to run first and how to decide

1. **One head, one stationary file.** Preserve the current run. Compare estimated versus
   locked pose with otherwise identical processing. Add the separate strip calculation
   and edge comparison. Review lost and gained passes before optimising median disagreement.
2. **Same head, short out-and-back.** First choose a corner with transverse structure, then
   a long street with a bus or queue. Test whether the frozen stop map is enough. Compare
   rolling and combined poses where the map runs out. Cross-check against a landmark pair
   where possible. Repeat native 10 and 20 Hz as separate recordings. Changing the rate also
   changes the angular samples.
3. **Second head, both fixed first.** Establish spatial and temporal alignment, test clock
   resets and false matches, and measure the extra observed vehicle-seconds and supported
   endpoints. Prefer a different placement if both heads lose the same users. Buy more
   coverage only for a demonstrated shortfall.
4. **Move one head while keeping the other fixed.** Repeat the mixed replays above. For a
   localisation problem favour a clear view of the pack and common structure. For hidden
   traffic favour complementary sightlines. These may call for different placements.

Use a frozen review set chosen from raw data before looking at algorithm outputs. Include
occlusions, rejected intervals, empty periods and ambiguous matches. Keep every method's
denominator explicit.

| Question                              | Report                                                                                                                                                        | What could fool us?                                                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| What fraction was useful?             | Accepted seconds over scheduled seconds, observed track-seconds over reviewed visible opportunity, shared and unique passes, rejected and unmatched counts    | Conditioning only on matched tracks hides dropouts. Traffic unseen by all heads has unknown count.                                        |
| What did another view add?            | Additional reviewed seconds B supplied while A was blind, divided by reviewed seconds visible to either. Also report the reverse, duplicates and false joins. | The union of tracker outputs misses joint failures. Review visibility independently of tracker success.                                   |
| How consistent was the motion?        | Signed and absolute differences on common passes, median and upper-tail static residuals by direction and range, stop drift and recovery time                 | Selection for easy traffic, shared pose bias, refitting the alignment on scored data and counting adjacent sweeps as independent samples. |
| What can be scored as physical error? | Only quantities with a separately justified reference and its uncertainty. Retain absolute traffic speed error as unknown here.                               | A zero-motion check qualifies one operating condition. Agreement with another estimator can preserve common bias.                         |

Stratify by class, range, direction, visible face, static support, speed regime and occlusion.
Compare methods on both common support and total retained coverage. Resample whole passes and
sessions for intervals, keeping repeated measurements together. With one session show descriptive
results only. Separate days can describe variability in visible flows and distributions of
vehicle maximum speeds. They cannot support paired inference. A walking observer also samples
approaching and receding traffic at different rates. Compare counts at a fixed section over
known exposure, excluding periods when that section is invisible.

The first deliverable can be a **map of where measurements are supported**, with gap and speed
estimates marked for review. Absolute accuracy claims still require independent evidence for
the quantity claimed. None of the proposed comparisons changes the
[physical acceptance gates](../plans/lidar-state-estimation-plan.md). Keep registration and
trajectory estimation in Gerardus, L5 physical tracks local to a deployment, cross-view
relations in L7 and measurement and suppression in L8. Use the
[experiment configuration workflow](../../config/CONFIG.md#experiment-parameter-sets) for
future runs and keep raw evidence local.

## Open questions

- How often can one worn Pandar40P resolve two fixed landmarks and the same vehicle edge
  over a useful interval? How much coverage is lost when their times are too far apart?
- Does the initial stop map support the full junction crossing, or does occlusion remove
  the surfaces needed to constrain motion along the street?
- Which second position adds the most observed time for pedestrians and cyclists while
  retaining enough overlap to reject false matches and check clock drift?
- Can a fixed head resolve a passive target on the pack often enough to check walking motion
  through a turn? How often does a passing vehicle block both the target and the road user?

[search]: backpack-lidar-traffic-reading-register.md#follow-up-search-for-sensor-comparisons
