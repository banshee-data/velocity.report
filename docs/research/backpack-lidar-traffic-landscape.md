# Backpack LiDAR in traffic without an IMU

This review covers point-cloud processing relevant to a moving, wearable LiDAR that measures
traffic. It assesses the evidence from December 15, 2024 through December 15, 2026 and proposes
a LiDAR-only evaluation for the Pandar40P and velocity.report.

- **Status:** Literature review and proposed validation. No physical trial or algorithm adoption.
- **Related:** [What each sensor configuration can establish](lidar-traffic-sensor-comparisons.md),
  [reading register and search record](backpack-lidar-traffic-reading-register.md),
  [route capture plan](../plans/lidar-route-capture-plan.md),
  [route SLAM phases](../plans/lidar-route-slam-minimum-plan.md#two-phases), and
  [timing design](../lidar/architecture/portable-capture-timing.md).

## What the evidence supports

**Wearable six-degree-of-freedom odometry is feasible on useful stretches of a route.** FORM
evaluates LiDAR-only odometry on a Hesai QT64 backpack in Oxford Spires and on several handheld
datasets. RESPLE runs a LiDAR-only cubic spline on a Livox Mid-360 helmet during walking, running,
jumping and waving with motion-capture reference. KISS-SLAM exercises the same LiDAR-only pipeline
across automotive, handheld, and multiple scan patterns. These cover complementary conditions.
The screened literature leaves open how much traffic a walking Pandar40P can measure
at a stated speed error and retained coverage when shake and occlusion occur together.
[Wearable motion readings][wearable]

**One sensor gives us paired replays, then repeat visits.** Lock and estimate the pose on the
same tripod packets to measure false motion. Compare different estimators on the same worn
recording and score unused static geometry. Tripod and backpack passes made at separate times
sample different vehicles. They can share a local map but provide no paired traffic reference.
The [follow-up review](lidar-traffic-sensor-comparisons.md) also considers simultaneous fixed
and mobile streams and how to compare them before fusion.

**Start with stationary and quasi-static stops, then evaluate walking.** A stable reference scan
or small local map gives the stop regime many looks at the same static geometry. During walking,
fit ego pose to persistent structure, deskew each return at its acquisition time, and detect and
track in a locally fixed world frame. Evaluate a simple motion model and a continuous-time
alternative on identical raw packets. Use a map-based suppression signal when static support
weakens. A credible object path can coexist with an incorrect common ego velocity.
[Dynamic separation and tracking readings][tracks]

**Use the existing rig and a workstation first.** Keep the Pi as a packet recorder. Preserve raw
returns and timing for replay, and give the LiDAR a rigid mount with a wide view of stable street
structure. Compare native 10 Hz and 20 Hz captures in the same geometry. A second range-only
LiDAR or a Doppler LiDAR changes the measurement model and hardware cost. Their value depends on
which failure remains after timing, mounting and static-scene support are qualified.
[Sensor and dataset readings][benchmarks]

## Evidence

| Study                                                                        | What the primary source establishes                                                                                                                                                                                                                                                                                                                                                                                | Transfer boundary                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FORM, Potokar et al., 2025                                                   | Rotating-LiDAR-only fixed-lag odometry with point and planar features and a map repaired as recent poses move. Table I covers 64 trajectories across seven datasets, including 10 Hz Oxford Spires with Hesai QT64. The Oxford Spires averages in Table III are 0.08 m RTE1 for both filtered and smoothed arms, and RTE30 improves from 0.69 to 0.60 m. The smoothed arm averages 23.5 Hz on a 12th-gen Intel i9. | RTE1 and RTE30 are relative position errors at 1 m and 30 m path intervals. Vehicle velocity needs a separate reference. The comparison disabled deskew for most other methods and omitted some unusually aggressive sequences. Verify raw-sweep provenance before comparing against the Oxford Spires release’s separate IMU-corrected product. [Paper](https://arxiv.org/abs/2510.09966) |
| RESPLE, Cao et al., 2025                                                     | Recursive continuous-time 6-DoF estimation with point-to-plane observations at their own times. Table IV reports 0.021–0.041 m absolute position RMSE across ten LiDAR-only HelmDyn trials, with a single helmet-mounted Mid-360 and independent optical motion capture. Its tested 100 Hz knot frequency and 3–10 ms batches are processing settings.                                                             | Indoor geometry, a different scan pattern, and position RMSE. A 100 Hz state evaluation does not demonstrate 100 Hz independently observable motion. The paper's LiDAR-inertial and multi-LiDAR columns have different inputs. [Paper](https://arxiv.org/abs/2504.11580)                                                                                                                   |
| KISS-SLAM, Guadagnino et al., IROS 2025                                      | KISS-ICP odometry, local maps, verified loop closures and pose-graph optimisation. It runs with one pipeline configuration on the reported Newer College, KITTI, MulRan, HeLiPR and IPB-Car data.                                                                                                                                                                                                                  | Broad transfer baseline. Global trajectory and map metrics do not establish shake bandwidth, velocity accuracy, or moving-object tracking. [Paper](https://arxiv.org/abs/2503.12660)                                                                                                                                                                                                       |
| Stretch-ICP, Deschênes et al., 2026                                          | The continuous-trajectory registration model enforces continuity across scan boundaries. HRMC has 200 Hz 6-DoF reference and TIGS tests violent tumbling. The paper also evaluates a saturation-aware LiDAR-inertial system.                                                                                                                                                                                       | Study the scan-boundary constraints and evaluation. The angular-speed result from the saturation-aware system uses inertial data. [Paper](https://arxiv.org/abs/2605.17264)                                                                                                                                                                                                                |
| Efficient LiDAR Bundle Adjustment, Wiesmann et al., 2024 preprint            | Optimises interpolated scan endpoints and point-to-plane correspondences over multiple scans and sessions, including handheld and car data.                                                                                                                                                                                                                                                                        | An offline refinement with trajectory initialisation. Assess convergence and independent held-out geometry as well as the sharpened map. [Paper](https://arxiv.org/abs/2412.11760)                                                                                                                                                                                                         |
| Online Lidar-Only Odometry with Retrospective Refinement, Kurda et al., 2025 | Registers against overlapping submaps and revises past local poses in a graph. Its evaluation implements constant-velocity deskew for the FORM comparison.                                                                                                                                                                                                                                                         | CPU candidate for a locally smooth trajectory. The automotive comparison cannot stand in for worn-rig experiments. [Paper](https://arxiv.org/abs/2503.21293)                                                                                                                                                                                                                               |
| HiMo, Zhang et al., 2025                                                     | Models the residual intra-sweep distortion of independently moving objects after ego compensation, using scene flow and object pose estimation. Its outcomes include dynamic-object shape and pose consistency.                                                                                                                                                                                                    | Candidate for long or fast targets after the ego estimate is qualified. It does not establish vehicle speed error for raw backpack sweeps. [Paper](https://arxiv.org/abs/2503.00803)                                                                                                                                                                                                       |

## Timing, shake and observability

A return at acquisition time t measures a ray in the moving LiDAR frame. Deskew a static return
by transforming its calibrated coordinate with the sensor pose at t into the world or into a
declared reference pose for that sweep. One pose per completed revolution makes a moving scan
thicker even when the frame pose itself is accurate. A moving object's surface also changes
position during the sweep. The ego transform leaves that motion in the world-frame points.
Estimate object states at observation times, and use object-wise deskew only when its source
track and geometry have enough support. A target moving at 15 m/s translates 0.15 m during
a 10 ms interval spanning its returns. Its acquisition span is the time between its own
observations, which can be much shorter than the revolution period. [HiMo][himo]

- **Point time is a measurement.** Keep sensor time, packet arrival time, clock segment, scan phase,
  ring, block and return information. Reconstruct acquisition times from the matching firmware,
  calibration and return mode. Independently check scan boundaries, missing blocks, rollover and
  capture joins. The existing azimuth-fit export shows feasibility for replay, with its scatter
  measured against the arrival clock. Treat block timing, absolute offset and joins as separate
  terms. [Timing audit][timing] ·
  [Route exports][exports]
- **Range magnifies tilt error.** Small angular error contributes about range × angle in radians
  to transverse displacement. An illustrative 0.25° error at 50 m gives 0.22 m. If that error
  changes by 0.25° across 0.10 s, differenced positions can pick up about 2.2 m/s in the affected
  direction. A 1 ms time error at a 180°/s turn adds about 0.16 m at 50 m before translation.
  These are sensitivities with stated inputs. Use the far end of the intended traffic envelope
  and actual angular-rate error to set the tolerable clock and pose errors.
- **Rotation rate alters sampling and density.** Native 20 Hz halves a revolution from 100 ms
  to 50 ms and doubles the Pandar40P's azimuth step from 0.2° to 0.4°. For constant angular
  acceleration, the residual of a first-order motion model scales with sweep duration squared
  under the same linearisation and motion. Sparse far targets may lose usable points. A single
  sweep may contain enough distinct timed structure to resolve faster motion than a sequence of
  frame poses. For frame-sampled poses alone, the Nyquist limits are 5 and 10 Hz, and usable
  bandwidth can be lower. Evaluate the amplitude and phase response against an independent
  reference before treating a fitted spline or an ego-track spectrum as physical vibration.
  [Pandar40P rate audit](lidar-20hz-readiness.md) ·
  [Backpack experiment](../../data/experiments/try/backpack-motion-spectrum-and-stabiliser.md)
- **A stationary wearer still moves the sensor.** Account for sway, head or torso turns,
  footfalls and relative movement between vest, pack and sensor plate. Fit full SE(3) where the
  geometry supports it. A road normal can stabilise roll, pitch and height. It supplies no
  evidence for translation within a flat road or yaw around its normal.
- **Inspect directions and alternatives.** For point-to-plane registration, a point contributes
  a translation Jacobian along its matched surface normal and a rotation Jacobian from its lever
  arm crossed with that normal. Parallel facades and the road leave along-street translation
  weak when corners and other cross-street structure are hidden. Inspect the scaled, robustly
  weighted information matrix per direction, support over independent sectors, and held-out static
  residuals. Run distinct plausible initialisations in repetitive geometry. Strong curvature at
  one solution can coexist with an equally plausible offset along a row of facades. Put
  informative directions into the graph and retain uncertainty where the scan is weak.
  [Degeneracy readings](backpack-lidar-traffic-reading-register.md#ego-motion-and-shake) ·
  [Route SLAM oracle comparison](lidar-route-slam-oracle-comparison.md)
- **Separate geometry from priors.** LiDAR ranges fix metric scale. A local map has an arbitrary
  origin and orientation until registration to a surveyed or public prior. Tracking needs a
  consistent local frame and ego velocity. Segment georeferencing needs its own anchors. If the
  only visible points belong to independently moving bodies, their common motion and the
  sensor's motion are ambiguous. An extrapolation, ground alignment or loop closure can supply a
  prior or later correction. The solve still needs enough reliable static constraints at the
  times used to infer traffic speed. [Geometry priors data purpose][geometry]

## Algorithms and point representations

### Ego pose and static map

```mermaid
flowchart LR
    A["Raw LiDAR packets"] --> B["Calibrated returns and acquisition times"]
    B --> C["Static correspondences and ego pose"]
    C --> D["Per-return pose correction and local world frame"]
    D --> E["Visibility, 3D detections and tracks"]
    C --> F["Pose quality and uncertainty"]
    F --> E
    E --> G["Qualified tracks and speed measurements"]
```

| Approach                                                            | Inputs and assumptions                                                                                                                                                                                                                                                      | Role in this evaluation                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Short-window or scan-to-local-map ICP, voxel hash and robust kernel | Timed LiDAR returns, overlap, an initialisation near the true pose, and enough stable geometry. KISS-ICP uses point-to-point fitting and a constant-motion model with adaptive correspondence gating. Point-to-plane or covariance-weighted matching can exploit structure. | First comparison. Try no deskew, a causal constant-motion deskew and a centred second pass with identical point selections. Compare the supported directions and jitter as well as drift.                                                                            |
| Fixed-lag smoothing or overlapping submaps                          | Several adjacent sweeps share structure. The solver can revise poses within a bounded window and retain point provenance so the map moves with them. FORM uses ordered scanlines.                                                                                           | FORM is the closest rotating wearable comparator. Test on complete scans and after time/coverage checks. Measure causal and refined output latency separately.                                                                                                       |
| Continuous-time registration and splines                            | Per-return times, motion support during each interval, good initialisation and suitable regularisation. CT-ICP estimates two poses per sweep. RESPLE evaluates spline states within much smaller batches.                                                                   | Compare a two-endpoint model and a spline when clock-qualified turns leave repeatable intra-scan error. Select knot spacing on a development route and test it against held-out manoeuvres.                                                                          |
| Rank-aware registration and verified loop closure                   | Geometry with different orientations and non-repeating descriptors. Robust weighting and correspondence rejection manage outliers. A verified closure constrains long-term drift.                                                                                           | Use a local pose-quality signal and register only supported directions. Verify loops geometrically and inspect competing matches. Keep pose-graph corrections out of finite-differenced object motion by re-expressing history or replaying a consistent trajectory. |
| Implicit neural fields or Gaussian maps                             | Local training or GPU resources vary by method. Map surfaces and sensor return models can increase storage or computation. Methods with rendered colour or camera input require separate treatment.                                                                         | Keep as offline research comparisons if measured geometric detail or loop consistency limits the simple maps. Rendering metrics are weak evidence for traffic measurement.                                                                                           |

For foreground, reproject a stable stop into its reference polar frame with visibility and
resampling checks. For route motion, maintain a rolling world-frame voxel occupancy or surfel
map with a free-space record. Beam casting gives evidence of free space between a sensor and a
valid return, under the return model. Cells behind an occluder are unobserved. Keep separate
confidence and ages for occupied, free and unobserved cells, and use conservative updates near
depth discontinuities, grazing incidence, moving traffic and uncertain pose. A stopped vehicle
can be a current observation with low velocity and a temporary obstacle without becoming
permanent geometry. Use detection, persistence and motion evidence in combination. Report when
a bus or crowd removes most of the useful azimuth coverage.
[FreeDOM and moving-object segmentation readings][tracks]

### Capture, processing and storage encodings

| Representation                                          | Retain or derive                                                                                                                                                                                                                                                 | Trade-off                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vendor UDP in PCAP or PCAPNG plus manifest              | Original packets, transport timestamps, native time and return mode where present, sequence or drop evidence, firmware, calibration, configuration, session clock identity and rigid mount transform                                                             | Canonical replay evidence. Preserve native measurement provenance and recover full timing when the decoder improves. Size the recorder by measured disk/network throughput and drops.                                                                                                                                            |
| Flat typed points in sensor coordinates                 | XYZ or calibrated polar range/angles, intensity or reflectivity with units, per-return time offset plus reference epoch/clock segment, ring or beam where defined, return ID and validity. Keep scan and packet provenance and a documented invalid-return rule. | Good interchange for ICP, deskew and detector inputs. Keep a known point order, an integer or sufficiently precise time layout, reference timestamps, axes and units. L2 XYZ derived from calibration can be re-derived from PCAP.                                                                                               |
| Organised range image / range tensor                    | Real channel × azimuth for rotating heads, or time/angle-native samples with the appropriate pattern metadata. Store occupancy and duplicate or multi-return slots, with per-pixel time and original point mapping.                                              | Fast beam neighbourhoods, background modelling and compression. Projection bins can merge or discard points, and a single return image loses dual returns. Reprojection of moving scans into a synthetic reference frame needs occlusion handling. Non-repeating scans do not supply a populated rotating grid per short window. |
| Hash voxels, surfels, sparse 3D tensors and BEV pillars | Select the origin, units, size, channels and aggregation. Maintain sufficient normal/covariance and time/visibility summaries for pose and foreground. Retain a link to individual returns for tracking diagnostics.                                             | Voxels and surfels organise local geometry. Pillars make road-plane detection cheap and compress vertical structure. For detectors, include height/time and density where useful. Separate odometry sampling from object sampling so far pedestrians and cyclists retain points.                                                 |
| LAS/LAZ, PCD or typed recording format                  | Use a declared CRS or local frame and a separate trajectory and acquisition-time contract. LAS 1.4 can carry extra fields. Existing LAS export defines local session seconds in its manifest.                                                                    | A generic point-cloud file can omit packet time, ring, pose or scan identity. LAS readers need the local epoch contract for motion replays. Preserve packet evidence independently of external export support.                                                                                                                   |
| Reversible compression and bounded lossy coding         | Start with a lossless packet archive. Compare separate geometry/occupancy/attribute coding or scan-aware range-image coding on derivative datasets. Preserve record order, time, ring and returns, or verify the recoverable mapping.                            | Measure encode/decode latency, CPU, disk, packet loss, coordinate error by range, registration convergence, detection recall and speed bias. Point distortion or bitrate alone cannot qualify motion data.                                                                                                                       |

At approximately 1,800 packets/s × 1,262 bytes, the Pandar40P payload alone is about 2.3 MB/s
or 8.2 GB/h before capture overhead. At 720,000 returns/s × 39 bytes, a full-density typed LAS
derivative of the same scan rate is about 28 MB/s or 101 GB/h before compression. These are
illustrative decimal-unit estimates. Measure sustained write throughput, drops and actual
retained point rate during a wearable run.
[Packet decoder][packets] · [Motion export][motion-export]

A sensor-aware codec can encode occupancy, quantised range and beam corrections much more
compactly than float XYZ. A range step δr yields radial error up to δr/2 with nearest-bin
rounding. Angular representation error gives increasing lateral displacement with range.
Lossless geometry at a stated quantisation, exact point order, exact packet recovery and
attribute preservation are different properties. ALICE-LRI addresses spinning-LiDAR range
image reconstruction, Spindle treats order and quantisation explicitly, and D-Compress evaluates
a low-compute lossy route. Treat each as a derivative codec until field-decoded timing and
attributes have been verified. [Encoding readings][encoding]

### Three-dimensional object observations and tracking

1. Detect from deskewed 3D returns and from motion or occupancy evidence. Start with the
   existing geometric detector, adapted for range-dependent density and world-frame ground.
   Compare it with a LiDAR-only pretrained pillar or sparse-voxel detector. Stratify that
   comparison by sensor height, tilt, object class, visible fraction, range, and sensor rate.
   Keep weak detections for associating an established track after testing the false-link cost.
2. Track in world coordinates with timestamps and position uncertainty. For traffic on a road
   surface, use 3D boxes or extents and a planar state with local ground height as a first
   candidate. Estimate vertical motion, roll and pitch for an object only when the use case and
   observations warrant it. Class-dependent shape, multiple motion models and offline smoothing
   are testable extensions. Separate geometric box yaw, velocity heading and the 180° ambiguity
   of an unmarked box. A centre shift from near-face visibility or track fragmentation can
   resemble acceleration.
3. Gate associations by predicted covariance, compatible extents and position, and viable time
   gaps. Use visibility-aware coasting or bounded offline association with detection and
   observation provenance. Interpolation can represent a prediction during occlusion. Treat
   speed and following gaps during an occlusion according to their independent evidence.
4. Propagate ego pose and clock uncertainty into the world-frame measurement. A local
   linearisation gives a term of the form J_pose Σ_pose J_poseᵀ, with the angular contribution
   growing with range. Add timing uncertainty through motion and keep common error across
   objects in the same sweep and across adjacent times. Treat fit covariance as provisional
   until checked against held-out runs. Report speed error and bias by retained coverage,
   including all abstentions. Association and geometric IoU alone cannot qualify a speed.
5. Test flow and Doppler as distinct measurement cues. Scene flow estimates displacement
   between points or intervals, often after an external pose transform, and needs clustering
   or identity association for object tracks. FMCW measures radial relative velocity per
   return. Stationary returns over diverse beam directions can constrain sensor translation
   directly. Rotation about a single optical centre has zero instantaneous radial projection,
   and lateral motion across one line of sight is weak. Recover full motion through geometry,
   repeated viewpoints, or other independently calibrated sightlines. The Pandar40P's
   time-of-flight range and intensity fields carry no measured Doppler velocity.

[Tracking and scene-flow readings][tracks] ·
[FMCW readings][benchmarks]

## Hardware and benchmark ladder

| Configuration                                                                                  | Value                                                                                                                                                                                                                             | Test before choosing                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing Pandar40P, Pi, rigid backpack mount, raw Ethernet recording                           | 360° rotating 40-channel baseline, measured walk and stop conditions, no extra pose stream. Keep sensor head clear of wearer and pack. Secure the harness and log orientation, height and mounting stiffness.                     | Coverage across the useful vertical angles on a person-height mount, native acquisition clock and drop rates. Log power and thermal/disk headroom. Measure held-out surface residuals through ordinary sway and faster turns.             |
| Same sensor on tripod, then on rigid backpack                                                  | Zero-motion control, repeated static geometry and separate traffic samples.                                                                                                                                                       | Test different processing on the same packets within each recording. Compare mount effects on held-out structures. Vehicle speeds at separate times are unpaired.                                                                         |
| Several fixed LiDARs recording together                                                        | Simultaneous views of traffic and complementary surfaces.                                                                                                                                                                         | Check static alignment, clock offset and drift, then compare each view alone and fused. Measure unique coverage, duplicate tracks and missed handoffs.                                                                                    |
| Fixed and mobile LiDARs recording together                                                     | A fixed map, a separate observation of the rig or additional views of traffic.                                                                                                                                                    | Vary one role at a time. Withhold the fixed observations used for checking. Score outside the overlap separately.                                                                                                                         |
| Wider vertical coverage spinning head such as QT64 or OS0, with XT32/OS1 benchmark comparisons | Wider angular support can keep ground and stable elevated surfaces in view through tilt. Denser point profiles change far-target sampling and compute. Spires and Newer College provide comparable backpack and handheld regimes. | Mounting, range, beam pattern, density, native time, power, price and weather requirements on the specific unit. Buying a head is justified by a measured support or coverage gap.                                                        |
| Livox Mid-360 or limited-view Avia class                                                       | Non-repeating beam trajectories reward timestamped batches and richer motion models. Compact hardware can be a useful capture comparison. The Mid-360's internal IMU can be excluded from the estimator.                          | Density over realistic integration times, especially walking away from structure. Verify how packets scope individual measurements and whether wrapped deskew was enabled. A narrow view can lose the only useful surfaces during a turn. |
| Two time-synchronised range LiDARs on one rigid plate                                          | Coverage in complementary directions and more simultaneous constraints when one sensor is blocked.                                                                                                                                | Calibrate extrinsics and time offset from independent evidence. Compare with each head alone. Check whether the added view actually supplies information along weak directions. Account for mass, power, logging and occlusion.           |
| FMCW LiDAR with raw Doppler                                                                    | A different hardware path for direct radial motion evidence, rejected dynamic returns and object velocity checks.                                                                                                                 | Confirm raw per-return radial velocity, frame convention, invalid/saturation handling, field coverage, timing, and procurement. Published multi-head and ego-compensated data are a transfer study.                                       |

Use **Oxford Spires** and **Newer College** for reference trajectories and worn-motion smoke tests,
**HelmDyn** and **HRMC** for high-dynamics method evidence, and **MCD**, **HeLiPR** and
**LiDAR Variability** for sensor and geometry transfer. Use **HeLiMOS/SemanticKITTI** for motion
masks, **Argoverse 2/Waymo** for automotive scene flow, **nuScenes/Waymo** for detection and
association, and roadside corpora for sparse, oblique views and occlusion. Run two object-task
arms where data permits, first with the dataset's ego poses to isolate perception, then with
estimated ego pose from raw timed LiDAR to measure the joint failure. Some public benchmark
exports are motion-corrected, frame-aggregated or lack usable point times. They can test the
stages their inputs actually exercise. [Dataset details][benchmarks]

Oxford Spires reports a 64-channel QT64 at 10 Hz and a 104° vertical field of view.
The LiDAR Variability rig compares an
OS0-128 (nominal 360° × 90°, 14–20 W), a Mid-360 (360° and 59° vertical span, 6.5 W) and Avia
(non-repetitive 70.4° × 77.2°, 8–9 W in that study's notation). The project's Pandar40P audit
reports typical 18 W and roughly 40° vertical coverage. Compare documented and observed
performance at the intended target ranges. Advertised maximum range, point rate and FoV by
themselves leave out reflectivity, incidence, sensor height and self-occlusion.
[Oxford Spires](https://arxiv.org/abs/2411.10546) ·
[LiDAR Variability, Table II](https://arxiv.org/abs/2507.04321) ·
[Pandar40P audit][pandar]

## Proposed evaluation for velocity.report

The first three steps need only one stream. See the
[comparison protocol](lidar-traffic-sensor-comparisons.md) for the proposed controls and
which questions require concurrent sensing.

1. **Qualify clocks and capture.** Check complete rotations, block and return timing, missing
   packets, rollover and capture joins. Preserve packet digests, calibration, firmware, recorder
   version and capture manifest under the
   [local evidence policy](../platform/operations/local-evidence-storage.md).
2. **Test fixed and worn stops.** Run the same stationary traffic through fixed and estimated
   poses. Vary the detector separately. Compare apparent motion and speed changes on matched
   passes. On a separate worn log, test stabilisation on and off, reserving facades, road and
   poles as checks. Report false foreground, suppressed intervals and track fragments.
3. **Test motion.** Walk out and back from the initial stop, holding out the return for scoring.
   Repeat native 10 and 20 Hz and selected mounts across feature-rich, parallel and open
   streets with quiet traffic, queues, bus occlusion and turns. Keep one session per condition
   for evaluation. Replay identical timed returns with constant-motion, two-pass and
   continuous-time corrections. Report static residuals by direction, drift, pose support,
   rejected time, speed disagreement on common passes, coverage and resources. Freeze
   detections for association tests. Use controlled shake only at a safe test site.
4. **Test concurrent views where available.** Compare fixed sensors separately before combining
   them. Then carry one while another stays fixed. Isolate the value of the map, direct rig
   observations and added traffic coverage. Check relative clocks and matched geometry first.
5. **Qualify claims separately.** With independent reference evidence, report trajectory and
   angular-rate errors, identity metrics, vehicle speed bias, absolute error and supported
   endpoints by class, range and retained coverage on held-out runs. Where only consistency
   checks are possible, retain review-only estimates. Keep rejected intervals visible.

Align the export and pose contract with the existing route work. Gerardus owns registration and
trajectory estimation. velocity.report already has timed replay exports, an ego-track evaluation
path and fixed sensor detection/tracking. The mobile boundary needs trajectory lookup with
quality and covariance, per-return world transforms, visibility-aware foreground and
world-frame tracking. A pose-graph correction should have a version and trigger coherent track
replay for changed history. Use the checked-in
[experiment parameter workflow](../../config/CONFIG.md#experiment-parameter-sets) when these
proposals become replay arms. The literature does not change the project's acceptance gates.

## Open questions

- Which rigid mount and rate retain enough facade and ground observations during ordinary walking
  and turns, with enough far-target returns for the L4 detector?
- At what ranges and time windows does ego error dominate vehicle speed, especially when a bus
  temporarily occupies most useful beams? How often does this happen on intended routes?
- Does a continuous-time estimator improve **reference-measured** angular/linear velocity and
  retained traffic coverage after the centred, two-pass baseline? Where does the spline suppress
  real shake or fit timing error?
- Which parked-vehicle and occlusion handling keeps the static map stable while retaining slow
  or briefly stationary road users? How well does that transfer across sites and sensor height?
- Which geometry and speed reference can be collected simultaneously with repeatable uncertainty
  while keeping the operating estimator LiDAR-only and within the project's
  [privacy tenet](../../TENETS.md#1-privacy-above-all)?

[wearable]: backpack-lidar-traffic-reading-register.md#ego-motion-and-shake
[tracks]: backpack-lidar-traffic-reading-register.md#foreground-and-tracks
[benchmarks]: backpack-lidar-traffic-reading-register.md#hardware-and-benchmarks
[himo]: https://arxiv.org/abs/2503.00803
[timing]: ../lidar/architecture/portable-capture-timing.md#what-the-repository-does-today
[exports]: ../lidar/operations/route-slam-first-exports-2026-11.md
[geometry]: ../geometry-priors-data-purpose.md
[encoding]: backpack-lidar-traffic-reading-register.md#encoding-and-compression
[pandar]: ../lidar/architecture/portable-capture-timing.md#pandar40p-applicability-and-electrical-boundary
[packets]: ../../internal/lidar/l1packets/parse/extract.go
[motion-export]: ../plans/lidar-route-slam-minimum-plan.md#what-this-change-implements
