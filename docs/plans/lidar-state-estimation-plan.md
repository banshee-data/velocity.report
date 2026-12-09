# LiDAR state estimation plan

This plan corrects viewpoint-dependent position measurements before extending the motion filter. It
defines the evidence, storage contracts, and acceptance gates for a physical trajectory.

- **Status:** In progress: heading/evaluation foundations, the Section 5.4 solid-body contract populated from the near-edge measurement and persisted, the Sprint 0.5.2.2 continuity primitives and identity options, and the Phase 3 adaptive-uncertainty harness (all default-off) delivered; the choice of continuity values, and the acceptance gates, outstanding
- **Target platform:** macOS Apple Silicon (M1+) is the estimator evaluation host. Raspberry Pi throughput, memory, drops and recovery are separate v0.5.9 field gates; they do not weaken mathematical correctness. Mobile SLAM inherits static contracts but requires separate ego-pose/clock validation.
- **Canonical:** [Tracking maths](../../data/maths/tracking-maths.md)
- **Layers:** L4 Perception, L5 Tracks, L6 Objects, L9 Endpoints, storage
- **Execution schedule (D-36):** v0.5.3 references, v0.5.4 observation integrity, v0.5.5 body geometry, v0.5.6 identity/continuity, v0.5.7 calibrated uncertainty/final trajectories, v0.5.8 following qualification, v0.5.9 field evidence. Historical 0.5.2.x sprint sections below are technical scope, not the authoritative release allocation. Advanced motion models remain gated at v1.0+.
- **Consumed by:** [lidar-behaviour-analytics-plan](lidar-behaviour-analytics-plan.md) (Phases 6 and 7; every behaviour metric depends on the final trajectory this plan produces)
- **Companion plans:** [lossless observation persistence batching](lidar-lossless-observation-persistence-batching-plan.md), [lidar-shape-descriptors-plan](lidar-shape-descriptors-plan.md), [lidar-test-corpus-plan](lidar-test-corpus-plan.md), [lidar-l7-scene-plan](lidar-l7-scene-plan.md), [lidar-visualiser-trails-and-uncertainty-visualisation-plan](lidar-visualiser-trails-and-uncertainty-visualisation-plan.md), [lidar-static-pose-alignment-plan](lidar-static-pose-alignment-plan.md)
- **Capture and worker contracts:** [asynchronous tracking](lidar-cluster-observation-log-and-async-tracking-plan.md) and [shared VRLOG storage](lidar-vrlog-observation-format-plan.md)
- **Current corpus baseline:** [Phase 0/1 medoid reference](../lidar/operations/state-estimation-phase01-corpus-baseline.md)
- **Current execution:** [remaining 0.5.2 MVP sprint](lidar-052-mvp-sprint-plan.md), based on the [#596–609/#611 review](../lidar/operations/0.5.2-sprint-review.md)
- **Canonical maths:** [data/maths/tracking-maths.md](../../data/maths/tracking-maths.md), [data/maths/proposals/20260222-geometry-coherent-tracking.md](../../data/maths/proposals/20260222-geometry-coherent-tracking.md)

> **Scope split.** This plan owns the path from raw points to a trustworthy
> physical trajectory: observation model, measurement interpretation, estimator,
> uncertainty, geometry, retrospective refinement, persistence, and the evidence
> surface for abnormal motion. It owns Phases 0 to 5 and Phase 8. What is then
> _measured about road-user behaviour_ using that trajectory, Phases 6 and 7,
> lives in [lidar-behaviour-analytics-plan](lidar-behaviour-analytics-plan.md).
> Phase numbering is shared across the two documents so cross-references survive.
>
> **The contract between them.** State estimation produces an explainable,
> uncertainty-bearing final physical trajectory. Behaviour analytics consumes
> that trajectory and emits only metrics supported by class, geometry,
> observation coverage and uncertainty.

The [Marina bumper speed study](../lidar/operations/marina-bumper-stop-study.md) measures
stationary position jitter and the front-to-rear observation handoff on native rotations. It
proposes using each supported end as an observation of a common body state.

The [Marina shared-detection case](../lidar/operations/marina-broderick-track-continuity-audit.md#confirmed-shared-detection-on-homepage-track-001b)
shows one cluster containing returns from two neighbouring tracks and proposes screening it
before the motion update. The [tracker update index](../lidar/operations/tracker-update-index.md) connects this work
to baseline changes, opt-in experiments and the exact configuration used in each replay.

## Delivery priorities, September 2026

The September 26 [sprint plan](lidar-052-mvp-sprint-plan.md) gives the remaining implementation
order and separates a provisional recorded-scene MVP from field promotion. It adds body-anchor
repair, coverage-qualified replay, complete body persistence, unique follower opportunity and the
Following distance debug layer. The physical gates below remain unchanged. Live worker scheduling,
bounded reassociation and hardware capture qualification remain tracked follow-through; a closed
observation-log reader on the Mac is the first integration target.

Sprint 0.5.2.0 also needs the
[physical reference authoring and scoring workflow](lidar-physical-reference-review-plan.md).
The current annotation client reviews membership and identity, but cannot author an independent
physical box; its optional pose schema is only storage groundwork. Deliver the editor/import and
physical scorer before the operator geometry/pair pass. This blocks physical qualification, while
provisional tracker development and label-free comparisons can continue. The gates below retain
their existing thresholds and require independently supported truth.

The first product outcome is **bumper-to-bumper gap and following exposure from partial
views**. The shared engineering priority is **stable physical trajectories and trails for
vehicles, pedestrians and cyclists, including bounded estimates through occlusion**.
These are related, not identical: tracking estimates one object's body and motion; following
analytics additionally establishes a credible pair, shared path and supported measurement interval.

Deliver the smallest model that can pass the physical gates:

1. **Sprint 0.5.2.0-1: evidence and body geometry.** Freeze external source digests and the lossless
   frame-batch oracle, finish G-PER-1, and evaluate E1/G-GEO-1. Review independent identity,
   observable yaw and extent references alongside collection. A visible face constrains a
   temporal body belief; it does not certify unseen bumpers. Keep pose/extent correlation and
   prior-dominated dimensions explicit. The one-site demo is an experiment, not the gate.
2. **Sprint 0.5.2.2: continuity through occlusion.** Keep the current planar CV model as the baseline, with
   class-appropriate process uncertainty and extent/orientation beliefs. Preserve an object's
   existence hypothesis through a bounded missed-observation interval; predict in capture time,
   grow uncertainty, record last-observed age and expire unsupported tracks. Reacquisition must
   test identity and geometry, not merely choose the nearest box. Pedestrian body orientation
   need not equal travel direction; cyclist dimensions need their own supported prior.
3. **Sprint 0.5.2.2: calibrated and reviewable estimates.** Calibrate G-UNC-1, then validate bounded
   smoothing through G-SMO-1 without requiring Phase 4. Align trail/box anchors and timestamps;
   distinguish observations, coasted predictions and revised final history. Smoothing must not
   conceal wrong associations, transport gaps or real manoeuvres. Develop following fixtures in
   parallel, but do not emit production metrics before their existing gates.
4. **Sprint 0.5.2.3-4: following field report.** The behaviour plan builds the analytical oracle
   first and wires the vertical slice behind it. Promote shared-path physical endpoint
   separation, time gap, uncertainty and supported exposure only after the physical gates pass:
   [behaviour plan](lidar-behaviour-analytics-plan.md#83-following-behaviour).
   Simple empirical paths suffice; a lane map, global scene graph or behavioural planner does not.

Occlusion acceptance needs held-out partial/full occlusions, changing visible faces, sparse
returns, hidden stops/turns, nearby distractors and re-entry for all three road-user groups.
Report position/extent error where truth exists, interval coverage versus coast age, ID switches,
fragmentation, false persistence after departure and reacquisition error. Pin horizons and
acceptance bounds before held-out scoring; suppress unsupported precision rather than invent it.
Predicted existence is a hypothesis, not proof that the object remains present.

### Sprint 0.5.2.2 integration boundary

The [asynchronous tracking plan](lidar-cluster-observation-log-and-async-tracking-plan.md) supplies
the accuracy and scheduling boundary for this sprint; the
[shared VRLOG plan](lidar-vrlog-observation-format-plan.md) owns its durable recording format.
Phase 1's SQLite observation and frame-batch path is a valuable replay and fidelity oracle, not a
second production authority. Phase 2's corrected physical measurement and G-GEO-1 remain
prerequisites for promoting a refined trajectory. The first worker uses the four-state CV model,
an uncertain body/heading belief, and bounded reassociation. Asynchronous execution gives that
worker time to revise identity and geometry; moving the existing centre-based filter into a job
would not deliver the accuracy goal.

Build one compatible path, in this order:

1. Extend the immutable observation domain with source-ordered frames, explicit gaps, acquisition
   lineage, profile/capability identity, foreground points and membership. Keep the existing
   capped JSON records readable and labelled as reduced evidence; they cannot satisfy a request
   for the complete accuracy profile. Commit L4 batches independently of L5, then expose only the
   durable frontier to readers. _Status:_ the in-memory domain, typed capability refusal,
   source-ordinal lineage and an opt-in pre-L5 tap are delivered with kirk0 evidence
   ([VRLOG plan](lidar-vrlog-observation-format-plan.md#delivered-domain-contract-builder-and-tap)),
   as are the typed binary codec and offline reader
   ([phase 1](lidar-vrlog-observation-format-plan.md#delivered-codec-and-offline-reader-phase-1))
   and, on the desktop, the L4 commit independent of L5 with a durable frontier and recovery
   ([phase 2](lidar-vrlog-observation-format-plan.md#delivered-capture-and-durable-tail-phase-2-desktop)).
   Power-loss and target-hardware evidence, and the worker that reads the frontier, are not.
2. Run the estimator from that frontier with capture-time prediction, bounded coasting and a
   corrected face-aware measurement. Fix association-cost bias before increasing coast
   uncertainty. Preserve ambiguous assignments and point ownership for later correction.
3. Compare fixed-association RTS with bounded backward reassociation on the same held-out
   episodes. Start from this plan's three-frame lag and measure 0.5, 1 and 2 seconds of capture
   time as experiments. Choose the horizon from position, identity, manoeuvre and latency evidence,
   not from the proposal's one-second starting suggestion alone. The
   [per-frame harness](../lidar/operations/per-frame-evaluation.md) scores two arms on the same
   frozen held-out episodes (MOTA, identity switches, fragmentation, HOTA, IDF1) and refuses a
   comparison whose reference, policy, gate or episodes differ; it scores `final` estimates, and
   anything else only as a declared baseline. #605 now persists final Cartesian estimates;
   reviewed acceptance and complete final body geometry/support remain open.
4. Publish provisional and final run versions with source references, revision lineage,
   uncertainty and a completeness watermark. Check restart, empty frames and transport gaps.
   Production behaviour consumes one coherent final run after G-UNC-1, G-SMO-1, the VRLOG
   revision/recovery gates and the metric's own held-out acceptance checks.

Do not extend the combined L4-plus-L5 SQLite transaction into the new capture authority, label a
1,024-point sample complete foreground, infer an unseen bumper as observed, or emit a metric from
provisional/coasted states. Retain the old records and tests for compatibility and comparison.
CA, turn-rate and IMM models, shell catalogues, site maps, remote-worker transport and Pi
optimisation are outside this sprint's minimum path. Their experiments can consume the same
immutable observations later, with a new estimator/run identity.

| Branch work to cut from the 0.5.2.2 delivery path                                               | Keep and migrate                                                                                                          |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| A larger SQLite JSON observation writer or a live combined L4/L5 frame transaction              | Keep the existing offline rows and checksum oracle; new capture commits L4 before the worker reads it.                    |
| Treating `RetainedPoints` (at most 1,024) or a visualiser frame as the complete accuracy record | Keep reduced-profile replay; add a separately declared full-foreground profile with member and unassigned-point identity. |
| Shipping OBB-centre or fixed-assignment smoothing as a physical bumper/trail correction         | Keep both as A/B baselines; promote the corrected face-aware update and test identity-revising inference independently.   |
| Setting a one-second lag, CA/IMM or model-specific shell prior by design decree                 | Keep the three-frame comparator; measure longer horizons and richer priors on held-out scenes before selecting them.      |

Review every new observation or estimator edit on this branch against those migration paths:
it must preserve old-reader behaviour, name its required evidence capabilities and estimator
version, and show whether it changes a gate's input. A passing local test on the reduced path is
not approval to widen its production claim.

Phase numbers identify existing contracts, not execution order. Phase 4 CA experiments and the
Phase 8 review surface move behind these outcomes; preserve raw rejected evidence meanwhile.
Work elsewhere within 0.5.4 and later is not a blanket prerequisite for following delivery. Pull
forward a specific defect only when it blocks geometry, continuity or the field-report gate.
Deployment, classifier expansion and scene publishing can progress independently.
CTRV/IMM, road-following constraints, interaction prediction and planner heuristics are v1.0+
work, currently in the v2.0+ bodies-in-motion backlog. They require a demonstrated residual
failure and cost/accuracy evidence, not an assumption that complexity improves precision.

### Proposed plan consolidation for the next branch

This is a proposal only. Keep every current file, link, gate and historical result on this branch.
Consolidation should reduce competing task ledgers, not discard mathematical contracts.

| Candidate plans                                                            | Proposed owner and boundary                                                                                                                                                                                 |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heading coherence sprint, D2 readiness review and D2 implementation report | Move remaining heading/UI/physical-acceptance tasks into this plan's geometry gate. Retain dated reviews and experiment results as evidence, not duplicate delivery lists.                                  |
| Single-site shape demo and point annotation/object dataset                 | Make the demo a milestone of the annotation plan. Preserve its fitting/tuning/held-out split and distinguish a working annotation loop from estimator acceptance.                                           |
| Shape descriptors and this plan's temporal extent sections                 | Consolidate physical extent/observability requirements here; leave classification feature families and scorecards in the shape/classifier plans. Visible-point descriptors are not a second body estimator. |
| Trail/uncertainty visualisation and this plan's diagnostics                | One continuity/trail acceptance contract here, with rendering details retained in the visualiser specification. UI extrapolation must not become a separate estimator.                                      |
| Test corpus, lossless batching and branch audit                            | Keep the corpus plan as the dataset/partition owner and batching as the storage oracle owner. Move duplicated current gate checklists here; retain the branch audit and baseline report as dated evidence.  |
| Bodies in motion and this plan                                             | Move only short-horizon CV coasting/reacquisition requirements here. Keep CA/CTRV/IMM and scene/planner extensions deferred in bodies in motion.                                                            |

Do **not** merge behaviour analytics into estimation: they own different validity gates and
outputs. Nor should deterministic scene capture, web publishing, or deferred 7DOF alignment
become estimator prerequisites. Reuse their artefacts through explicit contracts. A later merge
must map every open task to an owner, preserve phase/gate references and leave redirects for old
links before retiring any task ledger.

## 0. Principles

**Branch delivery declaration:** PR #559 delivered heading-stability and evaluation work, a
bounded SQLite observation store, regional ground-surface work and D2's OBB-centre position input,
opt-in since its A/B against annotated truth (21.1 D5). Replayed against main on Columbus
Broadway at 0.25x, the branch improves every heading measure and leaves track counts, lifetimes and
speed percentiles where main has them
([record](../lidar/operations/state-estimation-columbus-0p25x-vs-main.md)). Phases 0-2 remain the minimum core of this plan: a lower course-error statistic, an
annotation exporter or a new motion filter does not substitute for the position-measurement
correction. The near-edge implementation remains
an offline candidate, not the online Kalman measurement; G-PER-1, G-GEO-1, G-UNC-1 and G-SMO-1
have not passed. The committed annotation backend is tracked separately; a point-mask sidecar is
not the production observation log.

**Recovery checkpoint:** Phase 0 now has scoring-window residual/association accumulators and an
offline `--include-debug` path through the pipeline, VRLOG storage, replay, and gRPC conversion.
Diagnostic bundles retain associated raw cluster boxes beside track estimates. Schema 2 baselines
exclude warm-up and retain ended tracks' contributions; schema 1 results below are historical and
not population-compatible. Empty published frames count as missed opportunities without changing
the existing tracker lifecycle policy. Accepted-only NIS remains selection-censored.

**Assignment solver correction (gap H1):** every tracker result in this plan measured before the
exact assignment solver landed ran association through a padded Hungarian solver that let its 1e18
forbidden sentinel into its arithmetic. It could return a costlier assignment whenever clusters
outnumbered tracks or some cluster had to go unassigned. The per-frame CLEAR-MOT and HOTA matching
in `l8analytics` used the same solver, with references on the rows. On kirk0 the fix changed 6 of
705 association frames and 7 of 60 confirmed tracks, fragmentation moved from 0.428 to 0.424, and
5–10 m/s mean NIS from 1.25 to 1.11
([measured outcome](../../data/maths/paper-implementation-gap-analysis.md#measured-outcome-h1)).
kirk0 is sparse; a busier site, where clusters outnumber tracks more often, may move more. These
results used the defective solver and should be re-run on macOS, in this order:

1. The D2 A/B against annotated truth (21.1 D5), both its tracking and its per-frame scoring. Both
   arms shared the solver, so the direction is likelier to hold than the magnitudes, but D5 settles
   the production measurement and should rest on a corrected run.
2. The [Phase 0/1 corpus baseline](../lidar/operations/state-estimation-phase01-corpus-baseline.md)
   through `make evidence-run`. Its schema 2 bands and recorded baseline digests will change.
3. E1.1 and E1.3 on the three-site corpus and `clar0`: association decides which observations
   feed each estimate.
4. The Columbus 0.25x replay against main, only where its absolute numbers are quoted: both arms
   shared the solver.

The perf gate needs nothing recaptured: the tuning fingerprint and the full-profile work counters
are unchanged.

Phase 1 has a default-off, bounded `l4bobserve.DetectionObservation` store and a replay path that
binds ordered PCAP digests, explicit calibration, and extractor revision before writing it. P11 now
has an opt-in coarse background-surface filter with a flat-band fallback and `GroundClipped` quality
evidence. Neither changes the position measurement or closes the Pi timing/memory, per-region
surface, current-site gradient, or G-PER-1 gates. The original 33-track list and database snapshot
are unavailable: a reproducible replacement review queue must be labelled and partitioned before it
can become held-out reference evidence. Do not call those 33 tracks labelled.

**Controlling decisions:** Phases 2–3 use Option A: `[x, y, vx, vy]`, a 4×4 covariance,
and a separate uncertainty-bearing orientation belief. Six-state Option B is deferred, not a
storage requirement. G-PER-1 is the Phase 1 exit gate; it does not block building the observation
collector. Behaviour methods may be developed against fixtures immediately, but production emission
remains gated on G-SMO-1. These decisions govern the roadmap and Q&A.

**Research declaration (2026-09-05):** The
[visibility-aware review][visibility-research] refines the mathematical contract for this plan.
Separate motion, orientation, and geometry beliefs do not imply independent errors: shape
uncertainty must propagate into pose, and shared observations or priors must not be counted
twice. Partial spans are noisy censored evidence. Course is not body-yaw truth, and a
regularised fit is not necessarily observable.

[visibility-research]: ../../data/maths/proposals/20260905-visibility-aware-object-tracking-research.md

Two principles govern every decision in this document. They are stated here because
several later sections were revised to satisfy them, and because a design that violates
either one is wrong regardless of its metrics.

### 0.1 No black boxes

For every derived state and every behavioural metric, the system must report: what sensor
evidence was observed; what physical state was estimated; which model and assumptions
were applied; how uncertain that estimate was; how far the observation deviated from the
estimate; why an observation was accepted, downweighted, rejected or marked ambiguous;
and why a metric was emitted or suppressed.

**No silent fallback may change the meaning of a quantity.** If a field called
"estimated physical reference position" cannot be estimated, it does not quietly become
something else. It becomes unavailable, with a stated reason. Section 12 revises the
degraded-mode design that previously violated this.

### 0.2 Estimate the most probable physical path, do not cosmetically smooth

The objective is not an aesthetically smooth trajectory. It is the most probable physical
path of the observed road user, given the LiDAR observations, their uncertainty, known
object geometry, class-conditioned motion constraints, and, where retrospective
estimation is permitted, subsequent observations.

> A historical state is revised only because additional evidence changes the most
> probable physical state. We do not smooth trajectories merely to make them
> appear physically plausible.

This changes the vocabulary. Product-level language uses **final trajectory estimate**,
**retrospectively refined estimate**, or **most probable physical path**. Algorithm
names stay technical: Kalman filter, RTS smoother, fixed-lag smoother are precise and
belong in contexts where an algorithm is meant.

Both the observation and the estimate are preserved, so their disagreement stays inspectable. That
is the mechanism that makes 0.1 enforceable rather than aspirational.

## Executive summary

The reported failure is a vehicle whose bounding box steps roughly one metre sideways for a few
frames and then returns. The investigation reproduced that failure exactly, using production
clustering code and a **noise-free** synthetic sensor observing a **rigid vehicle travelling in a
perfectly straight line at constant speed**.

That result reframes the whole problem. The lateral jump is not measurement noise, not occlusion
artefact, and not a motion-model deficiency. It is a deterministic property of what the pipeline
currently calls a position measurement: `WorldCluster.CentroidX/Y` is the **medoid**, an actual
LiDAR return chosen as the cluster point nearest the arithmetic mean
([cluster.go:432](../../internal/lidar/l4perception/cluster.go)). A medoid can only ever sit on a
visible surface of the vehicle, so it carries a viewpoint-dependent offset of up to half the
vehicle's width or length, and it hops discretely between faces as visibility changes.

The consequence for sequencing is direct and contradicts the current recommendation in
[pipeline-review-open-questions Q5](../../data/maths/pipeline-review-open-questions.md), which puts
a constant-acceleration state extension and then an IMM at the front of the queue. **No estimator
improvement applied to the current measurement can fix the reported problem.** A Kalman filter
assumes zero-mean white measurement noise. This error is neither zero-mean nor white: it is a bias
that is a smooth function of viewing geometry and stays correlated over tens of frames. CV, CA,
CTRA, UKF and IMM all inherit it unchanged.

The first increment is therefore an **observation model**, not an estimator.

|                                       | Mean lateral error vs truth | Max frame-to-frame hop |
| ------------------------------------- | --------------------------- | ---------------------- |
| Medoid centroid (today's measurement) | 0.676 m                     | 0.680 m                |
| OBB centre                            | 0.279 m                     | 0.565 m                |
| Near-edge anchor plus dimension prior | **0.035 m**                 | **0.370 m**            |

Method and caveats in [Section 3](#3-evidence-what-the-measurement-actually-is). The
near-edge measurement is exact outside occlusion: its entire 0.035 m mean error comes from
the three frames affected by the injected occluder, and the 0.370 m hop is the exit from
that event. That is the correct place for a large residual: visible, attributable, and
reportable rather than silently absorbed.

## 1. Current architecture

Sections 1.1–1.6 retain the original diagnostic snapshot. Subsequent delivery is recorded in
Phase 0–5 and the [September 26 review](../lidar/operations/0.5.2-sprint-review.md): versioned
Cartesian estimates, revision audit and immutable observation logs now exist. In particular,
the older statements that there is no versioning or estimator rerun path no longer describe the
merged implementation. Complete physical-body publication remains outstanding.

[retired-baseline-note]: ../DEVLOG.md#september-3-2026---perf-gate-rebuilt-a-baseline-that-states-what-it-measured

The tables below describe the original baseline unless a later delivery is explicitly noted. The
committed heading experiments now add attributed abstentions, corroborated extent bounds, and an
optional association term; they do not change the four-state filter's medoid input. The
[implementation report](lidar-heading-d2-implementation-report.md) controls those deltas. Raw
cluster extents, projected track envelopes, and whole-body shape estimates are distinct products. A
support histogram is not calibrated physical geometry.

### 1.1 Pipeline as built

```mermaid
flowchart TB
    A["L1 UDP packets<br/>l1packets/"] --> B["L2 frame assembly<br/>l2frames.FrameBuilder"]
    B --> C["L3 background EMA + Welford<br/>l3grid.BackgroundManager"]
    C --> D["foreground polar points<br/>[]PointPolar"]
    D --> E["TransformToWorld(pts, nil, id)<br/>pose is nil: world == sensor frame"]
    E --> F["HeightBandFilter<br/>l4perception/ground.go"]
    F --> G["VoxelGrid (optional)"]
    G --> H["DBSCAN 2D xy<br/>l4perception/cluster.go"]
    H --> I["computeClusterMetrics<br/>medoid centroid + PCA OBB"]
    I --> J["Tracker.Update(clusters, frame.StartTimestamp)"]
    J --> K["predict: CV, 4-state"]
    K --> L["associate: Hungarian over Mahalanobis"]
    L --> M["update: KF on medoid xy"]
    M --> N["heading: EMA outside the filter<br/>4 guards"]
    N --> O["L6 classify"]
    O --> P["persist lidar_tracks + lidar_track_observations"]
    O --> Q["gRPC FrameBundle to visualiser"]
    style I fill:#fde8e8,stroke:#b91c1c
    style N fill:#fff2cc,stroke:#9a6b16
```

The red node is where the reported defect originates. The amber node shows where orientation lives
outside the estimator that owns the rest of the state.

### 1.2 Component inventory

| Concern                | Location                                                                                                                      | Key symbol                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Background subtraction | [l3grid/background.go](../../internal/lidar/l3grid/background.go), [foreground.go](../../internal/lidar/l3grid/foreground.go) | `BackgroundManager`, EMA plus Welford variance               |
| Clustering             | [l4perception/cluster.go:268](../../internal/lidar/l4perception/cluster.go)                                                   | `DBSCAN`, 2D xy, `SpatialIndex` grid                         |
| Cluster metrics        | [l4perception/cluster.go:432](../../internal/lidar/l4perception/cluster.go)                                                   | `computeClusterMetrics`                                      |
| Bounding box           | [l4perception/obb.go:26](../../internal/lidar/l4perception/obb.go)                                                            | `EstimateOBBFromCluster`, PCA on xy                          |
| Heading smoothing      | [l4perception/obb.go](../../internal/lidar/l4perception/obb.go)                                                               | `SmoothOBBHeading`, EMA with wrap handling                   |
| Track creation         | [l5tracks/tracking.go](../../internal/lidar/l5tracks/tracking.go)                                                             | `Tracker.initTrack`                                          |
| Association            | [l5tracks/tracking_association.go](../../internal/lidar/l5tracks/tracking_association.go)                                     | `associate`, `mahalanobisDistanceSquared`, `HungarianAssign` |
| Prediction             | [l5tracks/tracking_association.go](../../internal/lidar/l5tracks/tracking_association.go)                                     | `predict`, constant velocity                                 |
| Update                 | [l5tracks/tracking_update.go](../../internal/lidar/l5tracks/tracking_update.go)                                               | `update`                                                     |
| Lifecycle              | [l5tracks/tracking.go](../../internal/lidar/l5tracks/tracking.go)                                                             | tentative to confirmed to deleted, hits and misses           |
| Classification         | [l6objects/classification.go](../../internal/lidar/l6objects/classification.go)                                               | `TrackClassifier`                                            |
| Quality                | [l6objects/quality.go](../../internal/lidar/l6objects/quality.go)                                                             | `ComputeTrackQualityMetrics`                                 |
| Persistence            | [storage/sqlite/track_store.go](../../internal/lidar/storage/sqlite/track_store.go)                                           | `InsertTrack`, `InsertTrackObservation`                      |
| Composition            | [pipeline/tracking_pipeline.go](../../internal/lidar/pipeline/tracking_pipeline.go)                                           | `NewFrameCallback`                                           |
| Debug capture          | [debug/collector.go](../../internal/lidar/debug/collector.go)                                                                 | `DebugFrame`, innovations, gating ellipses                   |
| Offline evaluation     | [adapters/ground_truth.go](../../internal/lidar/adapters/ground_truth.go)                                                     | `GroundTruthEvaluator`, temporal IoU only                    |
| Estimator selection    | [config/tuning.go](../../internal/config/tuning.go)                                                                           | `L5Config.Engine`, registry                                  |

### 1.3 State of the current tracker

`TrackedObject` ([tracking.go:17](../../internal/lidar/l5tracks/tracking.go)) carries a
four-element Kalman state `[x, y, vx, vy]` with a 4x4 covariance `P`, plus about thirty further
fields that are running aggregates, quality counters and rendering hints. The measurement is
`H = [I2 | 0]` on the medoid, with a single scalar `MeasurementNoise` (`0.05`, so sigma is about
0.22 m) applied isotropically at every range and point count.

### 1.4 Direct answers to the inspection questions

| Question                                   | Finding                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where are raw observations retained?       | Default-off offline L4 retention keeps bounded evidence; `l4bobserve` owns isolated snapshots. No production immutable observation store is wired.                                                                                                                                                                                |
| Can a track's historical state be revised? | No. `History` is append-only `[]TrackPoint` capped at 200 entries, and rows in `lidar_track_observations` are written once per frame with `INSERT OR REPLACE`. There is no versioning, no estimator identity, and no re-run path.                                                                                                 |
| What timestamps are used?                  | The tracker still uses frame-start time for all clusters. First-member capture time survives in `TSUnixNanos`; retained evidence keeps per-point time. An effective measurement-time and deskew contract remain open.                                                                                                             |
| What coordinate systems?                   | One. `TransformToWorld(foregroundPoints, nil, sensorID)` at [tracking_pipeline.go:469](../../internal/lidar/pipeline/tracking_pipeline.go) passes a **nil pose**, so the identity transform applies and the "world frame" is the sensor frame. The `Pose` type and a pose table design exist and are unused by the live pipeline. |
| Is orientation available?                  | Yes, but outside the estimator. `OBBHeadingRad` is a per-frame PCA axis passed through velocity or displacement disambiguation, three rejection guards, and an EMA with alpha 0.08. It is not part of the state vector, has no covariance, and cannot be predicted forward.                                                       |
| Per-frame or whole-track dimensions?       | Both, inconsistently. `OBBLength/Width/Height` are instantaneous; `BoundingBoxLengthAvg/WidthAvg/HeightAvg` are running means over the track. Neither is a dimension estimate with uncertainty, and the running mean is contaminated by partially observed frames.                                                                |
| What confidence information exists?        | Track-level only: `ObjectConfidence`, `QualityScore`, alignment and jitter aggregates, merge and split flags. Nothing per frame. `P` exists in memory and reaches the visualiser but is never persisted.                                                                                                                          |
| What point data survives clustering?       | Scalar features and OBB survive. Opt-in offline retention adds bounded XYZ, intensity, and acquisition time. XYZ samples reach VRLOG; per-point acquisition metadata is not yet persisted there.                                                                                                                                  |

### 1.5 Measured facts from the production database

**This section is canonical.** The behaviour plan cites these figures rather than restating
them, so a re-measurement updates one place.

**Provenance limitation:** these aggregate measurements are historical. Neither the original
33-track list nor its database snapshot can be recovered from the available material. The current
database has grown, so a new extraction cannot silently inherit the original population or claim.
The replacement extractor is [lidar-jump-candidates.py](../../scripts/lidar-jump-candidates.py):
it records the ordered input-row digest, method version, thresholds, candidate IDs, and peak
timestamps. Its five-point time-domain fit includes the centre point and uses future samples; this
is an attenuated, non-causal anomaly proxy, not physical motion truth. It excludes gaps above
0.3 s,
requires lifetime maximum speed at least 6 m/s and local fit speed at least 2 m/s, and queues
excursions above 0.5 m. Review causes and group physical-object episodes before freezing
partitions.

Sample: `sensor_data.db`, 55,315 tracks and 3,526,860 observations.

| Fact                                                                                                                           | Value                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Lateral residual against a local five-point straight-line fit, moving tracks (max speed at least 6 m/s), p50 / p95 / p99 / max | 0.021 / 0.150 / 0.316 / 2.43 m                                        |
| Moving tracks with at least one excursion above 0.5 m                                                                          | **11.3 %** (33 of 293)                                                |
| Near-stationary tracks with the same excursion                                                                                 | 1.4 % (4 of 288)                                                      |
| Observation interval for moving tracks: fraction at one sensor period (100 ms)                                                 | **43.6 %**                                                            |
| Remaining intervals                                                                                                            | 20.7 % at 200 ms, 19.9 % at 300 ms, 11.7 % at 400 ms, 1.3 % at 500 ms |
| Tracks above 10 m/s with at least 25 observations                                                                              | 108 of 26,732                                                         |
| `occlusion_count`, `max_occlusion_frames` in `lidar_tracks`                                                                    | all zero                                                              |
| `track_duration_secs`, `spatial_coverage`, `noise_point_ratio`                                                                 | all null                                                              |
| `lidar_track_observations` storage                                                                                             | 569 MB for 3.53 M rows, 161 bytes per row                             |

Two of these deserve emphasis.

First, the residual numbers above are measured on the **already filtered** output. The Kalman
posterior is what is persisted, so the raw measurement excursions are larger than the table shows.

Second, a moving track is associated to a cluster on only about 44 % of sensor frames. The
effective observation rate for a moving vehicle is roughly 5 Hz, not the sensor's 10 Hz. That
single number constrains everything downstream: acceleration observability, jerk feasibility,
smoothing lag, and the value of any multiple-model estimator. It also means detection and
association, not the motion model, are the current bottleneck on trajectory quality.

### 1.6 Defects found while reading

| Defect                                                                                                    | Evidence                                                                                                                                 | Consequence                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lidar_track_observations` stores the **estimate**, not the observation, under a name that says otherwise | [tracking_pipeline.go:650](../../internal/lidar/pipeline/tracking_pipeline.go) writes `track.X`, `track.Y`, `track.VX`, `track.VY`       | The observation is unrecoverable after the fact, so no estimator can ever be re-run or compared offline                                                                         |
| Three fields in that row are lifetime aggregates, contradicting the comment above them                    | `SpeedMps: track.AvgSpeedMps`, `HeightP95: track.HeightP95Max`, `IntensityMean: track.IntensityMeanAvg`                                  | Per-frame speed is not recoverable from the table at all                                                                                                                        |
| `InsertTrack` writes only the 15 `TrackMeasurement` columns                                               | [track_store.go:92](../../internal/lidar/storage/sqlite/track_store.go)                                                                  | Six quality columns in `lidar_tracks` are permanently zero or null                                                                                                              |
| The visualiser drops the observation for every tracked object                                             | `adaptUnassociatedClusters` at [adapter.go:222](../../internal/lidar/l9endpoints/adapter.go) skips clusters with a non-empty association | It is currently impossible to see observation against estimate in the visualiser, which is precisely the view needed to tune this work                                          |
| The debug collector is never wired                                                                        | [tracking_pipeline.go](../../internal/lidar/pipeline/tracking_pipeline.go) calls `AdaptFrame(..., nil)`                                  | Innovation, gating and prediction capture exist in code and in the proto, and produce nothing at runtime                                                                        |
| Per-cluster capture time is computed and thrown away                                                      | `WorldCluster.TSUnixNanos` set in `computeClusterMetrics`, unused by `Tracker.Update`                                                    | Intra-frame timing error is unmodelled; objects near the azimuth wrap take a full frame period of apparent along-track displacement                                             |
| `lidar_run_tracks` has no per-frame rows                                                                  | migration 000011                                                                                                                         | Offline comparison between estimator versions can only compare track-level summaries by temporal IoU. `TrackMatchResult.SpatialDistance` is documented as "not yet implemented" |

## 2. Problems, ranked

| #   | Problem                                                            | Root cause                                                                                                                                                                                                                                                                                                             | Severity                                                                                                           |
| --- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| P1  | Lateral position steps of up to about 1 m on straight-line travel  | The measurement is a visible-surface point, not an object centre. Bias up to `W/2` laterally and `L/2` longitudinally, switching discretely between faces                                                                                                                                                              | **Critical**: this is the reported defect                                                                          |
| P2  | Systematic along-track drift across a pass                         | The medoid slides from the front of the visible face to the rear as the aspect angle sweeps, producing a signed position error that reverses at closest approach and reads as decelerate-then-accelerate                                                                                                               | **Critical**: corrupts the speed product                                                                           |
| P3  | Observations are not retained                                      | `lidar_clusters` empty, cluster points discarded, observation table holds the estimate                                                                                                                                                                                                                                 | **Critical**: blocks every offline comparison this plan depends on                                                 |
| P4  | Association misses about 56 % of frames on moving tracks           | Under investigation; candidates are gating against a biased prediction, cluster fragmentation, frame throttling, and an assignment cost that favours whichever track is vaguer ([gap analysis S3](../../data/maths/paper-implementation-gap-analysis.md#computed-s3), pinned in `association_covariance_bias_test.go`) | **High**: halves the effective sample rate                                                                         |
| P5  | Orientation is estimated outside the estimator                     | EMA plus three guards, no covariance, cannot be predicted                                                                                                                                                                                                                                                              | **High**: blocks any geometric observation model, which needs a predicted heading                                  |
| P6  | Measurement noise is one isotropic scalar                          | `MeasurementNoise = 0.05` for all ranges, point counts and aspects                                                                                                                                                                                                                                                     | **High**: gating and gain are wrong at both ends of the range envelope                                             |
| P7  | Dimensions collapse to the thickness of the one visible face       | `BoundingBoxLengthAvg` and siblings average per-frame extents that are themselves the wrong quantity under single-face visibility. Measured: 73 % of moving tracks in run `f84105d8` carry an estimated width below 1.0 m, mode 0.1 to 0.3 m; see 3.4                                                                  | **High**: starves the classifier, 81 % unclassified in that run, and breaks every clearance measurement downstream |
| P8  | No per-frame residual record                                       | Debug collector unwired, nothing persisted                                                                                                                                                                                                                                                                             | **Medium**: no way to distinguish a bad measurement from a real manoeuvre after the fact                           |
| P9  | Single frame timestamp for all clusters                            | `Tracker.Update(clusters, frame.StartTimestamp)`                                                                                                                                                                                                                                                                       | **Medium**: up to 100 ms of unmodelled time offset, azimuth-dependent                                              |
| P10 | Sensor frame is the only frame                                     | nil pose                                                                                                                                                                                                                                                                                                               | **Medium**: blocks lane and stop-line work entirely                                                                |
| P11 | Ground removal is a flat height band and is not slope-aware        | `HeightBandFilter.FilterVertical` keeps `z_floor <= z <= z_ceiling` on absolute Z in the sensor frame; [ground-plane-maths.md](../../data/maths/ground-plane-maths.md) records "not slope-aware" as a known limit                                                                                                      | **Critical on graded sites**: see 2.1                                                                              |
| P12 | Observation and estimator-conditioned interpretation are conflated | The previously proposed `Observation` type mixed sensor-derived fields with fields that require a predicted pose, such as aspect angle and visible-face identity                                                                                                                                                       | **High**: two estimator versions could not consume the same evidence reproducibly                                  |

P1 and P2 are the same defect seen along two axes. P3 is the one that gates the work: until
observations are retained, no decision gate in this plan can be evaluated on real data.

### 2.1 P11 is a correctness problem, not a future refinement

Deployment sites are graded, so this matters now. A band on absolute Z in a frame whose origin
is the sensor does not follow the road. Across a scene with a grade, the same pair of
thresholds sits at a different height above the road surface at each range, with two
consequences that pull in opposite directions:

| Where the road falls away from the sensor                                                          | Where the road rises toward the sensor                                                   |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| The floor threshold sits **above** the surface, so the lower part of each vehicle is clipped       | The floor threshold sits **below** the surface, so ground returns are admitted           |
| Cluster loses its lower returns: point count falls, OBB height shrinks, the base-Z reference moves | Ground merges with the object: extents inflate, the near face is no longer the vehicle's |

Both corrupt the cluster extents that the near-edge measurement in Section 9 depends on. That makes
P11 a direct threat to the fix this plan proposes, not a separate concern to be handled later.

**It also threatens Experiment E1.** On a straight graded approach, range correlates with
grade-induced filter error, and range correlates with aspect angle. E1.1 conditions the measurement
error on aspect angle; a range-correlated ground artefact could therefore masquerade as, or mask,
the aspect-conditioned bias the experiment exists to detect. Section 16.5 carries the mitigation.

The remedy belongs at L4 and is scoped in Section 14.3: the band becomes a height **above an
estimated local surface** rather than above the sensor plane. The surface model itself is L7
work, so Phase 1 uses the cheapest sufficient approximation and records the residual grade
error rather than waiting for the full model.

**Measured on 23 sites (October 27, 2026).** 19 first segments tilt by 1 % or more against the
sensor's plane, to 5.53 %, so the fixed band sits up to 1.66 m off the fitted plane 30 m along the
fall line; the cell planes depart from one plane by more than 0.2 m at p90 where the traffic goes
on 22 sites ([ground surface read](../lidar/operations/ground-surface-corpus-read-2026-10.md)).

## 3. Evidence: what the measurement actually is

### 3.1 Method

A synthetic Hesai Pandar40P was modelled: 0.2 degree azimuth steps, fourteen elevation rings
spanning the dense band, sensor at the origin 3 m above the road (the deployed sensor sits about
2.3 m up). A 4.5 x 1.8 x 1.5 m box vehicle
travels in a dead-straight line at exactly 12.0 m/s past the sensor at 5 m lateral offset, sampled
every 100 ms. Returns are generated only on faces the sensor can see, by slab intersection. Frames
18 to 20 have a 1.2 degree azimuth wedge deleted to model a foreground occluder.

**There is no measurement noise of any kind**: no range error, no intensity model, no
background-subtraction error, no dropped returns beyond the injected wedge. The points are then
passed to the production `l4perception.DBSCAN` and the production `EstimateOBBFromCluster`.

The prototype lives in the session scratchpad. Promote it into `internal/lidar/l4perception`
as the seed of the synthetic corpus in [Section 16](#16-evaluation-corpus). Caveats: the
vehicle is a box, the road is flat, there is no ground return and no second object. These
simplifications all make the result _conservative_, because each of them would add error to
the production path rather than remove it.

**Promoted, with one correction to this section.** The generator now lives in
[synthetic_pass.go](../../internal/lidar/l4perception/synthetic_pass.go). The ring
configuration described above cannot be the one that produced Section 3.2's table: the dense
band's steepest ring is about -6.7 degrees, which from a 3 m mounting first descends to the
vehicle's 1.5 m roof height at 12.7 m, and the vehicle passes within 5.1 m. A 14-ring dense
band therefore sees nothing at all over the middle of the pass, yet 3.2 reports 248 points at
frame 19. Rather than guess at the difference, the promoted generator fires the real
Pandar40P elevation table read from deployed hardware, which covers the whole pass.

Consequently **Section 3.2's per-frame figures are not reproduced, and the mechanism is.**
With the real ring table the medoid pins to exactly -0.900 m — `W/2` for a 1.8 m vehicle — on
20 of 40 frames, with a worst frame-to-frame hop of 0.806 m while nothing physical moves.
That is Section 3.3's finding, and it is what the tests assert; the exact table above should
be read as indicative of the mechanism rather than as a reproducible fixture.

### 3.2 Result

Lateral offset of each candidate measurement from the true vehicle
centre, selected frames of a 40-frame pass:

| frame | truth x | points | medoid dy  | OBB centre dy |
| ----- | ------- | ------ | ---------- | ------------- |
| 0     | -24.0   | 96     | -0.231     | -0.632        |
| 2     | -21.6   | 132    | **-0.900** | -0.409        |
| 5     | -18.0   | 169    | **-0.238** | -0.615        |
| 6     | -16.8   | 181    | **-0.900** | -0.359        |
| 8     | -14.4   | 216    | **-0.366** | -0.042        |
| 9     | -13.2   | 231    | **-0.900** | -0.223        |
| 13    | -8.4    | 394    | -0.900     | -0.153        |
| 19    | -1.2    | 248    | 0.069      | -0.182        |
| 26    | 7.2     | 368    | -0.900     | -0.333        |

Maximum frame-to-frame excursion from the constant-velocity path: **1.119 m for
the medoid**, 0.575 m for the OBB centre.

### 3.3 Reading the result

The medoid sits at exactly -0.900 m whenever the near side face dominates the point set,
which is `W/2` for a 1.8 m vehicle. It jumps to roughly -0.24 m when enough of an end face
appears to pull the arithmetic mean forward, because the nearest actual return then lies on
that end face instead. The hop is about 0.67 m, it happens between adjacent frames, it
reverses, and **nothing physical moved**.

Three conclusions follow, and each of them changes a decision later in this plan.

**Filtering cannot fix it.** The error is deterministic given viewing geometry and correlated over
tens of frames. It violates the zero-mean white-noise assumption that gives the Kalman filter its
optimality. Every estimator in the comparison matrix carries it forward unchanged.

**Point count does not predict it.** Frame 13 has the most points in the pass, 394, and carries the
full -0.900 m bias. Frame 19 has 248 points and is nearly unbiased. The intuition in the brief,
that six points at long range deserve less authority than hundreds nearby, is correct about
_variance_ and wrong about _bias_. An uncertainty model built on point count and range alone will
happily assign high confidence to the most biased observations in the dataset. This is the single
most important constraint on [Section 8](#8-uncertainty-matrix).

**The fix is a measurement definition.** Three candidates were tested against the same frames:

| Candidate                                              | Mean absolute lateral error | Max hop     |
| ------------------------------------------------------ | --------------------------- | ----------- |
| Medoid centroid                                        | 0.676 m                     | 0.680 m     |
| OBB centre                                             | 0.279 m                     | 0.565 m     |
| Nearest OBB corner, reconstructed with true dimensions | 0.202 m                     | 1.398 m     |
| Nearest corner with temporal identity selection        | 0.337 m                     | 0.675 m     |
| **Near-edge percentile plus dimension prior**          | **0.035 m**                 | **0.370 m** |

The corner results are the useful negative. Corner anchoring reduces mean bias but makes the
worst hop worse, because the identity of the nearest corner flips mid-pass. Adding temporal
identity selection fixes the flip and still does not beat the OBB centre, because the
_observed box extents_ are themselves wrong when only part of the vehicle is visible, so
reconstructing from a corner inherits that error.

What works is measuring only the surface that is actually observed. The near face of the vehicle is
densely and reliably sampled. The far face is not observed at all and must come from a prior.
Taking the 5th percentile of the cluster's lateral coordinate as the near-edge position and pushing
outward by `W/2` from the dimension estimate gives 0.035 m mean error over the pass.

The distribution of that error matters more than its mean. On 37 of the 40 frames the error is
0.000 m to three decimal places. All of it lives in the three frames the occluder touches, where it
reaches 0.671 m before returning. The measurement does not degrade gracefully into a slightly worse
estimate: it is exact when the near face is visible and it fails visibly when it is not, which is
the behaviour that makes an uncertainty model and a residual record worth having.

That is the minimum useful geometric representation, and it is far short of a vehicle CAD model.

### 3.4 The same mechanism, confirmed on real data

The result above is synthetic. Run `f84105d8-b3be-416f-8809-551ef6bfce10` confirms the
mechanism on real traffic, and it does so through a second symptom that the synthetic model
predicts but that had not previously been checked.

The run: 6,846 frames, 11 m 03 s, replayed from `soma1-static-0.pcap` at **playback rate 0.1**,
build 0.5.1-pre31, 2,038 tracks. The slow playback matters as a control: at one tenth speed the
frame-rate throttle is not engaged, so nothing below can be dismissed as a throughput artefact.

**Estimated width collapses on moving tracks.**

| Estimated width | Moving tracks (max speed >= 3 m/s) |
| --------------- | ---------------------------------- |
| 0.1 m           | 50                                 |
| 0.2 m           | 53                                 |
| 0.3 m           | 42                                 |
| 0.4 m           | 21                                 |
| 0.5 m           | 12                                 |
| 0.6 m           | 19                                 |
| 0.7 m and above | 91                                 |

**172 of 288 moving tracks, 60 %, carry an estimated width below 0.5 m**, which is
narrower than a pedestrian. **210, or 73 %, are below 1.0 m**, which is narrower
than any car. The mode sits at 0.1 to 0.3 m.

That is not a plausible width for anything moving at 3 m/s or more. It is the **thickness of a
single observed face**, set by range noise and surface curvature, which is exactly what the sensor
sees when only the near side of a vehicle returns points.

**This is the same cause as the position bias.** Section 3.3 showed that with only the near face
visible, the medoid sits at `W/2` from the true centre. The identical visibility condition makes
the observed extent across the object collapse to the face's own thickness. One mechanism, two
symptoms, and the second is now measured on real traffic rather than inferred.

Corroborating figures from the same run:

| Observation                                                            | Value                                                          |
| ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| Tracks with no class assigned                                          | **1,648 of 2,038, 81 %**                                       |
| Tracks classified `car`                                                | 15, mean 4.37 x **0.85** x 1.78 m                              |
| Mean observations per moving track                                     | **6**                                                          |
| Example from the track inspector: `trk_4a27c73c`, class `car`, 8.0 m/s | L x W x H = **0.8 x 0.2 x 0.2 m**, `Hits: 0` while `Confirmed` |

Three things follow.

**The classifier is being starved, not mistuned.** It reads dimensions and speed. When 73 % of
moving tracks present a sub-metre width, an 81 % unclassified rate is the arithmetic consequence,
not an independent defect. Even the fifteen tracks it does call `car` carry a mean width of 0.85 m
against a real 1.8 m, so the bias survives classification.

**Defect P7 is worse than "biases the mean".** The running mean over per-frame extents is not
merely pulled low by partial views; the per-frame extents themselves are the wrong quantity
whenever one face dominates. Section 9.2's admissibility rules exist for precisely this, and this
run is the evidence that they are load-bearing rather than fastidious.

**Mean 6 observations per moving track** indicates severe fragmentation, well below the
42-observation median measured across the production database in Section 1.5. The tuning hash for
this run differs from production, so treat the absolute figure as run-specific rather than as a new
baseline; the direction is consistent with defect P4 either way.

### 3.5 The S2 captures reproduce the limp across three placements

The September 2026 S2 captures add the replication the single `soma1` run could not provide. Three
ten-minute streams were assembled from adjacent files at the same stationary placement. The first
file supplied five minutes of background warm-up; measurements include only tracks born after the
second file began. Each second file is classified as a fully static five-minute segment by
`pcap-split`. Static still describes the sensor, not the traffic.

The replay used the L1–L6 path in `lidar-bench` at commit `6d8c799e6`. A diagnostic collector
retained the track history which the perf report normally discards. Moving means maximum estimated
speed of at least 3 m/s. The excursion screen uses the local five-point straight-line fit specified
in Section 1.5 and gate G-GEO-1, with the perpendicular residual measured at the centre point.

| Measured file                       | Moving tracks | Width below 1.0 m | Width below 0.5 m | Tracks at least 6 m/s | Any local residual above 0.5 m | Local residual p99 |
| ----------------------------------- | ------------: | ----------------: | ----------------: | --------------------: | -----------------------------: | -----------------: |
| `s2-1_20260901131346_00006.pcap`    |            60 |       23 (38.3 %) |       11 (18.3 %) |                    20 |                     3 (15.0 %) |            0.310 m |
| `s2_sf_3_20260902134538_00007.pcap` |           178 |      100 (56.2 %) |       52 (29.2 %) |                   100 |                    11 (11.0 %) |            0.346 m |
| `s2_sf_4_20260902153250_00003.pcap` |           149 |       79 (53.0 %) |       44 (29.5 %) |                    72 |                     8 (11.1 %) |            0.338 m |
| **Pooled**                          |       **387** |  **202 (52.2 %)** |  **107 (27.6 %)** |               **192** |                **22 (11.5 %)** |        **0.343 m** |

The pooled 11.5 % excursion rate is effectively the 11.3 % production result in Section 1.5, now
repeated on another day and at three sensor placements. More than half of moving tracks are still
narrower than 1 m. The proportion changes with viewpoint, as the visible-face explanation
predicts, but it does not disappear. This strengthens both recommendations: replace the medoid
with an explicit visible-face measurement, and treat dimensions as censored evidence rather than
averaging observed extents into an object size.

Four replay windows are particularly useful for finding the visible symptom, the
sideways step and correction operators describe as a limp. Offsets are from the named
file, not from the temporary joined stream:

| Capture-relative window                       | Maximum speed | Mean width | Maximum five-point lateral residual |
| --------------------------------------------- | ------------: | ---------: | ----------------------------------: |
| `s2-1_...00006.pcap`, +259.7 s to +263.8 s    |       6.4 m/s |     0.14 m |                              0.68 m |
| `s2_sf_3_...00007.pcap`, +13.7 s to +17.8 s   |       6.3 m/s |     0.71 m |                              0.71 m |
| `s2_sf_4_...00003.pcap`, +77.4 s to +84.8 s   |       9.9 m/s |     0.66 m |                              0.88 m |
| `s2_sf_4_...00003.pcap`, +159.5 s to +165.8 s |       8.9 m/s |     0.83 m |                              0.72 m |

These are candidate labelling windows, not ground truth. A turn, a merge, or a bad association can
also produce a large local residual. Visual review should label what happened, then the observation
dump required by E1 should decide whether the medoid moved with visible-face geometry. The screen
tells us where to look; it does not get to appoint itself witness and judge.

## 4. Target architecture

### 4.1 Stage boundaries

The dashed feedback edge in the earlier draft, from the estimator back into the observation model,
was correct about the physics and wrong about the data model. It made a single `Observation` type
depend on a track prediction, which means two estimator versions could not consume the same
evidence. The fix is to split the concept rather than the flow.

```mermaid
flowchart TB
    A["L3 foreground points"] --> B["L4 cluster extraction<br/>points retained"]
    B --> C["<b>DetectionObservation</b><br/>immutable sensor evidence<br/>no track, no estimator"]
    C --> D["L5 prediction<br/>per active track"]
    D --> E["L5 candidate association"]
    E --> F["<b>MeasurementInterpretation</b><br/>observation x prediction x object model<br/>x estimator version"]
    F --> G["L5 gating and likelihood"]
    G --> H["L5 state update"]
    H --> I["online EstimatedState<br/>+ Residual record"]
    I --> J["L5b retrospective refinement<br/>fixed lag, then full-track RTS"]
    J --> K["<b>TrajectoryEstimate</b><br/>final"]
    K --> L["L6 classification"]
    K --> M["L8 road-user trajectory primitives"]
    N["L7 road surface and roadway geometry"] -.explicit input.-> F
    N -.explicit input.-> M
    style C fill:#dff3e4,stroke:#2f6b3b
    style F fill:#dff3e4,stroke:#2f6b3b
    style K fill:#dff3e4,stroke:#2f6b3b
```

Three things changed from the previous draft.

**The observation splits in two.** `DetectionObservation` is immutable sensor evidence: what the
cluster is, independent of any track. `MeasurementInterpretation` is what that evidence means
_given_ a candidate track prediction, an object model and an estimator version. The interpretation
is derived, versioned and disposable; the observation is evidence and is never rewritten. Section
5.2 gives the types and the field-by-field split.

**Interpretation happens after association, not before.** You cannot decide which face of a vehicle
you are looking at without knowing which vehicle it is. The ordering is therefore predict,
associate on cheap track-agnostic geometry, then interpret the measurement against the chosen
track, then gate on the interpreted likelihood. Association can interpret against several candidate
tracks and compare, which is the same operation run more than once, not a different one.

**Road-surface geometry is an explicit input, not an assumption.** It enters the measurement
interpretation, because the near-edge measurement and the ground reference both depend on
where the road surface is, and it enters the behaviour primitives, because distance along a
road and lateral offset from it are surface-relative. It is drawn as an input so that its
absence is visible: with no surface model, the interpretation falls back to a stated planar
assumption and records that it did. See Section 14.

The prior still improves association and settles where state estimation, association and
classification interact. A prediction unbiased by half a vehicle width is a better gate centre,
and P4's 56 % frame miss rate is partly a gating problem. Association should improve as a side
effect of fixing the measurement; measure it.

### 4.2 What stays where

| Concern                                            | Layer         | Rationale                                                        |
| -------------------------------------------------- | ------------- | ---------------------------------------------------------------- |
| Raw points, cluster membership                     | L4            | Already the owner; needs retention, see companion plan           |
| Visible-surface extraction, measurement covariance | **L4b (new)** | Needs points and sensor geometry, neither of which belongs in L5 |
| Association                                        | L5            | Unchanged in position, improved input                            |
| Online filter, geometry state                      | L5            | Unchanged in position                                            |
| Residual computation and record                    | L5            | Only the filter knows the innovation covariance                  |
| Fixed-lag smoothing                                | **L5b (new)** | Needs a bounded history buffer; separable and testable alone     |
| Full-track smoothing                               | L8, offline   | Runs at track close or on demand over stored observations        |
| Behaviour metrics                                  | L8            | Consumes the final estimate, never the online one                |
| Lane and stop-line context                         | L7            | Already reserved in the architecture chart                       |

`L5h Motion extensions` is already an explicit gap node in the
[architecture concept chart](../../ARCHITECTURE.md), fed from `L5bg`. This work fills it.

### 4.3 Estimator selection is already plumbed

`config/tuning.defaults.json` sets `l5.engine = "cv_kf_v1"`, and the engine registry in
[config/tuning.go](../../internal/config/tuning.go) already declares `imm_cv_ca_v2` and
`imm_cv_ca_rts_eval_v2` with fields for transition probabilities, acceleration process noise and an
RTS window. Those are schema stubs with no defaults block and no implementation. New estimators
slot in here. No new selection mechanism is needed.

## 5. Observation, interpretation and estimated state

### 5.1 Three concepts, not two

The earlier draft had two: observation and estimate. That was one too few, and the
missing middle is where reproducibility lives.

| Concept                     | Definition                                                                | Depends on                                                             | Mutability                                          |
| --------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------- |
| `DetectionObservation`      | What the sensor and the clusterer produced for one detection in one frame | Sensor, L3, L4 only                                                    | **Immutable evidence.** Written once, never revised |
| `MeasurementInterpretation` | What that evidence means as a measurement of a particular tracked object  | Observation, a track prediction, an object model, an estimator version | Derived and versioned. Freely recomputed            |
| `EstimatedState`            | The estimator's belief about the physical object                          | The history of interpretations accepted for that track                 | Versioned by `(estimator_id, stage)`                |

The test for which side a field belongs on is mechanical: **could you compute it before you knew
which track this detection belongs to?** Range from the sensor: yes, observation. Aspect angle
relative to the object's heading: no, that needs a predicted heading, so interpretation. Point
count: observation. Which face is visible: interpretation. Measurement covariance: interpretation,
because its anisotropy is defined relative to a predicted pose.

By that test, several fields in the previous draft's `Observation` were misplaced: `AspectRad`,
`VisibleFaces`, `Edges`, `SigmaRadial` and `SigmaTangential` all require a prediction. They move.

By this definition, the track's `OBBHeadingRad` is a derived heading estimate, not an independent
observation. The current guarded smoother and default-off axis candidate do not give it calibrated
uncertainty. Raw cluster extents describe visible support; published track extents may also include
temporal processing or projection into the filtered heading. Neither product alone certifies
physical vehicle dimensions. Keep those origins distinct.

**Why this matters concretely.** Two estimator versions must be able to consume the same stored
evidence and legitimately disagree, without either of them rewriting the evidence. That is what
makes the offline estimator comparison in Section 11.2 a query rather than a re-run, and it is
what makes Experiment E1 possible at all.

### 5.2 Proposed evidence and interpretation contracts

`DetectionObservation` is implemented as immutable evidence. D2 is implemented as an opt-in
OBB-centre filter input (`obb_centre_v1`, with a medoid fallback); the production input is the
medoid (21.1 D5). Cluster acquisition time, frame time and source are recorded on the legacy
tracker row. `MeasurementInterpretation` now has a bounded in-memory
candidate helper for E1: it records the OBB-centre input, geometry-conditioned covariance and the
nearest visible OBB boundary when a calibrated sensor origin is supplied. It does **not** promote
that boundary into the online filter: no physical centre may be inferred from an unseen face before
E1. Versioned SQLite estimate and residual tables, and a store which requires their source,
calibration, estimator, observation-model and parameter identities, are implemented. Their live
wiring remains deliberately disabled until the capture/pose owner supplies the missing live source
and calibration identities. Evidence is immutable; interpretations are derived and versioned.
Persist units and model identities explicitly.

| Record                    | Fields                                                                                        | Contract                                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Detection identity        | `ObservationID`, `SensorID`, `FrameID`, `ClusterID`                                           | Identify one track-independent detection and its source                                                                      |
| Detection timing          | `CaptureUnixNanos`, `FrameUnixNanos`                                                          | Signed 64-bit capture nanoseconds; retain the cluster time separately from frame start                                       |
| Raw geometry              | `MedoidX/Y/Z`, `OBB`, `Points`                                                                | Unmodified L4 geometry and a bounded retained point sample; never replace these with a filtered state                        |
| Candidate primitives      | `CandidatePlanes`, `CandidateEdges`                                                           | Track-independent fits; object-face names are assigned only by an interpretation                                             |
| Sensor-relative support   | `RangeMetres`, `BearingRad`, `ElevationRad`, `AngularExtentRad`, `PointCount`, `PointDensity` | Density is points per square metre of apparent frontal area; support does not certify unseen extent                          |
| Detection quality         | `NearestNeighbourM`, `Fragmented`, `GroundClipped`, `IntensityMean`                           | Track-agnostic quality; ground clipping records contact with the filtering boundary                                          |
| Sensor noise              | `SigmaRange`, `SigmaTangential`                                                               | Sensor/support noise only; track-conditioned uncertainty belongs in the interpretation                                       |
| Edge measurement          | `Face`, `Offset`, `Sigma`, `Support`, `Truncated`                                             | Signed offset in metres from the track origin along a face normal; uncertainty, supporting points, and clipping              |
| Interpretation identity   | `ObservationID`, `TrackID`, `EstimatorID`, `ObsModelID`, `ParamHash`                          | Recomputable mapping of one observation to one candidate track and model version                                             |
| Interpretation prediction | `PredictedX/Y`, `PredictedHeadingRad`, `PredictedHeadingSigma`                                | Preserve the prediction used to select faces so the decision can be audited                                                  |
| Interpreted geometry      | `AspectRad`, `VisibleFaces`, `Edges`                                                          | Track-conditioned aspect and face hypotheses; near-side, far-side, leading, and trailing are labels, not direct sensor facts |
| Filter input              | `Z`, `R`, `Dimension`                                                                         | Measurement vector, covariance in the declared frame, and dimension; one visible face may constrain only one axis            |
| Surface context           | `SurfaceModelID`, `PlanarFallback`                                                            | Identify the road surface used or declare the planar fallback                                                                |
| Decision                  | `Disposition`, `Reason`                                                                       | Accepted, rejected, downweighted, or ambiguous outcome with a reason                                                         |

`DetectionObservation` is the immutable replay unit. `MeasurementInterpretation` may be recomputed
against another prediction without changing that evidence. A visible-face set may carry several
hypotheses; it must not fabricate a far-side observation simply because that label exists.
Coordinates, offsets, covariance layout, and primitive-fit versions must be declared by the
observation/model schema before implementation.

`EstimatedState`, `Residuals` and the estimator interfaces follow in 5.4 and 5.5, after the state
parameterisation is settled, because their shapes depend on it.

### 5.3 Resolving the state dimensionality, and the linearity question

The earlier draft was internally inconsistent, and the inconsistency was load-bearing rather than
cosmetic. It proposed a six-element state `[x, y, psi, v, a, omega]` with a 6x6 covariance, _and_
recommended keeping the linear constant-velocity Kalman filter for the first increment. Those
cannot both be true. A state containing heading and speed has a transition `x += v cos(psi) dt`,
which is nonlinear, and calling the resulting filter linear would be false.

There are two coherent resolutions.

|                                        | Option A: Cartesian motion, separate orientation belief                                                                       | Option B: unified nonlinear state                 |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Dynamic state                          | `[x, y, vx, vy]`, 4 elements                                                                                                  | `[x, y, psi, v, a, omega]`, 6 elements            |
| Covariance                             | 4x4                                                                                                                           | 6x6                                               |
| Filter                                 | Linear KF, unchanged from today                                                                                               | EKF or UKF                                        |
| Orientation                            | Separate `OrientationBelief` with its own scalar variance, updated from the geometric measurement and from velocity direction | Inside the state, with cross-covariance to motion |
| Isolates the observation-model change? | **Yes**                                                                                                                       | No                                                |
| Numerically fragile at low speed?      | Orientation is, and it is isolated there                                                                                      | The whole filter is                               |

**Recommendation: Option A for Phases 2 and 3.**

The reason is experimental, not mathematical. The entire justification for this plan is a
measured regression: the medoid carries 0.676 m of mean lateral bias and 1.119 m of worst-case
hop on a straight-line pass. Gate G-GEO-1 asks whether the near-edge measurement fixes it. If
the estimator changes in the same increment, a null or negative result cannot be attributed, and
a positive result cannot be trusted. Option A gives the clean comparison: **same motion
estimator, improved observation model.**

Option B is likely the end state. Section 7.3 sets the gate for migrating to it.

### 5.4 What is in the state, and what is not

Stated explicitly, because leaving the Go types and the mathematics inconsistent is exactly
what produced the previous draft's error.

**Dynamic state, Phase 2 onward, Option A.** Four elements, index order fixed:

```
x = [ x, y, vx, vy ]T          indices 0..3
P   4x4, row-major, 16 float64  P[i*4+j]
F   4x4 constant-velocity transition
Q   4x4 diagonal, dt-scaled
H   varies with the interpretation's Dimension: see 9.1
```

**Beliefs maintained outside the dynamic state**, each with its own uncertainty, each predicted
forward by its own model, none of them mixed into `P`:

| Belief               | Representation                                                  | Why it is outside                                                                                      |
| -------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Orientation          | `psi` with scalar variance, plus a 180-degree ambiguity flag    | Keeps the motion filter linear; orientation has its own dynamics and its own failure mode at low speed |
| Dimensions           | `L, W, H` each with sigma and an admissible-frame count         | Not dynamic: they do not evolve, they are learned. See Section 9.2                                     |
| Vertical position    | `z` of the object's ground contact, plus the surface model used | Vertical motion is road grade, not object dynamics. See Section 14                                     |
| Motion class         | Class posterior over the motion-model taxonomy in 5.5           | Discrete, and it selects the model rather than being part of it                                        |
| Estimation lifecycle | Enum, Section 5.6                                               | Discrete                                                                                               |

Together, dynamic position and those beliefs form the **solid-body estimate** consumed by headway.
Its contract is a named physical reference point, planar position and covariance, body orientation
with unresolved-direction modes, length/width/height beliefs with uncertainty and provenance,
motion class, lifecycle, estimate stage, last-observed time and support state. It can project a
front or rear surface onto a local path without pretending that either surface was directly seen.
Every field distinguishes observed evidence, accumulated evidence and class-prior contribution.

The solid body persists across changing visible faces and a bounded occlusion; the point cluster
does not. Updates must preserve correlation between pose, heading and dimensions well enough to
bound a projected bumper. If that joint bound is unavailable, headway is suppressed. A classifier
label, current OBB or visually smooth trail cannot substitute for this contract.

**If Option B is later adopted**, the state becomes `[x, y, psi, v, a, omega]` with indices 0..5
and a 6x6 `P`, orientation moves in, and dimensions, vertical position, class and lifecycle stay
outside. The persisted schema carries a covariance blob plus an explicit `state_model`
discriminator, for example `cv_cartesian_v1`, so that storage does not churn at the migration. **A
reader must never infer dimensionality from the covariance array length alone.**

### 5.5 Road-user motion models

The previous draft assumed a vehicle. A pedestrian who turns on the spot is not a vehicle with
an implausible yaw rate; it is a pedestrian behaving normally. Forcing one motion model on
every road user makes ordinary pedestrian motion look like a tracking failure and makes
genuine vehicle anomalies look ordinary.

The estimation framework and the data semantics stay common
across classes. **Only the priors vary.**

```text
classification posterior
        |   (confidence gates prior strength, never model certainty)
        v
motion-model applicability and prior weight
        |
        v
trajectory estimate + uncertainty
```

| Motion class    | Members               | Physical priors                                                                                                                                                                                       |
| --------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rigid_vehicle` | car, truck, bus       | Rigid body; predominantly forward motion; lateral velocity strongly penalised; bounded steering curvature; stable dimensions; heading strongly coupled to velocity direction                          |
| `two_wheeler`   | cyclist, motorcyclist | Forward-biased but weaker; considerably more lateral freedom; rapid steering corrections admitted; low-speed instability expected; geometry varies with rider posture, so dimension priors are looser |
| `pedestrian`    | pedestrian            | Approximately holonomic: may stop abruptly, turn in place, step sideways, reverse. **Heading is not equivalent to velocity direction** and must not be inferred from it                               |
| `unknown`       | dynamic, unclassified | Weak priors and broad bounds. Deliberately worse at producing clean paths                                                                                                                             |

The mapping from the classifier's labels
([l6objects/classification.go](../../internal/lidar/l6objects/classification.go) emits car,
truck, bus, pedestrian, cyclist, motorcyclist, dynamic) to motion class is deliberately coarse.
The classifier cannot reliably separate car from truck today, truck and motorcyclist are
commented out of the cascade, and the motion priors for car and truck barely differ. Four motion
classes is the granularity the evidence supports.

**Classification uncertainty must not silently become motion certainty.** Two rules enforce this:

1. Prior strength scales with class posterior. At low confidence the priors relax toward
   `unknown`; they do not snap to the argmax class.
2. When the posterior is genuinely split between classes with _different_ motion models, for
   example cyclist versus pedestrian at walking pace, the track runs with the weaker of the two
   prior sets. It never runs with the stronger one on a coin flip.

**Do not force an unknown object into vehicle-like motion because that produces a
cleaner path.** That is precisely the cosmetic smoothing that principle 0.2
forbids, arriving through the side door.

### 5.6 Estimation lifecycle

The existing track lifecycle, `tentative` to `confirmed` to `deleted`, answers "should this track
exist?". It does not answer "do we believe the physical state yet?". Those are different questions,
and initialisation is where the difference bites: at track birth, position comes from a biased
medoid, heading is unobservable, dimensions are a single partial view and association is weakest.

| Estimation state       | Meaning                                                         | Entry evidence                                                                            | What may consume it                                               |
| ---------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `initialising`         | A track exists; the physical pose is not yet believed           | Track created                                                                             | Association only. **No behaviour metric, no reported pose**       |
| `geometry_converging`  | Motion is credible; dimensions and orientation are still moving | Sustained association; speed above the heading-observability floor                        | Motion-only metrics, flagged provisional                          |
| `established`          | Pose, orientation and dimensions all within convergence bounds  | Dimension sigma below bound, orientation variance below bound, admissible-frame count met | Everything                                                        |
| `temporarily_degraded` | Was established; evidence has become inadequate                 | Occlusion, fragmentation, sustained high NIS                                              | Coasted states, marked. Metrics suppressed per the behaviour plan |
| `model_invalid`        | The object model may no longer describe this object             | Section 12                                                                                | Evidence only. **No pose**                                        |

Initialisation specifics, since this is where a biased medoid could
otherwise become a confident physical prior:

- **Position seeding.** Seed from the medoid, because nothing better exists, and seed the position
  covariance to reflect the _known medoid bias_, not the medoid's precision. That bias is up to
  `W/2` for the class, so the initial position sigma is of that order, not the 0.22 m implied by
  today's `MeasurementNoise`. This is the most important line in the section: a biased seed with an
  honest covariance is recoverable, a biased seed with a confident covariance is not.
- **Heading ambiguity** is represented explicitly as a bimodal belief, `psi` and
  `psi + pi`, with a mode weight, rather than resolved by a guard. It collapses when
  velocity direction or an asymmetric geometric cue resolves it. For pedestrians it may
  never collapse, and that is a correct outcome.
- **Dimensions** do not influence the object model until the admissibility rules in 9.2
  have accepted their first frame. Before that the class prior is used, and is marked
  as the prior rather than as a measurement.
- **Class priors** strengthen with the posterior, per 5.5.
- **Covariance during initialisation** starts wide and is permitted to _stay_ wide. There is no
  minimum-confidence floor that manufactures certainty.

A track may not leave `initialising` on frame count alone. It
leaves when the evidence listed above exists.

## 6. Shared evaluation criteria

Every matrix below scores against the same criteria, so that choices in one area can be
compared against choices in another. Scale: `++` strong, `+` adequate, `o` neutral, `-`
weak, `--` disqualifying for this project.

| Key | Criterion                                                      |
| --- | -------------------------------------------------------------- |
| C1  | Solves the lateral-jump regression (P1, P2)                    |
| C2  | Observable with Pandar40P at an effective 5 Hz                 |
| C3  | Robust to partial occlusion                                    |
| C4  | Responsive to genuine acceleration, braking, turning and crash |
| C5  | Represents uncertainty honestly                                |
| C6  | Residuals are explainable to a person                          |
| C7  | CPU cost on Raspberry Pi 4                                     |
| C8  | Storage cost                                                   |
| C9  | Implementation complexity in Go                                |
| C10 | Numerical stability                                            |
| C11 | Compatible with current association and lifecycle code         |
| C12 | Supports revising historical estimates                         |
| C13 | Reproducible across estimator versions                         |
| C14 | Testable and visualisable                                      |
| C15 | Migration risk                                                 |

**Budget context for C7.** The retired `baseline-kirk0-ci.json` cannot establish a processing
budget: it measured a degenerate pipeline with no foreground detections, as recorded in the
[development log][retired-baseline-note].
The replacement
[full-pipeline Mac baseline](../../internal/lidar/perf/baseline/baseline-kirk0-full-mac.json)
records its
own build, tuning fingerprint, machine, and non-zero stage totals. It is a historical Darwin arm64
measurement, not a current Pi 4 result. Phase 0 must still publish the current branch's per-stage
budget on the target hardware; do not scale the retired numbers into a hardware-performance claim.

## 7. Estimator matrix

The brief's list mixes two independent choices. **Motion model** is a hypothesis about how
state evolves. **Filter algorithm** is how a nonlinear model is propagated. CV and CA are
linear and need no EKF or UKF. CTRV and CTRA are nonlinear and need one or the other.
Separating them makes the decision tractable.

### 7.1 Motion models

Three live candidates. Everything else is deferred, for the reason in the note below the table.

| Model                      | State    | C1   | C2   | C4   | C6   | C7   | C9   | Verdict                                                   |
| -------------------------- | -------- | ---- | ---- | ---- | ---- | ---- | ---- | --------------------------------------------------------- |
| Constant velocity (today)  | 4        | `--` | `++` | `-`  | `++` | `++` | `++` | **Keep.** The baseline, and an IMM mode later             |
| Constant acceleration      | 6        | `--` | `+`  | `+`  | `+`  | `++` | `++` | Strict superset of CV; the next increment, behind G-EST-1 |
| Interacting multiple model | per-mode | `--` | `+`  | `++` | `+`  | `+`  | `-`  | Right end state, wrong starting point                     |

**Every row scores `--` on C1.** That is the point of the table: no motion model solves
the reported defect, because the defect is in the measurement. A reader who takes
nothing else from Section 7 should take that.

The IMM row earns its `+` on explainability. Mode probabilities are genuinely auditable output:
"the constant-acceleration mode carried 0.82 of the weight during braking" is checkable. The
cost lives in mixing, mode-conditioned covariances and the interaction with gating, which is
where IMM implementations usually stumble.

**Deferred, and why.** CTRV, CTRA and a stationary mode were scored in the previous draft and
do not appear here. All three depend on evidence that does not exist, and treating them as live
options would pretend a choice is open. CTRV and CTRA need turning to be a measured failure
mode, which the current low-speed sites do not supply.
[Q5 of the pipeline review](../../data/maths/pipeline-review-open-questions.md) places turning
in L7 corridor constraints rather than L5. A stationary mode only makes sense inside an IMM,
and 5,982 near-stationary tracks make it worth revisiting **at** G-EST-2, not before. Reinstate
any when the residual record justifies it.

### 7.2 Filter algorithms

| Algorithm            | Needed for              | C7 (100 tracks) | C10  | C9   | Note                                                                                              |
| -------------------- | ----------------------- | --------------- | ---- | ---- | ------------------------------------------------------------------------------------------------- |
| Linear KF            | CV, CA                  | Under 0.05 ms   | `++` | `++` | What exists today                                                                                 |
| Extended KF          | CTRV, CTRA, polar state | Under 0.15 ms   | `o`  | `+`  | Jacobians near zero speed are the risk                                                            |
| Unscented KF         | same                    | Under 1 ms      | `+`  | `o`  | Thirteen sigma points at six states; needs a Cholesky, and a stable one                           |
| Fixed-lag RTS        | any                     | Under 0.5 ms    | `+`  | `+`  | Backward pass over a bounded buffer                                                               |
| Factor graph / batch | any                     | 10 to 100 ms    | `+`  | `--` | No maintained pure-Go sparse solver; a cgo dependency contradicts the static-binary build in D-26 |

The factor-graph row is disqualified on C9 and C15, not on merit. Batch trajectory
optimisation is the right offline tool for re-estimation over a whole track and would handle
the corner-identity ambiguity in Section 3.3 well. But a new native dependency does not fit
a project shipping a fully static ARM64 binary. Revisit if full-track RTS proves
insufficient and a pure-Go sparse Cholesky emerges.

### 7.3 Recommendation and gate

**First implementation: Option A from Section 5.3.** Keep the linear constant-velocity
Kalman filter over `[x, y, vx, vy]`, genuinely unchanged. Change only its input, from the
medoid to the visible-surface measurement, and change its measurement covariance from a
scalar to the anisotropic model in Section 8.

Orientation is maintained as a **separate belief** with its own variance, not as a state element.
That is what keeps the filter honestly linear while still giving the observation model the
predicted heading it needs. The earlier draft put heading in the state and also called the filter
linear; those are incompatible, and Section 5.3 resolves it.

Doing anything more in the first increment would confound the experiment. If the estimator and
measurement change together, a regression cannot be attributed.

Motion-class priors from Section 5.5 enter here as class-conditioned process noise
and class-conditioned plausibility bounds. They change `Q` and the gate, not the
filter's structure, so Option A survives them.

**Alternatives to prototype in parallel, offline only:** CA, and IMM over
{stationary, CV, CA}. Both run against stored observations, neither ships.

**Decision gate G-EST-1, from CV to CA.** Requires all of:

1. Phase 2 residuals are persisted for at least 5,000 confirmed moving tracks.
2. The NIS distribution for CV shows over-dispersion that is **correlated with acceleration**
   rather than with range, aspect angle or point count. The discriminator is a partial correlation:
   NIS against a smoothed acceleration estimate, controlling for the geometry covariates.
3. Longitudinal residuals show a run-length signature, at least three consecutive same-sign
   residuals above 1-sigma, in over 5 % of moving tracks.
4. CA offline reduces p99 longitudinal residual by at least 20 % with no more
   than a 5 % increase in p99 lateral residual.
5. **CA is no worse than CV across a coast.** Criteria 2 to 4 are one-step tests: they score a
   prediction made 100 ms ahead of an observation that then corrects it. A coast has no
   correction, and an estimated acceleration extrapolated across it compounds quadratically.
   Test it on stored observations by synthetic occlusion, which needs no labels: withhold a
   track's observations for 0.5 s, 1.0 s and the longest permitted coast, predict from the state
   at the start of the gap, and score against the first observation after it. CA's median and
   p95 reacquisition error must not exceed CV's at any horizon, reported separately for gaps
   that begin while the track is decelerating. A CA variant that reverts to CV, or decays its
   acceleration toward zero, while unobserved is a legitimate way to pass, and if it is what
   passes then that rule is part of the model that ships.

Criterion 5 exists because of two pieces of evidence. Schöller et al. (2020, `Scholler2020`)
report constant acceleration as the worst performer over a 4.8 s pedestrian horizon (2.11 m
final displacement error against CV's 0.83 m), and attribute it to assuming acceleration
continues. And the one
braking episode reconstructed in the
[corpus baseline](../lidar/operations/state-estimation-phase01-corpus-baseline.md#representative-episode-inspection)
is the case that cuts both ways: a vehicle slowing from 2.9 to 1.1 m/s and then holding
position. While observed, CA would have removed the 1.69 m overshoot. Coasting from the same
state, CA carries the deceleration through the stop and reverses the vehicle. Sprint 0.5.2.2
lengthens and formalises coasting, so this is the regime CA would spend the most time in.

**Gates beyond G-EST-1 are deferred.** Moving to an IMM, to a nonlinear turning model, or to the
unified nonlinear state of Option B each requires evidence that the residual record does not yet
contain. Writing their thresholds now would be guessing, and would give three unearned decisions
the appearance of being live. The conditions under which each becomes worth specifying:

| Deferred gate                                 | Reinstate when                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Single model to IMM                           | G-EST-1 has passed **and** CA shows over-dispersed NIS during constant-speed segments, meaning the acceleration state is absorbing noise                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Nonlinear turning model                       | Turning is a measured failure mode: turning segments exceed 10 % of track-frames with residuals at least twice the straight-line baseline                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Option A to Option B, unified nonlinear state | Orientation variance is shown to be the limiting error term after controlling for range, aspect and point count. Test low-speed conditioning first: heading is unobservable at rest, and most of our tracks are near-stationary. Evidence toward it, 2026-10-09: an end-on truck held 76° off its course has a box IoU of 0.05 whatever its position, and the tracker's heading error does not fall with track age because nothing observes it; the [geometry convergence plan](lidar-tracker-geometry-convergence-plan.md#41-an-orientation-observation-from-the-cluster) proposes the observation, kept as a separate filtered belief under Option A |

Each will get a full gate in its own increment, written against the evidence that triggered it.

## 8. Uncertainty matrix

Section 3.3 established the constraint that governs this whole area: **point count and range
predict variance, not bias**. Any uncertainty model that ignores viewing geometry will assign the
highest confidence to the most biased observations. A model that gets this wrong is worse than the
current fixed scalar, because it will actively pull the estimate towards the bias.

| Strategy                                             | C1   | C3   | C5   | C6   | C7   | C9   | Note                                                                                      |
| ---------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- | ----------------------------------------------------------------------------------------- |
| Fixed scalar (today)                                 | `--` | `--` | `--` | `+`  | `++` | `++` | Wrong at both ends of the range envelope                                                  |
| Range-dependent, isotropic                           | `-`  | `-`  | `o`  | `+`  | `++` | `++` | Cheap, captures the dominant variance term, ignores anisotropy                            |
| **Range-dependent, anisotropic in the sensor frame** | `o`  | `+`  | `+`  | `++` | `++` | `+`  | Radial and tangential errors differ by an order of magnitude; this is physics, not tuning |
| Point-count and density weighting                    | `-`  | `o`  | `o`  | `+`  | `++` | `++` | Valid for variance; must not be the whole model                                           |
| Visibility and occlusion aware                       | `+`  | `++` | `++` | `+`  | `+`  | `o`  | Requires the visible-face code from L4b                                                   |
| Empirical, learned from labelled recordings          | `o`  | `+`  | `++` | `-`  | `++` | `-`  | Best calibration, worst explainability, needs the corpus first                            |
| Robust residual weighting (Huber and similar)        | `o`  | `+`  | `o`  | `+`  | `++` | `+`  | A complement, not a substitute; see Section 12                                            |
| Full correlated measurement covariance               | `+`  | `+`  | `++` | `o`  | `+`  | `o`  | Falls out for free once the sensor-frame model is rotated into the track frame            |

### 8.1 Recommended model

Compute `R` in the **sensor frame**, where the error structure is diagonal and
physically interpretable, then rotate into the track frame, which produces the
correlated off-diagonal terms automatically.

```
sigma_radial²    = sigma_range² + (d_surface · tan(theta_incidence))²
sigma_tangential² = (r · delta_az)² / 12  +  r² · delta_az² / N_eff  +  sigma_edge²
```

| Term                               | Meaning                                                                   | Source available today                                  |
| ---------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------- |
| `sigma_range`                      | Pandar40P range accuracy, about 0.02 m                                    | Datasheet constant                                      |
| `d_surface · tan(theta_incidence)` | Grazing-incidence range spread across the beam footprint                  | Needs `AspectRad`, available from the predicted heading |
| `(r · delta_az)² / 12`             | Quantisation of a 0.2 degree azimuth step: 0.10 m at 30 m, 0.17 m at 50 m | `RangeMetres`                                           |
| `r² · delta_az² / N_eff`           | Averaging gain from multiple returns on the same face                     | `PointCount` restricted to the face                     |
| `sigma_edge`                       | Edge-localisation penalty when a face is truncated or occluded            | `EdgeMeasurement.Truncated`, `VisibleFaces`             |

The critical addition, and the one that distinguishes this from a conventional range-dependent
model, is a **bias term that is not folded into `R`**. Systematic bias must be _corrected_ by
the observation model, not inflated away. Where the correction cannot be made, because too few
faces are visible to disambiguate, the observation is marked and its dimension-derived
component is excluded rather than downweighted. Inflating `R` to cover a known bias is the
mistake that makes uncertainty models untrustworthy.

### 8.2 Minimum observation fields before uncertainty can be adaptive

`RangeMetres`, `PointCount`, `VisibleFaces`, `AspectRad`, `PointDensity`, `NearestNeighbourM`.
All are derivable from data already present at L4, and none require retaining full point clouds.
`EdgeMeasurement.Support` and `Truncated` require the near-edge extraction from Section 9.
Cluster fragmentation requires the `Fragmented` flag, which can be derived from the existing
merge and split heuristics in `Tracker.Update`.

### 8.3 Decision gate G-UNC-1 and validation

Adaptive uncertainty ships only when all of the following hold on the decision-gate partition:

| Check                                                                             | Threshold                                                        |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| NIS mean over eligible pre-gate observations, separately by measurement dimension | Within `[0.7, 1.4]` times the measurement dimension `m`          |
| NIS chi-squared goodness of fit                                                   | Not rejected at p = 0.01                                         |
| Mean normalised NIS (`NIS/m`) stratified by range decile                          | No decile outside `[0.5, 2.0]` times the overall normalised mean |
| Mean normalised NIS stratified by point-count decile                              | Same bound                                                       |
| Mean normalised NIS stratified by aspect-angle octant                             | Same bound; tests aspect-dependent miscalibration                |
| Genuine manoeuvres falsely gated                                                  | Under 1 % on the labelled manoeuvre set                          |
| Frames to recover after a synthetic occlusion of 5 frames                         | Under 3                                                          |

The stratified checks matter more than the aggregate. A model can hit a perfect aggregate NIS while
being badly wrong at both ends of the range envelope, with the errors cancelling.

For an innovation of measurement dimension `m`, whitening gives `E[rᵀS⁻¹r] = m`. Use separate 1D
and 2D strata and compare normalised NIS (`NIS/m`) across range, point-count, and aspect strata.
Record eligible observations before the innovation gate; retain accepted-only statistics separately
because gating truncates their distribution. Define eligibility and association provenance before
calibration, rather than selecting the observations that make a chosen noise model pass. The
chi-squared check requires the stated Gaussian model and correct measurement association; a pooled
fit across different measurement dimensions is not that test.

The operational form of every row, the eligible population, the fitting and decision partitions
and the calibration protocol are pinned in the
[G-UNC-1 predeclared criteria](../lidar/operations/adaptive-uncertainty-criteria.md), with the
label-free kirk0 evidence so far. The thresholds above are unchanged there.

## 9. Geometry matrix

| Strategy                                       | C1   | C3   | C5   | C7   | C9   | C15  | Note                                                                         |
| ---------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- | ---------------------------------------------------------------------------- |
| Filter the observed centroid (today)           | `--` | `--` | `-`  | `++` | `++` | `++` | Measured at 0.676 m mean bias, 1.119 m max hop                               |
| Filter the OBB centre instead                  | `-`  | `-`  | `-`  | `++` | `++` | `++` | 0.279 m / 0.575 m. A cheap partial win, but still a visible-surface artefact |
| Oriented box with accumulated dimensions       | `o`  | `+`  | `+`  | `++` | `+`  | `+`  | Fixes shape instability; does not fix position bias on its own               |
| Nearest-corner anchor                          | `-`  | `o`  | `o`  | `++` | `+`  | `+`  | Measured worse than the OBB centre on max hop: corner identity flips         |
| Corner anchor plus temporal identity           | `o`  | `+`  | `+`  | `++` | `o`  | `+`  | Measured 0.337 m / 0.675 m. Fixes the flip, inherits observed-extent error   |
| **Near-edge measurement plus dimension prior** | `++` | `++` | `++` | `+`  | `+`  | `o`  | Measured **0.035 m / 0.370 m**. Recommended                                  |
| Point-to-model residual against a box          | `++` | `++` | `++` | `o`  | `-`  | `-`  | Strictly better, needs retained points every frame and an iterative fit      |
| Convex hull or surface residual                | `+`  | `+`  | `+`  | `-`  | `--` | `--` | Cost and complexity unjustified at this sensor resolution                    |

Rows one to five and the recommended row carry measured numbers from Section 3.3, not estimates.
The last two rows are judged, not measured.

### 9.1 Recommended representation

The minimum useful geometric representation is:

```
pose:       (x, y, psi) with covariance
dimensions: (L, W, H) with per-dimension sigma and an observation count
anchor:     which faces were visible this frame, and the measured offset of each
```

The measurement passed to the filter is not a point. It is a set of `EdgeMeasurement` values, one
per observed face, each a signed offset along that face's normal. The filter's job is to reconcile
them with the predicted pose and the dimension prior. A frame in which only the near lateral face
is visible constrains lateral position and nothing else, and the measurement model should say so by
producing a one-dimensional measurement rather than a two-dimensional one with a fudged covariance.

This is what makes the approach robust to occlusion: **the number of measurement dimensions varies
with what was actually observed.** That is the property the current pipeline lacks, and the reason
a partially occluded vehicle currently drags the estimate sideways.

### 9.2 Dimension estimation

The governing insight survives from the previous draft and is worth restating,
because everything else follows from it:

> With correct membership and axes, a partial visible extent is **lower-bound
> evidence** about the physical dimension, not an ordinary full-dimension sample.

Noise, axis error, and contamination make this an uncertain constraint, not an irreversible hard
floor. The estimator must retain those assumptions explicitly.

That single asymmetry rules out a running mean, which the current code uses (`BoundingBoxLengthAvg`
and siblings, defect P7). A mean over partial views converges below the truth and keeps going down
as the track accumulates distant, poorly observed frames.

It also rules out a naive maximum, for the opposite reason: a maximum is a one-way ratchet, so a
single merged cluster permanently inflates the dimension for the rest of the track. Both failure
modes are real and they pull in opposite directions.

#### 9.2.1 Frame admissibility

Dimension evidence is admitted per dimension, not per frame. A frame may be admissible for width
and inadmissible for length in the same instant.

| Frame condition                                                                          | Length evidence                                 | Width evidence           | Rationale                                                                                          |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------- |
| Reliable physical endpoints span the longitudinal axis                                   | **Admit as measurement**                        | n/a                      | Requires endpoint support, not simultaneous visibility of opposing faces                           |
| Reliable physical endpoints span the lateral axis                                        | n/a                                             | **Admit as measurement** | Distinguish a physical boundary from a sampling or FOV boundary                                    |
| One face plus a resolved opposite edge                                                   | Admit, downweighted                             | Admit, downweighted      | The far edge is inferred, so sigma is inflated                                                     |
| One face only                                                                            | **Admit as uncertain lower bound only**         | Same                     | Does not independently measure the unseen full dimension                                           |
| Cluster truncated at the FOV boundary                                                    | Reject                                          | Reject                   | The extent is an artefact of the sensor boundary                                                   |
| `Fragmented` set                                                                         | Reject                                          | Reject                   | The cluster is part of an object, so its extent is meaningless as a dimension                      |
| Merge suspected: extent far above the current belief and the neighbour distance is small | **Reject**                                      | Reject                   | This is the ratchet failure mode; see 9.2.3                                                        |
| Split suspected: extent far below belief while a new track appears adjacent              | Reject as measurement, **admit as lower bound** | Same                     | A split gives a genuine lower bound and a false upper one                                          |
| `GroundClipped` set (P11)                                                                | Reject for height, admit others                 | Admit                    | The grade artefact corrupts vertical extent specifically                                           |
| Estimation lifecycle is `initialising`                                                   | Reject                                          | Reject                   | Pose is not yet believed, so the object frame the extent is measured in is not yet believed either |

#### 9.2.2 The estimator

Use a revisable, uncertainty-bearing dimension belief. Begin with a declared class or human seed
prior. Admit reliably supported full spans as two-sided measurements; admit partial spans as
uncertain interval constraints or an explicitly justified censored-observation likelihood. Retain
evidence provenance so an association revision can remove its contribution.

The previous 80th-percentile, running-maximum, and hard-clamp recipe was a heuristic, not a derived
Bayesian estimator. A lower-bound observation exceeding the class range is model/evidence conflict,
not a reason to choose whichever clamp executes last. Class priors remain fallible and revisable.

For the three-day demo, fixed seed geometry with explicit uncertainty is an acceptable boundary;
adaptive dimensions are not required. Any later adaptive estimator must account for shared pose
error and repeated views. Frame count alone cannot justify shrinking sigma. Independent informative
views may beat the prior sigma; an irreducible floor instead represents calibration/model error and
unresolved geometry. See Sections 6 and 7 of the visibility-aware review.

#### 9.2.3 Preventing permanent inflation

Three defences, because this is the failure that would quietly
poison every downstream clearance measurement:

1. **Admissibility** rejects the frame, per 9.2.1.
2. **A soft class prior and explicit conflict state** flag implausible evidence without silently
   forcing the object into a possibly wrong class range.
3. **Revisability.** The dimension belief is recomputed from the retained admissible-frame
   record rather than updated in place, so a frame later reclassified as a merge, for example
   by the split and merge detection in `Tracker.Update`, can be removed and the estimate
   corrected. An in-place running estimator cannot do this, which is the deeper reason to store
   the evidence rather than the accumulator.

Dimension sigma is exposed downstream, not just the point estimate. The behaviour plan's
clearance uncertainty is dominated by it, so a plan that publishes only the estimate would
silently mislead the metric that matters most.

The original
[geometry-coherent proposal](../../data/maths/proposals/20260222-geometry-coherent-tracking.md)
motivates competing axis hypotheses, but its extent averages and count-based uncertainty are not a
full Bayesian treatment. The visibility-aware review supplies the revised contract: axis identity,
censoring, association, and pose uncertainty are coupled rather than independent sequential truths.

#### 9.2.4 Extents in the state and censored extent evidence (delivered, default-off)

Sections 3.1 to 3.5 of the November 2026
[face-state and CV/CA maths review](../../data/maths/proposals/20261108-face-state-and-cv-ca-maths-review.md) found the near-edge face update sound in form and
wrong in one input. It subtracts a believed
half-extent that it treats as exact, and that belief is short: the
[F0 attribution report](../lidar/operations/facet-f0-attribution-kirk0-report.md#41-the-attribution-gate)
measured the believed length short of the labelled span in 83 % of car and 97 % of truck instants.
The fixes are five default-off `l5tracks.SolidBodyOptions` fields, each reached by a replay
experiment name. They are not tuning keys, because a key would move the tuning fingerprint.
`solid_body_face_state` switches all five on. That is the arm the review says to score as one.

| Option                     | Replay experiment                       | What changes                                                       |
| -------------------------- | --------------------------------------- | ------------------------------------------------------------------ |
| `ExtentState`              | `solid_body_extent_state`               | Half-extents in the shadow filter's state; a face measures `n·c+h` |
| `CensoredExtent`           | `solid_body_censored_extent`            | The extent belief is the prior truncated at the largest bound      |
| `SpanBoundsBelief`         | `solid_body_span_bounds_belief`         | The frame's window-minimum span bounds the belief the faces use    |
| `HeadingFaceNoise`         | `solid_body_heading_face_noise`         | `σψ²·t_eff²` added to each face's variance                         |
| `AnisotropicReferenceBias` | `solid_body_anisotropic_reference_bias` | Medoid bias `(L/2)²` along the body and `(W/2)²` across it         |

**Measurement equation.** Under `ExtentState` the shadow solid body's state is
`x = [x, y, vx, vy, hL, hW]`, with a 6x6 covariance. The half-extents are constant in the
transition, with process noise `(0.02 m)²/s` each to cover membership drift and articulation. A
face with outward unit normal `n` measures its plane offset:

```
end face:   z = n·c + hL,   H = [n_x, n_y, 0, 0, 1, 0]
side face:  z = n·c + hW,   H = [n_x, n_y, 0, 0, 0, 1]
```

Each face is one scalar Joseph-form update with the tracked noise `R`. A single face cannot
separate `n·c` from `h`: in information form it adds exactly `H Hᵀ / R`. A rear face seen on
approach and a front face on departure have rows `+n` and `−n` against the same `hL`, so together
they fix both. This is the Section 8.1 correction. The half-extent's error is estimated, not
excluded or covered by a wider `R`. So a face whose half-extent is only the class prior is used,
because the prior's uncertainty is in `P`. The four-state block is unchanged, and the extent block
with its 4x2 cross-covariance is held beside it. Every step that touches the extents (a face,
the medoid update, a loose term, containment, a lower bound, the prediction) runs on the joint
6x6 matrix, so the position-extent correlation is carried. The reported length and width are
`2hL` and `2hW`, with sigma `2·sqrt(P_hh)`. Each is a class prior until a face or bound has
updated it, and accumulated from then on. `FaceEntryConsider` is not applied, because its
one-frame term is what the state replaces. The seed is the class prior, `L/2` and `W/2` with
sigma `σ0/2` each, or the extent belief where it already has evidence.

**Truncation rule.** A frame's span along a body axis is a lower bound on the dimension. The span
is the window-minimum span the containment floor computes, less the noise
`ε = sqrt(0.1² + (r·0.0035)²)` m at range `r`. It is taken only when the track is not a merge
candidate, the lifecycle is not initialising, and the course does not contradict the axis (the
9.2.1 rules).

- Without `ExtentState`, `CensoredExtent` reports the class prior `N(μ0, σ0²)` truncated below at
  the largest bound. The bounds are the frame's span, under `SpanBoundsBelief`, and the belief's
  corroborated maximum, read at its bin's lower edge less 0.1 m. The mean and standard deviation
  come from the one-sided truncated normal. The raw maximum is not used, because one merged frame
  would hold it for the rest of the track (9.2.3). The posterior narrows only when a bound moves
  into the prior's mass, never with frame count alone. Its mean lies above the bound by
  `σ0·λ(α)`, where `α = (bound − μ0)/σ0` and `λ` is the inverse Mills ratio. For a rigid vehicle
  bounded at the prior mean, 4.5 m, that is 1.2 m. Without `ExtentState` the arm therefore trades
  a short half-extent for a long one, and places the centre too far from the sensor. Read it
  inside `solid_body_face_state`, where a second face can pull the extent back, and not as a
  replacement for the shipped belief on its own.
- Under `ExtentState`, with `CensoredExtent` or `SpanBoundsBelief`, the frame's bound holds `hL`
  or `hW` at or above half the bound by projection, through the joint state's regression on it,
  and leaves the covariance unchanged (see "Defects fixed" below). The containment truncation
  reads the state's `hL` and `hW`, with their standard deviations as the upper tail, and also
  truncates the joint state.
- `SpanBoundsBelief` alone raises the belief's estimate to the bound, so the face update on the
  same frame uses a half-extent at least half the bound. It does not change the belief's
  provenance, so a class-prior face is still excluded.

**Heading term.** `HeadingFaceNoise` adds `σψ²·t_eff²` to a face's variance. Here `σψ²` is the
orientation variance of the axis the faces were measured along: the belief's, or the course's
under `CourseAlignedFaces`. `t_eff` is the RMS offset along the face plane of the face's supporting
returns from the predicted position, recorded as `EdgeMeasurement.TangentialLeverArmMetres`. This
is a variance, which Section 8.1 permits. The association gate is unchanged.

**Reference bias.** `AnisotropicReferenceBias` changes how a re-reference to the body centre, or a
lapse back to the medoid, inflates position. It adds `R diag((L/2)², (W/2)²) Rᵀ` from the class
prior along the believed axis, instead of `(W/2)²` on both axes. The seed has no resolved axis,
and nor does a lapse with no orientation. In those cases the inflation is isotropic at `(L/2)²`.

**Tracked path.** Since #982, under `NearEdgeTracking` the tracked filter carries the extent block
through prediction, the covariance cap, the speed clamp and the medoid update, and its faces update
the joint state, so the replay accepts `solid_body_extent_state` and `solid_body_face_state` with
`near_edge_track`. The association gate still sees only the position innovation. The other four
options apply to the tracked path as well. With every option off the arithmetic is unchanged bit for bit. A test pins the
digests of four shadow and tracked scenarios on amd64.

**Evidence so far.** The evidence is synthetic only. A 4.5 m box passes 5 m from the sensor, with
its length seeded at 3.125 m (σ 0.75 m on the half-length). Driving the state machine directly, the
shipped update holds the centre 0.71 m from truth on both end faces, which is half the shortfall.
With `ExtentState` the second end face brings the half-length to 2.21 m (truth 2.25 m), and the
departure centre error to 0.05 m. No replay arm has run. Scoring `solid_body_face_state` against
geom0015's box rows on kirk0 is in the checklist.

**Shared orientation (default-off).** `HeadingFaceNoise` reads `σψ²` from an orientation belief
whose variance nothing calibrates. Under `SolidBodyOptions.SharedOrientation` (replay
`solid_body_shared_orientation`), the shadow body's orientation is instead the published box's
heading filter posterior, its state and `P_ψψ`. The filter is observed by the rectangle-fit axis,
with the fit's sigma, and by the course, under the yaw-rate bound. Orientation is then one filtered
belief beside the dynamic state. It is still Option A, so the deferred Option B gate is untouched.
The box's filter is a heading only once the course or displacement has labelled it. A labelled
box is a direction-resolved belief, with zero weight on the `ψ+π` mode. An unlabelled box has four
candidates, which the two-mode belief cannot state, so the body keeps its shipped orientation on
those frames. Each axis update records its normalised innovation `r²/S` on the solid-body reading
(`HeadingNIS`), which is not yet persisted. On a synthetic turning box with noise at the filter's
own sigmas, the mean NEES is 0.83 and the mean NIS is 0.95. At twice the noise they are 3.28 and
2.32. On kirk0, beside `solid_body_face_state`, the solid body sat more than 10° from the box's
heading on 3922 of 6493 body-centre frames. With the heading shared, it does so on 834 of 6887,
the unlabelled ones. Over 3933 accepted axis updates (5.0 % gated) the mean NIS is 0.73, but the
median is 0.10 against χ²₁'s 0.45 and the p90 is 2.3. Most innovations are smaller than the
variance says, and a tail is larger, so the mean alone does not show the variance is calibrated.
The axis sigma's 1.5 scale, which stands in for the correlation between consecutive fits, is the
first suspect. That is a G-UNC-1-style finding to resolve before the shared variance is trusted as
`σψ²`.

Read against smaller scales on the same innovations, the scale is not the whole cause
([shared-orientation duplicates](../lidar/operations/shared-orientation-duplicates-2026-11.md)).
The predicted `P_ψψ` is a median 41 % of the innovation variance. At a scale of 0.5 the median
NIS is still 0.20 while the mean is already 1.52, so no axis scale brings both near χ²₁. Most
innovations are smaller than the prediction allows, and a tail is larger than any scale admits.
The prediction's variance and the tail need reading before a scale is chosen. Beside
`box_extent_solid_body` the shared orientation also emptied the box's axis test, which reached the
published box and, through the track guard, the tracks. The test now reads the body's own axis;
the old reading is `box_extent_shared_axis`.

**Defects fixed.** Two defects in the extent state, both on `ExtentState` alone, both default-off.

- _Span bounds overshot._ The bound was a moment-matched lower truncation. Its mean lands above
  the bound by `σ·λ(α)`. On the box pass the first frame's bound, `hL ≥ 2.186 m`, took `hL` from
  1.562 m (σ 0.75 m) to 2.606 m: a 5.21 m length against the 4.494 m span the frame observed. The
  returned Gaussian then had mass below the bound again. So the next frame's bound, a few
  millimetres higher and from the same returns, truncated it again as if it were new evidence: a
  5 mm rise moved `hL` 78 mm and cut its sigma from 0.294 m to 0.237 m. The pass ended at
  `hL` 2.457 m with a departure error of 0.190 m, against 2.214 m and 0.054 m without bounds. The
  bound is now an inequality projection. When `hL` is below `l = b/2` the state moves by
  `P g (l − gᵀx̂)/(gᵀPg)`, which puts `hL` exactly on the bound: the mode of the truncated
  Gaussian. `P` is unchanged. Any sequence of bounds now leaves the mean where the highest alone
  puts it, and no number of bounds narrows sigma. The apply-once rule is gone. With bounds the
  pass now ends at `hL` 2.262 m, with approach and departure errors of 0.024 m and 0.006 m, on
  the shadow and the tracked filter alike.
- _Half-extents could reach zero._ Nothing held `h` positive. A face whose plane jumps inboard
  moves `h` by its gain, and the medoid update and the speed clamp move it by its covariance. Under
  the fragment join on kirk0 this wrote a 0 m length on three rows (the W3 truck-membership kirk0
  report, PR #986). Every step that moves
  the extents now ends with the same projection at a floor of 0.10 m, half the extent belief's
  floor. A frame's bounds are taken together with that floor, as the two-constraint problem
  `min (h − ĥ)ᵀ P_hh⁻¹ (h − ĥ)` subject to `h ≥ l`, solved by its active set.

**Bounds that accrue (default-off).** The November benchmark bisected a loss in truck 2's
solid-body length on kirk0 to the projection above: 6.24 m before it, 4.60 m after, against
9.63 m. A frame-by-frame trace shows the 6.24 m was the overshoot itself. Bounds of at most 3.95 m,
taken at under 2 m/s along a face axis 40 to 50 degrees from the course, were truncated into a
6.3 m length. On the reviewed poses no bound is admitted at all. `ExtentBoundAccrual` (replay
`solid_body_extent_accrual`) keeps, per half-extent, the largest bound three admitted frames
reached. It holds the half-extent there by the same projection, before the faces and after them.
It takes each bound over a window of axes twice the axis's standard deviation wide, about the face
axis or the course, from 10 degrees to a quarter-turn. A merge candidate one body wide gives only
its length, and only to the record. On kirk0 it takes truck 2's last two reviewed poses to 8.0 and
8.6 m, and truck 2's and truck 1's widths toward their references. It does not reach 6.24 m over
the six poses, adds two rows at the floor and does not move car 8's width. Its first version
refused off-axis bounds instead of widening them, and sent 106 widths to the floor: a bound is
what holds `h` against a face. See the
[extent bound accrual report](../lidar/operations/extent-bound-accrual-kirk0-2026-11.md)
([geom0018](../../data/experiments/geom/geom0018.md)). The record cannot be revised (9.2.3): it
keeps bounds, not the frames that gave them.

**An occupancy profile beside the extent state (default-off).** `ExtentProfile` (replay
`solid_body_extent_profile`) keeps, per solid body, two one-dimensional log-odds grids of 0.1 m
cells along and across the believed axis, after Schäfer, Alrifaee and Hashemi 2026. Returns in a
height band mark cells occupied, and a two-dimensional ray model by azimuth column marks the cells
rays crossed free. Its extent is the span of locked cells, each end observed or censored. It
changes nothing the solid body or the tracker publishes, and is not persisted. On kirk0 it is
almost never admitted: no reviewed vehicle has its orientation within 5 degrees, and only truck 2's
course settles, at its last pose, where the profile reads 9.50 m against 9.63 m with every end
observed. Its origin is the solid body's centre, which moves with the extent state, so the grid
reads that motion as length: truck 2's profile goes from 9.6 to 12.5 m when the extent state takes
its first bound. It fails all four clauses of its rule. See the
[occupancy profile report](../lidar/operations/extent-occupancy-profile-2026-11.md)
([geom0019](../../data/experiments/geom/geom0019.md)). A grid that stands in for the extent state
needs an origin fixed to the body, not one the extent state places.

**The profile anchored to the body (default-off).** `ExtentProfileAnchored` (replay
`solid_body_extent_profile_anchored`) is the same profile with two changes: its grid's origin takes
back the centre's move that goes with the half-extents in the joint state (and a change of
reference), and its axis is the published box's heading filter, admitted within 5 degrees. On the
box's heading it is admitted on every kirk0 reviewed pose and on half its frames, and it holds
truck 2 at 9.9 m across the extent state's jump at 77.4 s. It still fails P1 to P4: truck 2's first
four poses see one end, which the profile marks censored; truck 1 and car 8 read about 0.5 m long;
and on the placements cars at speed grow at the front end, at 1.25 to 1.48 times the solid body's
area. See the [anchored profile report](../lidar/operations/extent-profile-anchored-2026-11.md)
([geom0020](../../data/experiments/geom/geom0020.md)). What the origin should follow at speed is
the open question, and a censored end should be scored as a lower bound.

### 9.3 Decision gate G-GEO-1

The historical 0.316 m and 11.3% baseline figures below are not a current paired comparator.
Refresh the baseline on the corrected solver, pin the population and retain the existing
improvement, excursion and manoeuvre criteria; any threshold amendment must precede held-out
scoring and be recorded explicitly.

Centroid filtering is declared insufficient, and the near-edge model
ships, when on the decision-gate partition:

1. p99 lateral residual against a locally fitted straight line falls by at least 50 % versus the
   current baseline of 0.316 m for moving tracks.
2. The fraction of moving tracks with any excursion above 0.5 m falls from 11.3 % to under 4 %.
3. No regression above 5 % in detection rate or fragmentation as
   measured by `GroundTruthEvaluator`.
4. On the labelled manoeuvre set, genuine lateral movement of over 0.5 m, meaning real lane
   changes, is still reported with at least 90 % of its true magnitude. **This criterion is what
   stops the fix from becoming a smoother.**

Progression from the near-edge model to point-to-model residuals requires the retained-points
work from [lidar-shape-descriptors-plan](lidar-shape-descriptors-plan.md) to have shipped, plus
evidence that residual lateral error above 0.1 m persists and is attributable to edge
localisation rather than to the dimension prior.

The gate has no heading or containment row. The
[geometry convergence plan](lidar-tracker-geometry-convergence-plan.md#3-what-acceptable-looks-like)
proposes both, with the measurement behind them: on kirk0 half of the near-edge model's
body-centre rows hold under nine tenths of their own retained points, and a reported dimension
sits below the frame's observed span in a third to two thirds of fixes.

## 10. Retrospective refinement

Terminology, per principle 0.2. The algorithms below are correctly named: a fixed-lag
smoother and an RTS smoother are what they are. The **output** is a _retrospectively refined
estimate_ and, at track close, a _final trajectory estimate_. It is not a "smoothed
trajectory", because the purpose is not smoothness.

> A historical state is revised only because additional evidence changes the
> most probable physical state. We do not smooth trajectories merely to make
> them appear physically plausible.

Two consequences are testable rather than rhetorical and appear in the gates below. A
refinement pass that reduces residuals on straight-line traffic while also flattening a
hard braking event has failed, whatever its aggregate numbers. And a refinement that
changes a state without new evidence entering the window is a bug: the revision magnitude
is recorded per frame so this becomes detectable.

| Strategy                           | Latency        | C1   | C4   | C12  | C7   | C9   | Note                                                                           |
| ---------------------------------- | -------------- | ---- | ---- | ---- | ---- | ---- | ------------------------------------------------------------------------------ |
| Online filtering only (today)      | 0              | `-`  | `+`  | `--` | `++` | `++` | Required for association and the live visualiser; insufficient for reports     |
| Fixed-lag smoothing, 3 to 5 frames | 300 to 500 ms  | `+`  | `+`  | `+`  | `+`  | `+`  | Resolves occlusion-induced excursions after the fact                           |
| Full-track RTS at track close      | Track lifetime | `+`  | `++` | `++` | `+`  | `+`  | Best final trajectory; already anticipated by `rts_smoothing_window` in config |
| Batch / factor graph               | Offline        | `++` | `++` | `++` | `--` | `--` | Disqualified on dependency grounds, see 7.2                                    |

### 10.1 Recommendation

Produce **both** outputs, and never conflate them.

| Output      | Consumer                                          | Latency                | Revisable                        |
| ----------- | ------------------------------------------------- | ---------------------- | -------------------------------- |
| `online`    | Association, gRPC visualiser, live API            | 0 frames               | No                               |
| `fixed_lag` | Persisted comparison and provisional inspection   | 3 frames, about 300 ms | Once, when the lag window closes |
| `final`     | Production behaviour, reports and public analysis | Track close            | Yes, on re-estimation            |

The three are distinguished by `EstimatedState.Stage`. A report that cites a speed must cite the
`final` value, and the API must say which stage a number came from. Reports built on the online
estimate would cite a number the system itself no longer believes.

Each refined state records **what new evidence justified the revision**: which observations entered
the window after the online estimate was produced, and the magnitude of the resulting change. That
record is what distinguishes evidence- driven revision from cosmetic smoothing, and it is the audit
trail principle 0.1 requires. A revision with an empty evidence set is a defect.

The 300 ms window comes from the data, not convention. At an effective 5 Hz observation rate,
three frames is 600 ms and typically two or three actual observations. The occlusion excursion
in Section 3.2 spans three frames. A shorter window would not span it; a much longer one delays
the persisted record without adding information, because the smoother's gain decays quickly
past the process-noise correlation time.

Three frames is the initial fixed-association comparator. The decoupled worker also tests bounded
reassociation and point-ownership revisions over capture-time horizons of 0.5, 1 and 2 seconds.
Those experiments may justify a different finality delay. A positional RTS pass alone cannot
repair an identity switch or an L4 merge, so passing G-SMO-1 does not waive the shared VRLOG
plan's G-OBS-REV and G-OBS-GEO evidence for the joint worker.

### 10.2 Decision gate G-SMO-1

**Status: not passed.** The thresholds below, and the identity, manoeuvre and latency criteria for
choosing a horizon, are pinned before held-out scoring in the
[retrospective-refinement criteria](../lidar/operations/retrospective-refinement-criteria.md). On evidence so far, criterion 3
cannot pass at the shipped process noise for horizons of 2 s or more, and criterion 4 fails at
every horizon on the medoid measurement; see Phase 5.

Fixed-lag smoothing ships when:

1. The online estimator is already at gate G-GEO-1, so smoothing is not being
   used to paper over a measurement defect.
2. On the decision-gate partition, fixed-lag reduces p99 lateral
   residual by at least a further 20 % over online.
3. **On the abnormal-motion set, the refined estimate preserves at least 85 % of the peak measured
   deceleration and at least 85 % of the peak yaw rate.** A smoother that flattens a hard braking
   event has failed, whatever it does to the aggregate metrics.
4. Persisted revision is bounded and recorded: the maximum position change between the online and
   fixed-lag stage is logged per frame, and the p99 of that change is under 0.3 m. Larger revisions
   are permitted but must be flagged, not silently applied.

## 11. Persistence matrix

This matrix records the original SQLite sizing decision. The
[shared VRLOG plan](lidar-vrlog-observation-format-plan.md) supersedes its choice of an
authoritative per-cluster SQL payload for the decoupled path: immutable observation and versioned
analysis streams are canonical, while SQLite holds rebuildable catalogue, job and result views.
The old row counts remain useful as a comparator, not a capacity estimate for full foreground
retention. `lidar_track_observations` is 569 MB for 3.53 M rows, 161 bytes per row, on a Raspberry
Pi with a 64 GB card.

| Strategy                                                      | C8   | C12  | C13  | C6   | Query cost | Note                                                                |
| ------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---------- | ------------------------------------------------------------------- |
| Store every derived frame, everything                         | `--` | `++` | `++` | `++` | `-`        | Roughly triples the table; unnecessary                              |
| Store only finalised tracks                                   | `++` | `--` | `--` | `--` | `++`       | What the summary tables do today; blocks all of this work           |
| Reduced-rate derived states                                   | `+`  | `-`  | `o`  | `-`  | `+`        | Loses exactly the single-frame excursions this plan exists to study |
| Store reconstructable data only                               | `++` | `+`  | `++` | `o`  | `o`        | Requires deterministic replay, which requires the raw observation   |
| **Compact per-frame record plus optional detailed artifacts** | `+`  | `++` | `++` | `++` | `+`        | Original SQLite recommendation; reduced-profile oracle only         |

### 11.1 Existing SQLite schema and new authority

The branch's three tables remain an evaluation and migration surface: **observations are
immutable, estimates are versioned, residuals join them.** They are not a second definition of
what a full observation contains. New readers first validate the VRLOG profile and capability set,
then materialise only the indexes and results they need in SQLite.

| Table                   | Content                                                                                                                                 | Lifecycle                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `lidar_observations`    | One row per cluster per frame in the reduced JSON oracle; source identities and retained points carry their declared cap.               | Immutable legacy evidence; not the full-profile capture frontier |
| `lidar_track_estimates` | One row per track per frame per `(estimator_id, stage)`. Pose, motion, covariance upper triangle, geometry belief, model probabilities. | Versioned comparison view; rebuilt from a named analysis run     |
| `lidar_track_residuals` | One row per observation per estimate. Track-local residuals, NIS, disposition, weight, reason.                                          | Follows the named analysis run                                   |

For the legacy SQL-only design, the observation row was comparable to 161 bytes, the estimate row
with a 21-element covariance roughly 300 bytes, and the residual row roughly 120 bytes. Its
projected **three to four times increase** in LiDAR track storage, about plus 2 to 3 GB over a
comparable period, excludes the complete foreground points and binary capture journal. It cannot
qualify the new profile's disk or memory budget. The following retention periods were working
assumptions for those SQL rows, not permission to delete a VRLOG chunk still referenced by a worker,
annotation, or published analysis:

| Data                                                  | Retention                                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Observations                                          | 30 days rolling, plus indefinitely for any track in a labelled corpus partition      |
| Online estimates                                      | 7 days; they are reproducible from observations                                      |
| Fixed-lag and final estimates                         | Indefinite                                                                           |
| Residuals                                             | 30 days, plus indefinitely for corpus tracks                                         |
| Detailed artifacts and reduced retained-point samples | Legacy analysis runs; the new accuracy profile retains full foreground when selected |

The shared VRLOG plan owns capture retention, dependency leases, crash recovery and disk-capacity
tests. Index pruning cannot advance the observation frontier or erase a referenced source chunk.

`lidar_track_observations` stays unchanged during the transition and is deprecated once the new
VRLOG streams and their compatible views hold the same data. Nothing that reads it breaks
mid-migration. Its misleading contents,
described in Section 1.6, are documented rather than silently corrected: 3.5 M existing rows are
already interpreted as observations by downstream code.

### 11.2 Reproducibility

Every estimate carries `estimator_id` and `param_hash`; a VRLOG analysis stream also names the
source observation frontier and revision. The existing header's `tuning_hash` establishes the
provenance convention. Re-estimation writes a new analysis run against unchanged observations;
SQLite comparison views may join its estimates and residuals by version. A mutable SQL row must
not silently replace an older physical estimate. **Versioned evidence makes the decision gates
evaluable**, which is why P3 gates everything else.

### 11.3 Decision gate G-PER-1

G-PER-1 is the **exit gate for Phase 1**, before promoting a changed measurement model. It is an
evidence gate, not a vote for one storage format. With the baseline tracker unchanged, collect at
least one full week of live observations under a declared profile and replay the full kirk0 case.
Round-trip the available evidence exactly and reproduce the current `lidar_track_observations`
output within floating-point tolerance. The branch's SQLite frame batch can establish a
reduced-profile compatibility baseline; it cannot establish full foreground fidelity. A new VRLOG
profile must also pass G-OBS-FID, G-OBS-TIME and G-OBS-COMPAT for the capabilities it declares.
Offline Phase 2 development may use available observations while the week accumulates; production
promotion must wait. The week is a calendar-time requirement, not an obstacle to implementing the
collector that satisfies it.

## 12. Abnormal motion and crash preservation

This work does not build a crash classifier. The requirement is that the architecture must not make
crashes invisible, and must retain enough evidence for a later one.

### 12.1 The failure mode to avoid

Every mechanism in this plan that improves normal-driving accuracy is a mechanism that can suppress
abnormal motion: gating rejects surprising measurements, dimension priors resist geometry change,
smoothing flattens peaks, robust weighting discounts outliers. Applied naively, a tracker tuned for
smooth trajectories will render a collision as a mild wobble.

Three invariants prevent that.

**Invariant 1: observations are never discarded.** Gating decides whether an observation _updates
the state_. It never decides whether the observation is _recorded_. Every observation is written
with its `Disposition` and `Reason`, so a rejected measurement remains in evidence and is
queryable. A future crash analysis can look at exactly the observations the estimator refused.

**Invariant 2: rejection is a track-level event, not a per-frame one.** A single surprising
observation is a measurement anomaly. A run of them is a physical event. The estimator
distinguishes these with two channels running in parallel:

| Channel                             | Detects                  | Mechanism                                                                               |
| ----------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| Per-frame NIS gate                  | Single-frame anomaly     | `NIS > chi2(dim, 0.99)` downweights, does not exclude                                   |
| Signed CUSUM on normalised residual | Sustained model mismatch | Accumulates signed residual per axis; fires when the cumulative sum exceeds a threshold |

The CUSUM answers the brief's question: distinguishing a one-frame anomaly from sustained behaviour
change. A measurement anomaly produces a large residual that reverses on the next frame, so the
signed sum returns towards zero. A real manoeuvre produces same-sign residuals that accumulate. The
sensor artefact in Section 3.2 reverses. Real braking does not.

**Invariant 3: the model can declare itself invalid, without redefining what its fields mean.**
When the CUSUM fires on multiple axes, or geometry residuals exceed the dimension prior by a large
margin, or anchor identity becomes unresolvable across frames, the estimator enters
`model_invalid`: process noise inflated by an order of magnitude, dimension belief frozen rather
than updated, the transition timestamped and logged.

The previous draft added "geometric measurement replaced by the raw cluster centroid" to that list.
**That is removed, and it was the most dangerous line in the document.** It would have silently
redefined `X` and `Y` mid-track, from _estimated physical reference position_ to _raw cluster
representative point_, which are different quantities that differ by up to half a vehicle width.
Every consumer downstream, every behaviour metric, every report, would have kept reading the field
as though its meaning had not changed. That is precisely the silent fallback principle 0.1 forbids.

The correct behaviour when the physical pose cannot be estimated is to say so:

| Product               | Required behaviour when physical pose is unsupported                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| Estimate validity     | Mark the physical model invalid and pose confidence degraded or unavailable                                  |
| Estimated position    | Coast the last physical pose with uncertainty propagated by the declared model; do not substitute the medoid |
| Covariance            | Reflect the loss of information; do not retain an unjustifiably narrow bound                                 |
| Immutable observation | Retain the raw medoid under its observation identity and source label                                        |

The raw medoid remains available to anyone who wants it, under its own name, in the
immutable observation where it always lived. What does not happen is a field quietly
changing meaning. Behaviour metrics that depend on physical pose are then **suppressed with
a reason**, per the behaviour plan's suppression taxonomy, rather than computed from a
quantity that is not what they think it is.

#### 12.1.1 Surprise is class-relative

Model degradation must not assume vehicle-like dynamics for every road user. The same trajectory
that indicates a spin for a car is an ordinary sidestep for a pedestrian.

| Signal                                               | `rigid_vehicle`                                           | `two_wheeler`                               | `pedestrian`                                      | `unknown`         |
| ---------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------- | ----------------- |
| Sustained lateral acceleration above the class bound | Strong evidence of manoeuvre, collision or model failure  | Weaker: rapid steering correction is normal | **Not informative**: lateral stepping is ordinary | Weak, wide bounds |
| Heading discontinuity above ~90 degrees in one frame | Strong evidence of spin or association failure            | Moderate                                    | **Not informative**: turning in place is ordinary | Weak              |
| Velocity direction reversal                          | Strong                                                    | Moderate                                    | **Not informative**                               | Weak              |
| Speed to zero within one frame                       | Moderate                                                  | Moderate                                    | Ordinary                                          | Weak              |
| Sustained geometry change beyond the dimension prior | Strong: deformation or merge                              | Moderate: posture change is real            | Moderate                                          | Weak              |
| Sustained high NIS                                   | Class-independent, but the threshold is class-conditioned |                                             |                                                   |                   |

The mechanism is unchanged and stays explainable: innovation, Mahalanobis distance, NIS,
per-axis residual components, CUSUM on the signed normalised residual. **The thresholds, and the
decision to declare `model_invalid`, become class-conditioned.** An `unknown` object uses weak
priors and broad bounds, which means it is harder to declare invalid, which is correct: we have
less basis for saying its behaviour is impossible.

One consequence worth stating because it is easy to get backwards. A pedestrian's motion model
tolerates more, so a pedestrian track is harder to declare invalid on kinematic grounds alone.
Pedestrian model invalidity should therefore lean on **geometric and association** evidence,
meaning fragmentation, merge, and anchor ambiguity, rather than on kinematic surprise.

### 12.2 Evidence preserved for later classifiers

| Indicator                                     | Available from                                               | Phase     |
| --------------------------------------------- | ------------------------------------------------------------ | --------- |
| Extreme residuals with direction and duration | `lidar_track_residuals`                                      | 2         |
| Abrupt yaw change                             | Heading state and its covariance                             | 3         |
| Extreme lateral acceleration                  | `v · omega` from the state                                   | 3         |
| Rapid speed change                            | Acceleration state, or the smoothed differential             | 3         |
| Persistent geometry change                    | Dimension belief with sigma, plus per-frame observed extents | 4         |
| Point-cloud shape change                      | Shape descriptors from the companion plan                    | Companion |
| Track fragmentation and re-association        | Lifecycle events plus `LinkedTrackID`                        | 0         |
| `ModelValid` transitions with reasons         | `EstimatedState.ModelWarnings`                               | 3         |

No crash classifier is built. The `ModelValid = false` transition is precisely the hook a
classifier would later attach to, and every metric it would need is persisted by Phase 4.

## 13. What the trajectory must support downstream

Behaviour analytics is specified in
[lidar-behaviour-analytics-plan](lidar-behaviour-analytics-plan.md). This section states only the
contract that plan depends on, so that a change here is visibly a change to its foundations.

### 13.1 The contract

| Guarantee                                                                  | Why behaviour analytics needs it                                                                                                                                  |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Metrics read `EstimatedState` at `stage = final`, never `online`           | The online estimate is optimised for association and the live view, and is revised afterwards. A report built on it quotes a number the system no longer believes |
| Every state carries its covariance and its `estimator_id`                  | Uncertainty must propagate into every derived metric, and a metric must be reproducible against the estimator version that produced it                            |
| Heading and yaw rate are estimator states with covariance                  | Lateral acceleration, curvature and conflict geometry are undefined without an orientation that has an uncertainty                                                |
| Object extents are a track-level belief with sigma, not a per-frame extent | Passing clearance and bumper-to-bumper gap are measured between object _surfaces_, so they inherit dimension uncertainty directly                                 |
| Observations remain queryable alongside estimates                          | An interaction metric that looks implausible must be traceable back to what the sensor actually saw                                                               |
| A metric is unavailable rather than approximate when observability fails   | Stated in full in the behaviour plan's suppression rules                                                                                                          |

### 13.2 Jerk is mostly not observable, and the numbers say so

This conclusion is load-bearing for the behaviour plan and belongs here, with the
sampling-rate evidence that produced it.

Computing jerk by finite differencing positions amplifies measurement noise by `1/dt³`.
With an effective observation interval of 0.2 s and a corrected measurement sigma of
0.05 m, a four-point third difference gives:

```
sigma_jerk = sigma_x · sqrt(20) / dt³ = 0.05 · 4.47 / 0.008 ≈ 28 m/s³
```

Normal driving jerk is 1 to 5 m/s³. Hard braking onset is around 10 m/s³. **The noise is three to
thirty times the signal.** Differencing the current medoid measurement, with its 0.2 m-scale
excursions, is worse by another factor of four.

Two consequences, both non-negotiable.

First, jerk is a **smoothed-estimator output only**. It comes from differentiating the acceleration
state of the fixed-lag or final estimate, never from position differences.

Second, jerk carries an **explicit bandwidth**. Reducing the noise to a usable 1 m/s³ needs roughly
a 1 second effective smoothing window, which means events shorter than about 1 second are not
resolvable at this sample rate. Every reported jerk figure must state its window, and the API must
refuse to report jerk for tracks with fewer observations than the window requires. Reporting a
"maximum jerk" without a bandwidth is reporting a property of the filter.

This also means improving P4, the 56 % frame miss rate, has more leverage on
behaviour metrics than any estimator upgrade. Doubling the observation rate halves
the smoothing window needed for the same noise floor.

### 13.3 Lane keeping without a map

A genuine interim exists, and it belongs to this plan because it needs no roadway context:
accumulate the density of final trajectories over weeks, extract modal paths by lane direction, and
express lateral offset relative to that empirical path.

It must be labelled honestly. "Deviation from the path most vehicles take" is not "deviation from
the lane centre". They differ systematically wherever drivers consistently favour one side, and
reporting the former as the latter would be a data-integrity failure of the kind this project
exists to avoid. Weaving, measured as the variance of a vehicle's lateral offset about its own
smoothed path, needs no external reference at all and is honest today.

The behaviour plan carries the further, and sharper, warning that neither quantity is the Standard
Deviation of Lateral Position as that term is used in the driving-impairment literature.

## 14. Coordinate frames and road-surface geometry

The tracker has one frame. `TransformToWorld(foregroundPoints, nil, sensorID)` passes a nil pose,
so sensor and world coincide. That is tolerable for a single sensor on flat ground. It is not
tolerable on a graded site, which is what defect P11 records.

### 14.1 Frame hierarchy

| Frame                   | Needed for                                                                                        | Status                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Sensor polar            | Measurement covariance, angular resolution                                                        | Available in `PointPolar`                                                                                             |
| Sensor Cartesian        | Everything today                                                                                  | Current working frame                                                                                                 |
| Site / world 3D         | Multi-sensor fusion, map alignment, stop lines                                                    | `Pose` type exists, unused; see [lidar-static-pose-alignment-plan](lidar-static-pose-alignment-plan.md)               |
| **Road surface / path** | Distance along the road, lateral offset, height above surface, grade-aware speed and acceleration | **New. Substance in [lidar-l7-scene-plan](lidar-l7-scene-plan.md); this plan defines the interface and the fallback** |
| Object-local            | Edge measurements, longitudinal and lateral residuals                                             | **Introduced by this plan**                                                                                           |

The object-local frame is required now: the edge measurement and the residual decomposition are
both defined in it. It costs one rotation by the estimated orientation and needs no calibration.

The site frame is not required for Phases 0 to 5 and this plan does not block on it. Introducing it
later is a pure relabelling of a rigid transform.

### 14.2 Separate road-user dynamics from road-surface geometry

The temptation on hills is to promote the road user to a full 3D dynamic model. Resist it. A car
driving over a crest does not accelerate vertically in any sense relevant to its motion model; the
road moves. Mixing the two makes grade indistinguishable from object instability and places an
unobservable vertical dynamic state into a filter that cannot handle it.

The separation is:

| Concern                        | Owner                                | Represented as                                                                           |
| ------------------------------ | ------------------------------------ | ---------------------------------------------------------------------------------------- |
| Road-user dynamics             | This plan, L5                        | Planar motion **in the local road-surface frame**, per Section 5.4                       |
| Road-surface geometry          | L7                                   | A 2.5D surface model: piecewise planar patches or path-aligned 3D centrelines with grade |
| The object's vertical position | This plan, outside the dynamic state | Height of ground contact above the local surface, plus which surface was used            |

Normal vertical motion caused by grade is therefore **not** an abnormal-motion signal, and Section
12's indicator table must never treat it as such. This is a concrete requirement on the
class-conditioned thresholds, not a suggestion.

A curvilinear road-surface representation follows naturally:

```text
s = distance along the roadway or path, measured on the surface
d = lateral offset from the reference line
h = height above the local road surface
```

with surface orientation and grade varying along `s`. This keeps speed, longitudinal acceleration,
lateral displacement, separation between road users, stop-line distance and lane position
meaningful on a hill, where planar equivalents silently degrade.

### 14.3 Discontinuous intersection surfaces

A single global road plane is insufficient for the deployment area. An intersection of graded
streets has approaches meeting at different slopes, and the surface is genuinely
discontinuous in gradient across the junction.

The L7 model must therefore allow an intersection to carry several connected surface segments, for
example one per approach plus one or more transition surfaces, each with independent grade and
orientation. A road user's **current surface hypothesis** then selects the local frame, and at an
ambiguous intersection several candidate surface or path hypotheses may coexist temporarily, with
the ambiguity expressed as uncertainty rather than resolved by a guess.

**This plan does not require that model to exist.** It requires three things:

1. **An interface.** The measurement interpretation takes an optional surface model and records
   which one it used, or records `PlanarFallback` when none was available. This is already in the
   `MeasurementInterpretation` type in Section 5.2.
2. **An honest fallback.** With no surface model, a stated planar assumption applies and the
   residual grade error is recorded rather than absorbed. A metric whose error budget is dominated
   by the unmodelled grade is suppressed, not reported.
3. **A near-term remedy for P11.** Ground removal moves from a band on absolute sensor-frame Z
   to a band on **height above an estimated local surface**. The cheapest sufficient version is
   a coarse per-region plane fit from the settled L3 background, which already accumulates
   height statistics per cell. That is a small change with a large correctness benefit, and it
   does not wait for the full L7 surface model.

### 14.4 Capability split

Which capabilities work in sensor coordinates, and which need surface geometry. This is the list a
reader should check before assuming a metric is available.

| Capability                                            | Sensor frame only               | Needs surface / site geometry            |
| ----------------------------------------------------- | ------------------------------- | ---------------------------------------- |
| Near-edge measurement, on flat ground                 | Yes                             |                                          |
| Near-edge measurement, on a graded approach           |                                 | **Yes**: P11 corrupts extents without it |
| Position, velocity, acceleration                      | Yes                             |                                          |
| Speed along the road surface                          | Approximately, with grade error | **Yes** for correctness on a grade       |
| Object-local residuals, NIS                           | Yes                             |                                          |
| Dimension estimation                                  | Yes, once P11 is remedied       |                                          |
| Interaction geometry, separation, PET                 | Yes                             | Improved by it                           |
| Passing clearance                                     | Yes                             | Improved by it                           |
| Lateral offset from an empirical dominant path        | Yes                             |                                          |
| Lane-relative position, heading error, lane departure |                                 | **Yes**                                  |
| Stop-line distance                                    |                                 | **Yes**                                  |
| Speed-limit compliance                                |                                 | Needs site metadata, not geometry        |
| Multi-sensor fusion                                   |                                 | **Yes**                                  |

Frenet-style `(s, d, h)` is deferred to L7 along with the rest of roadway context. Adopting it
early would encode scene knowledge at L5, which
[Q5 of the pipeline review](../../data/maths/pipeline-review-open-questions.md) argues against, and
this plan agrees. What changes from the previous draft is that the _interface_ to it is defined
now, so that L7 arriving later is an addition rather than a refactor.

## 15. Cross-cutting first-implementation decision table

The smallest coherent first implementation, stated so that scope creep is visible when it happens.

| Dimension                       | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Required inputs**             | Cluster member points, retained through L4 (dependency on [lidar-shape-descriptors-plan](lidar-shape-descriptors-plan.md) Phase 1); per-cluster capture timestamp, already computed and currently discarded; predicted pose from the previous frame; **a coarse road-surface fit for the P11 remedy**                                                                                                                                                                                                                                                                                                                                                                 |
| **New types**                   | `Observation`, `EdgeMeasurement`, `VisibleFace`, `EstimatedState`, `Residuals`, `Disposition`; interfaces `MotionModel`, `MeasurementModel`, `UncertaintyModel`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Estimator scope**             | Linear CV Kalman filter over `[x, y, vx, vy]`, genuinely unchanged (Option A, Section 5.3). Orientation, dimensions and vertical position are **separate beliefs**, not state elements. Motion-class priors enter as class-conditioned `Q` and bounds                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Uncertainty scope**           | Anisotropic sensor-frame `R` from range, azimuth quantisation, effective point count on the measured face, and edge truncation. No learned component. No bias inflation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Geometry scope**              | Near-edge measurement per visible face, plus a dimension estimate accumulated with an asymmetric upper-envelope update. No point-to-model fitting, no hull                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Refinement scope**            | None. Online only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Persistence scope**           | `lidar_observations` and `lidar_track_residuals` created and written. `lidar_track_estimates` created, written at `stage = online` only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Realtime / offline boundary** | Online: measurement, association, filter, residual computation. Offline: everything else, including all candidate estimator prototypes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Excluded**                    | IMM, CA, CTRV, CTRA, UKF, factor graphs, smoothing of any kind, behaviour metrics, jerk, lane and stop context, crash classification, learned uncertainty, site frame, multi-sensor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Acceptance tests**            | Gate G-GEO-1 in full: p99 lateral residual down at least 50 %, excursion rate from 11.3 % to under 4 %, no detection or fragmentation regression above 5 %, genuine lane changes preserved at at least 90 % magnitude. Plus: round-trip replay determinism, and added frame time under 3 ms on M1 (Pi 4 confirmation is a v0.7.5 deployment check, not part of this gate)                                                                                                                                                                                                                                                                                             |
| **Invalidating conditions**     | The design is wrong, and should be reconsidered rather than patched, if: (a) the near-edge measurement fails to beat the OBB centre on real kirk0 data despite winning on synthetic data, which would mean real clusters lack a clean near face; (b) predicted heading proves too unreliable to select the visible face, making the observation model circular; (c) P4 turns out to be a clustering failure rather than a gating failure, in which case L4 is the correct place to spend the next increment; (d) retained points prove unaffordable in memory at realistic cluster counts on M1 (a Pi 4 memory ceiling is a separate v0.7.5 concern, not a gate here) |

**The ordering principle**: a component enters the first implementation only when its
dependencies exist and its acceptance criteria are measurable. IMM is excluded not because it is
wrong but because the evidence to choose its modes does not yet exist. Once residuals are
persisted, that evidence arrives as a by-product.

## 16. Evaluation corpus

### 16.1 What exists

| Asset                                                  | Content                                                                | Reusable                                                                                   |
| ------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `internal/lidar/perf/pcap/kirk0.pcapng`                | 200 MB, the reference recording, port 2369                             | Yes: the primary real-data source                                                          |
| `internal/lidar/perf/pcap/lidar_20Hz.pcapng`           | 100 MB, degenerate, one frame                                          | No                                                                                         |
| VRLOG recordings                                       | Post-pipeline `FrameBundle` snapshots                                  | Diagnostics only: they record rendered output, so the estimator cannot be re-run from them |
| `lidar_run_tracks` with `user_label`, `quality_label`  | Human labels including `jitter_velocity`, `truncated`, `disconnected`  | Yes: the seed of the labelled partition                                                    |
| `GroundTruthEvaluator`                                 | Hungarian matching on temporal IoU                                     | Partially: track-level only, no spatial comparison                                         |
| `lidar-test-corpus-plan`                               | A proposed five-PCAP corpus                                            | Yes: this plan depends on it                                                               |
| `/Volumes/lidar/lidar/seg/soma{0,1,2,3}-static-0.pcap` | 38 min of sensor-stationary capture across four placements, 2025-12-06 | **Yes: the real-data validation set for the measurement comparison, see 16.5**             |

The VRLOG limitation deserves clarity because it looks like a solution and is not. Replaying a
VRLOG replays _decisions already made_. Comparing estimators requires replaying _observations_,
which is why the observation table in Section 11 gates everything. Once it exists, estimator
comparison becomes a query, not a pipeline run.

### 16.2 Required coverage

| Case                                    | Source                                                                                  | Priority                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Ordinary straight-line vehicles         | kirk0, abundant                                                                         | Have                                                         |
| Near-stationary vehicles                | kirk0, 5,982 tracks                                                                     | Have                                                         |
| Distant vehicles                        | kirk0, stratify by range                                                                | Have                                                         |
| Bounding-box lateral jumps              | Historical aggregate found 33 tracks above 0.5 m; original IDs and snapshot unavailable | **Replacement candidates extracted; review and freeze open** |
| Partial occlusion and fragmentation     | Synthetic, controllable; plus labelled `truncated` and `disconnected` tracks            | Mixed                                                        |
| Acceleration and braking                | Sparse: only 108 tracks above 10 m/s                                                    | **Gap**: needs a higher-speed site                           |
| Turning and lane changes                | Not present at the current site                                                         | **Gap**: corpus plan dependency                              |
| Viewpoint diversity for the same defect | soma0-3, plus three measured S2 placements with the same 11.5 % excursion rate          | **Have, and it is the right axis, see 3.5 and 16.5**         |
| Overlapping vehicles, merge and split   | `is_merge_candidate` and `is_split_candidate` flags exist                               | Partial                                                      |
| Pedestrians misassociated with vehicles | Labelled classes exist                                                                  | Partial                                                      |
| Erratic or evasive motion               | None                                                                                    | **Gap**: synthetic only, and label it as such                |

### 16.3 Synthetic generation

The prototype in Section 3.1 is the seed. Promote it to
`internal/lidar/l4perception/synthscene` with:

- physically defined trajectories: constant velocity, constant acceleration, braking to a stop,
  lane change, turn, spin, and an impact discontinuity;
- a parametric sensor model: azimuth resolution, ring elevations, range noise, dropout rate;
- controllable occluders and injected outliers;
- ground truth written alongside, so position, velocity and acceleration error are directly
  computable, which is impossible on real data.

The rule from the brief holds and deserves restating: define the physics and inject controlled
noise, rather than hand-write expected values. A test that asserts a hand-computed number
tests the implementation against itself.

### 16.4 Partitioning

| Partition           | Content                                                                    | Rule                                                                                                                             |
| ------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Development         | 60 % of kirk0 by time, plus all synthetic                                  | Free to tune against                                                                                                             |
| Decision gate       | 20 % of kirk0, plus the second corpus site when it exists                  | Gates only, no tuning; re-run on every gate evaluation                                                                           |
| Held-out regression | 20 % of kirk0, reviewed replacement jump episodes, and labelled manoeuvres | **Touched only to confirm a shipped change.** Tuning invalidates this partition; group physical-object episodes before freezing. |

Partition by time, not by track, so that a scene's background
state does not leak across partitions.

For annotated evidence the partition is frozen in a split manifest: object-disjoint, as the
[annotation plan](lidar-point-annotation-and-object-dataset-plan.md) §7 requires, with each
episode a set of frame intervals. A held-out episode ignores any tuning object that shares its
frames rather than scoring it. To keep time-disjointness as well, give held-out episodes frame
intervals no tuning episode uses. Format and refusals:
[per-frame evaluation](../lidar/operations/per-frame-evaluation.md#held-out-episodes-the-split-manifest).

### 16.5 Experiment E1: lateral-error validation on the soma static captures

> **Run and confirmed, on the three-site corpus rather than the soma captures.** E1.1 and E1.3
> were executed against `marina-webster-beach`, `columbus-broadway` and `embarcadero-folsom`
> — 43,068 scored frames, 195,389 immutable observations, 160,011 linked estimates — because
> that corpus is committed, repeat-verified and already carries per-site measured grades. The
> medoid's lateral conditional mean is near zero end-on and rises monotonically to 0.35-0.41 of
> the body's half-width at broadside against a fitted path, reproducibly at all three
> placements, and the trend survives range stratification in every well-populated cell. The
> hypothesis in Section 3 is confirmed and Phase 2's premise holds. A fourth, independent placement
> (`clar0`, 2026-09-17) reproduces both E1.1 and E1.3; a fifth (`kirk0`) ran but is too short
> (8 accepted tracks) to read either way. E1.2 and E1.4 subsequently ran on Columbus on
> September 19: residuals are structured and anisotropic, with only three qualifying stationary
> candidate tracks for E1.4. The experiments are implemented; current-solver replication and
> held-out physical acceptance remain open.
> Full record, including a sign bug that initially inverted E1.3's conclusion:
> [E1 lateral-error record](../lidar/operations/state-estimation-e1-lateral-error.md).

This is the concrete form of open question Q1, and it is the experiment that
decides whether Phase 2 proceeds as designed.

#### What the recordings are

Four sensor-stationary segments cut by `velocity lidar pcap-split`, all from the same sensor on
2025-12-06 between 12:23 and 14:16 local time. **`static` here means the sensor was stationary, not
that the scene was empty**: `StaticLabel` in
[pcapsplit/timeline.go](../../internal/lidar/pcapsplit/timeline.go) marks periods during which the
platform did not move. Traffic is present throughout. The `motion` siblings are the sensor being
carried between placements, and are not useful here.

| File (`/Volumes/lidar/lidar/seg/`) | Duration      | Frames (10 Hz) | Packets       | Size         |
| ---------------------------------- | ------------- | -------------- | ------------- | ------------ |
| `kirk0.pcapng`                     | in repo       | ~830           | see baseline  | 191 MB       |
| `clar0-1.pcapng`                   | see note      | ~470 in VRLOG  | see note      | see note     |
| `soma0-static-0.pcap`              | 1 m 51 s      | ~1,110         | 151,085       | 191 MB       |
| `soma1-static-0-1.pcap`            | see note      | see note       | see note      | see note     |
| `soma3-static-0-1.pcap`            | see note      | see note       | see note      | see note     |
| **Total**                          | **38 m 01 s** | **~22,810**    | **4,009,146** | **5,062 MB** |

**Filenames and provenance.** The set changed after the first draft. Three changes:
`soma2-static-0` is dropped because at 69 s against 60 s settling it yields too few usable
frames; `soma1` and `soma3` are re-split with a `-0-1` suffix; and `clar0-1.pcapng` is added.
That one matters more than the rest: it is a **different site**, not a fourth placement. Row
values marked "see note" come from the old splits and must be re-measured before the
partition below is final. `/Volumes/lidar` was not readable in the session that made this
edit, so only `kirk0.pcapng` was re-checked on disk.

Verified as Hesai Pandar40P: 1266-byte UDP payloads,
`192.168.100.202:10000 → 192.168.100.151:2369`, 10.0 Hz with RPM 593 to 606. Same wire format and
port as `kirk0.pcapng`, so the existing L1 path ingests them unchanged. Foreground fractions for
the parent captures are 0.8 %, 1.4 %, 1.8 % and 1.0 %; only soma1's figure is a pure static-segment
measurement, because soma1 has no motion segment at all.

#### Why this is the right dataset for this specific question

The hypothesis in Section 3 is not "the measurement is noisy". It is that the medoid's error is a
**deterministic function of aspect angle**, the angle between the sensor bearing and the
vehicle's heading. Four sensor placements give four different aspect-angle distributions over
comparable traffic with the same sensor and the same afternoon's conditions. That is precisely
the axis along which the hypothesis predicts the error varies, and it is the axis `kirk0` cannot
probe, being a single placement. With one viewpoint you cannot separate "the medoid is biased by
geometry" from "this particular geometry is unlucky".

#### What it cannot validate

Say this plainly, because the temptation to over-claim is real. One sensor, one day, one two-hour
window, one neighbourhood, one road class, dry conditions. These captures give **viewpoint
diversity and nothing else**. They therefore address open question Q9 only partially: they test
whether the defect generalises across placements, not whether tuning generalises across sites,
seasons, weather or sensor units. The five-PCAP corpus in
[lidar-test-corpus-plan](lidar-test-corpus-plan.md) remains necessary.

There is also **no ground truth**. No instrumented probe vehicle, no survey, no external
reference trajectory. Absolute position error is not measurable on this data at all. Every test
below is therefore designed to need no truth.

#### The four ground-truth-free tests

**E1.1 Conditional-mean-by-aspect (the decisive test).** For every observation of a confirmed
moving track, compute all five candidate measurements from Section 9 against a robust path fitted
over a window of at least 2 s, and bin the signed lateral offset by aspect angle. Random error has
a conditional mean of zero in every bin. A geometric bias does not. The hypothesis predicts the
medoid's conditional mean approaches ±W/2 in bins where one face dominates and passes through zero
where two faces are equally weighted, **repeatably across different vehicles in the same bin**.
This is sharp and falsifiable, and it survives the circularity objection below because a
conditional mean conditioned on a covariate the fit does not use cannot be manufactured by the fit.

**E1.2 Straight-segment residual spectrum.** For track segments with estimated curvature below a
threshold, measure each candidate's lateral residual about a robust straight-line fit, reproducing
on real data the comparison Section 3.3 ran on synthetic data. Weakness: partially circular, since
the fit uses the measurement under test. Mitigation: fit over a long window so a slowly varying
bias partially averages out, and report the residual autocorrelation rather than only its
magnitude. White residuals mean noise; correlated residuals with aspect-locked structure mean bias.

**E1.3 Cross-measurement disagreement.** Compute the pairwise differences between the five
candidates for the same cluster. This needs no fit and no truth whatsoever. Under the hypothesis
those differences are structured and aspect-dependent; under the null they are unstructured. This
is the cheapest test and should run first, as a smoke test before the expensive ones.

**E1.4 Stationary-object noise floor.** Clusters whose true velocity is zero, which appear during
background settling and after drift, have a known answer: they did not move. Their measurement
spread at a _fixed_ aspect angle isolates each candidate's variance from its bias, giving the noise
floor that the uncertainty model in Section 8 must reproduce. This is the one place in the whole
plan where real data supplies an exact expected value.

#### The grade confound, and how E1 handles it

Defect P11 threatens this experiment directly, so the mitigation is part of the design rather
than a caveat. On a straight graded approach, grade-induced ground filter error correlates
with range, and range correlates with aspect angle. E1.1 conditions the measurement error on
aspect angle. A range-correlated ground artefact could therefore masquerade as the
aspect-conditioned bias E1 exists to detect, or mask it.

Three steps, in order:

1. **Measure the grade first.** Fit a coarse plane to the settled L3 background per site and
   publish the gradient. This is cheap, it is a prerequisite for the P11 remedy anyway, and it
   tells us whether the confound is live at each of the four placements.
2. **Add `GroundClipped` to the observation** and record, per frame, whether the height band
   touched the cluster. Any observation with it set is excluded from E1.1's conditional
   means and reported as a separate stratum.
3. **Stratify E1.1 by range as well as aspect.** The hypothesis predicts an aspect-conditioned
   bias that persists _within_ a range stratum. A confound predicts a range-conditioned effect
   that vanishes once range is controlled. The two are distinguishable, and this is the check
   that makes E1 credible on graded ground.

If a placement turns out to be steep enough that step 3 leaves too few observations
per cell, run E1 on the flattest placement first and treat the graded ones as
replication rather than as the primary evidence.

#### Protocol and dependencies

1. **Prerequisite: Phase 1.** The near-edge measurement cannot be computed without
   retained cluster points and per-cluster capture times. E1 is the reason Phase 1
   precedes Phase 2 rather than running alongside it.
2. **Harness.** Extend `lidar-bench` ([cmd/lidar/bench.go](../../internal/cmd/lidar/bench.go))
   with an observation-dump mode; it already replays an arbitrary PCAP through L1 to L6 with
   auto port detection and is the `make test-perf` gate. The alternative is the server's
   `/api/lidar/pcap/start` in analysis mode with `-lidar-pcap-dir` pointed at the volume,
   which additionally records an analysis run. In practice this ran through
   `cmd/tools/lidar-state-estimation-baseline`, the corpus-driven wrapper around
   `replayeval.Run` — see its evidence-output-on-a-separate-device guidance
   ([heading-coherence-sprint-plan §5.2](lidar-heading-coherence-sprint-plan.md)), which the
   tool's own flag help and a runtime warning now enforce.
3. **Settling budget is a real constraint.** `pcap-split` used a 60 s settling duration, and L3
   needs its own warmup. soma2 is 69 s long and soma0 is 111 s, so after warmup each may yield well
   under a minute of usable frames. Run `velocity lidar settling-eval` per file and publish the
   usable-frame count **before** committing to the partition below.
4. **Storage.** 5 GB on an external volume; the repo cannot vendor it. Add a manifest with SHA-256
   per file plus the split parameters, so a result is attributable to an exact input.

#### Partition assignment

Honouring the rule that tuning and evaluation never share a recording:

| Recording                   | Partition              | Rationale                                                                                                |
| --------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `soma1-static-0-1`          | Development and tuning | Fully static, no motion segment to complicate settling                                                   |
| `soma3-static-0-1`          | Decision gate          | The largest; re-run on every gate evaluation, never tuned against                                        |
| `soma0-static-0`, `clar0-1` | Held-out regression    | `clar0-1` is the only genuinely different site, which makes it the strongest held-out evidence available |
| `kirk0`                     | Baseline continuity    | Preserves comparison with host-class performance baselines, not the original 33-track identities.        |

Cross-check the assignment against the settling-eval output from step 3: if soma0 or soma2
yields too few usable frames to be a meaningful regression set, promote a time-partitioned tail
of soma3 instead rather than weakening the rule.

#### Known-defect recordings

Three VRLOG recordings contain tracks exhibiting the lateral-jump defect and are the
labelling source for the regression set:

| Recording                                  | Frames    | Duration  | Tracks    | Source capture        | Build       | Playback |
| ------------------------------------------ | --------- | --------- | --------- | --------------------- | ----------- | -------- |
| **`f84105d8-b3be-416f-8809-551ef6bfce10`** | **6,846** | 11 m 03 s | **2,038** | `soma1-static-0.pcap` | 0.5.1-pre31 | 0.1x     |
| `0fb02f22-eeaa-4cfa-8dad-843762bd9108`     | 470       | 47 s      |           | `clar0-1.pcapng`      | 0.5.1-pre31 | 1x       |
| `60a4774c-db3e-4008-9b7e-d1059ec27319`     | 1,832     | 178 s     |           | `kirk1.pcapng`        | 0.5.0-pre16 | 1x       |

Under `sensor_data/lidar/vrlog/`.

**`f84105d8` is the primary labelling source.** It is an order of magnitude larger than the other
two, it carries denser traffic, and many tracks in it exhibit the lateral bounding-box behaviour.
It is also the run whose statistics supply Section 3.4's real-data confirmation of the mechanism,
so cases labelled from it can be cross-referenced against those figures.

Two properties of this run are worth carrying forward rather than discovering twice. Its **playback
rate is 0.1**, so the frame-rate throttle was not engaged and nothing it shows can be attributed to
a throughput shortfall. And its source is `soma1-static-0.pcap`, the **superseded** split rather
than the current `soma1-static-0-1.pcap`, so a re-run against the current corpus will not reproduce
it frame for frame. Label cases by what they show, not by frame index.

**Use them for labelling, not for the experiment.** A VRLOG stores post-pipeline `FrameBundle`
snapshots, so it replays decisions already made and cannot re-run a candidate measurement. What
it can do, and what nothing else currently does, is let a human find and mark the exact tracks
and frames where the jump is visible. Those marks become the held-out regression cases; E1
itself then runs from the source captures.

The S2 windows in Section 3.5 now add four source-PCAP candidate cases and a three-placement
replication set. Keep them outside the fixed partition until a manifest records the exact input
hashes and joined-file order, and until the E1 observation dump can distinguish face switching from
turns, merges, and bad associations. Once those gates exist, reserve one whole S2 placement as
held-out evidence. Do not tune on all three and then call the third one independent; the arithmetic
would be correct and the experiment would not.

Note the three recordings were produced by different builds under different tuning hashes, so they
are not comparable to each other as evidence. Each is a source of individually labelled cases.

#### Ground-plane fitting sources

Decision D1 (Section 21) needs a measured grade per site before P11's severity is settled. The
captures above are the input: fit a coarse plane to the settled L3 background per capture and
publish the gradient. `clar0-1` and `kirk0` matter most here, being the two distinct sites.

This runs offline against stored captures. **It must not touch a live
server or an in-progress recording run.**

#### Acceptance criteria

E1 feeds gate G-GEO-1 and adds two conditions of its own.

| Criterion                                   | Threshold                                                                                                                                                                     |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1.3 runs and shows structured disagreement | Pairwise medoid-versus-near-edge difference has a non-zero conditional mean by aspect bin, p < 0.01                                                                           |
| E1.1 confirms the mechanism                 | Medoid conditional mean by aspect bin is non-zero in at least three bins and its magnitude reaches at least 0.3 m; near-edge conditional mean stays within 0.1 m in every bin |
| E1.1 replicates across placements           | The aspect-conditioned bias curve agrees in sign and approximate magnitude across all four recordings                                                                         |
| E1.2 improvement                            | Near-edge p99 lateral residual is at least 50 % below medoid on the decision-gate recording                                                                                   |
| E1.4 noise floor                            | Stationary-cluster spread is consistent with the Section 8 uncertainty model within a factor of two across range deciles                                                      |

**A negative result is a real outcome, not a failure of the experiment.** If E1.1 shows no
aspect-conditioned bias on real clusters, the synthetic model is unrepresentative and Section 15's
first invalidating condition fires: real clusters lack a clean near face, and the increment should
be reconsidered rather than patched. Treat that outcome with the same weight as a positive one.

### 16.6 Class-general and grade-aware test coverage

The previous corpus was vehicle-shaped, which is a problem now that Section 5.5
makes motion models class-conditioned. An estimator tuned and tested only on cars
will make pedestrian behaviour look like failure.

#### Per-class synthetic scenarios

| `rigid_vehicle`                         | `two_wheeler`                  | `pedestrian`                |
| --------------------------------------- | ------------------------------ | --------------------------- |
| Straight, constant speed                | Straight riding                | Straight walking            |
| Acceleration                            | Gradual lateral drift          | Abrupt stop                 |
| Braking                                 | Rapid steering correction      | 90-degree turn in place     |
| Turns                                   | Overtaking and being overtaken | Direction reversal          |
| Lane changes                            | Low-speed wobble               | Lateral step                |
| Severe swerve                           | Stopping and starting          | Curved path                 |
| Partial visible-face change             | Turning                        | Temporary occlusion         |
| Occlusion, cluster split, cluster merge | Occlusion                      | Group splitting and merging |
| Collision-like abnormal motion          |                                |                             |

The pedestrian cases matter most, because a vehicle-shaped estimator gets them wrong in the
direction of false alarm. A 90-degree turn in place and a direction reversal must both come through
as ordinary motion for a `pedestrian` motion class, and both must raise model-validity flags for a
`rigid_vehicle`. **A test that asserts only the first half is only half a test.**

#### Grade-aware scenarios

Because deployment sites are graded, these are correctness tests rather than future-proofing:

| Scenario                                   | Asserts                                                                                                                                                           |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Constant-grade approach                    | Path distance is measured along the surface, not chord length; speed and acceleration stay correct; the ground filter does not clip the vehicle or admit the road |
| Crest transition                           | Normal vertical motion is **not** flagged as abnormal; the object's ground-contact height stays near zero                                                         |
| Valley transition                          | Same, opposite sign; extents are not inflated by admitted ground                                                                                                  |
| Two approaches meeting at different slopes | Surface hypothesis selection works; uncertainty rises while the hypothesis is ambiguous rather than a wrong surface being chosen confidently                      |
| Curved 3D path                             | Lateral offset is measured in the local surface frame; curvature is not contaminated by grade                                                                     |

The uncertainty assertion is the one most likely to be skipped and most critical to keep: at an
ambiguous surface assignment, the right answer is wider uncertainty, not false confidence.

#### Evaluation criteria, restated for classes

Per principle 0.2, the estimator earns no credit for smoothness. Each scenario is scored on
physical trajectory error against known ground truth, uncertainty calibration, recovery after
missed observations, responsiveness to genuine manoeuvres, false rejection of valid motion, and
class-conditioned residual consistency. A pedestrian estimator that produces beautiful smooth paths
through a 90-degree turn has failed the fourth and fifth.

## 17. Metrics for evaluating the estimator

Reported for every candidate at every gate, aggregate and worst-case, and stratified by range
decile, point-count decile, aspect octant and manoeuvre type.

| Metric                                  | Definition                                                                                      | Direction                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------- |
| Lateral residual against local line fit | p50, p95, p99, max, per track and pooled                                                        | Lower                             |
| Excursion rate                          | Fraction of tracks with any lateral excursion over 0.5 m                                        | Lower                             |
| Position error                          | Against synthetic ground truth only                                                             | Lower                             |
| Velocity and acceleration error         | Against synthetic ground truth only                                                             | Lower                             |
| NIS distribution                        | Pre-gate mean, chi-squared fit, and stratified means by measurement dimension                   | Towards measurement dimension `m` |
| Innovation whiteness                    | Lag-1 autocorrelation of normalised innovation                                                  | Towards zero                      |
| Track fragmentation                     | Pipeline tracks per ground-truth track                                                          | Lower, floor at 1.0               |
| Detection rate                          | `GroundTruthEvaluator`                                                                          | Higher                            |
| Observation association rate            | Fraction of sensor frames where a live track is matched. **Currently 43.6 % for moving tracks** | Higher                            |
| False manoeuvre rejection               | Fraction of labelled genuine manoeuvres whose peak magnitude is attenuated by over 15 %         | Lower                             |
| Occlusion recovery                      | Frames to return within 1-sigma after a synthetic occlusion                                     | Lower                             |
| Lateral acceleration plausibility       | Fraction of frames exceeding 8 m/s², which is beyond dry-road adhesion                          | Lower, but never zero             |
| Frame time                              | Mean and p99 for the tracking stage specifically, on M1 (Pi 4 recorded separately in v0.7.5)    | Lower                             |
| Parameter sensitivity                   | Change in each headline metric for a ±20 % change in each parameter                             | Lower                             |

### 17.1 On smoothness

Smoothness is not a goal and must not appear as a headline metric. An estimator that renders
every crash as a smooth arc scores perfectly on smoothness and is useless. Smoothness enters only
as a **paired** measurement: residual reduction on the straight-line regression set, reported
alongside manoeuvre-magnitude preservation on the manoeuvre set. A candidate must win the first
without losing the second. The `false manoeuvre rejection` row is the counterweight, and every
gate in this plan includes it for that reason.

## 18. Diagnostics and visualisation

### 18.1 Extend, do not rebuild

Substantial infrastructure already exists and is unwired, not absent.

| Asset                                                                  | State                                                           | Action                                                                                                                                  |
| ---------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `debug.DebugCollector` with innovations, gating ellipses, predictions  | Opt-in offline pipeline, VRLOG, and gRPC conversion implemented | Wider capture validation and live enablement remain separate.                                                                           |
| Proto `DebugOverlaySet` with association candidates, gating, residuals | Defined, never populated                                        | Populate from the collector                                                                                                             |
| `Track.covariance_4x4` in the FrameBundle                              | Populated and streamed                                          | Retain for Option A; add separate orientation uncertainty and explicit model/version fields before any future state-dimension extension |
| `adaptUnassociatedClusters`                                            | **Drops the observation for every tracked object**              | Change to emit both, tagged, so observation and estimate are visible together                                                           |
| macOS visualiser                                                       | Renders point clouds, boxes, trails                             | Add the overlays below                                                                                                                  |
| `lidar-visualiser-trails-and-uncertainty-visualisation-plan`           | Proposed, covers uncertainty cones                              | Adopt as the delivery vehicle                                                                                                           |

The `adaptUnassociatedClusters` change is small and is a prerequisite for all tuning work.
Today the observation and estimate for the same object cannot be seen together, which is the
single most important view for this project.

### 18.2 Minimum harness before tuning begins

Two tools, and neither is optional.

**A per-track inspector.** Given a track ID, plot against time: observed and estimated position;
the uncertainty envelope; observed boxes against estimated pose; speed, acceleration, yaw and yaw
rate; longitudinal and lateral residual; NIS with its gate threshold; measurement confidence;
visible-face code; and mode probabilities when they exist. The reference sentence in the brief must
be mechanically producible from this view: _the observation placed the vehicle 0.91 m further left
than predicted; because it contained 8 returns and had high estimated lateral uncertainty, it had
little influence._ Every number in that sentence is a field in `Observation` or `Residuals`, which
is the design constraint those structs were written to satisfy.

**A side-by-side comparator.** Two or more `estimator_id` values over the same
observations, on the same axes, with a metric table. Because estimates are keyed by
`(track, frame, estimator_id, stage)`, this is a join. This tool is what makes the
decision gates evaluable, and it should be built in Phase 2 rather than deferred, because
every gate from G-EST-1 onward depends on it.

### 18.4 Observability signals, reserved

**Scope note: observability design is a separate plan.** This section reserves the outputs so
that plan is an addition rather than a refactor. It does not choose a telemetry backend, and
nothing here should be read as endorsing one.

Durable analytical and audit data, meaning observations, interpretations, estimates, residuals and
behaviour results, stays clearly separate from operational telemetry. They have different
retention, different consumers and different correctness requirements. Do not merge them.

Candidate signals the estimator should be able to emit:

| Per observation or frame               | Per track                        |
| -------------------------------------- | -------------------------------- |
| Measurement available                  | Observation coverage             |
| Measurement type and dimension         | Coasted-frame fraction           |
| Measurement uncertainty                | Maximum observation gap          |
| Innovation components, object-local    | Uncertainty quantiles            |
| NIS and normalised residual            | Residual quantiles               |
| Association disposition and reason     | Class stability                  |
| Coasting flag                          | Model-degraded duration          |
| Model-valid flag                       | Estimation-lifecycle dwell times |
| Classification confidence              | Suppressed-metric count          |
| Surface model used, or planar fallback | Grade at the track's location    |

Every one exists as a field in Sections 5.2 and 11, or falls out of them. That is the point: the
observability plan should consume the audit record rather than demand new instrumentation.

### 18.3 Delivery surface

The macOS visualiser is the right home for live inspection. For the comparator, a static HTML
export from an analysis run is enough and avoids Swift work on the critical path: the existing SVG
chart endpoints at `/api/charts/*` already establish the pattern.

## 19. Incremental roadmap

Instrument the current filter first, then build immutable observations and persistence in Phase 1.
Phase 2 introduces measurement interpretations and versioned estimates while changing the
measurement input. A larger motion state is not a prerequisite for either phase. Do not tune a new
estimator to compensate for the known biased input.

| Phase | Goal                                              | Prerequisite and promotion/exit gate                                                                                  |
| ----- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 0     | Instrumentation and measurement of the status quo | None                                                                                                                  |
| 1     | Observation model and observation persistence     | Phase 0 baseline; exits through G-PER-1                                                                               |
| 2     | Corrected measurement into the existing filter    | Observation data for development; G-PER-1 before promotion; exits through G-GEO-1                                     |
| 3     | Adaptive uncertainty and residual statistics      | G-GEO-1; exits through G-UNC-1                                                                                        |
| 4     | Motion model extension (v1.0+ follow-on)          | Corrected/calibrated residual record; CA promotion through G-EST-1; not required for Phase 5 or following metrics     |
| 5     | Smoothing                                         | G-GEO-1; exits through G-SMO-1; does not require CA                                                                   |
| 6     | Behaviour analytics → behaviour plan              | Analytical-fixture development may start now; production emission requires G-SMO-1                                    |
| 7     | Roadway context → behaviour plan                  | Fixture development may start now; production also requires a validated site frame/map and applicable behaviour gates |
| 8     | Abnormal-motion evidence surface                  | Phase 4 complete                                                                                                      |

### Phase 0: instrumentation

**Goal.** Measure the current failure precisely, and make the
existing debug infrastructure produce data.

**Files.** `pipeline/tracking_pipeline.go` (wire the debug collector, populate the stage timing
fields), `l9endpoints/adapter.go` (emit associated clusters), `l5tracks/tracking_metrics.go`
(residual and NIS accumulators), `perf/baseline` (per-stage timings).

**Tests.** Golden replay of kirk0 with the collector enabled produces a stable residual
distribution. Stage timings are non-zero.

**Migration.** None.

**Cost.** Debug collection is off by default; when on, expect 5 to 10 % frame time.

**Risks.** Low. Mostly enabling code that already exists.

**Acceptance.** Baseline published for lateral residual summaries by speed band, association rate
by predicted-speed band, per-stage frame time on M1, and a reviewed, frozen replacement for the
lost 33-track regression set. **Done:** the [corpus baseline](../lidar/operations/state-estimation-phase01-corpus-baseline.md)
publishes the speed-banded residual and association tables across three sites, and the
[jump-track replacement review](../lidar/operations/lidar-jump-track-replacement-review.md)
freezes the reviewed 33-track replacement set. Current accumulators report count, RMS, bias, mean
NIS, and exceedance; they do not yet retain residual quantiles or an empirical distribution.
Per-stage Pi 4 timing is deferred to v0.7.5 as a target-hardware optimisation pass, not a Phase 0
acceptance item — it does not block Phase 1.

**Gate to Phase 1.** Baseline reproducible across two runs to within 2 %. The warmed kirk0
regression
test now compares schema 2 baseline bytes across two identical runs. This is satisfied on M1
evidence alone; Pi 4 confirmation is a later, non-blocking deployment check.

#### Phase 0 multi-site corpus, September 2026

The next repeatable replication set is
[`tools/s2-archive/state-estimation-phase01-corpus.json`](../../tools/s2-archive/state-estimation-phase01-corpus.json).
It selects three independently located archive cases from `site-index.json`; the source index,
rather than this document, remains authoritative for file order. The importer can select the set
without hand-editing a case: `go run ./cmd/tools/import-s2-site-index -only
marina-webster-beach,columbus-broadway,embarcadero-folsom -apply`.

| Case                   | Ordered captures | Duration | Role in Phase 0/1                                      |
| ---------------------- | ---------------: | -------: | ------------------------------------------------------ |
| `marina-webster-beach` |                4 | 20.0 min | Different marina placement and background              |
| `columbus-broadway`    |                7 | 33.9 min | Longest selected sequence; exercises six capture joins |
| `embarcadero-folsom`   |                5 | 20.2 min | Separate approach geometry; reserve as a held-out site |

Together these are 16 captures and about 74 minutes. The corpus test pins the case IDs and capture
counts, so an archive-index edit cannot quietly turn a multi-file replay into a single-file test.
`go run -tags=pcap ./cmd/tools/lidar-state-estimation-baseline` resolves that committed corpus,
checks the capture joins, writes immutable observations on its first pass, and rejects a second-pass
baseline mismatch. Two comparable full runs and residual distributions for each selected case are
now published in the [corpus baseline](../lidar/operations/state-estimation-phase01-corpus-baseline.md).
Per-case Pi stage timings are deferred to v0.7.5 as a target-hardware optimisation pass; M1
timings already published in that baseline are sufficient to proceed.

#### Historical Phase 0 baseline, schema 1

The other agent's `dbe670bf3` added residual/NIS instrumentation and recorded the following two
S2 windows. Its schema 1 writer pooled surviving tracks' lifetime accumulators: warm-up could enter
the totals, and ended tracks disappeared. Keep this table as historical evidence only. New
`tracking_baseline.json` files use schema 2 scoring-window accumulators and require a fresh
comparison.

| Capture      | Speed band | n   | Lateral RMS | Longitudinal RMS | Mean NIS  | Over 95% bound | Association |
| ------------ | ---------- | --- | ----------- | ---------------- | --------- | -------------- | ----------- |
| `s2_sf_4`    | 0–2 m/s    | 144 | n/a         | 0.147 m          | **0.18**  | 0.0%           | 73.0%       |
| `s2_sf_4`    | 2–5 m/s    | 94  | 0.280 m     | 0.172 m          | **0.55**  | 0.0%           | 86.4%       |
| `s2-1_00006` | 0–2 m/s    | 26  | n/a         | 0.564 m          | **0.79**  | 7.7%           | 47.2%       |
| `s2-1_00006` | 2–5 m/s    | 2   | 1.082 m     | 0.923 m          | **20.02** | 100.0%         | 100.0%      |
| `s2-1_00006` | 5–10 m/s   | 15  | 0.335 m     | 0.498 m          | **3.16**  | 13.3%          | 72.7%       |

For an uncensored, correctly associated two-dimensional Gaussian innovation, mean NIS is 2 and
the nominal exceedance is 5%. These accepted-only, survivor-selected samples do not satisfy that
sampling contract. They motivate stratified investigation; they do not prove that a fixed scalar
cannot work, or distinguish measurement noise from motion-model error.

Four things bound the claim. The 2–5 m/s row on `s2-1_00006` is two observations, so its NIS
of 20 is one event and not a distribution; the 5–10 m/s row is fifteen. Both captures are one
site. NIS is accumulated only over accepted associations, so the gate has already removed the
largest innovations and the figures are biased low — which makes the high-speed exceedance
more convincing than the low-speed shortfall, not less. And NIS rises when the motion model is
wrong as well as when the noise model is, so a manoeuvring vehicle inflates it without the
fixed scalar being at fault.

The lateral column is absent below 2 m/s by construction: the direction of travel there is
estimator noise, so decomposing against it would rotate the innovation by a random angle.
Reporting the magnitude longitudinally and leaving lateral empty is deliberate, and the
`decomposed` count in the JSON says which rows carry a lateral measurement at all.

The other agent reported identical schema 1 repeats; that does not certify schema 2. The current
warmed kirk0 test independently asserts exact schema 2 repeatability, including non-empty residual
bands and saved/reopened debug overlays and cluster samples. Wider S2 replication, residual
distribution storage, and reviewed replacement-track partitioning are now published — see the
[Phase 0/1 corpus baseline](../lidar/operations/state-estimation-phase01-corpus-baseline.md) and
the [jump-track replacement review](../lidar/operations/lidar-jump-track-replacement-review.md).
Per-stage Pi 4 timing is deferred to v0.7.5 as a target-hardware optimisation pass, not a
blocker: M1 evidence is sufficient to close Phase 0.

### Phase 1: observation model and persistence

**Goal.** A correct, immutable, replayable record of what the sensor saw.

**In progress.** L4 retains content-seeded samples when the offline replay config sets
`l4.dbscan_xy_v1.max_sample_points` above zero, capped at 1024. Zero remains the default. Retention
copies acquisition times and intensity into `RetainedPoints`; XYZ samples also reach VRLOG. The
observation boundary owns copies of raw geometry and keeps frame-start and cluster-capture time
distinct.

The first persistence slice is now implemented. Migration 000047 adds write-once
`lidar_observations`; `ObservationStore` writes and rehydrates the complete frozen record while
indexing source, calibration and frame time. Content-addressed `source/v1`, `calibration/v1` and
`observation/v1` identities bind each ordered capture path and SHA-256, extractor revision, and
the full sensor-to-site transform.
The L4-to-L5 callback has an optional observation sink, which records every cluster before profile
or association gates. It requires source and calibration identities from the capture/pose owner;
the tracker must not invent either from a sensor name or S2 cell. A bounded deterministic primitive
extractor stores one supported plane and edge candidate when retained geometry permits it, using a
0.02 m support threshold. The stricter edge-offset acceptance test remains open with P11.

The storage round-trip proves equality of the frozen reduced-profile evidence, including retained
point timing, intensity and primitive candidates. `replayeval` now accepts an ordered `PCAPFiles` sequence,
rejects a broken or reordered join, derives content-bound source identity, and writes observations
before L5. Its PCAP integration test proves that this observer leaves the schema 2 tracker baseline
byte-identical. The multi-site corpus runner applies the same comparison. This does not yet make the
stored observations an alternative tracker input or establish the current Pi timing and one-week
G-PER-1 collection.

Those JSON records are the `reduced-cluster-sample` profile: a capped sample cannot become complete
evidence by migration. The accuracy work reads the `foreground-complete` `l4bobserve.FrameRecord`
instead, from an opt-in tap that precedes L5 and display filtering. It holds one record per
frame, every L3 foreground return with source-ordinal lineage, and an exact cluster/unassigned
partition. The shared VRLOG writer commits it durably, independently of L5, when a replay or
the opt-in live capture asks.

**Files.** New `internal/lidar/l4bobserve/`; `l4perception/cluster.go` for
point retention and per-cluster timestamps; new
`storage/sqlite/observation_store.go`; migration for `lidar_observations`.

**Type contract.** `DetectionObservation`, `Plane` and `Edge` now have an initial immutable,
persisted implementation. A fixed-covariance `UncertaintyModel` remains to be implemented.
`MeasurementInterpretation` is specified here but is not yet a Go type: Phase 1 stores evidence,
Phase 2 interprets it.

**Also in Phase 1: the P11 remedy.** The implemented slice fits a robust coarse plane from the
settled L3 background and clips by height above that surface, and now generalises to a grid of
independently fitted region planes (`l3grid.RegionalGroundSurface`) with a global-plane fallback
for cells too sparse to fit their own, so a crest, valley, or a driveway apron meeting the road at a
different grade is not forced onto one plane. It falls back to the existing absolute height band if
the background is unavailable or degenerate, and records `GroundClipped` when a lower rejected point
contacts a retained cluster footprint. Measured against the real Phase 0 corpus: Marina 4.35%
grade (0.250 m global RMSE, 129 regions), Columbus 0.88% (0.187 m, 90 regions), Embarcadero 0.14%
(0.052 m, 125 regions) — Marina is a genuinely graded waterfront site, close to five times
Columbus's slope and thirty times Embarcadero's, exactly the case a single global plane handles
worst. Still open: crest/valley validation specifically (this corpus has real grade but no site with
a documented crest or valley shape to confirm against), and target-device cost (deferred to v0.7.5
with the rest of Pi hardware validation). This work belongs in Phase 1 because graded clipping
corrupts the extents Phase 2 depends on.

**Tests.** Synthetic scenes with known geometry assert edge offsets to within 0.02
m. Constant-grade and crest scenarios assert the ground filter neither clips the
vehicle nor admits the road. Round-trip: stored observations replayed through the
current tracker reproduce today's output.

**Migration.** Additive. `lidar_track_observations` untouched.

**Cost.** Retained points are the memory risk: bound the retained set per cluster rather than
keeping everything, per the companion plan's bounded-sample design.

**Risks.** Point retention memory on a 4 GB Pi. Mitigation: bounded
sample, and measure before enabling by default.

**Acceptance.** G-PER-1.

### Phase 2: corrected measurement

**Goal.** Fix P1 and P2. This is the increment that pays for the plan.

**Files.** `l5tracks/tracking_update.go`, `tracking_association.go`; new
`l5tracks/measurement_model.go`; `l5tracks/tracking.go` for the heading state.

**Contracts.** `MeasurementModel` with a near-edge implementation; a four-state CV
`EstimatedState`, separate orientation belief and variance; `Residuals`; the geometry belief.

**Tests.** The synthetic pass from Section 3 with an asserted bound, plus
reviewed replacement jump episodes and a synthetic lane change asserting magnitude preservation.

**Migration.** `lidar_track_estimates` and `lidar_track_residuals` created.

**Cost.** Edge extraction is O(points per cluster), already paid
by clustering. Expect well under 1 ms.

**Risks.** Circular dependency between predicted heading and face selection during track
initialisation. Mitigation: fall back to the medoid measurement for the first `HitsToConfirm`
frames, and record which measurement was used.

**Acceptance.** G-GEO-1 in full.

**Delivered (default-off, September 2026).** `TrackerConfig.SolidBody` (experiment `solid_body`)
populates the Section 5.4 solid body as a shadow of the tracked filter: a second four-state CV
filter with the same transition, noise and coast inflation, updated by one scalar update per
visible face along its normal from the near-edge measurement, never feeding back, so association
and the tracked state are unchanged with it on (Section 5.3, Option A). It uses the medoid and a
medoid reference for the first `HitsToConfirm` observations, as the mitigation above says, then
re-references to the body centre; a body-centre solid body that goes `MaxMisses` frames without a
usable face lapses back to the medoid rather than coasting away from arriving evidence. Extents are
admitted as lower bounds per axis only where that axis's near face was found and, while the body
moves, only when the believed axis lies within ten degrees of its course. Migration 000052 adds
`state_model` to `lidar_track_estimates` and the `lidar_track_solid_bodies` table beside it; the
pipeline files one solid body per point estimate, offline and through the live sink, and the
per-frame evaluator scores solid-body estimate versions. The lossless-batch evidence oracle does
not cover the new table yet. Migration 000053 adds each row's support token and fragmented and
truncated flags, and the provisional headway run reads the table with `--solid-bodies` (#618).
A tracked position without the solid body now names what entered the filter, `cluster_medoid` or
`visible_obb_centre`, and is never labelled the body centre.

On the synthetic pass the settled lateral error is 0.032 m against the medoid's 0.604 m. On kirk0,
label-free, 1,952 solid bodies are filed beside 1,952 point estimates, 826 of them from a near-edge
fix; over the same body-centre frames of six moving tracks the five-point lateral residual is p50
0.011, p95 0.071, p99 0.364 and max 0.490 m against the point estimates' 0.013, 0.160, 0.309 and
0.315 m, with no excursion above 0.5 m in either. Width converged on 9 of 60 tracks and no
estimate reached `established`. That is wiring evidence, not G-GEO-1: kirk0 has eight moving
tracks and no held-out geometry.

### Phase 3: adaptive uncertainty and residual statistics

**Goal.** Stop treating every observation as equally trustworthy, with evidence.

**Files.** `l4bobserve/uncertainty.go`; `l5tracks` gating; `l8analytics` for NIS aggregation.

**Tests.** NIS calibration on synthetic data with known injected noise. Stratified
calibration checks as tabulated in Section 8.3.

**Cost.** Negligible.

**Risks.** A miscalibrated model is worse than a fixed one. Mitigation: the stratified gates, and
ship behind a config flag with the fixed model retained.

**Acceptance.** G-UNC-1.

**Delivered (default-off, September 2026).** The model lives in `l5tracks`, not `l4bobserve`: it
reads the track's believed heading for aspect and the tracker's measurement source, which the
evidence layer does not know. `TrackerConfig.AdaptiveMeasurementNoise` (experiment
`adaptive_uncertainty`) gives R along and across the line of sight, Section 8.1's physics terms plus
a per-stratum coefficient, in the gate, the likelihood cost and the update; with it off every output
is byte-identical. A calibration window records eligible pre-gate samples, a separate pre-gate band
set and a gate-rejection classifier that separates a persistent departure (a genuine turn or brake)
from a transient one (a spurious measurement). `l8analytics` fits the coefficients per stratum from
those samples and reports G-UNC-1's label-free rows; the corpus tool pools cases and replays with a
frozen table. See [tracking maths §12](../../data/maths/tracking-maths.md#12-adaptive-measurement-uncertainty)
and the [predeclared criteria](../lidar/operations/adaptive-uncertainty-criteria.md). On kirk0 the
fit lowers R towards a smaller scalar rather than separating the axes, row 2's chi-squared fit
fails for every arm, and the calibrated arm confirmed slightly fewer tracks: evidence that the
medoid's error shape, not its scale, is what Phase 2 must fix. The near-edge rank-one measurement,
and so the one-dimensional stratum, is not online.

### Phase 4: motion model extension

**Scheduling:** v1.0+ follow-on, after the current continuity and following outcomes. This phase
number is retained for cross-references, not an instruction to block Phase 5 on CA.

**Goal.** Handle acceleration and, if the evidence supports it, turning.

**Files.** `l5tracks/motion_model.go`; versioned CA engine/configuration contracts in
`internal/config` and `config/tuning.defaults.json` after the residual gate justifies them. An IMM
block is a separate follow-on, not required for the first CA increment.

**Tests.** Synthetic braking and turning trajectories with ground truth, covariance
consistency, and baseline compatibility. Mode-probability assertions apply only if a
later multi-model estimator is implemented.

**Risks.** IMM tuning is genuinely hard, and a badly tuned IMM is worse than CV. Mitigation: CA
ships first and alone; IMM only behind the deferred gate in 7.3.

**Acceptance.** G-EST-1. IMM is out of scope for this phase; see 7.3.

### Phase 5: smoothing

**Goal.** A final trajectory distinct from the live one.

**Files.** New `l5tracks/smoother.go`; `EstimateStage` plumbing; persistence update path.

**Status: fixed-assignment half delivered, offline; G-SMO-1 not passed.** The tracker records each
track's prior, posterior and applied prediction interval (`l5tracks/filter_steps.go`), off unless
an offline observer is attached and pinned to leave tracks bit-identical when one is.
`l5tracks/smoother.go` is a bounded fixed-lag RTS smoother over that record at three frames,
0.5, 1 and 2 s of capture time (`fixed_lag`) and the whole track (`final`). Every released state
carries its stage, look-ahead, release reason and a revision record: online versus refined
position and velocity, the magnitude, and the observations that justified it. Coasted states stay
unobserved, and a revision without evidence is a counted defect. Migration 000050 adds
`lidar_track_estimate_revisions`; refined stages are written beside online rows under their own
estimator ID and parameter hash, never over them. `-experiment fixed_lag_rts` and
`cmd/tools/lidar-refinement-eval` compare every horizon on one replay, and print the per-frame
evaluator command for each arm. The maths is in
[tracking maths §11](../../data/maths/tracking-maths.md#11-retrospective-refinement).

Measured so far, before any held-out scoring:

- The smoother agrees with an independent batch least-squares solve to 3 µm. Fixed-lag converges
  to full-track RTS in a track's interior and equals it over the tail.
- At the comparator horizons (three frames, 0.5 s) a synthetic hard brake keeps 97–98 % of its
  true peak deceleration and a lane change 98–99 % of the course rate the online filter showed.
- **At the shipped process noise the 2 s and whole-track arms flatten that lane change to 69 % of
  the online course rate, and the online filter itself keeps only 70 % of the truth.** At
  3 m²/s³ every horizon keeps at least 85 %. Long horizons need G-UNC-1's noise calibration
  before criterion 3 can pass; the smoother returns what the model believes.
- A synthetic impact is identifiable from the stored record and separable from a measurement
  anomaly (Phase 8's acceptance), for a 6.7 m/s change. At about 10 m/s the shipped gate breaks
  the track, which no fixed-assignment smoother can see across.
- On the full kirk0 replay the per-frame largest observed-state revision has p99 0.63 m at every
  horizon, against criterion 4's 0.3 m. The medoid measurement is still in use.

Remaining: held-out identity and geometry scoring of each arm, the abnormal-motion set, the
revisable-association arm (after the asynchronous worker), VRLOG persistence of coasted refined
states, and exposure of the refined stage in the API and the visualiser, whose `Track` message has
no stage today.

**Tests.** Fixed-lag output converges to full-track RTS in the interior of a track. Manoeuvre
magnitude preservation on the abnormal set.

**Cost.** Bounded buffer, roughly 84 KB at 100 tracks and a 5-frame window.

**Risks.** Reports and the live view disagreeing, and users noticing without explanation.
Mitigation: the API states the stage explicitly, and the UI labels it.

**Acceptance.** G-SMO-1.

### Phases 6 and 7: behaviour analytics and roadway context

Owned by [lidar-behaviour-analytics-plan](lidar-behaviour-analytics-plan.md), which splits
them into 6A single-track kinematics, 6B pairwise interactions, 6C empirical-path behaviour,
and 7 roadway-context metrics. Implementation and tests may begin immediately against
analytical trajectories or fixture estimate streams. Production emission from LiDAR tracks
is gated on G-SMO-1: those metrics consume the `final` estimate and must not turn today's
raw or biased tracks into behavioural claims.

Phase 7 additionally requires the site frame and a map, per
[lidar-l7-scene-plan](lidar-l7-scene-plan.md). The empirical path prior from Section 13.3
needs neither and can ship inside Phase 6C.

### Phase 8: abnormal-motion evidence surface

**Goal.** Expose, query and visualise the evidence catalogued in Section 12.2. No classifier.

**Acceptance.** Given a track with an injected synthetic impact discontinuity, the
stored record is sufficient for a human to identify the frame of impact and
distinguish it from a measurement anomaly.

## 20. Answers to the specific questions

**1. What should be the canonical state representation for a vehicle?** For Phases 2–3, use Option
A from Sections 5.3 and 7.3: Cartesian CV state `[x, y, vx, vy]` with a 4×4 covariance. Maintain
orientation and its variance separately, alongside the geometry belief, support, and visible-face
interpretation. The observation model needs a predicted orientation, not necessarily an orientation
element inside the motion filter. Persist an explicit state-model discriminator and the matching
covariance; do not reserve a fictitious six-element runtime state by pinning acceleration and yaw
rate to zero. The nonlinear six-state Option B remains a separately gated future model.

**2. What is an observation versus an estimated quantity?** An observation is computable from one
frame's points with no reference to track history. Track-conditioned interpretations and temporal
estimates are separate derived products. `OBBHeadingRad` is a heading estimate without calibrated
uncertainty. Raw cluster extents describe visible support; projected or smoothed track extents are
derived products, not independent measurements of whole-body dimensions. Observations become
immutable VRLOG records in the new profile, with reduced SQLite rows retained as a compatibility
oracle; estimates are versioned by `(estimator_id, stage)`.

**3. Which motion estimator should we implement first?** The one already running. Keep the linear
constant-velocity Kalman filter and change its input. Evidence shows the reported defect has no
motion-model cause, so changing both at once would make the result unattributable.

**4. One model or an IMM?** IMM over {stationary, CV, CA} is a candidate follow-on, and the
config schema already anticipates it with `imm_cv_ca_v2`. A schema selector is not a working
estimator. It is not the starting point, because the evidence needed to choose and tune its
modes does not exist yet. G-EST-1 and the deferred-gate table in 7.3 define what evidence would
justify it. Note that 5,982 near-stationary tracks in the database make a stationary mode more
valuable here than the usual CV-plus-CA pairing.

**5. How should measurement uncertainty be derived?** Anisotropically, in the sensor frame, then
rotated into the track frame. Radial sigma from range accuracy plus a grazing-incidence term;
tangential sigma from azimuth quantisation scaled by range, divided by the effective point count on
the measured face, plus an edge-truncation penalty. The essential caveat, and this contradicts the
intuition in the brief: **point count predicts variance, not bias.** In the experiment the
394-point frame carried the full 0.9 m bias and the 248-point frame carried almost none. Bias must
be corrected by the observation model, never inflated away inside `R`.

**6. How should we handle changing bounding boxes under partial occlusion?** Stop using the box
as a position measurement. Measure the position of each _observed face_, and let the number of
measurement dimensions vary with what was actually visible. Take dimensions from a
track-lifetime prior updated only from frames where the relevant face pair was fully observed,
with an asymmetric upper-envelope update because an observed extent is a lower bound. Measured
result: 0.676 m mean bias down to 0.035 m.

**7. What per-frame residuals should we persist?** Innovation decomposed into the track-local
frame, meaning longitudinal, lateral, vertical and heading, because those are the axes a person can
reason about; per-face geometry residuals; NIS and Mahalanobis distance; the innovation covariance
determinant; and the decision record, meaning disposition, applied weight and reason. World-frame
`dx, dy` residuals are almost useless for diagnosis, since a 0.9 m error means something entirely
different along the vehicle than across it.

**8. How do we determine when an observation is an outlier?** Two channels. Per-frame NIS
against the chi-squared quantile for the measurement dimension, which **downweights and never
excludes**. And a signed CUSUM per axis on the normalised residual, which detects sustained
mismatch. Hard Euclidean gating, as in today's `MaxPositionJumpMetres`, is retained only as a
numerical-safety backstop, not as an outlier test.

**9. How do we avoid rejecting genuine emergency behaviour as noise?** The CUSUM is exactly this
discriminator. A measurement anomaly produces a large residual that reverses on the next frame, so
the signed sum returns towards zero. A real manoeuvre produces same-sign residuals that accumulate.
Beyond that: observations are always recorded regardless of disposition; the estimator can declare
`ModelValid = false` and enter a degraded high-process-noise mode rather than losing the object;
and every gate in this plan pairs a residual- reduction criterion with a manoeuvre-preservation
criterion, so no change can ship by smoothing away real motion.

**10. Online, fixed-lag, full-track, or a combination?** All three, distinguished by
`EstimatedState.Stage` and never conflated. Online for association and the live view. Fixed-lag at
three frames, roughly 300 ms, for the persisted per-frame record and behaviour metrics. Full-track
RTS at track close for reports and public analysis. A report must quote the `final` value and the
API must be able to say which stage a number came from.

**11. What additional data is necessary for lane keeping?** Lane geometry: centreline, width and
direction, in a frame shared with the tracker. That means a site frame, which does not exist
because the pose is nil, plus a map source. The honest interim needs neither: accumulate the modal
path from weeks of final trajectories and report deviation from it, labelled as "deviation from the
dominant path" and never as lane offset. Weaving, measured against a vehicle's own smoothed path,
is available today with no external reference. The full lane-keeping feature set, and why the
roadside window cannot support the literature's SDLP, are in
[lidar-behaviour-analytics-plan](lidar-behaviour-analytics-plan.md).

**12. What additional data is necessary for stop-sign compliance?** A site frame, and a stop-line
annotation in that frame. Minimum speed, stop duration and stop location relative to the sensor are
computable now. Distance from the stop line, and therefore the rolling-versus-full-stop distinction
that actually matters, are not computable at all without both. The stop-behaviour feature set is
specified in [lidar-behaviour-analytics-plan](lidar-behaviour-analytics-plan.md).

**13. At what stage should acceleration and jerk be calculated?** Acceleration as an estimator
state, at Phase 4, not as a post-hoc difference. Jerk only from the smoothed acceleration of the
fixed-lag or final estimate, at Phase 6. Never from position differences at any stage.

**14. How can we calculate jerk without mostly measuring LiDAR noise?** You largely cannot, at the
current sample rate. Say so plainly. Four-point differencing at 0.2 s spacing with a 0.05 m
measurement gives roughly 28 m/s³ of noise against a 1 to 5 m/s³ signal. Getting to a usable 1 m/s³
needs roughly a 1 second smoothing window, which means sub-second jerk events are not resolvable.
Therefore: jerk comes from the smoothed acceleration state, every reported figure carries its
bandwidth, and the API refuses to report jerk for tracks shorter than the window. Raising the 43.6
% association rate would pay more than any estimator change.

**15. What changes to the current Go interfaces are required?** Three new interfaces,
`MotionModel`, `MeasurementModel` and `UncertaintyModel`, so the matrix alternatives are swappable
and separately testable. New value types `Observation`, `EdgeMeasurement`, `EstimatedState` and
`Residuals`. `TrackedObject` keeps its identity, lifecycle and aggregates, but the Kalman fields
`X, Y, VX, VY, P` are replaced by an embedded `EstimatedState` plus a bounded smoothing buffer.
`TrackerInterface` gains observation and residual accessors and loses nothing, so the visualiser,
sweep and analysis paths keep working through the transition. `WorldCluster` needs retained points
and its already-computed `TSUnixNanos` actually used.

**16. How much CPU and memory overhead should we expect?** Not yet established on M1, the
acceptance platform. Option A retains the four-state filter; edge extraction is O(points per
cluster), and bounded point retention and persistence are the main new costs to measure. The
roughly 84 KB estimate for a five-frame smoothing buffer at 100 tracks is a design calculation,
not a measured allocation profile. The replacement historical benchmark has non-zero stage
totals, but does not establish this branch's M1 budget. Phase 0 must publish current per-stage
time and peak memory against the 100 ms frame interval at 10 Hz. The equivalent Pi 4 budget is a
v0.7.5 deployment measurement, not a Phase 0 requirement. Six-state or IMM cost claims belong to
their future model evaluations, not this increment.

**17. Which pieces should remain offline?** Online: measurement, association, filtering, residual
computation, and the fixed-lag stage. Offline: full-track smoothing, all behaviour metrics, jerk,
every candidate estimator prototype, re-estimation over stored observations, uncertainty
calibration, and all crash and anomaly analysis. The rule is that anything requiring more than a
few hundred milliseconds of hindsight, or more than one pass, is offline.

**18. What is the smallest useful first implementation?** Retain cluster points and per-cluster
timestamps. Add the near-edge measurement with a dimension prior and a separate uncertainty-bearing
orientation belief. Persist observations, estimates and residuals with an estimator identity. Keep
the CV filter, keep the association logic, keep the lifecycle. Ship nothing else. That is the full
content of Section 15, and it targets exactly the reported defect: a measured 0.676 m mean lateral
bias and 1.119 m worst-case hop, on a vehicle driving perfectly straight.

### 20.1 Questions raised by this revision

**1. What data is immutable sensor evidence?** Everything computable from the sensor and the
clusterer without knowing which track a detection belongs to: capture time, cluster identity,
medoid, OBB, retained points, unlabelled candidate planes and edges, range, bearing, elevation,
angular extent, point count and density, neighbour distance, fragmentation, ground-clipping,
intensity, and the sensor-frame noise terms that depend only on range and angular resolution. This
is `DetectionObservation`. It is written once and never revised.

**2. What data is track or estimator-conditioned interpretation?** Anything requiring a prediction:
aspect angle, which faces are visible, labelled edge measurements, the measurement vector and its
dimension, and the track-frame measurement covariance whose anisotropy is defined relative to a
predicted pose. This is `MeasurementInterpretation`, versioned by both estimator and
observation-model identity, and freely recomputable from stored evidence. The test is mechanical:
could you compute it before you knew which track this was?

**3. What state is universal across road-user classes?** All of it. The dynamic state
`[x, y, vx, vy]`, its 4x4 covariance, the separate orientation, dimension and vertical-position
beliefs, the residual record and the estimation lifecycle are identical for a bus and a pedestrian.
The framework and the data semantics do not fork by class.

**4. Which priors and models vary by class?** Process noise, lateral-motion penalty,
steering-curvature bounds, dimension priors and their sigmas, heading-to-velocity coupling, and
every threshold used to declare surprise or model invalidity. Four motion classes: `rigid_vehicle`,
`two_wheeler`, `pedestrian`, `unknown`. See 5.5 and 12.1.1.

**5. How does classification confidence affect model selection?** Prior strength scales with the
class posterior, and relaxes toward `unknown` at low confidence rather than snapping to the argmax.
Where the posterior is split between classes with materially different motion models, the weaker
prior set wins. Classification uncertainty must never become motion certainty, which is the failure
that would make an unknown object inherit a vehicle's clean path.

**6. How does the estimator represent model degradation without silent fallback?** By keeping
every field's meaning fixed and marking the state instead: `ModelValid = false`, degraded pose
confidence, honestly large covariance, coasted pose. The raw medoid remains available under its
own name in the immutable observation. The previous draft's substitution of the medoid for `X`
and `Y` during degradation is removed; it silently redefined a field mid-track. Dependent
behaviour metrics are suppressed with a reason.

**7. How is elevation handled separately from planar road-user dynamics?** Road-user dynamics stay
planar **in the local road-surface frame**. The object's vertical position is the height of its
ground contact above that surface, held outside the dynamic state along with the identity of the
surface used. Grade is a property of the road, not of the object, so normal vertical motion over a
crest is never an abnormal-motion signal. See 14.2.

**8. How do piecewise road surfaces affect trajectory estimation?** Through three interfaces
rather than through the filter's structure: the measurement interpretation records which surface
model it used or that it fell back to a plane; the road-surface frame supplies `(s, d, h)` where
available; and ambiguous surface assignment at an intersection raises uncertainty instead of
picking a surface. The surface model itself is L7. What this plan owns is the interface, the
honest fallback, and the near-term P11 remedy.

**9. What is meant by a final trajectory estimate?** The `stage = final` `EstimatedState` series
for a track: the most probable physical path given all observations of that track, produced by
full-track RTS at track close, carrying covariance, estimator identity and parameter hash. It is
not "the smoothed track". It is distinct from `online`, which is what was believed at the time, and
from `fixed_lag`, which is the persisted per-frame record at about 300 ms of hindsight.

**10. What prevents retrospective estimation from becoming cosmetic smoothing?** Four things, all
testable. Each refined state records the new evidence that justified its revision, and a revision
with an empty evidence set is a defect. The revision magnitude is recorded and bounded, with larger
revisions flagged rather than silently applied. Gate G-SMO-1 requires at least 85 % of peak
measured deceleration and yaw rate to survive on the abnormal-motion set. And smoothness never
appears as a headline metric, only paired with manoeuvre-magnitude preservation, per 17.1.

## 21. Open questions and experiments needed

| #   | Question                                                                                                                                         | Experiment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Blocks                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Q1  | Does the near-edge measurement win on **real** clusters, or does real-world noise destroy the clean near face that the synthetic model provides? | **Experiment E1, Section 16.5**: the four soma static captures give four sensor placements; four ground-truth-free tests, decisively the aspect-conditioned mean                                                                                                                                                                                                                                                                                                                                | Phase 2. **The single highest-value experiment in this plan**       |
| Q2  | Why is the association rate only 43.6 % for moving tracks?                                                                                       | Instrument association failures by cause: no cluster produced, cluster outside the gate, cluster lost to a competing track, frame throttled                                                                                                                                                                                                                                                                                                                                                     | Phase 2 scope, and possibly a redirect of the whole increment to L4 |
| Q3  | How much of the residual is intra-frame timing rather than geometry?                                                                             | Re-run the tracker using `WorldCluster.TSUnixNanos` instead of `frame.StartTimestamp`; measure the residual change, especially near the azimuth wrap. **Harness ready:** default-off `MeasurementTimePrediction`, run with `-experiment measurement_time`; see [time-domain model](../lidar/architecture/time-domain-model.md#measurement-time-versus-frame-time-q3). Only a kirk0 smoke run exists; the corpus run is outstanding                                                              | Phase 1; possibly a very cheap partial win                          |
| Q4  | Is predicted heading reliable enough to select the visible face during track initialisation?                                                     | Measure heading error against synthetic ground truth over the first ten frames of a track                                                                                                                                                                                                                                                                                                                                                                                                       | Phase 2 fallback design                                             |
| Q5  | What is the real memory cost of point retention on M1 at peak cluster counts? (Pi 4 is a v0.7.5 follow-on measurement, not a Phase 1 blocker)    | Instrument peak retained bytes across a full kirk0 replay at production DBSCAN parameters                                                                                                                                                                                                                                                                                                                                                                                                       | Phase 1                                                             |
| Q6  | Does the dimension prior converge fast enough to be useful on short tracks?                                                                      | Distribution of frames to reach a stable length estimate, by class and range                                                                                                                                                                                                                                                                                                                                                                                                                    | Phase 2                                                             |
| Q7  | Is acceleration observable at all at the effective 5 Hz rate, or does the CA state just absorb noise?                                            | Offline CA against synthetic braking with known ground truth, swept over sample rate                                                                                                                                                                                                                                                                                                                                                                                                            | G-EST-1                                                             |
| Q8  | Do replacement jump candidates represent the same phenomenon?                                                                                    | **Answered: no.** [Reviewed and frozen](../lidar/operations/lidar-jump-track-replacement-review.md): 27 of 2,136 candidates are a distinct 80-second episode, root-caused as a storage-layer track-ID collision from the pre-UUID `track_%d` identifier scheme (fixed by PR #276, 2026-02-16, before this investigation) — not a live tracker defect — excluded and tracked separately; the remaining 2,109 match the intended phenomenon, and 33 are frozen as the replacement regression set. | Phase 0                                                             |
| Q9  | Does kirk0 overfit? The site has 108 tracks above 10 m/s out of 26,732                                                                           | Partly answered by the soma captures: four viewpoints, but one site, one day, one road class. Acceleration, braking and turning conclusions stay provisional                                                                                                                                                                                                                                                                                                                                    | G-EST-1, G-EST-3, Phase 6                                           |

### 21.1 Decisions taken

| #   | Decision                                                                    | Consequence                                                                                                                                                                   |
| --- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **P11 is treated as a current defect**: deployment sites are graded         | The slope-aware ground-filter remedy moves into Phase 1, ahead of the Phase 2 measurement change. Severity is still to be confirmed by measuring the grade per site, per 16.5 |
| D2  | **Ship the OBB centre as an immediate stopgap**, ahead of E1 and Phase 2    | 0.279 m mean lateral bias against the medoid's 0.676 m: a 2.4x improvement for a change of one measurement source. Conditions below. Reverted by D5                           |
| D3  | **Gate set confirmed** as G-PER-1, G-GEO-1, G-UNC-1, G-EST-1, G-SMO-1       | Gates beyond G-EST-1 are deferred to the conditions table in 7.3                                                                                                              |
| D4  | **Product priority leads with bumper-to-bumper gap and following exposure** | September 2026 reprioritisation: temporal body geometry and occlusion continuity support both this metric and stable trails; VRU interactions remain later scope              |
| D5  | **The medoid stays the production measurement**; the OBB centre is opt-in   | D2 failed its own condition 2 on real data: against annotated objects it tracked identity worse at equal recall. Headway pairing needs stable identity. See D2 outcome below  |

#### D2 conditions

The stopgap is worth taking because it buys time for the rest of the plan to be done
properly rather than under pressure. Fencing it is equally important: it improves a
quantity that is still not the vehicle centre.

1. The OBB centre is **still a visible-surface artefact**, measured at 0.279 m
   mean bias and 0.565 m worst hop. It is not a fix, and shipping it must not be
   allowed to reduce the urgency of Phase 2.
2. Validate on real data first, as part of E1.3, the cheapest of the
   four tests and needing no fitted trajectory.
3. Persist which measurement source produced each estimate. Without it, the stopgap silently
   splits the historical record into two incomparable regimes, the same class of error as
   the medoid fallback removed in Section 12.
4. Re-baseline the regression numbers after it ships. The 0.676 m and 11.3 % figures
   G-GEO-1 is written against are medoid figures. Leaving them in place would make Phase 2
   appear to clear a bar it already receives.

#### D2 outcome, 2026-09-24

> **Superseded figures, October 2026.** The OBB-centre figures below came from the padded solver
> that #600 replaced. The [current-build re-run](../lidar/operations/d2-medoid-obb-current-solver-2026-10.md)
> keeps D5 (the medoid stays production) on a smaller margin: 128 against 92 identity switches,
> 63 against 57 fragmentations and IDF1 0.370 against 0.378, at level recall. Quote those, not 146
> switches or "the direction held at every gate".

E1's real-data run could not satisfy condition 2: its reference path was fitted to estimates the
tracker had produced from the OBB centre, so the OBB centre's flatness there was circular. The A/B
below replaced it with evidence that does not depend on either position definition. Both arms ran
the same build and configuration; only `-measurement-mode` differed.

**Against annotated truth.** kirk0, scored from 6 s against the annotation pack's labelled road
users (30 objects, 2,579 object-frames, 771 frames). An estimate matches an object when it lies
within 1 m plus half the object's footprint diagonal, a gate both candidate positions sit inside.
A repeat of the OBB arm was identical on every metric.

| Metric                                 | OBB centre | Medoid |
| -------------------------------------- | ---------: | -----: |
| Recall                                 |      0.534 |  0.527 |
| Identity switches                      |        146 |     92 |
| Fragmentations                         |         64 |     55 |
| Identity recall                        |      0.323 |  0.334 |
| IDF1                                   |      0.366 |  0.380 |
| Vehicle speed step, RMS (m/s²)         |       2.11 |   1.97 |
| Vehicle speed against truth, MAD (m/s) |       0.53 |   0.48 |

The direction held at every gate tried (fixed 1, 2 and 3 m; half and double the footprint gate)
and with only tracks long enough to confirm. Both arms carried two tracks inside one object's gate
on about 17% of object-frames; the OBB centre handed the cluster between them more often. Two cars
account for most of the gap, and one capture is one capture: this is a reason not to ship the OBB
centre, not proof that the medoid is right.

**Across the corpus, without labels.** The 24-site first-segment corpus, 200 s scored after a
70 s warm-up. The OBB centre's constant-velocity prediction error was lower across track at 20 of
24 sites (median 19% lower, sign test p = 0.002), which is the lateral steadiness D2 predicted. That
compares each arm with its own measurements, so it measures self-consistency, not accuracy. Track
count, median lifetime and the sub-second share did not separate. The two outputs diverged
materially (median MOTA 0.888 between arms), so the choice is not cosmetic.

The evidence, scorer and corpus driver are on the LiDAR volume under
`velocity-campaign/obb-centre-ab-20260924/`. Phase 2's near-edge model is the correction that
replaces both; the OBB centre remains available as `obb_centre_v1` for comparisons with it.

## 22. Changes introduced by this revision

Relative to the version that split this plan from the behaviour plan.

| #   | Change                                                                                                                                               | Why                                                                                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Added Section 0: no black boxes, and estimate the most probable physical path rather than cosmetically smoothing                                     | Both principles were implicit and were being violated in Sections 10 and 12                                                                                                                                |
| 2   | Split `Observation` into immutable `DetectionObservation` and derived `MeasurementInterpretation`                                                    | The previous type mixed sensor evidence with fields requiring a track prediction, so two estimator versions could not consume the same evidence reproducibly. Recorded as defect P12                       |
| 3   | Resolved the state dimensionality contradiction: **Option A**, `[x, y, vx, vy]` with a 4x4 covariance and orientation held as a separate belief      | The previous draft proposed a six-element state _and_ a linear filter. Those are incompatible. Option A keeps the filter honestly linear and isolates the observation-model change that Gate G-GEO-1 tests |
| 4   | Deferred the IMM, turning-model and Option-B gates to a conditions table in 7.3                                                                      | Option B is likely the end state; it needed a gate rather than a silent assumption                                                                                                                         |
| 5   | Added road-user motion models: `rigid_vehicle`, `two_wheeler`, `pedestrian`, `unknown`, with prior strength scaled by class posterior                | The plan assumed a vehicle. Pedestrian motion would have been read as tracking failure                                                                                                                     |
| 6   | Added the estimation lifecycle, distinct from the track lifecycle, with explicit initialisation rules                                                | Nothing previously prevented a biased initial medoid from becoming a confident physical prior                                                                                                              |
| 7   | **Removed the medoid fallback during model degradation**                                                                                             | It silently redefined `X` and `Y` mid-track from estimated physical pose to raw cluster point. The single most dangerous line in the previous draft                                                        |
| 8   | Made abnormal-motion thresholds class-conditioned                                                                                                    | Vehicle-shaped surprise thresholds make ordinary pedestrian motion look like a collision                                                                                                                   |
| 9   | Replaced the dimension running-quantile sketch with an admissibility taxonomy, a bounded class-anchored estimator, and three anti-inflation defences | The previous text ruled out the running mean but left the merged-cluster ratchet unaddressed                                                                                                               |
| 10  | Added defect **P11**: ground removal is a flat height band and is not slope-aware; deployment sites are graded                                       | It corrupts the cluster extents the near-edge measurement depends on, and it threatens Experiment E1. Remedy pulled into Phase 1                                                                           |
| 11  | Added Section 14.2 to 14.4: road-surface frame, dynamics-versus-geometry separation, discontinuous intersection surfaces, and a capability split     | Elevation was absent. Substance lives in the L7 scene plan; this plan owns the interface and the fallback                                                                                                  |
| 12  | Added the grade confound to Experiment E1 with a three-step mitigation                                                                               | On a graded approach, range correlates with both filter error and aspect angle, so the confound could fake or mask the result                                                                              |
| 13  | Renamed Section 10 to retrospective refinement and required every revision to record its justifying evidence                                         | Terminology change per principle 0.2, made testable rather than rhetorical                                                                                                                                 |
| 14  | Added class-general and grade-aware test coverage in 16.6                                                                                            | The corpus was vehicle-shaped                                                                                                                                                                              |
| 15  | Added Section 18.4 reserving observability signals                                                                                                   | Interfaces only; the observability design is a separate plan                                                                                                                                               |
| 16  | Added Section 20.1 answering the ten questions this revision raised                                                                                  |                                                                                                                                                                                                            |

Deliberately unchanged: the measured evidence in Section 3, all five comparison matrices,
the decision gates and their thresholds, the persistence design, the diagnostics
requirements, and Experiment E1's four ground-truth-free tests. The revision corrects
architecture; it does not relitigate findings.

## Checklist

### Outstanding

- [x] Phase 0: wire opt-in offline diagnostics through saved/reopened VRLOG and gRPC
- [x] Phase 0: scoring-window speed-banded summaries and a repeat-run regression test
- [x] Phase 0: residual distributions and wider capture replication — three-site, 16-capture corpus published with full per-speed-band residual/association tables: [Phase 0/1 corpus baseline](../lidar/operations/state-estimation-phase01-corpus-baseline.md)
- [x] Phase 0: current M1 per-stage timings published (see corpus baseline above); Pi 4 per-stage timings deferred to v0.7.5 as a target-hardware optimisation pass, not a Phase 0 blocker
- [x] Phase 0: review and freeze replacement candidates; original 33 IDs are unavailable — [jump-track replacement review](../lidar/operations/lidar-jump-track-replacement-review.md): 27 of 2,136 candidates excluded as a distinct, previously-undocumented association defect (not a jump phenomenon); 33 frozen as the replacement regression set from the remaining 2,109
- [x] Phase 1 start: bounded offline cluster retention and copy-isolated observation boundary
- [x] Sprint 0.5.2.2 step 1, domain: `foreground-complete` frame records with membership and
      lineage, capped JSON records labelled `reduced-cluster-sample` and refused for full-profile
      requests, and an opt-in pre-L5 tap in `replayeval`
- [x] Sprint 0.5.2.2 step 1, codec: typed VRLOG 1.x container and offline reader with exact
      kirk0 round trips, a versioned semantic digest and located corruption
- [x] Sprint 0.5.2.2 step 1, durable: L4 commit independent of L5, commit generations, durable
      frontier, recovery and failure accounting, with desktop G-OBS-TIME, G-OBS-QUEUE and
      process-crash evidence; power-loss and Pi gates remain
- [ ] Phase 1: complete multi-site immutable replay, per-region surface/clipping context, and G-PER-1
- [ ] Experiment E1 on the soma static captures (Section 16.5),
      starting with the cheap E1.3 smoke test
- [ ] Run `velocity lidar settling-eval` on all four soma files and publish
      usable-frame counts before fixing the partition
- [ ] Write the soma manifest: SHA-256 per file plus split parameters
- [ ] Experiment Q3, cluster timestamps, cheap and possibly high value. The harness is in place
      (`-experiment measurement_time`); run it across the corpus and compare the moving bands
- [x] Estimator time-domain boundary (Sprint 0.5.2.2, delivery priority 2 primitives): L5 takes
      elapsed time only from capture timestamps; backward frame timestamps predict across zero;
      per-track capture-time coast age and last-observed time; default-off capture-time expiry and
      whole-gap prediction; replay pinned invariant to wall-clock pacing on kirk0. See the
      [time-domain model](../lidar/architecture/time-domain-model.md)
- [x] Occlusion continuity primitives (Sprint 0.5.2.2, delivery priority 2): existence held
      separately from observation, a Section 7.3 support token on every instant and history point,
      expiry reasons, and default-off options for absence explanation, capture-time coast
      uncertainty, per-class capture-time coast bounds (explained absences allowed longer) and a
      reacquisition extent/ambiguity guard; 21 ground-truth synthetic scenes for vehicles,
      cyclists and pedestrians; replay experiments and manifest continuity diagnostics. See
      [coast, existence and expiry](../lidar/architecture/time-domain-model.md#coast-existence-and-expiry)
- [x] Solid body populated and persisted (Sprint 0.5.2.1, default-off): near-edge shadow
      estimator, course-aligned extent admission, faceless lapse to the medoid, migration 000052
      and `lidar_track_solid_bodies`, `-experiment solid_body`, per-frame scoring of solid-body
      versions, and label-free kirk0 wiring evidence (Phase 2 above)
- [ ] Cover `lidar_track_solid_bodies` in the lossless-batch evidence oracle, then run G-GEO-1
      on held-out geometry with the solid body as the candidate arm
- [x] Extents in the state and censored extent evidence (9.2.4, default-off): `ExtentState`,
      `CensoredExtent`, `SpanBoundsBelief`, `HeadingFaceNoise` and `AnisotropicReferenceBias`, with
      replay experiments and the combined `solid_body_face_state`
- [ ] Score `solid_body_face_state` against geom0015's box rows on kirk0, then on a held-out
      capture, beside the shipped solid body (9.2.4)
- [x] Identity options (Sprint 0.5.2.2, default-off): `TentativePriority` (S2, confirmed tracks
      first inside their 99% ellipse), `ClassIdentity` (K4, L6's envelope refuses a merge) and
      `ContestedRejoin`, with unit tests and a K4 scene scored by the per-frame evaluator. See the
      [gap analysis](../../data/maths/paper-implementation-gap-analysis.md#computed-s3)
- [ ] Add replay experiments for the identity options and compare them, with a measured
      extent-cost weight, against held-out identity switches and fragmentation
- [x] Declared sensor coverage/origin for replay (S0): `ContinuityCoverage` unlocks
      `coast_support`, `class_coast_bounds` and `occlusion_continuity`, which stay refused without
      a valid declaration; kirk0 runs them under a measured envelope, and a static-occluder scene
      joins the synthetic set. See [coast, existence and expiry](../lidar/architecture/time-domain-model.md#coast-existence-and-expiry)
- [ ] Declare coverage for each corpus site, from a survey or a measured detection envelope;
      `lidar-state-estimation-baseline -survey-coverage` measures it, and the Mac run is next
- [ ] Choose the continuity values (class coast bounds and rates, `MaxCoastSecs*`) and test
      `occlusion_continuity` and `capture_gap_predict` against held-out occlusion and
      reacquisition scenes on the S2 corpus before enabling any of them
- [ ] Explain occlusion by static structure: consult the L3 background range at the predicted
      azimuth, so an object behind a parked vehicle or building is not `missed_unknown`
- [ ] Carry the support token to VRLOG and the visualiser trail (proto field), so observed and
      coasted segments render distinctly
- [ ] Promote the synthetic scene prototype into `internal/lidar/l4perception/synthscene`
- [x] Emit associated raw clusters beside estimates in opt-in diagnostic bundles
- [x] Phase 5 fixed-assignment refinement (Sprint 0.5.2.2): filter-step record, bounded fixed-lag
      RTS at three frames, 0.5, 1 and 2 s and the whole track, revision audit, refined-stage
      persistence (migration 000050), one-replay comparison (`-experiment fixed_lag_rts`,
      `lidar-refinement-eval`), and G-SMO-1 and horizon criteria predeclared in the
      [retrospective-refinement criteria](../lidar/operations/retrospective-refinement-criteria.md)
- [ ] G-SMO-1 and horizon choice: score every refined arm against held-out reviewed episodes with
      `lidar-ground-truth-eval perframe`, then apply the predeclared selection rule
- [ ] G-SMO-1 criterion 3: build the abnormal-motion set, and calibrate process noise under G-UNC-1
      before a horizon of 2 s or more can preserve manoeuvres
- [x] Phase 3 harness (Sprint 0.5.2.2, default-off): anisotropic line-of-sight R by range, support,
      aspect and source (`-experiment adaptive_uncertainty`); eligible pre-gate NIS and a separate
      pre-gate band set; gate-rejection manoeuvre evidence on synthetic scenes; per-stratum
      calibration fit and report; corpus pooling and frozen-table replay; G-UNC-1 predeclared in the
      [adaptive-uncertainty criteria](../lidar/operations/adaptive-uncertainty-criteria.md) with
      label-free kirk0 evidence
- [ ] G-UNC-1: fit on the marina and columbus cases, score embarcadero once with the frozen table,
      build the labelled manoeuvre scorer over `uncertainty_samples.jsonl`, and re-run the 5-frame
      occlusion recovery with the frozen table
- [ ] Revisable-association arm: alternative assignments, point ownership and shape belief inside
      the window, on the asynchronous worker's immutable input, through the same smoother and report
- [ ] Persist coasted refined states in the VRLOG trajectory record, and expose refined stages in
      the API and the visualiser
- [ ] Fix the three lifetime-aggregate fields written into `lidar_track_observations`
- [x] Decide Q10: OBB centre as an immediate stopgap. **Accepted**, see 21.1 D2
- [x] Implement D2: association, initialisation, and the CV update use a valid OBB centre;
      the persisted legacy observation records `measurement_source`, cluster capture time and frame time.
      The source falls back explicitly to the medoid for absent or invalid OBB geometry.
- [x] Validate D2 on real data (condition 2): failed against annotated truth, reverted, see 21.1 D5.
      G-GEO-1's figures remain medoid figures, so condition 4's re-baseline no longer applies
- [x] Generalise the global P11 plane to regions: `l3grid.RegionalGroundSurface` fits an independent plane per grid cell, falling back to the global fit where a cell has too few settled background points, verified against synthetic crest/valley and sparse-region-fallback geometry
- [x] Fit and publish a measured coarse ground gradient per site from a real multi-site replay: Marina 4.35%, Columbus 0.88%, Embarcadero 0.14% — see [corpus baseline](../lidar/operations/state-estimation-phase01-corpus-baseline.md#p11-ground-plane-fit-measured-per-site)
- [ ] Label the jump tracks in VRLOG `f84105d8` (primary, 2,038 tracks) into the held-out
      regression set, then `0fb02f22` and `60a4774c`
- [ ] Re-measure durations and frame counts for the re-split soma captures and `clar0-1`
- [x] Trace and guard two-point initialisation's speed defect (l5est0006): the fast rows were
      reflections the shipped cold start never confirmed; the guarded option passes its rule on
      kirk0 and ashbury-downey, stays off, and is not shown to help
      ([report](../lidar/operations/two-point-init-guards-2026-11.md))

### Deferred

- [ ] IMM, pending the deferred-gate conditions in 7.3
- [ ] Nonlinear turning models, pending the deferred-gate
      conditions in 7.3 and a corpus site that turns
- [ ] Factor-graph batch estimation, pending a pure-Go sparse solver
- [ ] Site frame and L7 roadway context
- [ ] Crash classification, deliberately out of scope
- [ ] Behaviour analytics, Phases 6 and 7, split into
      [lidar-behaviour-analytics-plan](lidar-behaviour-analytics-plan.md)

### Accepted residuals

- Five rows in `lidar_track_observations` carry pre-2020 timestamps from an early clock fault.
  Negligible against 3.53 M rows; see
  [clock/time-domain plan](lidar-clock-abstraction-and-time-domain-model-plan.md)
- Height remains poorly observed and is used for classification only, never for pose
- Far-side vehicle faces are never observed by a single sensor and always come from the prior. This
  is a property of monostatic LiDAR, not a defect
