# LiDAR road-user behaviour analytics plan

This plan defines explainable road-user measurements and their suppression
rules. Methods may be developed against reference trajectories now; production
results wait for validated final estimates.

The [remaining 0.5.2 sprint](lidar-052-mvp-sprint-plan.md) now owns the integration order,
Following distance debug layer and provisional MVP exit. The
[merged-batch review](../lidar/operations/0.5.2-sprint-review.md) records the current gaps:
body-anchor correctness, complete final trajectories, persisted paths, unique follower opportunity,
scene-window accounting and a real-data producer beyond #614's provisional field run over persisted
estimates. A final inference stage alone does not qualify a field metric for promotion.

- **Status:** Active (specification); sprint 0.5.2.3 contracts, pointwise following equations, local following path, leader choice, following exposure, held-out scoring harness and analytic scenarios implemented in `internal/lidar/l8behaviour/`, following-interaction persistence in `internal/lidar/storage/sqlite/` (see Phases 6A and 6B, and Section 10.3), and the headway report contract with its synthetic oracle in `internal/report/headway/` (Section 10.4); sprint 0.5.2.4 scene headway distribution, its API and its provisional SVG chart on the scene page, and the provisional field run over persisted estimates in `internal/report/headway/fieldrun/` (Section 10.4), which finds pairs on kirk0 and publishes no value because persisted estimates carry no class, heading or extent; the held-out validation run and production emission are gated on annotated references and G-SMO-1
- **Development prefix evidence:** [fixed two-source reproducibility screen](../lidar/operations/following-development-prefixes-2026-11.md); engineering checks only.
- **Engineering evidence:** [Current-baseline Kirk reproducibility pilot](../lidar/operations/following-baseline-reproducibility-2026-11.md), exact same-DB export and accounting checks; physical qualification remains separate.
- **Identity verification:** [Three-source fresh-manifest rerun](../lidar/operations/following-identity-rerun-2026-11.md), with per-case calibration, source/window, all-row and repeat-export checks; companion calibration provenance remains required.
- **Target platform:** macOS Apple Silicon (M1+) is the held-out scoring host. v0.5.9 separately qualifies Raspberry Pi deployment and capture quality before field publication.
- **Layers:** L7 Scene, L8 Analytics, L9 Endpoints, storage
- **Execution schedule (D-36):** provisional following development continues across 05x; physically qualified static following is v0.5.8 and field evidence v0.5.9. PET/passing clearance/conflict extensions move to 07x and need their own gates. Backpack and bicycle transfer remain v0.6.2 and v0.6.3. Prior 0.5.2.x sprint phases remain technical history.
- **Canonical:** [Pipeline ownership](../lidar/architecture/lidar-pipeline-reference.md)
- **Depends on:** [lidar-state-estimation-plan](lidar-state-estimation-plan.md) (owns Phases 0 to 5 and Phase 8; this plan owns Phases 6 and 7)
- **Companion plans:** [lidar-l7-scene-plan](lidar-l7-scene-plan.md), [lidar-test-corpus-plan](lidar-test-corpus-plan.md), [lidar-shape-descriptors-plan](lidar-shape-descriptors-plan.md), [lidar-static-pose-alignment-plan](lidar-static-pose-alignment-plan.md), [lidar-route-capture-plan](lidar-route-capture-plan.md)

> **Scope split.** The estimation plan takes raw points to a trustworthy
> physical trajectory. This plan takes that trajectory and measures road-user
> behaviour from it. Phase numbering is shared across both documents. Methods and tests may
> be developed against analytical reference trajectories now. Production emission waits for
> G-SMO-1 because every metric consumes the `final` physical estimate, not bounding-box centres.

## Executive summary

The first product is bumper-to-bumper gap and time-gap exposure from partial views. Its shared
foundation is the state-estimation plan's temporal body model and bounded occlusion continuity,
which also fixes trails. A body model may infer an unseen bumper with stated uncertainty; it must
not relabel that inference as a measured return. Neither a larger motion filter nor an L7 planner
is required for the first shared-path following metric.

The [decoupled observation plan](lidar-cluster-observation-log-and-async-tracking-plan.md) and
[shared VRLOG plan](lidar-vrlog-observation-format-plan.md) make estimator inputs replayable and
final trajectories versioned. Sprint 0.5.2.2 supplies that boundary before this plan consumes a
field track. An early LiDAR-only review may show an `observed_surface_gap` when both relevant faces
are directly supported; it is a separate, sparse measurement with its own coverage and uncertainty.
It is not a substitute for the physical bumper-to-bumper gap from partial views specified here.
Fixed-line rear-to-front clearance time is another possible supplemental measure, not this first
net time-gap contract. Neither exploratory output enters the published following distribution
without a named acceptance gate and denominator.

The 0.5.2 metric definitions remain the only headway contract for portable capture. The
[route plan](lidar-route-capture-plan.md#mobile-following-transfer-gate) adds platform-specific
clock, ego-pose, deskew, endpoint and identity validation in 0.6.2 for backpack and 0.6.3 for
bike. Passing static G-GEO-1, G-UNC-1 and G-SMO-1 does not by itself qualify moving recordings;
unqualified intervals remain suppressed and do not enter the exposure denominator.

The central design decision is what **not** to build: no composite "safe driver",
"aggressive driver" or "risk" score. Such a score destroys the information that makes the
measurement useful and cannot be audited by the people it describes. This plan instead
specifies independently interpretable observables, each with its own units, uncertainty,
benchmark provenance and suppression rule.

Three measured constraints shape everything that follows, and each one rules out a category
of metric that looks reasonable on paper.

| Constraint                         | Value                                                                   | Consequence                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A typical vehicle passage          | **9.6 s median, 42 observations, 51 m of observed path** at 6 to 10 m/s | The entire behavioural record for one road user is about ten seconds long                |
| Effective observation rate         | **5 Hz**, not the sensor's 10 Hz                                        | Jerk needs a ~1 s window, so a passage yields at most ten quasi-independent jerk samples |
| Observed path versus nominal range | 51 to 60 m median observed, against a ~100 m nominal useful range       | Every exposure denominator is roughly half what the sensor's range suggests              |

Passage figures are measured over 1,710 confirmed tracks in the production database, stratified by
speed band; see [Section 3](#3-the-observation-budget).

Two conclusions follow that contradict reasonable-sounding
starting points, and both are load-bearing.

**The Standard Deviation of Lateral Position cannot be measured here.** SDLP is the primary outcome
of a standardised on-the-road test: roughly an hour of sustained highway driving with an explicit
instruction to hold a steady lateral position
([Verster and Roth, 2011](https://doi.org/10.2147/IJGM.S19639)). Its published norms are defined
against that protocol. A ten-second roadside passage is three orders of magnitude short of it. We
can compute a lateral position standard deviation over the observed passage, and we must give it a
different name and never compare it to SDLP norms.

**The two-second following rule is not a research threshold.** It is driver education. The 100-Car
Naturalistic Driving Study records headway and time-to-collision as event parameters
([Dingus et al., 2006](https://www.nhtsa.gov/sites/nhtsa.gov/files/100carmain.pdf)),
but it defines near-crashes by evasive manoeuvre and proximity criteria, not by a headway cutoff.
Time-headway bands of 2.0, 1.5 and 1.0 s are therefore useful reporting bins, and must be labelled
`no_established_threshold`, never `research_threshold`.

The strongest use of this sensor is not driver profiling at all. It is **interaction
measurement**: passing clearance around cyclists, yielding at crossings, post-encroachment time at
conflict points. Those are geometric quantities, measurable in a ten-second window, that mobile
telemetry measures poorly or not at all.

The [driving-behaviour benchmark validation plan](lidar-driving-behaviour-benchmark-validation-plan.md)
adds a frozen reference and perturbation protocol, kinematic derivative scoring and offline
interaction sensitivity in 05x, then portable transfer and intervention comparisons in 06x.
It does not change this plan's metric definitions, promotion gates or deferred 07x conflict scope.

## 1. Core design principle

Model observables, not verdicts.

| Do                                                                        | Do not                                        |
| ------------------------------------------------------------------------- | --------------------------------------------- |
| Report minimum lateral passing clearance in metres, with its uncertainty  | Report a "close pass score"                   |
| Report time-headway exposure below a stated band, over stated opportunity | Report a "tailgating index"                   |
| Report the deceleration a follower would have needed                      | Label the driver unsafe                       |
| Report a percentile against a named comparison population                 | Imply a universal threshold where none exists |

A composite score may eventually be built **on top of** these observables, by someone who states
its weights. It may not replace them, and the raw values are retained regardless.

### 1.1 Five distinct kinds of statement

Every metric in this plan is exactly one of these. Conflating them
is the most common failure in this field.

| Kind                              | What it asserts                                 | Example                                               | Authority                             |
| --------------------------------- | ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------- |
| **Observable behaviour**          | What the trajectory shows                       | Minimum clearance was 0.82 m                          | The measurement, with its uncertainty |
| **Surrogate safety metric**       | Conflict severity under a published methodology | Minimum TTC was 1.2 s                                 | The methodology's authors, cited      |
| **Legal or normative compliance** | Conformance with a jurisdictional rule          | 34 km/h in a 30 km/h zone                             | The statute, which varies by place    |
| **Population-relative**           | Where this sits against comparable traffic      | 94th percentile approach speed for this site and hour | The comparison population, named      |
| **Longitudinal profiling**        | A persistent trait of a person                  | "This driver habitually tailgates"                    | **Not supported by this sensor**      |

The last row is the important one. A fixed roadside sensor observes a passage, not a person. It has
no identity, no trip history and, by [TENETS.md](../../TENETS.md), no means of acquiring either.
Every name in the API and schema must reflect that: `passage`, `site interaction`,
`observed following exposure`. Never `driver aggressiveness` or `driver profile`.

## 2. Dependency on the estimation plan

Restating the contract from
[lidar-state-estimation-plan Section 13.1](lidar-state-estimation-plan.md), since violating it
silently is the easiest way for this work to produce confident nonsense.

| Requirement                                                           | Why                                                                                                                                         |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Read `EstimatedState` at `stage = final`                              | The online estimate is revised afterwards; a report built on it quotes a superseded number                                                  |
| Carry covariance and `estimator_id` on every state                    | Uncertainty must propagate into every derived metric, and every metric must be reproducible against its estimator version                   |
| Heading and yaw rate are states with covariance                       | Lateral acceleration, curvature and conflict geometry are undefined without an orientation that has an uncertainty                          |
| Object extents are a track-level belief with sigma                    | Clearance and bumper-to-bumper gap are measured between surfaces, so they inherit extent uncertainty directly                               |
| Never read raw bounding-box centres                                   | The medoid measurement carries a viewpoint-dependent bias of up to half a vehicle width, measured at 0.676 m mean                           |
| Orientation is a belief with variance, held outside the dynamic state | Option A in the estimation plan keeps the motion filter linear; heading still arrives with an uncertainty, which is what these metrics need |
| Road-surface geometry, where used, is named on the estimate           | A metric computed under a planar fallback on a graded site is not the same measurement as one computed on a surface model                   |

**The contract, in one sentence.** State estimation produces an explainable, uncertainty-bearing
final physical trajectory. Behaviour analytics consumes that trajectory and emits only metrics
supported by class, geometry, observation coverage and uncertainty.

### 2.1 Development may proceed in parallel; emission may not

The previous draft said nothing here could begin before gate G-SMO-1. That conflated two different
things and would have idled this work behind an estimator milestone for no engineering reason.

| Activity                                                                                                                                                                                                      | Gate                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Designing, implementing and testing behaviour metrics against **analytical synthetic trajectories**, fixture `EstimatedState` streams, external trajectory datasets, and deterministic reference trajectories | **None.** Start now                                               |
| Validating equations, suppression logic, uncertainty propagation and interaction classification                                                                                                               | **None.** These need trajectories, not _our_ trajectories         |
| Emitting any **production** behaviour result derived from live or replayed LiDAR tracks                                                                                                                       | **G-SMO-1**, plus the per-metric applicability rules in Section 7 |

The production gate, stated so it cannot be misread:

> No production behavioural result may be emitted from raw or current LiDAR
> tracks until the required trajectory-estimation gate has passed.

This is strictly stronger than the old wording where it matters, because it covers the tempting
middle case: computing a metric from today's medoid-based tracks "just to see". A number produced
that way carries a 0.676 m position bias and must never reach a product surface.

The practical consequence is that a fixture `EstimatedState` stream, with
covariance and a declared estimator identity, is a first-class development input.
Phase 6A should build against it from day one.

## 3. The observation budget

**Canonical source.** Figures shared with the estimation plan, meaning the 43.6 % association rate,
the 11.3 % excursion rate, the 0.316 m p99 lateral residual and the count of tracks above 10 m/s,
live in [lidar-state-estimation-plan Section 1.5](lidar-state-estimation-plan.md) and are cited
from there rather than restated. When they are re-measured, that section is the one to update. The
passage budget below is specific to this plan and is measured here.

Measured across 1,710 confirmed tracks with at least 10 observations, drawn from the
production database and stratified by peak speed.

| Peak speed       | Tracks | Passage duration p50 | p90    | Observations p50 | Observed path p50 |
| ---------------- | ------ | -------------------- | ------ | ---------------- | ----------------- |
| 1 to 3 m/s       | 494    | 12.5 s               | 89.8 s | 45               | 10.1 m            |
| 3 to 6 m/s       | 489    | 3.2 s                | 17.5 s | 14               | 12.5 m            |
| 6 to 10 m/s      | 487    | 9.6 s                | 22.6 s | 42               | 50.8 m            |
| 10 m/s and above | 240    | 13.8 s               | 44.6 s | 32               | 60.4 m            |

Read these as an upper bound on ambition. The 3 to 6 m/s row is the warning sign: 3.2 s and 14
observations over 12.5 m, which is a fragmented or turning track rather than a clean passage.
Fragmentation, not metric design, is what limits behaviour analytics at the low-speed end, which is
another reason the estimation plan's association work precedes this one.

### 3.1 What the budget permits

| Needs                                    | Available in ~10 s at 5 Hz?                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| Speed statistics                         | Yes, comfortably                                                                 |
| Longitudinal acceleration                | Yes, with about 1 s of support per estimate                                      |
| Peak deceleration in view                | Yes                                                                              |
| Jerk                                     | Marginal: about ten quasi-independent samples, each with a stated ~1 s bandwidth |
| Instantaneous headway and TTC at a point | Yes, when both road users are in view                                            |
| Headway _exposure_                       | Only over the observed encounter, which is seconds                               |
| Passing clearance at closest approach    | Yes, this is the sensor's best case                                              |
| PET at a conflict point                  | Yes, when both crossings are in view                                             |
| Lane-keeping tendency                    | No: see the SDLP conclusion above                                                |
| Trip-level speeding proportion           | No: there is no trip                                                             |
| Habitual anything                        | No                                                                               |

## 4. Fixed roadside versus mobile sensing

| Metric                                    | Fixed roadside | Mobile / in-vehicle | Why they differ                                                                                                             |
| ----------------------------------------- | -------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Speed at a location                       | **high**       | medium              | The roadside sensor measures the location that matters; a probe vehicle measures wherever it happens to be                  |
| Speed relative to posted limit            | **high**       | high                | Both need the limit as data; see Section 10.1                                                                               |
| Approach speed to a crossing or curve     | **high**       | medium              | Requires the geometry to be fixed and known                                                                                 |
| Deceleration and braking in view          | **high**       | high                |                                                                                                                             |
| Stop-line compliance                      | **high**       | low                 | Needs the stop line surveyed once, which suits a fixed site                                                                 |
| Cyclist passing clearance                 | **high**       | low                 | Requires observing both parties from outside; an overtaking driver's own sensors see it poorly and a cyclist's see one side |
| Passing speed at closest approach         | **high**       | low                 | Same                                                                                                                        |
| Post-encroachment time                    | **high**       | low                 | Requires watching a shared conflict region over time                                                                        |
| Conflict geometry and minimum separation  | **high**       | medium              |                                                                                                                             |
| Yielding behaviour at crossings           | **high**       | low                 | Requires seeing the pedestrian and the vehicle simultaneously                                                               |
| Visible cut-ins and their consequences    | **high**       | high                | Roadside sees the whole geometry; in-vehicle sees the consequence                                                           |
| Local TTC during an observed encounter    | **high**       | high                |                                                                                                                             |
| Lane or path position with scene context  | **high**       | high                | Roadside needs a site frame; in-vehicle needs lane perception                                                               |
| Time-headway exposure                     | medium         | **high**            | Roadside measures seconds of it; a probe measures hours                                                                     |
| Following behaviour generally             | medium         | **high**            |                                                                                                                             |
| Acceleration distributions                | medium         | **high**            | Ten seconds is a thin sample of a driver's habits                                                                           |
| Lane-change dynamics                      | medium         | **high**            | Only when enough of the manoeuvre is inside the field of view                                                               |
| Weaving and lateral oscillation           | medium         | **high**            |                                                                                                                             |
| Jerk                                      | medium         | **high**            | Bandwidth-limited here; in-vehicle IMU is direct                                                                            |
| Free-flow speeding exposure               | medium         | **high**            | Roadside opportunity denominator is one short window                                                                        |
| Long-duration tailgating propensity       | **low**        | high                | Needs identity and duration                                                                                                 |
| Proportion of a trip spent speeding       | **low**        | high                | There is no trip                                                                                                            |
| Multi-mile lane-keeping consistency       | **low**        | high                |                                                                                                                             |
| Fatigue and distraction proxies           | **low**        | medium              |                                                                                                                             |
| Habitual acceleration and braking profile | **low**        | high                |                                                                                                                             |

The `medium` rows are valid **for the observed segment** and must never be generalised. The API
should make that impossible to get wrong by naming: a field called
`observed_following_exposure_seconds` cannot be mistaken for a trait, whereas
`tailgating_score` invites exactly that mistake.

## 5. Benchmark taxonomy

Every metric declares which of four kinds of benchmark, if any, it is compared against.
This is a required field, not documentation.

| Kind                       | Meaning                                         | Provenance                                                  | Example                                                      |
| -------------------------- | ----------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ |
| `legal`                    | Conformance with a jurisdictional rule          | The statute, with jurisdiction and effective date           | Posted speed limit; statutory passing distance; stop line    |
| `research_threshold`       | Conflict severity under a published methodology | The paper or report, cited, with the use it was defined for | SSAM's TTC ≤ 1.5 s                                           |
| `external_distribution`    | Position against a published population         | The dataset, with its recording context                     | highD following distributions                                |
| `local_distribution`       | Position against comparable local traffic       | Our own observations, with the stratification used          | 94th percentile approach speed, this site, weekday afternoon |
| `no_established_threshold` | None defensible                                 | Explicitly stated                                           | Time-headway bands                                           |

**A metric with no defensible universal threshold is reported as a value and a percentile,
never converted into pass or fail.** This is the rule that keeps the output honest, and it
applies to more metrics than is comfortable.

### 5.1 Thresholds actually established, and what for

| Value                                         | Source                                                                                                                                                                                       | What it was defined for                                          | Do not use it as                                                               |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| TTC ≤ **1.5 s**                               | FHWA SSAM ([FHWA-HRT-08-049](https://www.fhwa.dot.gov/publications/research/safety/08049/), [validation report](https://www.fhwa.dot.gov/publications/research/safety/08051/06.cfm))         | Screening simulated vehicle trajectories for candidate conflicts | A definition of unsafe driving                                                 |
| PET ≤ **5 s**                                 | SSAM default maximum PET, per the software user manual ([FHWA-HRT-08-050](https://www.fhwa.dot.gov/publications/research/safety/08050/)), as its Configuration tab shows for a new case file | Conflict _candidacy_ screening, deliberately generous            | A severity threshold                                                           |
| PET ≈ **1 to 1.5 s**                          | Traffic-conflict literature, context-dependent                                                                                                                                               | Identifying serious temporal proximity                           | A universal cutoff; thresholds vary substantially by site type and road user   |
| DRAC > **3 to 3.35 m/s²**                     | Surrogate-safety literature; threshold selection is itself contested ([Fu and Sayed, 2021](https://www.sciencedirect.com/science/article/abs/pii/S0001457521000828))                         | Flagging a following situation as a conflict                     | A physical limit; maximum available deceleration is much higher on dry asphalt |
| Passing distance **1.5 m**                    | Statute in several EU jurisdictions including Germany and Spain                                                                                                                              | Legal minimum when overtaking a cyclist                          | A research finding                                                             |
| Passing distance **3 ft (0.914 m)**           | Statute in over half of US states                                                                                                                                                            | Same                                                             | Same                                                                           |
| Passing distance **1.0 / 1.5 m** speed-tiered | Western Australia: 1 m at ≤60 km/h, 1.5 m above 70 km/h                                                                                                                                      | Same                                                             | Same                                                                           |

The SSAM PET default was for a time the one value here confirmed only from secondary sources:
the techbrief and validation report state the TTC default and not the PET default. The user
manual, read for the
[October 12, 2026 briefing](../lidar/operations/brief/research-briefing-2026-10-12.md#fhwa-ssam-software-user-manual-fhwa-hrt-08-050),
describes its Configuration tab with a maximum TTC of 1.5 and a maximum PET of 5.0 and calls them
the defaults, and its screenshots show a new case file with the fields at 1.50 and 5.00. That
distinction, between a value read in the primary and one reported about it, is exactly the kind
this plan exists to preserve.

### 5.2 What SSAM's thresholds are for

SSAM screens _simulated_ trajectories from a microsimulation model for candidate
conflicts, then classifies them by manoeuvre type and computes severity surrogates. Its
thresholds are tuned for that screening job. Applying them to _measured_ trajectories is
defensible and common, but it is an extension of their validated use, and the plan should
say so wherever an SSAM number appears in output.

## 6. Opportunity normalisation

Raw event counts are misleading, and the naturalistic-driving literature demonstrates why with
unusual clarity. In the SHRP2 analysis of speeding, **99.8 % of drivers had at least one speeding
episode** in their sampled trips, averaging 2.75 episodes per trip across 623,202 episodes
([NHTSA, DOT HS 812 858](https://rosap.ntl.bts.gov/view/dot/44242/dot_44242_DS1.pdf); peer-reviewed
as [Journal of Safety Research, 2020](https://pubmed.ncbi.nlm.nih.gov/32563403/)). A metric that
flags "this driver exceeded the limit" separates nobody from anybody.

SHRP2's own method is the one to copy: parse the record into **speeding episodes** and
**free-flow episodes**, where the latter approximate the _opportunity_ to speed. Exposure over
opportunity discriminates; maxima do not.

Opportunity normalisation is a first-class concept in the data model, not a reporting convention.

```
speeding_exposure_10 = time(speed >= limit + 10 mph) / free_flow_opportunity_time
following_close_rate = time(THW < threshold)          / valid_following_time
close_pass_rate      = close_pass_count               / cyclist_overtake_count
yield_failure_rate   = non_yield_events               / valid_yield_opportunities
```

Three rules govern denominators.

1. **Opportunity is defined only over what the sensor observed.** Never extrapolate an unobserved
   portion of a journey. If a vehicle was in view for 9.6 s, the denominator is at most 9.6 s.
2. **Opportunity excludes constrained time.** A vehicle held below the limit by the
   queue in front of it had no opportunity to speed, and counting that time as
   compliance is as wrong as counting it as a violation.
3. **A rate with a denominator below a stated minimum is suppressed, not reported as
   zero.** One overtake is not a close-pass rate.

## 7. Metric framework

The feature matrix in Section 8 lists what can be measured. This section states the
rules that decide whether a metric may be emitted. Those rules are load-bearing: most
of the matrix is inapplicable to most passages, and computing everything for everyone
would be wrong far more often than right.

### 7.1 Road-user scope: three tiers

The engine operates on **road-user passages and interactions**, not on driver identities. Metrics
fall into three tiers, and the tier determines applicability before any threshold is considered.

| Tier                                 | Applies to                                                       | Examples                                                                                                                                                                                           |
| ------------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Universal trajectory primitives**  | Every tracked road user, every class, including `unknown`        | Position and path, speed, velocity vector, path length, observed duration, trajectory curvature, acceleration where observable, per-state uncertainty, trajectory confidence, observation coverage |
| **Class-specific behaviour metrics** | One motion class, because the concept only means something there | Following headway, braking behaviour, complete-stop behaviour, lane keeping, lane departure, approach speed, longitudinal jerk: all `rigid_vehicle`                                                |
| **Interaction metrics**              | Pairs, usually across classes                                    | Surface-to-surface separation, PET, conflict geometry, yielding, vehicle-cyclist passing clearance, vehicle-pedestrian interaction, crossing conflicts                                             |

**Do not compute every metric for every class.** Time headway for a pedestrian following
another pedestrian on a footway is arithmetically computable and means nothing. Lane
offset for a cyclist in a shared lane is ambiguous rather than wrong. Both are
suppressed, with a reason, rather than emitted.

The interaction tier is where the fixed roadside sensor is strongest, and it is also the tier
that most needs cross-class handling: the interesting pairs are vehicle-cyclist and
vehicle-pedestrian, not vehicle-vehicle.

### 7.2 Applicability and suppression

Every metric declares its requirements. When any requirement fails, the engine emits a
**machine-readable suppression reason**, never a number and never a silent absence.

| Metric            | Applicability requirements                                                                                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Following headway | Rigid-vehicle follower; leader with estimated extent; common longitudinal path and direction; established lifecycle, current observation support, and converged extent belief for both parties |
| Lane offset       | Lane geometry covering the traversed region; active site pose; rigid vehicle or two-wheeler; lateral uncertainty below the lane-discrimination bound                                           |
| PET               | Confident crossing classification; derived or mapped conflict region; both crossings fully inside the field of view; crossing-time uncertainty below the reported precision                    |

Suppression reasons form a closed vocabulary, registered alongside the project's other
controlled vocabularies in [label-vocabulary.md](../lidar/architecture/label-vocabulary.md)
rather than invented per metric:

| Reason                            | Meaning                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `class_not_supported`             | The metric is not defined for this motion class                                           |
| `insufficient_observation`        | Too few observed frames, or the passage is shorter than the metric's minimum support      |
| `trajectory_uncertainty_too_high` | Propagated uncertainty exceeds the metric's usable bound                                  |
| `interaction_type_uncertain`      | Classification confidence below the bound; see 7.5                                        |
| `no_common_path`                  | The pair does not share the relation the metric assumes                                   |
| `road_geometry_unavailable`       | No road-surface model for the traversed region                                            |
| `lane_geometry_unavailable`       | No lane centreline or edges                                                               |
| `metric_not_observable`           | Structurally unobservable at this sample rate, for example jerk on a short passage        |
| `model_degraded`                  | The estimator reported `model_invalid` or `temporarily_degraded` for a contributing track |
| `extent_not_converged`            | A required dimension belief has not met its admissibility count                           |
| `planar_fallback_insufficient`    | Computed under a planar assumption on a graded site, where the grade error dominates      |

The canonical list is the precedence-ordered one in
[label-vocabulary.md](../lidar/architecture/label-vocabulary.md#suppression-reasons). The following
slice adds six reasons from Sections 2, 8.3, 9.1 and 9.2: `not_observed`, `ambiguous_leader`,
`orientation_unresolved`, `non_positive_gap`, `below_speed_floor` and `estimate_not_final`.

**A suppressed metric is preferable to false precision**, and a suppression reason is a
first-class result: it is stored, queryable and reportable. The rate of each
suppression reason per site is itself a useful diagnostic, and it is the main thing
Phase 6A should publish before anyone tunes anything.

### 7.3 Observation support

Not every missing frame is an occlusion, and conflating them corrupts exposure denominators. Every
sampled instant on a track carries a support state.

| State               | Meaning                                                     | Counts toward an exposure denominator?            |
| ------------------- | ----------------------------------------------------------- | ------------------------------------------------- |
| `observed`          | A detection was associated at this instant                  | **Yes**                                           |
| `coasted`           | The estimator propagated without a measurement              | **No**                                            |
| `occluded_inferred` | Missing, and another object's geometry explains the absence | No, but recorded as expected-missing              |
| `missed_unknown`    | Missing with no explanation                                 | No, and flagged: this is a detector defect signal |
| `cluster_merged`    | The detection is present but merged with another object     | No                                                |
| `cluster_split`     | The detection is fragmented across clusters                 | No                                                |
| `out_of_fov`        | Geometrically outside the sensor's coverage                 | No, and not counted as a failure                  |

The distinction between `occluded_inferred` and `missed_unknown` is the one that earns its keep.
Occlusion is a property of the scene and is expected; an unexplained miss is a property of the
pipeline and is a bug signal. The previous draft treated both as occlusion, which would have hidden
defect P4, the 56 % frame miss rate, behind a plausible-sounding label.

The principle from the previous draft is preserved and strengthened:

> **Coasting is not observation.** A coasted state is a legitimate trajectory
> estimate and is not evidence that anything was seen.

### 7.4 Numeric measurements versus categorical outcomes

The previous draft forced everything through a single `float64` measurement type. That does not fit
outcomes such as "rolling stop" or "did not yield", and encoding them as numbers would be exactly
the opaque mapping this plan exists to avoid.

Two result kinds, related but distinct:

| Kind                   | Carries                                                                                                                            | Example                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `BehaviourMeasurement` | A numeric value, its unit, its uncertainty, its benchmark and its provenance                                                       | `min_speed = 0.42 m/s, sigma 0.18` |
| `BehaviourOutcome`     | A categorical label, the method and threshold version that produced it, and **references to the measurements it was derived from** | `stop_outcome = rolling_stop`      |

**A categorical outcome never replaces its evidence.** `rolling_stop` must remain traceable to
the minimum estimated speed, the duration below the speed threshold, the position relative to
the stop zone, the trajectory uncertainty, and the road-surface or map confidence that
positioned the stop line. The same rule applies to hard braking, short following distance,
close passing, lane departure and yielding.

Categorical outcomes are where the temptation to build a verdict is strongest, so the rule is
absolute: the outcome is a convenience over the evidence, never a substitute for it.

### 7.5 Interaction classification is uncertain, and must say so

Every pairwise formula assumes an interaction type. Applying the longitudinal TTC formula to a pair
that is actually crossing produces a confident number with no meaning.

Interaction type is therefore classified **first**, from conflict angle, relative motion and path
geometry, and it is classified **with a posterior**, not a label:

The classification record carries a posterior over following, crossing, merging, overtake, and
opposing interactions; the conflict angle, relative velocity, path overlap, and duration supporting
it; and confidence with its calibration provenance. This is a proposed output contract, not a
posterior already supplied by the runtime.

When the posterior is ambiguous, for example `P(following)` close to `P(merging)`,
metrics that depend on the distinction are suppressed with
`interaction_type_uncertain`. They are not computed under the argmax.

Metrics differ in how much they care. PET depends only on two crossing times and survives a
merging-versus-crossing ambiguity. Longitudinal TTC does not survive a following-versus-merging
ambiguity at all. Each metric declares the minimum classification confidence it needs, and the
evidence behind the classification is retained so a surprising suppression can be explained.

### 7.6 The explainability record

Per principle 0.1 of the estimation plan, every emitted behaviour result preserves enough
provenance to answer: which trajectory states contributed; which roadway or path geometry
contributed; which thresholds were applied; which uncertainties were propagated; which method and
version produced it; and why it was emitted rather than suppressed.

This is a data-model requirement, not a logging aspiration. Section 10.2 carries the fields.

## 8. Behaviour feature matrix

### 8.0 What is actually in scope

The groups below are all researched and all retained, because the citation work is the
expensive part and re-doing it later would be waste. **Most of them are not in the first
increment.** This table is the scope boundary; treat a group marked deferred as
reference material, not as a backlog item.

Scope follows the product priority in 12.1, not section order. Following gap and exposure come
first. The other researched groups remain available for later increments; ease of implementation
does not move acceleration, clearance or conflict metrics ahead of the current outcome.

| Group                             | Scope                                                                 | Reason                                                                                                               |
| --------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 8.1 Speed behaviour               | **In**: instantaneous, mean, median, max, percentile                  | The universal primitives. Speed-limit compliance and speeding exposure are deferred with the site metadata they need |
| 8.2 Longitudinal control          | Later: acceleration, peak accel and decel, braking onset and duration | Not a prerequisite for following gap. Jerk stays experimental per 8.2.1                                              |
| 8.3 Following behaviour           | **In**: gap, THW, exposure over valid following time                  | The first pairwise metric, and the one that exercises the interaction framework                                      |
| 8.4 Time to collision             | Later                                                                 | Distinct from following exposure; requires supported closing speed                                                   |
| 8.6 Crossing conflicts and PET    | Later                                                                 | Retained conflict work after following exposure; no map required per 8.6                                             |
| 8.9 Cyclist and VRU overtaking    | Later                                                                 | Retained passing-clearance work after following exposure                                                             |
| 8.10 Yielding behaviour           | Later                                                                 | Retained interaction work; not a first-release prerequisite                                                          |
| 8.13 Interaction geometry         | **In**                                                                | Shared substrate for 8.3, 8.4, 8.6, 8.9 and 8.10                                                                     |
| 8.5 DRAC                          | Deferred                                                              | Threshold selection is itself contested; TTC covers the same situations for now                                      |
| 8.7 Lane and path keeping         | Deferred                                                              | Needs lane geometry. The empirical-path subset lands in Phase 6C                                                     |
| 8.8 Lane changes, merges, cut-ins | Deferred                                                              | Needs lane geometry and a completeness gate that the field of view often fails                                       |
| 8.11 Stop behaviour               | Deferred                                                              | Needs stop-line geometry for anything beyond minimum speed and dwell                                                 |
| 8.12 Induced evasive response     | Deferred                                                              | Depends on the estimation plan's Phase 8 evidence surface                                                            |

The first increment needs speed, following and their interaction geometry. Other groups remain
tracked for later delivery, either by priority or because their evidence/context is unavailable.

Column key. **Scope**: `single` uses one track, `pair` requires two. **Map**: roadway
context required, per [lidar-l7-scene-plan](lidar-l7-scene-plan.md). **RS**:
fixed-roadside suitability. **Bench**: benchmark kind from Section 5. **Form**: `C`
continuous, `E` event-based, `X` exposure-normalised.

### 8.1 Speed behaviour

| Feature                                                | Definition                                                          | Units | Scope  | Map     | RS     | Bench                | Form |
| ------------------------------------------------------ | ------------------------------------------------------------------- | ----- | ------ | ------- | ------ | -------------------- | ---- |
| `speed`                                                | `‖v‖` from the final state                                          | m/s   | single | no      | high   | n/a                  | C    |
| `speed_mean`, `speed_median`, `speed_max`, `speed_p85` | Over the passage                                                    | m/s   | single | no      | high   | `local_distribution` | C    |
| `speed_at_reference`                                   | Speed where the path crosses a named reference line                 | m/s   | single | yes     | high   | `local_distribution` | C    |
| `speed_over_limit`                                     | `speed − posted_limit`                                              | m/s   | single | yes     | high   | `legal`              | C    |
| `speeding_exposure_{5,10,15}`                          | `time(speed ≥ limit + Δ) / free_flow_opportunity_time`              | ratio | single | yes     | medium | `legal` + `X`        | X    |
| `free_flow`                                            | True when no leader within a stated gap and no queue constraint     | bool  | pair   | no      | medium | n/a                  | C    |
| `speed_relative_to_stream`                             | `speed − median speed of contemporaneous same-direction traffic`    | m/s   | pair   | no      | high   | `local_distribution` | C    |
| `speed_variance`                                       | Variance over the passage                                           | m²/s² | single | no      | medium | `local_distribution` | C    |
| `approach_speed`                                       | Speed at a stated distance upstream of a conflict point or crossing | m/s   | single | yes     | high   | `local_distribution` | C    |
| `turn_speed`                                           | Minimum speed through a turn, with curvature                        | m/s   | single | partial | high   | `local_distribution` | C    |

**Prefer exposure over maxima.** `speed_max` over a 10 s passage is a single sample of a
noisy quantity and every vehicle has one. `speeding_exposure_10` carries information. Where
the free-flow denominator cannot be established, report `speed_p85` against the local
distribution instead of inventing an opportunity.

`p85` here is the aggregate over a population of per-passage maxima, matching the existing project
convention recorded in [AGENTS.md](../../AGENTS.md).

### 8.2 Longitudinal control

| Feature                                      | Definition                                                          | Units | Scope  | Map | RS     | Bench                      | Form |
| -------------------------------------------- | ------------------------------------------------------------------- | ----- | ------ | --- | ------ | -------------------------- | ---- |
| `accel_long`                                 | Longitudinal acceleration state, vehicle frame                      | m/s²  | single | no  | high   | n/a                        | C    |
| `accel_peak`, `decel_peak`                   | Signed extrema over the passage                                     | m/s²  | single | no  | high   | `local_distribution`       | C    |
| `braking_onset`                              | First time `accel_long < −a_thresh` sustained for ≥ `t_min`         | s     | single | no  | high   | `no_established_threshold` | E    |
| `braking_duration`                           | Duration of the sustained braking interval                          | s     | single | no  | high   | n/a                        | E    |
| `accel_rms`                                  | RMS of `accel_long` over the passage                                | m/s²  | single | no  | medium | `local_distribution`       | C    |
| `jerk_long`                                  | `d(accel_long)/dt` from the smoothed state, with declared bandwidth | m/s³  | single | no  | medium | `no_established_threshold` | C    |
| `jerk_peak_pos`, `jerk_peak_neg`, `jerk_rms` | Extrema and RMS, each carrying the bandwidth                        | m/s³  | single | no  | medium | `local_distribution`       | C    |
| `high_jerk_events`                           | Count above a stated percentile of the local distribution           | count | single | no  | low    | `local_distribution`       | E    |

**No universal harsh-acceleration threshold is defensible here.** Published "harsh
braking" cutoffs come from telematics products with undisclosed filtering, or from studies
whose sampling rate and vehicle instrumentation differ from ours. Report percentiles
against a named local or external distribution.

#### 8.2.1 Jerk is experimental until the bandwidth supports it

Jerk is retained because it is genuinely useful when it can be measured, and it is
marked **experimental** because at the current effective sample rate it usually
cannot. Two quantities must never be confused:

|                                     | Definition                                                           | Status                                                                                                                        |
| ----------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Raw finite-difference jerk          | Third difference of estimated positions                              | **Never published.** At 0.2 s spacing and 0.05 m position sigma this is about 28 m/s^3 of noise against a 1 to 5 m/s^3 signal |
| Band-limited estimator-derived jerk | Derivative of the refined acceleration state, over a declared window | Publishable, with its bandwidth attached                                                                                      |

Rules, all testable:

1. Jerk comes from the refined acceleration state. Never from position differences, at any stage.
2. Every jerk figure carries its effective window or temporal resolution. A jerk number without a
   bandwidth describes the filter, not the road user.
3. Jerk carries an uncertainty, per 9.3, and it is one of the metrics where an asymmetric
   representation is likely to be the honest one.
4. Jerk is suppressed with `metric_not_observable` when the passage is shorter than the
   window, when observation support is inadequate, or when the estimated jerk
   uncertainty exceeds the magnitude being reported.
5. Acceptance is measured against **synthetic trajectories with analytically known
   jerk**, swept across sample rate and noise, publishing the boundary at which
   expected driving jerk becomes distinguishable from measurement noise. Until that
   boundary is published, jerk stays experimental.

If the system cannot distinguish ordinary driving jerk from measurement noise at the available
rate, it suppresses jerk. It does not publish it because it can be calculated.

**Jerk suppression is mandatory.** From
[lidar-state-estimation-plan Section 13.2](lidar-state-estimation-plan.md): four-point differencing
at 0.2 s spacing with a 0.05 m measurement gives about 28 m/s³ of noise against a 1 to 5 m/s³
signal. Every jerk figure therefore carries its effective window, and the API refuses to return
jerk when the passage is shorter than the window requires, or when the track is poorly observed.

### 8.3 Following behaviour

For follower `F` and leader `L` in the same lane or path, travelling the same direction, the gap is
**bumper to bumper**, not centre to centre:

```
gap        = s_L − s_F − (L_L / 2) − (L_F / 2)
THW        = gap / speed_F                    (defined only for speed_F > 0)
closing    = speed_F − speed_L
TTC        = gap / closing                    (defined only for closing > 0)
```

where `s` is arc length along the shared path and `L` is the estimated vehicle length. Using
centre-to-centre distance overstates the gap by roughly one vehicle length, which at typical urban
following distances is a large relative error.

The half-length formula assumes centred bodies aligned to the same local path tangent. In the
general case, project the follower's front and leader's rear physical extent onto that path;
do not substitute cluster extrema, a medoid, or an unqualified OBB centre. Use temporal extent
and orientation beliefs, with class priors where justified, and propagate joint pose/extent
uncertainty into the endpoint gap. Suppress unresolved front/rear orientation, extent, ordering
or common-path ambiguity. A short empirical path is sufficient; no route planner is required.

Record each endpoint's source as directly observed, temporally inferred or prior-dominated.
Report the two observed surfaces separately when the physical endpoint remains unresolved;
do not promote their separation to a bumper gap by changing only its label. A model-family or
shell match can narrow a later prior, but cannot turn an unseen surface into a measurement.

Here `THW` is a **net time gap**, not front-to-front passage headway at a fixed detector.
Keep that definition in the metric contract. At standstill a spatial gap may remain valid, but
time gap is undefined or unstable and is suppressed below the calibrated speed floor. Non-positive
gaps require an overlap/geometry review, not an automatic zero-headway or collision claim.

**Valid following (decided October 22, 2026, [maths decision review E-01](../platform/operations/decision-review-maths-2026-10.md#e-01-q-01)).**
Valid following has two speed floors: a measurement floor near 0.4 m/s, below which no gap is
reported, and an opportunity floor at 2 mph, below which a passage is not counted as following.
The time gap is reported only above 10 mph; below it the spatial gap is the measure. The ceiling
is a net-gap ceiling of 4 s or 6 s, chosen on kirk0's reviewed pairs in
[l8fol0004](../../data/experiments/l8fol/l8fol0004.md) by a rule fixed before the pairs are read
([E-09](../platform/operations/decision-review-maths-2026-10.md#e-09-q-09): 4 s unless it drops more than 10 % of the
reviewed `leader` records 6 s keeps), with hysteresis (margin 0.5 s, dwell 1 s): a pair enters below the
ceiling and leaves only after its gap stays above the ceiling plus a margin for a minimum dwell.
The floors, ceiling, margin, dwell and the 10 mph band edge are recorded in the following record
and its parameter hash, and every report shows the headline beside a 3, 4 and 6 s sensitivity. A
ceiling is a proxy for constrained following, not a test of it. No rate publishes before the
record is pinned. The [October 19 briefing](../lidar/operations/brief/research-briefing-2026-10-19.md#open-questions)
sets out the arithmetic behind these choices.

Freeze analytical fixtures for known body lengths, offset anchors, oblique headings, partial
front/rear views, hidden stops, lane-adjacent distractors and ambiguous leaders. Then validate
endpoint/gap error and interval coverage on independent held-out physical references, stratified
by class, aspect, range and support. Pin acceptable error and suppression bounds before scoring;
a deterministic PCAP comparison does not establish bumper accuracy.

The first path implementation is deliberately local. Build a directed empirical centreline from
validated final trajectories over the capture, group tracks only while their tangent and lateral
offset are compatible, then project physical endpoints onto that line. This is enough to establish
leader/follower order on a simple approach. Forks, merges, crossing candidates, weak path support
or unstable ordering suppress the metric. Do not wait for an authored lane map, L7 scene graph,
route inference or a planner; nor should this small path model claim their semantics.

| Feature                           | Definition                                                | Units | Scope | Map     | RS     | Bench                      | Form |
| --------------------------------- | --------------------------------------------------------- | ----- | ----- | ------- | ------ | -------------------------- | ---- |
| `distance_headway`                | `gap` as above                                            | m     | pair  | partial | medium | `external_distribution`    | C    |
| `time_headway`                    | `THW` as above                                            | s     | pair  | partial | medium | `no_established_threshold` | C    |
| `thw_min`, `thw_median`           | Over the observed following interval                      | s     | pair  | partial | medium | `local_distribution`       | C    |
| `thw_below_{2.0,1.5,1.0}_seconds` | Duration below each band                                  | s     | pair  | partial | medium | `no_established_threshold` | E    |
| `thw_below_X_rate`                | `time(THW < X) / valid_following_time`                    | ratio | pair  | partial | medium | `local_distribution`       | X    |
| `following_valid_time`            | Time both parties were in view, same path, `F` behind `L` | s     | pair  | partial | medium | n/a                        | X    |

**The denominator is the point.** `time(THW < 1.5 s) / valid_following_time` is a statement
about the observed encounter. `time(THW < 1.5 s) / passage_duration` is meaningless, because
most of a passage may involve no leader at all.

**Naming.** This is `observed_following_exposure` for one encounter at one site. It is not a
tailgating propensity, and the schema must not permit that reading.

### 8.4 Time to collision

TTC is the time until contact **if current relative motion continues unchanged**. It is
defined only when the parties are closing.

Short headway and low TTC are different situations, and conflating them is a common error.
Two vehicles 8 m apart at matched speed have a THW near 0.5 s and an **undefined** TTC:
there is no collision trajectory. Two vehicles 40 m apart with the follower closing at 10
m/s have a comfortable THW and a TTC of 4 s.

| Feature                   | Definition                        | Units | Scope | Map     | RS   | Bench                | Form |
| ------------------------- | --------------------------------- | ----- | ----- | ------- | ---- | -------------------- | ---- |
| `ttc`                     | `gap / closing`, closing > 0 only | s     | pair  | partial | high | `research_threshold` | C    |
| `ttc_min`                 | Minimum over the encounter        | s     | pair  | partial | high | `research_threshold` | E    |
| `ttc_below_{1.5,1.0,0.5}` | Duration below each band          | s     | pair  | partial | high | `research_threshold` | E    |

The 1.5 s band is
[SSAM's conflict screening default](https://www.fhwa.dot.gov/publications/research/safety/08049/),
reported as such. The tighter bands are severity gradations in common use and are not
independently established; label them accordingly.

TTC is retained as a **continuous measurement**. Thresholds are reporting bins applied
afterwards, never a filter applied before storage.

### 8.5 DRAC and required braking

Deceleration Rate to Avoid a Crash: the constant deceleration the follower would need, from now, to
avoid contact if the leader continues unchanged.

For the simple same-path case, with closing speed `Δv = speed_F − speed_L > 0`:

```
DRAC = Δv² / (2 · gap)
```

The assumptions are explicit and restrictive: same path, leader velocity constant, follower
decelerating uniformly from now, no reaction delay, point masses after the bumper-to-bumper
correction. State them wherever the number appears.

| Feature          | Definition                              | Units | Scope | Map     | RS     | Bench                      | Form |
| ---------------- | --------------------------------------- | ----- | ----- | ------- | ------ | -------------------------- | ---- |
| `drac`           | As above                                | m/s²  | pair  | partial | medium | `research_threshold`       | C    |
| `drac_max`       | Maximum over the encounter              | m/s²  | pair  | partial | medium | `research_threshold`       | E    |
| `drac_over_madr` | `drac / maximum_available_deceleration` | ratio | pair  | partial | low    | `no_established_threshold` | C    |

The literature flags conflicts around DRAC of 3 to 3.35 m/s², and threshold selection is
itself an open research question with competing methods
([Fu and Sayed, 2021](https://www.sciencedirect.com/science/article/abs/pii/S0001457521000828)).
Crucially, 3.35 m/s² is comfortably within a passenger car's capability on dry asphalt: it
resembles highway-design deceleration assumptions, not a physical limit. A DRAC above it means
the situation required firm braking, not that a crash was imminent. `drac_over_madr` is the
ratio that would carry that meaning, and it needs a surface-friction assumption we do not
have, so it stays `low` for roadside use.

Keep DRAC continuous.

### 8.6 Crossing conflicts and post-encroachment time

**Delivery.** v0.5.4, alongside passing clearance and the Phase 6A kinematics remainder.

PET is the elapsed time between one road user **vacating** a
conflict region and another **entering** it:

```
PET = t_enter(B) − t_exit(A)
```

Unlike TTC, PET requires no assumption about continued motion. It is a measured fact about two
crossing times, which makes it the most robust surrogate available to a fixed sensor and the
natural primary metric for intersections, crosswalks, turns, cycle crossings and merges.

| Feature                      | Definition                                                | Units | Scope | Map     | RS   | Bench                | Form |
| ---------------------------- | --------------------------------------------------------- | ----- | ----- | ------- | ---- | -------------------- | ---- |
| `pet`                        | As above                                                  | s     | pair  | partial | high | `research_threshold` | E    |
| `pet_min`                    | Minimum over all shared conflict regions                  | s     | pair  | partial | high | `research_threshold` | E    |
| `conflict_point`             | Location of the path intersection                         | x, y  | pair  | no      | high | n/a                  | E    |
| `conflict_angle`             | Angle between the two path tangents at the conflict point | rad   | pair  | no      | high | n/a                  | E    |
| `relative_speed_at_conflict` | `‖v_A − v_B‖` at closest approach                         | m/s   | pair  | no      | high | `local_distribution` | E    |
| `min_separation`             | Minimum surface-to-surface distance over the encounter    | m     | pair  | no      | high | `local_distribution` | E    |

**The conflict region does not require a map.** This is a useful result: a conflict point can be
derived from the intersection of two _observed_ paths, which makes PET available in Phase 6B
without roadway context. A map improves it by defining stable, named conflict regions that persist
across encounters, which is what makes PET aggregatable over a site. Both forms are worth building,
and they must be distinguished in output.

Report PET as a continuous measurement. The literature's roughly 1 to 1.5 s
serious-proximity band and SSAM's much broader 5 s candidacy screen are different tools for
different jobs, and both are `research_threshold`.

### 8.7 Lane and path keeping

Three distinct references, never conflated:

| Reference                      | Needs                               | What deviation from it means                                                                                                   |
| ------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Actual lane centreline         | Site frame plus a map               | Lane position, in the sense the literature uses                                                                                |
| Empirical dominant path        | Weeks of local trajectories, no map | Deviation from where traffic actually goes, which differs systematically from the lane centre wherever drivers favour one side |
| The object's own smoothed path | Nothing                             | Within-passage oscillation only                                                                                                |

| Feature                       | Definition                                                | Units | Scope  | Map     | RS     | Bench                          | Form |
| ----------------------------- | --------------------------------------------------------- | ----- | ------ | ------- | ------ | ------------------------------ | ---- |
| `lateral_offset_lane`         | Signed distance from lane centreline                      | m     | single | yes     | high   | `legal` / `local_distribution` | C    |
| `lateral_offset_path`         | Signed distance from the empirical dominant path          | m     | single | no      | high   | `local_distribution`           | C    |
| `lateral_position_sd_passage` | SD of `lateral_offset_*` over the passage                 | m     | single | partial | medium | `local_distribution`           | C    |
| `lateral_velocity`            | Rate of change of lateral offset                          | m/s   | single | partial | medium | n/a                            | C    |
| `lateral_accel`               | `v · ω` from the state                                    | m/s²  | single | no      | medium | `local_distribution`           | C    |
| `lateral_jerk`                | Derivative of the above, bandwidth declared               | m/s³  | single | no      | low    | `no_established_threshold`     | C    |
| `heading_error_lane`          | Estimated heading minus lane tangent                      | rad   | single | yes     | high   | n/a                            | C    |
| `lane_departure`              | Any part of the estimated footprint crosses a lane edge   | bool  | single | yes     | high   | `legal`                        | E    |
| `path_oscillation`            | Zero crossings of `lateral_offset_path` per unit distance | 1/m   | single | no      | medium | `local_distribution`           | C    |

**`lateral_position_sd_passage` is not SDLP.** It shares an arithmetic definition and nothing else.
SDLP is measured over roughly an hour of standardised highway driving with an instruction to hold a
steady position ([Verster and Roth, 2011](https://doi.org/10.2147/IJGM.S19639); see also
[Verster and Roth, 2014](https://doi.org/10.1002/hup.2406) on excursions out-of-lane as an
alternative outcome). Its norms, including the criteria used to equate drug effects to
blood-alcohol levels, are defined against that protocol and against sustained driving. Comparing a
ten-second roadside sample to them would be a category error. The name is deliberately different,
and the API must never expose this field as `sdlp`.

### 8.8 Lane changes, merges and cut-ins

Counting lane changes is close to useless. The consequence is the measurement.

| Feature                               | Definition                                           | Units | Scope  | Map     | RS     | Bench                   | Form |
| ------------------------------------- | ---------------------------------------------------- | ----- | ------ | ------- | ------ | ----------------------- | ---- |
| `lane_change_duration`                | Start to end of sustained lateral transit            | s     | single | yes     | medium | `external_distribution` | E    |
| `lateral_displacement`                | Net lateral movement over the manoeuvre              | m     | single | partial | medium | n/a                     | E    |
| `peak_lateral_velocity`               | Maximum during the manoeuvre                         | m/s   | single | partial | medium | `external_distribution` | E    |
| `peak_lateral_accel`                  | Maximum during the manoeuvre                         | m/s²  | single | no      | medium | `external_distribution` | E    |
| `gap_front_before`, `gap_rear_before` | Gaps in the target lane before entry                 | m     | pair   | yes     | medium | `external_distribution` | E    |
| `accepted_gap`                        | Total gap accepted between lead and lag vehicles     | m     | pair   | yes     | medium | `external_distribution` | E    |
| `thw_post_change`                     | Following vehicle's THW immediately after the cut-in | s     | pair   | partial | medium | `local_distribution`    | E    |
| `ttc_post_change`                     | Following vehicle's minimum TTC after the cut-in     | s     | pair   | partial | medium | `research_threshold`    | E    |
| `induced_response`                    | See Section 8.12                                     | n/a   | pair   | no      | medium | n/a                     | E    |

**A cut-in that leaves a following vehicle with a 0.6 s THW and a 1.1 s TTC is a measured
interaction.** An "aggressive lane change" classifier is a guess. Build the former.

**Completeness gate.** Compute manoeuvre metrics only when the whole manoeuvre is inside the field
of view, with a stated margin before and after. A partially observed lane change yields a truncated
duration and an understated displacement, and must be marked incomplete rather than reported.

### 8.9 Cyclist and vulnerable-road-user overtaking

**Delivery.** v0.5.4, alongside post-encroachment time.

This is the sensor's strongest case and should be treated as a headline capability
rather than a subsection of lane changes. An overtaking driver's own sensors see the
clearance poorly; a cyclist's rear camera sees one side and no absolute geometry. A
roadside LiDAR sees both parties and the road.

#### The primitive is separation, not lateral distance

The previous draft defined the quantity as a lateral distance. That is a special case,
and it silently assumes a straight road, parallel paths and a well-defined lateral axis.
It breaks on curved roads, on angled cyclist paths, during lane changes, at
intersections, and for any crossing interaction.

The universal primitive is:

```
min_separation = min over synchronised time t of
                 surface_to_surface_distance( geom_A(t), geom_B(t) )
```

where `geom` is the estimated oriented geometry, meaning pose plus dimensions plus their
uncertainties, and **synchronised** means both states are evaluated at the same instant after
timestamp alignment, not at each track's own nearest sample. That primitive is defined for every
interaction type and every class pair, and it needs no road frame.

`passing_clearance_lateral` is then a **projection** of that separation onto the path-normal
direction, computed only when the interaction is confidently classified as a conventional overtake
and a path-aligned frame exists. It is a derived convenience for comparison against statutory
passing distances, which are themselves written in lateral terms.

|                                     | `min_separation`              | `passing_clearance_lateral`                                 |
| ----------------------------------- | ----------------------------- | ----------------------------------------------------------- |
| Defined for                         | All interactions, all classes | Confident overtakes with a path frame                       |
| Needs a road or path frame          | No                            | Yes                                                         |
| Compares against statute            | No                            | Yes                                                         |
| Suppression reason when unavailable | `insufficient_observation`    | `interaction_type_uncertain` or `road_geometry_unavailable` |

Both are retained. Reporting only the projection would lose the measurement on exactly the
geometries where a close pass is most dangerous.

| Feature                   | Definition                                                 | Units | Scope | Map     | RS   | Bench                             | Form |
| ------------------------- | ---------------------------------------------------------- | ----- | ----- | ------- | ---- | --------------------------------- | ---- |
| `min_separation`          | Minimum synchronised surface-to-surface distance           | m     | pair  | no      | high | `local_distribution`              | E    |
| `passing_clearance_min`   | Path-normal projection of `min_separation`, overtakes only | m     | pair  | partial | high | `legal` + `external_distribution` | E    |
| `passing_speed`           | Motor vehicle speed at closest approach                    | m/s   | pair  | no      | high | `local_distribution`              | E    |
| `cyclist_speed`           | Cyclist speed at closest approach                          | m/s   | pair  | no      | high | n/a                               | E    |
| `relative_speed_pass`     | Difference at closest approach                             | m/s   | pair  | no      | high | `local_distribution`              | E    |
| `duration_alongside`      | Time with longitudinal overlap                             | s     | pair  | no      | high | n/a                               | E    |
| `longitudinal_separation` | Signed along-path offset over the manoeuvre                | m     | pair  | no      | high | n/a                               | C    |
| `close_pass_rate`         | `close_pass_count / cyclist_overtake_count`                | ratio | pair  | no      | high | `legal` + `X`                     | X    |

**Clearance and speed are reported separately and both retained.** A 1.2 m pass at 20 km/h and a
1.2 m pass at 60 km/h are different events. If a combined risk function is ever introduced, it is
computed from these fields and never replaces them.

Statutory thresholds are jurisdiction-specific and belong in site configuration, not in code: 1.5 m
in several EU jurisdictions, 3 ft in over half of US states, 1.0 or 1.5 m speed-tiered in Western
Australia. Compliance measured elsewhere is poor: observational work reports roughly half of
drivers meeting a 1.5 m requirement in one German city, and lower rates in rural Austria. The
_distribution_ is therefore the output that matters. A pass-fail count discards most of what was
measured, including how far short the failures fell.

The analogous vehicle-to-pedestrian clearance is meaningful wherever pedestrians share carriageway
space without a kerb separation, and meaningless where a kerb fixes the geometry. Gate it on scene
context rather than computing it everywhere.

### 8.10 Yielding behaviour

For a vehicle approaching a pedestrian or cyclist crossing its path:

| Feature                         | Definition                                                         | Units | Scope | Map     | RS     | Bench                      | Form |
| ------------------------------- | ------------------------------------------------------------------ | ----- | ----- | ------- | ------ | -------------------------- | ---- |
| `distance_at_braking_onset`     | Distance to the conflict point when sustained deceleration begins  | m     | pair  | partial | high   | `local_distribution`       | E    |
| `time_to_conflict_at_onset`     | Time to conflict point at the same instant                         | s     | pair  | partial | high   | `local_distribution`       | E    |
| `yield_decel`                   | Mean and peak deceleration during the yield                        | m/s²  | pair  | no      | high   | `local_distribution`       | E    |
| `stop_distance_before_crossing` | Distance from the crossing edge at minimum speed                   | m     | pair  | yes     | high   | `legal`                    | E    |
| `min_speed_at_crossing`         | Minimum speed during the interaction                               | m/s   | pair  | partial | high   | n/a                        | E    |
| `yield_outcome`                 | `full_stop`, `rolling`, `slowed`, `no_change`                      | enum  | pair  | partial | high   | `no_established_threshold` | E    |
| `vru_evasive`                   | Whether the vulnerable road user changed speed or path in response | bool  | pair  | no      | medium | n/a                        | E    |

This set distinguishes an early smooth yield from a late hard yield from a failure to
yield from an interaction where the vulnerable road user gave way instead. That
distinction is the entire value of the metric.

**Do not assign legal fault from trajectory data.** Right of way depends on signage, signal state,
local statute and often on what each party could see. None of that is in the point cloud. Report
the geometry and the outcome; let a human apply the law.

### 8.11 Stop behaviour

The 0.5.3 MET-tagged prototype pairs minimum ground speed with contiguous stationary dwell for
one directed approach. Geometry, cadence, censoring and release acceptance are specified in the
[LiDAR variable cadence and stop measurement plan](lidar-variable-cadence-stop-measurement-plan.md).

| Feature                  | Definition                                                                             | Units | Scope  | Map | RS   | Bench                | Form |
| ------------------------ | -------------------------------------------------------------------------------------- | ----- | ------ | --- | ---- | -------------------- | ---- |
| `approach_speed_stop`    | Speed at a stated distance upstream                                                    | m/s   | single | yes | high | `local_distribution` | E    |
| `braking_onset_distance` | Distance from the stop line at braking onset                                           | m     | single | yes | high | n/a                  | E    |
| `min_speed`              | Minimum speed over the approach                                                        | m/s   | single | no  | high | n/a                  | E    |
| `stop_position`          | Signed distance of the vehicle's front face from the stop line at minimum speed        | m     | single | yes | high | `legal`              | E    |
| `stop_duration`          | Time below a stated speed epsilon                                                      | s     | single | no  | high | `legal`              | E    |
| `crossing_speed`         | Speed at the stop line                                                                 | m/s   | single | yes | high | n/a                  | E    |
| `stop_outcome`           | `full_stop`, `rolling_stop`, `no_stop`, or indeterminate when evidence is insufficient | enum  | single | yes | high | `legal`              | E    |

**Physical cessation and legal compliance are separate.** `min_speed` below an epsilon is a
physical fact with a measurement uncertainty. Whether it satisfies a jurisdiction's
requirement depends on that jurisdiction's wording, and few require a specific dwell
duration. Record `stop_duration` as an observable and apply any dwell requirement as a
`legal` benchmark carrying its jurisdiction.

The speed epsilon is not free: at 5 Hz with a 0.05 m measurement, speed uncertainty
near zero is roughly 0.2 to 0.35 m/s, so an epsilon below about 0.3 m/s is measuring
noise. State the epsilon with the result.

### 8.12 Induced evasive response

A neutral representation for cases where one road user's motion is temporally
associated with a defensive response by another.

| Field                                                          | Meaning                                         |
| -------------------------------------------------------------- | ----------------------------------------------- |
| `actor_track_id`, `responder_track_id`                         | Who did what, without implying fault            |
| `candidate_manoeuvre`                                          | The actor motion the response follows           |
| `response_latency`                                             | Time from candidate manoeuvre to response onset |
| `responder_decel`, `responder_lateral_accel`, `responder_jerk` | Response magnitude, each with uncertainty       |
| `min_ttc`, `min_pet`, `min_separation`                         | Proximity during the episode                    |
| `confidence`                                                   | How well-observed both tracks were              |

**Causal attribution is much harder than geometric measurement, and this is an evidence surface
rather than a classifier.** A vehicle braking after a cut-in may be responding to the cut-in,
to a signal change, to a pedestrian, or to nothing observable. The structure records the
temporal association and the magnitudes; it does not assert a cause. The name `InducedResponse`
is deliberately weaker than "caused by".

This connects directly to the traffic-conflict technique's evasive-action criterion, and to the
estimation plan's Phase 8 abnormal-motion evidence surface, which supplies the residual and
model-validity signals that make a sudden response distinguishable from a tracking artefact.

### 8.13 Interaction geometry

| Feature                               | Meaningful for                |
| ------------------------------------- | ----------------------------- |
| `closest_point_of_approach`           | All interaction types         |
| `min_separation` (surface to surface) | All                           |
| `projected_path_intersection`         | Crossing, merging, turning    |
| `conflict_point`, `conflict_angle`    | Crossing, merging, turning    |
| `closing_velocity`                    | Following, opposite-direction |
| `relative_velocity_vector`            | All                           |
| `THW`, `TTC` (longitudinal form)      | **Following only**            |
| `PET`                                 | Crossing, merging, turning    |
| `passing_clearance`                   | Overtaking                    |

**Do not apply the longitudinal TTC formula to arbitrary crossing trajectories.**
`gap / closing_speed` assumes a shared one-dimensional path. For crossing paths the correct
treatment is either a two-dimensional TTC over projected extents or, better for this sensor, PET,
which needs no motion assumption at all. Choosing the wrong formula produces confident numbers that
mean nothing, which is worse than reporting none.

Interaction type is therefore classified **first**, from the conflict angle and relative motion,
and it determines which metrics are computed at all.

## 9. Uncertainty propagation and suppression

Every metric here is a function of estimated quantities, so every metric has an uncertainty. The
rule from the estimation plan applies throughout: **a metric is unavailable rather than falsely
precise when observability is inadequate.**

Uncertainties are taken from the `final` state covariance per track, not from
constants. The illustrative numbers below use a filtered speed sigma of 0.15 m/s and a
position sigma of 0.05 m, which are the estimation plan's Phase 2 targets; the real
values come from the covariance at evaluation time.

### 9.1 Derived suppression rules

| Metric                | Propagation                                                                         | Suppression rule                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ttc`                 | `σ_TTC/TTC = sqrt((σ_gap/gap)² + (σ_Δv/Δv)²)`                                       | **The dominant failure mode.** As closing speed approaches zero, TTC diverges and its uncertainty diverges faster. With `σ_Δv = √2 · σ_v ≈ 0.21 m/s`, a closing speed of 0.5 m/s gives a 42 % relative error. Suppress when `Δv < 3 σ_Δv`, about 0.64 m/s at the illustrative sigma. Report a confidence interval, never a bare value                                                                 |
| `thw`                 | `σ_THW/THW = sqrt((σ_gap/gap)² + (σ_v/v)²)`                                         | Suppress when `speed_F` is below the stop epsilon; THW is undefined at rest, not infinite                                                                                                                                                                                                                                                                                                             |
| `gap`                 | `σ_gap² = σ_sL² + σ_sF² + (σ_LL/2)² + (σ_LF/2)²`                                    | Inherits both vehicles' **length** uncertainty. Suppress when either length belief has fewer observations than the estimation plan's dimension-convergence minimum                                                                                                                                                                                                                                    |
| `passing_clearance`   | `σ_c² = σ_lat² + (σ_Wv/2)² + (σ_Wc/2)²`                                             | **Dominated by extent, not position.** A cyclist is narrow and sparsely sampled: a per-track width sigma of 0.3 m contributes 0.15 m by itself, against a legal discrimination need of about 0.1 m. Therefore **cyclist and pedestrian widths must come from a class prior with a tight sigma, not from a per-track estimate**. This is the single most important uncertainty conclusion in this plan |
| `pet`                 | `σ_PET² = (σ_sA/v_A)² + (σ_sB/v_B)² + (σ_boundary/v)²`                              | Robust: at 0.05 m and 10 m/s the crossing-time sigma is 5 ms, and at pedestrian speeds about 50 ms. The conflict-region boundary definition, not the trajectory, is the larger term. Suppress only when either party's crossing is not fully in view                                                                                                                                                  |
| `accel_long`          | From the state covariance directly, once acceleration is a state                    | Suppress below the estimation plan's minimum temporal support, about 1 s                                                                                                                                                                                                                                                                                                                              |
| `jerk_*`              | Amplified by `1/dt^3` if differenced; from the refined acceleration state otherwise | **Experimental.** Suppress when the passage is shorter than the declared window. Always emit the bandwidth. See 8.2.1                                                                                                                                                                                                                                                                                 |
| `lateral_accel`       | `σ² = (ω σ_v)² + (v σ_ω)²`                                                          | The `v σ_ω` term dominates because yaw rate is weakly observable at 5 Hz. Suppress when the yaw-rate variance exceeds a stated bound                                                                                                                                                                                                                                                                  |
| `stop_position`       | `σ² = σ_s² + σ_pose² + σ_stopline²`                                                 | **Not computable today**: the pipeline runs in sensor coordinates with a nil pose, so `σ_pose` is undefined. Blocked on the site frame                                                                                                                                                                                                                                                                |
| `lateral_offset_lane` | `σ² = σ_lat² + σ_pose² + σ_lane_geometry²`                                          | Same block. The map's own accuracy is a term, and a hand-drawn lane centreline can easily dominate the trajectory error                                                                                                                                                                                                                                                                               |
| Any pairwise metric   | Both tracks contribute                                                              | Suppress when either track is below the quality floor, or when either was coasting rather than observed at the relevant instant                                                                                                                                                                                                                                                                       |

### 9.2 Coasting is not observation

The estimation plan persists a `final` state for frames where the tracker was coasting through an
occlusion. Those states are legitimate trajectory estimates and they are **not** observations. A
pairwise metric evaluated at an instant when either party was coasting must be marked as such, and
an exposure denominator must exclude coasted time. Otherwise a vehicle hidden behind a van for six
frames silently contributes six frames of fictitious following exposure.

Review may show a separate predicted gap with coast age and widening uncertainty. It must not
enter `following_valid_time`, threshold exposure or a production observed-gap series. Reacquisition
does not retrospectively turn the hidden interval into observation, even after smoothing.

### 9.3 A scalar sigma is not always enough

A single Gaussian sigma is adequate for primitives such as speed, separation and position. It is
wrong for several of the metrics that matter most here, and being wrong in a way that
understates the tail is the dangerous direction.

| Metric                                                  | Why a scalar sigma misleads                                                                                                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ttc`                                                   | `gap / closing` is a ratio whose denominator can approach zero. Its distribution is heavy-tailed and asymmetric; a symmetric interval around the point estimate is meaningless near the suppression boundary |
| `pet`                                                   | A difference of two threshold-crossing times, each of which is a first-passage quantity, not a Gaussian sample                                                                                               |
| `min_separation`, `min_speed`, and every other extremum | The minimum of a correlated series. Its distribution is skewed toward the observed value: an extremum estimated from noisy samples is biased low, and symmetric error bars hide that                         |
| `stop_duration`                                         | Time between two threshold crossings, bounded below at zero                                                                                                                                                  |
| Any threshold-crossing time                             | Same                                                                                                                                                                                                         |

The data model must therefore support more than one uncertainty representation, chosen
per metric rather than imposed globally:

| Representation                                                        | Use                                                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `sigma`                                                               | Symmetric, approximately Gaussian primitives                                          |
| `interval` with a stated coverage, for example 5th to 95th percentile | Asymmetric or heavy-tailed quantities                                                 |
| `bounds`, lower and upper                                             | Quantities with a hard physical bound, and lower-bound-only cases                     |
| `method`                                                              | How it was propagated: `analytic`, `linearised`, `sigma_point`, `monte_carlo`         |
| `samples`                                                             | Sample count, when the method is stochastic, so the interval's own precision is known |

**Do not require every metric to use the same representation**, and do not default to
sigma because it is convenient. A metric whose uncertainty is genuinely asymmetric
and is reported as a sigma is misreported.

Sigma-point or Monte Carlo propagation is the honest option for the extrema and the ratios, and it
is affordable: these are per-event computations over a handful of states, not per-frame ones.

### 9.4 Pairwise metrics are not independent

Propagating two tracks' uncertainties as though they were independent is wrong, and it is wrong in
both directions depending on the error source.

| Uncertainty source                         | Independent between tracks?              | Effect on a relative measurement                                                                                                                     |
| ------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Per-track estimation noise                 | Yes, approximately                       | Adds in quadrature, as expected                                                                                                                      |
| Extent belief per track                    | Yes                                      | Adds; dominates clearance, per 9.1                                                                                                                   |
| Sensor pose and site calibration           | **No: common mode**                      | Largely **cancels** in a relative measurement, so treating it as independent overstates the uncertainty                                              |
| Timestamp alignment between the two states | **No: common mode**, but does not cancel | A shared timing error moves both objects along their own paths, so it survives as a separation error proportional to relative speed                  |
| Road-surface and map geometry              | **No: common mode**                      | Cancels for separation between two users on the same surface; does not cancel across a surface discontinuity, which is exactly the intersection case |

Two consequences worth stating plainly. Passing clearance benefits from cancellation: both parties
are localised against the same sensor pose, so a pose error moves both together and largely drops
out of their separation. PET does not benefit in the same way, because it is a difference of times
rather than of positions, and a timestamp error enters directly.

Three uncertainty scopes are therefore tracked separately rather than summed into one number:

```text
track_local      per-track estimation and extent uncertainty
shared_sensor    sensor pose, site calibration, timestamp alignment
shared_geometry  road-surface and map geometry
```

**The first increment does not need to implement the cancellation.** It needs to avoid making
independence irreversible: the three scopes are carried separately in the data model from the
start, and the first implementation may simply sum them. Retrofitting a scope distinction after
metrics have shipped with a single opaque sigma is the expensive path.

## 10. Data model

### 10.1 Roadway context does not exist yet, including the speed limit

An inspection finding that gates most `legal` benchmarks: **there is no posted speed limit anywhere
in the schema.** The `site` table carries latitude, longitude, bounding box, map SVG and map angle,
but no limit. The only speed limit in the codebase is a per-request report parameter,
`ReportConfig.SpeedLimit`, supplied to `POST /api/generate_report`
([internal/report/config.go](../../internal/report/config.go)).

That is adequate for printing a number on a PDF and inadequate for compliance analytics, because a
limit has an effective date range and a report must be reproducible against the limit that applied
at the time. Nor is one limit per site, or per site configuration period, enough: a street can
change limit at a sign inside the sensor's view, by direction and by time of day, and a limit is
signed in mph or km/h depending on the jurisdiction. A first attempt that added the limit to
`site_config_periods` was withdrawn for those reasons. Limits will attach to the vector scene's
road geometry, split at their signs, per the
[posted speed limits plan](posted-speed-limits-plan.md), and every `legal` speed benchmark waits
for that.

The remaining roadway context, lane centrelines, stop lines, crossings and conflict regions,
belongs to [lidar-l7-scene-plan](lidar-l7-scene-plan.md) and is the reason Phase 7 exists.

### 10.2 Proposed field contracts

Adapted to repository conventions rather than copied: track identifiers are **strings**
(`trk_<uuid>`, per `TrackedObject.TrackID`), not integers; timestamps are `TSUnixNanos int64`;
analytics uses `float64`; JSON tags are snake case.

Sprint 0.5.2.3 implements the uncertainty, scope, provenance, measurement, outcome and passage
identity rows, and the propagation-method and observation-support vocabularies, as Go contracts in
`internal/lidar/l8behaviour/`. The interaction identity/time and results rows and the exposure
window are implemented for following encounters and persisted (Section 10.3): the interaction type
and exposure kind vocabularies register only what a method produces (`following`,
`valid_following`), and an observation basis (`observed`, `predicted_only`) is added so that
predicted-only time is stored apart from opportunity. The interaction classification and geometry
rows and the passage-evidence row remain proposals; there is no API yet. Numeric measurements,
categorical outcomes, support state, and provenance remain distinct.

| Record                     | Fields                                                                                                                  | Contract                                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Uncertainty                | `kind`, `sigma`, `lower`, `upper`, `coverage`, `method`, `samples`                                                      | Kind is none, symmetric sigma, coverage interval, or hard bounds. Optional endpoints are absent when unknown, not zero |
| Uncertainty scope          | `track_local`, `shared_sensor`, `shared_geometry`                                                                       | Preserve separate contributions so common-mode cancellation is not guessed from a total sigma                          |
| Version provenance         | `estimate_stage`, `estimator_id`, `obs_model_id`, `method_id`, `geometry_id`, `param_hash`                              | Production uses final estimates; keep estimator, observation, behaviour/threshold, and map versions distinct           |
| Input provenance           | `contributing_track_ids`, `first_unix_nanos`, `last_unix_nanos`, `observed_frames`, `coasted_frames`, `planar_fallback` | Record exactly which evidence and fallback contributed                                                                 |
| Numeric measurement        | `name`, `value`, `unit`, `uncertainty`, `suppressed`, `reason`                                                          | Either a meaningful value or suppression with a closed-vocabulary reason; never a misleading zero                      |
| Numeric context            | `benchmark`, `percentile`, `opportunity_seconds`, `provenance`                                                          | Benchmark/percentile may be absent; rate denominators count observed support only                                      |
| Categorical outcome        | `name`, `value`, `confidence`, `derived_from`, `threshold_set`, `suppressed`, `reason`, `provenance`                    | Retain the numeric evidence. Category confidence is not measurement uncertainty                                        |
| Passage identity/class     | `track_id`, `site_id`, `sensor_id`, `motion_class`, `class_label`, `class_confidence`                                   | One road user traversing one site, not a driver profile; class confidence gates applicability                          |
| Passage evidence           | `start_unix_nanos`, `end_unix_nanos`, `observed_path_metres`, `support_seconds`, `measurements`, `outcomes`             | Store duration by support state alongside all results                                                                  |
| Interaction classification | `posterior`, `map`, `confidence`, `conflict_angle_rad`, `path_overlap`, `relative_speed_mps`                            | Retain class uncertainty and optional classification evidence, not only the winning label                              |
| Interaction identity/time  | `event_id`, `primary_track_id`, `secondary_track_id`, `start_unix_nanos`, `end_unix_nanos`                              | Primary/secondary name geometric roles, never fault                                                                    |
| Interaction geometry       | `conflict_x`, `conflict_y`, `conflict_angle_rad`, `conflict_from_map`, `surface_continuous`                             | Distinguish a mapped region from intersecting observed paths; retain grade-discontinuity status                        |
| Interaction results        | `classification`, `measurements`, `outcomes`, `worst_support`                                                           | Record the worst support state of either party during the interval                                                     |
| Exposure window            | `track_id`, `kind`, `seconds`, `start_unix_nanos`, `end_unix_nanos`                                                     | Explicit opportunity denominator; count observed seconds only                                                          |

| Vocabulary          | Allowed meanings                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| Propagation method  | Analytic, linearised, sigma-point, or Monte Carlo; sampled methods record sample count                        |
| Observation support | Observed, coasted, occluded-inferred, missed-unknown, cluster-merged, cluster-split, or outside field of view |
| Interaction type    | Following, crossing, merging, overtaking, or opposing, with a distribution over candidates                    |
| Exposure kind       | Free-flow, valid following, yielding opportunity, or overtaking                                               |

The proposed package is `internal/lidar/l8behaviour/`. Track IDs remain strings; capture timestamps
remain signed 64-bit nanoseconds; numerical analytics uses double precision. Payload names above
retain the intended snake-case wire contract without fixing a premature implementation layout.

Five departures from the sketch in the brief, each deliberate.

**Track identifiers are strings.** `TrackedObject.TrackID` is `trk_<uuid>`. An `int64` here would
not compile against the existing tracker.

**Numeric and categorical results are different types.** Forcing "rolling stop" through
a `float64` would be exactly the opaque enum-to-number encoding this plan exists to
avoid. `BehaviourOutcome` keeps a reference to the measurements it was derived from, so
the evidence survives the categorisation.

**Uncertainty is a struct, not a float.** Ratios and extrema are not symmetric, and the three
uncertainty scopes are carried separately from the start so that common-mode cancellation is a
later refinement rather than a migration.

**Benchmark is a struct, not an ID string.** A legal benchmark needs a jurisdiction and an
effective date; a research threshold needs a citation; a distribution needs its stratification.
Flattening them loses exactly the provenance this plan exists to preserve.

**Interaction type carries a posterior.** It gates which metrics are computed at all, and an
ambiguous classification suppresses rather than picks the argmax.

### 10.3 Persistence

| Table                      | Content                                            | Notes                                                                                                             |
| -------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `lidar_passage_summaries`  | One row per track per estimator version            | Keyed `(track_id, estimator_id)`; metrics as a JSON column, following the schema's existing JSON-first convention |
| `lidar_interaction_events` | One row per pairwise encounter                     | Indexed on both track ids and on `type`                                                                           |
| `lidar_exposure_windows`   | Opportunity denominators                           | Separate so a rate can be recomputed without re-running the pipeline                                              |
| Posted speed limits        | Limit segments on the vector scene's road geometry | Not `site_config_periods`; see 10.1 and the [posted speed limits plan](posted-speed-limits-plan.md)               |

Behaviour output is derived data and must be reproducible from the persisted final estimates. It
therefore carries `estimator_id` and `param_hash`, and a change to either invalidates the derived
rows rather than silently mixing versions.

**Status (sprint 0.5.2.3).** `lidar_interaction_events` and `lidar_exposure_windows` are built for
following encounters, with a third table, `lidar_interaction_instants`, for each encounter's
per-instant evidence; `lidar_passage_summaries` and the `site_config_periods` columns are not.
The schema is JSON-first: each row's payload is the `l8behaviour` record, and generated columns
index the source, interaction type, both track ids, the version and, per instant or window, the
observation basis.

- **Events.** One row per pairwise encounter per version: the pair in geometric roles (primary is
  the follower, secondary the leader), the capture interval, the whole version provenance
  (estimate stage, estimator, observation model, method id with its parameter hash, geometry and
  estimator parameter hash), input provenance, worst support of either party, the measurements and
  any review-only provisional block keyed by registry metric id, and the accounting with its
  suppressions keyed by reason token.
- **Instants.** Every follower instant of the encounter: role, both parties' support, validity and
  every reason in precedence order, the leader's trailing and the follower's leading physical
  endpoint with its source, support, convergence and both extents' provenance, and the supported
  spatial gap and net time gap with their one-sigma, keyed by metric id. A suppressed value is
  absent, never zero.
- **Windows.** Maximal contiguous runs of valid following time and of predicted-only time, with
  the band time inside each observed run, so a rate over any set of encounters is recomputed from
  observed windows alone.
- **Predicted-only time.** An instant or window is `observed` only when both parties were
  observed. A `predicted_only` instant carries the review-only predicted gap with its coast age and
  nothing else, is never valid (a schema CHECK refuses it), and its windows never enter a
  denominator.
- **Versions.** An event's id digests its source, type, pair and every version axis, so
  regeneration writes new rows beside the old and never over them. Re-writing identical content is
  a no-op; different content under an existing id is refused. Readers select exactly one version,
  and a production reader asks for stage `final`, so fixed-lag rows never reach it. Superseded
  versions are removed whole.
- **Consistency.** Records are validated before a write and after a read: the instants must add up
  to the event's accounting and imply exactly its windows, so a stored summary cannot disagree with
  the evidence under it.

### 10.4 First headway report

Delivery is deliberately staged so report plumbing does not wait for estimator research:

1. **Sprint 0.5.2.3 oracle:** render a complete report from analytical two-body trajectories whose
   bumpers, gap and time gap are known. This pins equations, names, provenance, suppression and
   aggregation through the real output path.
2. **Sprint 0.5.2.4 provisional vertical slice:** feed persisted estimator output through local path
   pairing, interaction persistence and the same renderer. Mark every field result provisional;
   this proves integration and exposes missing evidence without claiming physical accuracy.
3. **Sprint 0.5.2.4 field promotion:** score held-out annotated following encounters and publish endpoint
   error, gap error, uncertainty coverage, supported opportunity, suppression and failure cases.
   Remove the provisional label only after G-GEO-1, G-UNC-1, G-SMO-1 and the metric gate pass.

**Status (sprint 0.5.2.3).** Stage 1 is delivered. `velocity report headway --oracle` runs every
frozen encounter scenario through `AnalyseFollowing` and renders the headway report contract
through Go SVG charts, a Typst template and the PDF and source-archive path the radar report uses;
see the [headway report oracle](../lidar/operations/headway-report-oracle.md). The status
(`synthetic_oracle`, `provisional`, or the reserved `promoted`) is a closed vocabulary that refuses
to serialise unset, is printed on every page and chart, and is tied to the trajectories' source:
fixture trajectories must be a synthetic oracle, and `promoted` is refused. Rows read a final
encounter's measurements and a non-final encounter's provisional block, and say which. Encounters
are pooled only within one version group (stage, estimator, observation model, parameter hash and
method with its parameter hash), which splits the oracle into two groups because the ambiguous
scenario has its own grouping bound. The time-weighted net-time-gap distribution shows every
suppressed second beside the valid time, summing to the accounted time exactly. Golden files pin
the data and charts, and report-side tests require every printed name to be registered, forbid
verdict language, and hold every stated scenario value to the printed one.

**Status (sprint 0.5.2.4).** Stage 2 is delivered;
`velocity report headway --db <evidence.db> --source <id> [--stage final|fixed_lag|online]` runs
it, and `--solid-bodies` reads the solid bodies instead of the point estimates (see the
[provisional field run](../lidar/operations/headway-report-oracle.md#provisional-field-run)).
One run selects exactly one version of the persisted estimates at the requested stage, builds
trajectories from its rows, runs `AnalyseFollowing` under the scenarios' uncalibrated bounds,
stores every encounter write-once through the interaction store, and renders the same analysis
labelled `provisional`. The report is always rebuilt from the persisted estimates, per Section
10.3's reproducibility rule, and never read back from the stored interactions, which hold neither
the fitted path nor the follower timelines; the write-once insert and a check that the store holds
at that version exactly the events the run produced tie the two. A second run writes nothing and
builds an identical data file. The status refuses `promoted`, and field data cannot be labelled a
synthetic oracle. The contract is now `headway_report_v2`: its data file passes the registry's
surface audit, which renamed the spatial gap series from the alias `gap` to `spatial_gap`.

A persisted estimate carries pose, velocity and covariance and nothing of the solid body, so its
sample has no heading, extent or class, and follows the reference of the geometry that entered the
filter: a cluster medoid under the production `medoid_v0` model and the centre of the visible box
(`visible_obb_centre`) under the `obb_centre_v1` candidate. Neither is a place on the body at any
stage, so on kirk0 no follower path is fitted from point estimates and there is no encounter.
Before #618 the OBB centre was read as the body centre, and 13 to 16 of 62 paths fitted with none
of their time valid.

With `--solid-bodies` the run reads `lidar_track_solid_bodies` (migration 000052, with support
detail from 000053), which a replay under `-experiment solid_body` files beside each online
estimate: a body-centre reference after a near-edge fix, heading, extents, class and support. On
kirk0 7 of 60 follower paths fit and 3 encounters are found, 2.6 s accounted and none valid. Only
3 of 60 tracks end classed as rigid vehicles, and a fifth of samples are on the body centre, so
class evidence and near-edge coverage are what stand between this and a field value. Stage 3
remains, and the refined stages have no solid body.

The first field report is limited to independently reviewed rigid-vehicle pairs, or pairs whose
existing class evidence clears the declared applicability gate. It does not wait for the broader
classifier-feature and scorecard programme. Automatic inclusion of unreviewed uncertain classes
does wait for calibrated class evidence; a cyclist, pedestrian or `dynamic` label is suppressed
rather than quietly treated as a car. Their solid-body trajectories remain in scope for continuity
and trail validation even when the vehicle-following metric does not apply.

For each following encounter, show the two tracks, directed path, endpoint estimates, spatial gap,
net time gap, valid following time, duration below each named band, uncertainty and suppression
history. Aggregate only supported encounter values, with their sample count and opportunity
denominator; never substitute zero for suppressed time. Link each result to its estimate, geometry
and method versions so regeneration can replace stale derived rows cleanly.

The report may display a predicted-only gap for review, clearly separated with coast age and
uncertainty. That series is excluded from exposure and aggregate distributions. Threshold bands
remain descriptive bins, not a tailgating verdict or a universal safety standard. Prometheus
export is not a delivery dependency; canonical registry names across storage, API and report are.

**Status (sprint 0.5.2.4).** The scene distribution and its API are built over persisted
encounters; the report's provisional slice and field promotion are not.

- **Distribution.** `AggregateFollowing` in
  [distribution.go](../../internal/lidar/l8behaviour/distribution.go) pools one version group's
  stored encounters (`following_distribution_v1`). An encounter's values come from its production
  block when final and its provisional block otherwise. Only encounters whose band exposure is
  supported fill the time-weighted net time gap (0.25 s bins to 3 s) and spatial gap (2 m bins to
  40 m) histograms. Every other accounted second stands beside them under its reason, with its
  predicted-only part, so the bins and the excluded time add up to the accounted denominator.
- **Uncertainty.** Each bin carries the time wholly inside it at one sigma and the time that
  reaches it, from the stored per-instant sigma. Per-encounter minimum and median keep their stored
  Monte Carlo intervals; no pooled minimum or median is derived, because the per-encounter draws do
  not give its interval.
- **Scene to source.** A scene stores its capture window, not the analysis source. The source id
  digests the replay case, capture paths, capture digests and extractor, none of which a scene
  keeps. The API reads sources with encounters **overlapping** the scene's window, and lists
  several rather than merging them. An encounter crossing either edge is **clipped** to the
  window: rebuilt from its instants captured in the half-open window `[start, end)`, so adjacent
  windows partition an encounter's time exactly, with its accounting, exposure windows and every
  measurement recomputed by the encounter method under its own Monte Carlo seed. Whole instants
  are kept rather than their intervals intersected: each edge errs by under one frame interval,
  and the two edges cancel on average. A clipped piece with less valid time than the minimum
  opportunity has its band durations suppressed as `insufficient_observation`, so its time is
  counted under that reason rather than in the bins. Clipping runs only when the field run's parameters hash to the
  encounter's method id and recomputing the whole encounter reproduces its stored record exactly;
  an encounter that fails either check is left out and named in `unclipped_event_ids`, never
  served with a minimum or interval from outside the window. Explicit source/run binding remains
  in the [sprint plan](lidar-052-mvp-sprint-plan.md#s5-and-s7-one-explainable-measurement-population).
- **API and chart.** `GET /api/scenes/<id>/headway` serves the distribution and a summary row per
  encounter; its default is the newest final-stage version, and it never falls back to a less
  final stage. `/api/charts/histogram?kind=headway&scene=<id>` draws the same distribution as SVG
  for the scene page (D-11, D-17). Every served payload passes `AuditSurfaceJSON`, carries a
  status that is `provisional` or `synthetic_oracle` and never promoted, and is tested free of
  verdict words.

The [mixed-rate report validation](../lidar/operations/headway-mixed-rate-validation.md)
checks the two time denominators, and records the source identity and interval policy still
needed to compose wider-period reports without double-counting.

## 11. Evaluation datasets

The implemented `ScoreHeldOut` harness (`following_heldout_scoring_v2`) pins its bounds and its
reference set by name and content digest, fails a report whose unmatched or unscorable share
exceeds its bound, and counts a stratum's evidence in distinct encounters as well as frames. It
does not enforce disjoint splits, expected strata or reference uncertainty, and it cannot check
leader choice. Its bounds are tested on point estimates, and its unmatched share is pooled and is
not a miss rate; the
[R6 status](../lidar/operations/0.5.2-sprint-review.md#r6-the-held-out-gap-scorer-is-a-component-not-a-complete-promotion-gate)
gives the review's numbers and the fixes, which need an interval-based verdict and leader truth.
The
[following promotion work](lidar-052-mvp-sprint-plan.md#evidence-and-promotion-ledger) must add
those checks and independent leader/no-leader truth. Mask centres can support detection/identity
evaluation; they do not certify the physical ends of partially visible bodies.

What each source can and cannot validate. Claiming validation from a dataset lacking the
necessary signal is the failure mode to avoid.

| Source                                                                                                                                                                                                                                                                            | Can validate                                                                                                                                                                                                                                                                                                        | Cannot validate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| velocity.report **synthetic corpus** (estimation plan Section 16.3)                                                                                                                                                                                                               | Exact numerical correctness of every equation: THW, TTC, PET, DRAC, clearance, against analytically known trajectories                                                                                                                                                                                              | Anything about real behaviour distributions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| velocity.report **soma static captures**                                                                                                                                                                                                                                          | Real static-sensor observability: how often both parties of an interaction are actually in view, fragmentation rates, achievable passage lengths                                                                                                                                                                    | Behavioural norms; one site, one afternoon                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| velocity.report **local field data**                                                                                                                                                                                                                                              | Local distributions, the `local_distribution` benchmark itself, and whether a metric is computable at production rates                                                                                                                                                                                              | External comparability                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **SHRP2 NDS** ([DOT HS 812 858](https://rosap.ntl.bts.gov/view/dot/44242/dot_44242_DS1.pdf))                                                                                                                                                                                      | The free-flow-opportunity method, and naturalistic speeding distributions with a real opportunity denominator                                                                                                                                                                                                       | Roadside geometry, interactions, clearance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **NHTSA 100-Car** ([DOT HS 810 593](https://www.nhtsa.gov/sites/nhtsa.gov/files/100carmain.pdf))                                                                                                                                                                                  | Naturalistic following and the event taxonomy of crashes, near-crashes and incidents                                                                                                                                                                                                                                | A headway safety threshold, which it does not establish                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **highD** ([arXiv:1810.05642](https://arxiv.org/abs/1810.05642))                                                                                                                                                                                                                  | Freeway following, lane changes, gap acceptance, from an overhead view with good geometry                                                                                                                                                                                                                           | Urban, low-speed, VRU, intersection behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **inD** ([arXiv:1911.07602](https://arxiv.org/abs/1911.07602))                                                                                                                                                                                                                    | Urban intersections including pedestrians and cyclists: the closest external analogue to our deployment                                                                                                                                                                                                             | German road design and rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **rounD** ([ITSC 2020](https://doi.org/10.1109/ITSC45102.2020.9294728))                                                                                                                                                                                                           | Roundabout interactions and gap acceptance                                                                                                                                                                                                                                                                          | Non-roundabout geometry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **openDD** ([arXiv:2007.08463](https://arxiv.org/html/2007.08463))                                                                                                                                                                                                                | Large-scale roundabout trajectories with HD maps                                                                                                                                                                                                                                                                    | Same                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Waymo Open Motion**                                                                                                                                                                                                                                                             | Geometry and interaction structure at scale                                                                                                                                                                                                                                                                         | **Not a normative human-driving baseline**: it is collected around an autonomous vehicle whose presence and behaviour influence the surrounding traffic (human followers keep shorter gross headways behind automated leaders, measured mainly on Lyft data from 2019–2020; in the Waymo Open Dataset, a different dataset from this one, the difference was not significant: [Chu et al. 2026](https://doi.org/10.1038/s44172-026-00793-3). The same Lyft data attribute much of the difference to observation bias, namely the mix of following states and the uniformity of a single automated fleet: [Jiao et al. 2024](https://doi.org/10.1016/j.trc.2024.104673); [briefing](../lidar/operations/brief/research-briefing-2026-10-19.md)), and it is sampled for interest rather than representativeness |
| **FMCSA Mississippi LiDAR headway enforcement** ([project page](https://www.fmcsa.dot.gov/research-and-analysis/use-lidar-based-measurements-headway-gap-detecting-enforcing-and-preventing); [briefing](../lidar/operations/brief/fixed-sensor-research-briefing-2026-10-09.md)) | Whether objective following measurements, handheld and officer-targeted, change following-too-closely enforcement and rear-end crash counts in one state; a calibration protocol for a handheld clearance measurement, if its report publishes one                                                                  | Per-observation accuracy of a roadside sensor, any band or threshold, or the distribution of following at a site: its observations are chosen by officers and its outcomes are citations and crashes; no report is published yet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **R-LiViT** ([arXiv:2503.17122](https://arxiv.org/abs/2503.17122); [briefing](../lidar/operations/brief/research-briefing-2025-01-to-2026-10.md))                                                                                                                                 | Roadside observability of pedestrian and cyclist interactions from a pole-mounted view at urban intersections, day and night, with per-object identities: how often both parties stay in view and how identity survives occlusion from a vantage like ours; detection and identity continuity against public labels | Any metric's physical value, the ends of partially visible bodies, or this sensor's beam pattern, since the recording sensor is unstated; three German intersections are not a residential street                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **HetroD** ([arXiv:2602.03447](https://arxiv.org/abs/2602.03447); [briefing](../lidar/operations/brief/research-briefing-2025-01-to-2026-10.md))                                                                                                                                  | Interaction geometry and gap acceptance where 70% of road users are pedestrians, cyclists and motorcyclists, with HD maps and signal states: the equations of Sections 8.6 to 8.10 against trajectories where crossing and merging are dense                                                                        | Roadside occlusion and observability, for the reason the drone note below gives; six Taiwanese intersections are a different population from a North American residential street; free for non-commercial use only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

The drone datasets deserve a specific note. They are recorded from overhead with near-uniform
visibility, which means their occlusion and observability characteristics are _better_ than ours.
They are excellent for validating that an equation is implemented correctly and for external
distributions. They are poor for predicting what fraction of interactions our sensor will actually
observe, which is what the soma captures are for.

## 12. Roadmap

### 12.1 Engineering dependencies and product priority

Engineering dependency order and product priority are not the same list, and conflating them lets
implementation convenience masquerade as importance.

| Engineering dependency                                                          | Delivery outcome                                                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Analytical pair fixtures and the real report output path                        | Sprint 0.5.2.3: visible, synthetic headway oracle while estimator work proceeds                         |
| Independent evidence, corrected body anchors and temporal extent                | Sprints 0.5.2.0-0.5.2.1: geometry that can support unseen bumper estimates                              |
| Decoupled evidence, corrected association, calibrated uncertainty and smoothing | Sprint 0.5.2.2: one versioned final trajectory with explicit observation support and revisable identity |
| Local path pairing, persistence and provisional field output                    | Sprint 0.5.2.4: end-to-end report with accuracy claims explicitly withheld                              |
| Held-out physical validation and supported exposure                             | Sprint 0.5.2.4: promote bumper-to-bumper gap and net time gap in field reports                          |
| Additional interaction geometry and context                                     | v0.5.4: passing clearance and PET; later: yielding and intersection/stop behaviour                      |

Pull the Phase 6A support/speed contracts and Phase 6B following slice forward together.
Acceleration, braking, jerk and all other Phase 6A features need not ship before following.
Stable trails and following share an estimator, but a pleasing trail does not prove either
bumper position or pair validity. Both need their own held-out acceptance evidence.
Roadway planners and complex interaction prediction remain v1.0+; measured following does not
depend on predicting what either road user intends to do.

### 12.2 Gating

Development and emission are gated differently, per 2.1.

|                                                                                                                            | Gate                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Building and testing any phase below against synthetic trajectories, fixture `EstimatedState` streams or external datasets | **None.** All phases may begin now                                                                        |
| Emitting a production result from live or replayed LiDAR tracks                                                            | **G-SMO-1**, plus the phase's own acceptance criteria and the per-metric applicability rules in Section 7 |

### Phase 6A: single-track kinematics

External-reference preparation: the [Madrid v2 smoke test](../research/2026-11-27-madrid-kinematics-smoke.md)
compares position-derived and CAN speed on one drive; it does not satisfy physical validation.

**Goal.** Passage-level speed, acceleration, braking, curvature,
and stop behaviour that needs no map.

**Delivery.** The support/speed contracts subset lands at v0.5.3 alongside following. The
remainder (passage speed, acceleration, braking) is scheduled at v0.5.4, feeding the behaviour
label pipeline's speed-profile analyser directly.

**Inputs.** `final` estimates with covariance, or a fixture
stream during development. No roadway context.

**Files.** New `internal/lidar/l8behaviour/`; `Measurement`, `PassageSummary`, `ExposureWindow`;
migration for `lidar_passage_summaries` and `lidar_exposure_windows`.

**Tests.** Every metric against synthetic trajectories with analytically known values.
Suppression assertions: jerk refused below the window, THW refused at rest,
acceleration refused below temporal support.

**Offline dataset.** Synthetic corpus for correctness; soma captures
for observability and computability rates.

**Acceptance.** Each metric reproduces synthetic ground truth within a stated tolerance and carries
a sigma. Jerk emits its bandwidth or nothing. Passage summaries computed for a full soma replay
with a published rate of suppressed metrics per class.

**Suppression conditions.** Passage shorter than the metric's minimum support; coasted fraction
above a stated bound; track quality below floor.

**Status (sprint 0.5.2.3).** The contract subset is implemented in `internal/lidar/l8behaviour/`:
the trajectory sample (pose with 4x4 covariance, heading and extent beliefs with provenance and
convergence, support state, estimate stage, estimation state), passage identity and class, duration
by support state, the class-applicability table, the production-emission guard (final, established
and observed, or review-only with a reason), and the closed vocabularies, whose registry rows are
enforced by tests. A thin adapter reads `l5tracks.SolidBodyEstimate` and never infers `final`.
Sprint 0.5.2.4 adds the `final`-stage trajectory source: `TrajectoriesFromEstimates` reads one
version of persisted estimates, online, fixed-lag or the smoother's final rows, taking the stage
from the row, the only place a sample is `final`. A row carries pose, velocity and covariance and
nothing else, so its samples have no heading, extent or class. Remaining: `PassageSummary`,
`ExposureWindow` and their migrations, passage speed metrics, a class confidence gate
(applicability currently gates on motion class alone), and reading the persisted solid bodies,
which carry class, heading and extent beliefs beside each online estimate, into the trajectory
source; without them no persisted sample can place a physical endpoint.

### Phase 6B: pairwise interactions

**Goal.** Gap, headway, TTC, DRAC, closest approach, and PET from
trajectory-derived conflict points.

**First delivery.** Sprint 0.5.2.3 pins the following equations and report output with an
analytical oracle, then implements following classification, local path/ordering and persistence.
Sprint 0.5.2.4 renders the distribution on the scenes dashboard and promotes physical endpoint gap,
net time gap and exposure after held-out validation. PET and passing clearance are the v0.5.4
follow-on, reusing the same conflict-detector and shared-path machinery; TTC, DRAC, closest
approach and cross-class interaction classification remain later slices, and their combined
acceptance criteria below do not block either gate.

**Inputs.** The relevant Phase 6A support/speed contracts, not every derivative metric.
Interaction classification. No map required, which is the notable result:
PET works from observed path intersections.

**Files.** `l8behaviour/interaction.go`; `InteractionEvent`;
migration for `lidar_interaction_events`.

**Tests.** Two-body synthetic scenarios with analytic answers for each interaction type. Explicit
negative tests that the longitudinal TTC formula is **not** applied to crossing pairs.

**Offline dataset.** Synthetic for correctness; highD for following and lane changes; inD for urban
crossing interactions; soma for how often both parties are simultaneously observable.

**Acceptance.** Interaction type classified before metric computation, with a published confusion
matrix on synthetic data. TTC suppressed below the closing speed floor in at least the fraction the
uncertainty model predicts. PET uncertainty within the derived bound.

**Status (sprint 0.5.2.3).** The pointwise following slice is implemented: registered metric ids
(see the [metrics registry](../platform/architecture/metrics-registry.md#following-metrics)),
physical endpoints projected onto a `PathFrame` with anchor offsets, oblique headings and
linearised uncertainty, spatial gap, net time gap with its speed floor, the supplemental
observed-surface gap, the review-only predicted gap, per-instant supported opportunity and
precedence-ordered suppression.
Eight frozen analytic fixtures cover known lengths, offset anchors, an oblique heading, partial
views, standstill, occlusion, an ambiguous pair and a lane-adjacent distractor; their literals were
computed independently of the package. Standstill is treated as constrained time (Section 6, rule
2): its spatial gap is valid, but it is not following opportunity.

The encounter slice is implemented on top of it, as versioned methods whose ids and parameters are
listed in the [pipeline reference](../lidar/architecture/lidar-pipeline-reference.md#behaviour-following-methods).
The local path (Section 8.3's "deliberately local" path) is fitted per follower over its own
passage from observed, moving evidence, groups same-path tracks, and refuses weak support, forks,
merges, crossings, reversals and lateral incompatibility with a registered path condition rather
than fitting through them. Leader choice takes the nearest credible body and suppresses
`ambiguous_leader` under a declared separability rule, and `no_common_path` when the nearest body
is not on the path. Encounter aggregation reports valid following time over observed support,
time below each band and its rate with a minimum-opportunity rule, the minimum and median of the
gap and time-gap series with Monte Carlo intervals, unobserved time, a review-only predicted
series, and suppression counts by reason; a non-final encounter carries its values only in a
review-labelled block. Ten multi-frame scenarios with hand-computed answers cover the approach
across all bands, occlusion, standstill, a distractor, an ambiguous pair, a partial view, a fork, a
reversal, a crossing and sparse support. The held-out scoring harness (endpoint and gap error,
interval coverage, strata by class, range, face aspect and support, bounds pinned by hash) is
built and exercised on the scenarios with known perturbations; on a 150 m curve it finds the
closed-form endpoint overstating the gap by about 2 cm, well inside its sigma.

Following encounters are persisted (Section 10.3), keyed by registry metric id, with
predicted-only time stored apart from observed opportunity and every stored name checked against
the registry. The report oracle and the provisional field run over persisted estimator output are
delivered (Section 10.4), and a scene's encounters are pooled into a headway distribution and
served, with an SVG chart on the scene page (Section 10.4). On kirk0 the field run finds pairs and
publishes nothing, because persisted estimates carry no class, heading or extent. Remaining:
storing the directed path's geometry, which events reference by id only; reading the persisted
solid bodies' class, heading and extent beliefs into the field run, so a field instant can be
evaluated at all; calibration of
every fixture-valued bound, the speed floor, corridor, grouping bound and common-mode fraction
first; a per-follower total of valid following time across leaders; and the held-out physical
validation run itself, which needs independently annotated references, a scoring plan pinned
before scoring, and the gates G-GEO-1, G-UNC-1 and G-SMO-1.

**Suppression conditions.** Either party coasting; either party's extent belief
unconverged; closing speed below `3 σ_Δv`.

### Phase 6C: empirical-path behaviour

**Goal.** Dominant-path extraction, deviation from it, oscillation, and the local distributions
that make `local_distribution` benchmarks possible.

The minimal directed path used for the v0.5.3 following slice is a Phase 6B dependency and does not wait for
this phase. Phase 6C owns durable population paths, deviation metrics and stratified distributions,
not the bounded encounter-local projection needed to order a simple following pair. That projection
is implemented as `internal/lidar/l8behaviour/localpath.go`, so this phase's own file keeps the
name `path.go` free.

**Inputs.** Weeks of Phase 6A output. Still no map.

**Files.** `l8behaviour/path.go`; local distribution store with stratification by site,
direction, hour, class and traffic state.

**Tests.** Dominant path recovered from synthetic traffic with known lane geometry, and shown to
differ from the true centreline when the synthetic population is deliberately offset.

**Acceptance.** Percentile queries answerable with a stated minimum sample size per stratum, below
which a percentile is suppressed rather than reported.

**Suppression conditions.** Fewer than a stated number of passages in the stratum.

### Phase 7: roadway-context metrics

**Goal.** Speed-limit compliance, lane-relative position, stop-line compliance, lane changes with
target-lane gaps, intersection movement.

**Inputs.** Site frame, per
[lidar-static-pose-alignment-plan](lidar-static-pose-alignment-plan.md). Roadway
geometry, per [lidar-l7-scene-plan](lidar-l7-scene-plan.md). Posted limits on that geometry,
per the [posted speed limits plan](posted-speed-limits-plan.md).

**Acceptance.** Every `legal` benchmark carries its jurisdiction and effective date. Lane-relative
metrics propagate map uncertainty and suppress when the map term dominates the trajectory term.

**Suppression conditions.** No active site pose; no geometry for the
region traversed; map accuracy unstated.

### Phase 7/8: vulnerable-road-user and conflict analytics

**Goal.** Cyclist passing clearance, yielding, PET against named conflict regions, conflict angle,
and the induced-response evidence surface.

**Inputs.** Phase 6B, Phase 7 geometry, class priors for VRU extents per Section 9.1, and the
estimation plan's Phase 8 abnormal-motion evidence.

**Acceptance.** Passing clearance sigma below 0.1 m for the class-prior width model, verified
against synthetic scenes with known geometry. Yield outcomes distinguished on labelled real
encounters. `InducedResponse` emits association and magnitude, never causation.

**Suppression conditions.** VRU class uncertain; either party partially observed at closest
approach; clearance sigma above the legal discrimination need.

## 13. Open research questions

| #   | Question                                                                                                                 | Why it is unresolved                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | How often are **both** parties of an interaction simultaneously well-observed at a real roadside site?                   | This determines whether Phase 6B is a headline capability or a rare event. Measurable today from the soma captures; nothing else in this plan matters as much. Proposed as [l8fol0001](../../data/experiments/l8fol/l8fol0001.md) on the corpus's first segments, October 18, 2026                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| B2  | What is the achievable sigma on cyclist width from a class prior, and is 0.1 m reachable?                                | Passing clearance, the strongest use case, depends entirely on it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| B3  | Is a trajectory-derived conflict point stable enough across encounters to aggregate PET without a map?                   | Decides whether PET is genuinely Phase 6B or effectively Phase 7                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| B4  | What is the right free-flow definition for a short roadside window?                                                      | SHRP2's free-flow episodes are defined over trips. A ten-second window needs its own defensible definition, and getting it wrong invalidates every speeding exposure metric                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| B5  | Can interaction type be classified reliably at 5 Hz from conflict angle and relative motion?                             | Everything in 6B is gated on classifying first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| B6  | Do local distributions stabilise at achievable sample sizes per stratum?                                                 | Stratifying by site, direction, hour, class and traffic state multiplies quickly; the minimum viable stratification is unknown                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| B7  | What dwell duration, if any, does the deployment jurisdiction require for a legal stop?                                  | Determines whether `stop_duration` carries a `legal` benchmark at all                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| B8  | Does the SSAM PET default of 5 s appear in the primary user manual?                                                      | **Answered** October 12, 2026: yes: the Configuration tab of a new case file shows maximum PET 5.00 and maximum TTC 1.50; see Section 5.1 and the [briefing](../lidar/operations/brief/research-briefing-2026-10-12.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B9  | How much does the estimation plan's association rate improvement move behaviour feasibility?                             | At 43.6 % the effective rate is 5 Hz; at 90 % it approaches 10 Hz, which roughly halves the jerk window and doubles interaction observability                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| B10 | Should the scene distribution publish an encounter-weighted view beside the time-weighted one?                           | The histogram gives each valid second one vote. A view giving each encounter one vote, of its minimum or a low quantile, answers a different question, how many encounters reached below a band, and has no interval, because the per-encounter Monte Carlo draws do not combine; see the [October 2026 briefing](../lidar/operations/brief/fixed-sensor-research-briefing-2026-10-09.md). B1 was measured October 20, 2026; deferred again October 22, 2026 ([maths decision review E-02](../platform/operations/decision-review-maths-2026-10.md#e-02-q-02)) until the valid-following record (E-01) is pinned and l8fol0004 reports, because an encounter needs that record's episode rule; the time-weighted histogram is the only published view until then |
| B11 | Does a class-dependent following band, such as FMCSA's one second per 10 feet of vehicle length, belong in the registry? | Deferred by [D-28][d28] until a field run's L6 class recall meets the classifier plan's acceptance; until then the time-headway bands stay class-independent and `no_established_threshold`, and the guidance figure is **Confirm**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## 14. Answers to the questions this revision raised

**1. Which metrics apply to all road users?** The universal trajectory primitives: position and
path, speed, velocity vector, path length, observed duration, trajectory curvature,
acceleration where observable, per-state uncertainty, trajectory confidence and observation
coverage. Plus, on the interaction side, `min_separation` and conflict geometry, which are
defined for any pair of estimated geometries. See 7.1.

**2. Which are motor-vehicle-specific?** Following headway and its exposure, braking and
acceleration behaviour, complete stop behaviour, lane keeping and lane departure, approach speed,
and longitudinal jerk. These are `rigid_vehicle` metrics; computing them for a pedestrian is
arithmetically possible and meaningless.

**3. Which are pairwise interaction metrics?** Minimum synchronised surface-to-surface separation,
PET, conflict point and angle, relative speed at conflict, TTC and DRAC for confidently
longitudinal pairs, passing clearance for confident overtakes, yielding, and induced response. Most
of the strategically valuable ones are cross-class.

**4. How is metric applicability represented?** As explicit declared requirements per metric,
covering motion class, relation between parties, estimation lifecycle, observation support, extent
convergence, geometry availability, uncertainty bounds and interaction-classification confidence.
Evaluated before the metric is computed, not after. See 7.2.

**5. How are unsupported metrics suppressed?** With a machine-readable `SuppressionReason` from a
closed vocabulary, stored and queryable alongside the results. A suppressed metric is a first-class
result, not an absence, and the per-site rate of each reason is a diagnostic in its own right.

**6. How are categorical outcomes separated from numeric measurements?** Two types.
`BehaviourMeasurement` carries a value, unit, uncertainty, benchmark and provenance.
`BehaviourOutcome` carries a label, a confidence, the threshold set that produced it, and
**references to the measurements it was derived from**, which are themselves stored. "Rolling stop"
always remains traceable to minimum speed, duration below threshold, position relative to the stop
zone, trajectory uncertainty and geometry confidence.

**7. How is trajectory uncertainty propagated into behaviour results?** Per metric, with a declared
propagation method and a representation appropriate to its distribution: sigma for symmetric
primitives, intervals for ratios and extrema, bounds where a hard limit exists. Contributions are
carried in three scopes, `track_local`, `shared_sensor` and `shared_geometry`, so that common-mode
cancellation can be introduced without reinterpreting stored values. See 9.3 and 9.4.

**8. How are hilly and site geometries incorporated?** Metrics are computed in the local
road-surface frame where one is available, and the result records which surface model was used or
that a planar fallback applied. On a graded site a planar-fallback result whose grade error
dominates is suppressed with `planar_fallback_insufficient`. Separation across a surface
discontinuity, meaning the intersection case, loses the common-mode cancellation that separation on
a shared surface enjoys, and `InteractionEvent` records `SurfaceContinuous` for exactly that
reason. The surface model itself is L7; see
[lidar-state-estimation-plan Section 14](lidar-state-estimation-plan.md).

**9. Which metrics require lane or road-map context?** Lane-relative position, heading error
relative to lane, lane departure, stop-line distance and the full stop-outcome taxonomy,
lane-change target-lane gaps, and intersection movement classification. Speed-limit compliance
needs site metadata rather than geometry, and that metadata does not exist yet either; see 10.1.
Everything else in Sections 7 and 8 works in sensor or path coordinates.

**10. Which metrics are strategically highest-value for a fixed roadside sensor?** Vehicle-cyclist
passing clearance first, then PET and conflict analysis, then pedestrian yielding, then
intersection approach behaviour, then stop compliance. These are the measurements a roadside sensor
makes well and mobile telemetry makes poorly or not at all. Following exposure, acceleration and
braking, and jerk are technically earlier and strategically later. See 12.1.

## 15. Changes introduced by this revision

| #   | Change                                                                                                                                      | Why                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Added Section 2.1: development may proceed in parallel; **emission** is what G-SMO-1 gates                                                  | The previous wording idled this work behind an estimator milestone for no engineering reason, while leaving the genuinely dangerous case, computing metrics from today's biased tracks, less clearly forbidden |
| 2   | Added Section 7: the metric framework, ahead of the feature matrix                                                                          | The matrix said what could be measured and nothing said when it may be emitted                                                                                                                                 |
| 3   | Added the three-tier road-user scope: universal primitives, class-specific metrics, interaction metrics                                     | The plan was implicitly motor-vehicle-shaped                                                                                                                                                                   |
| 4   | Added declared per-metric applicability and a closed `SuppressionReason` vocabulary                                                         | A suppressed metric is now a first-class stored result rather than a silent absence                                                                                                                            |
| 5   | Added the observation-support taxonomy, separating `occluded_inferred` from `missed_unknown`                                                | Treating every miss as occlusion would hide defect P4 behind a plausible label                                                                                                                                 |
| 6   | Split `Measurement` into `BehaviourMeasurement` and `BehaviourOutcome`                                                                      | Forcing "rolling stop" through a `float64` is the opaque encoding this plan exists to avoid. Outcomes now reference the evidence they were derived from                                                        |
| 7   | Added interaction classification as a **posterior** with retained evidence, gating metrics on classification confidence                     | Applying longitudinal TTC to an ambiguous following-versus-merging pair produces a confident meaningless number                                                                                                |
| 8   | Generalised passing clearance to `min_separation`, with lateral clearance as a projection for confident overtakes                           | Lateral distance assumes a straight road and parallel paths; it breaks on curves, angled paths, lane changes and intersections                                                                                 |
| 9   | Replaced scalar `Sigma` with an `Uncertainty` struct supporting intervals, bounds and a propagation method                                  | TTC, PET and every extremum are asymmetric or heavy-tailed; a symmetric sigma misreports them                                                                                                                  |
| 10  | Added three uncertainty scopes, `track_local`, `shared_sensor`, `shared_geometry`                                                           | Pairwise metrics are not independent: sensor pose largely cancels in a separation and does not cancel in a PET                                                                                                 |
| 11  | Marked jerk **experimental**, with the raw-versus-band-limited distinction and a published-boundary acceptance test                         | Jerk was retained but not sufficiently fenced                                                                                                                                                                  |
| 12  | Added Section 12.1: engineering dependency order and product priority as separate orderings, with VRU interactions leading the product list | The two are close to inverted at the top, and implementation convenience was implying importance                                                                                                               |
| 13  | Added four version axes to `Provenance`: estimator, observation model, behaviour method, geometry                                           | A result can change for four independent reasons                                                                                                                                                               |
| 14  | Added Section 13A answering the ten questions this revision raised                                                                          |                                                                                                                                                                                                                |

Deliberately unchanged: the observation budget measurements, the fixed-roadside versus mobile
feasibility table, the benchmark taxonomy and its citation hygiene, the opportunity-normalisation
argument, the feature groups themselves, the evaluation-dataset strategy and the open research
questions. The revision corrects framework and representation; it does not relitigate the research.

## 16. References

Primary and authoritative sources only. Where a value could not be confirmed from a primary
document, that is stated at the point of use.

**Surrogate safety and traffic conflicts**

- FHWA, _Surrogate Safety Assessment Model (SSAM)_, TechBrief FHWA-HRT-08-049.
  <https://www.fhwa.dot.gov/publications/research/safety/08049/>
- FHWA, _Surrogate Safety Assessment Model and Validation: Final Report_,
  FHWA-HRT-08-051. <https://www.fhwa.dot.gov/publications/research/safety/08051/06.cfm>
- FHWA, _SSAM: Software User Manual_, FHWA-HRT-08-050.
  <https://www.fhwa.dot.gov/publications/research/safety/08050/>. Read in part on October 12,
  2026: the Configuration tab's maximum TTC of 1.5 and maximum PET of 5.0, described as the
  defaults, and the map view's TTC severity bands at 0.5, 1.0 and 1.5 s, the bands of
  `ttc_below_{1.5,1.0,0.5}`.
- Fu, C. and Sayed, T., _Comparison of threshold determination methods for the
  deceleration rate to avoid a crash (DRAC)-based crash estimation_, Accident Analysis &
  Prevention, 2021. <https://www.sciencedirect.com/science/article/abs/pii/S0001457521000828>

**Naturalistic driving**

- Dingus, T. A. et al., _The 100-Car Naturalistic Driving Study, Phase II:
  Results of the 100-Car Field Experiment_, NHTSA, DOT HS 810 593, April 2006.
  <https://www.nhtsa.gov/sites/nhtsa.gov/files/100carmain.pdf>
- NHTSA, _Analysis of SHRP2 Speeding Data_, DOT HS 812 858, March 2020.
  <https://rosap.ntl.bts.gov/view/dot/44242/dot_44242_DS1.pdf>
- _Using SHRP2 naturalistic driving data to examine driver speeding behavior_, Journal of Safety
  Research, 2020. <https://pubmed.ncbi.nlm.nih.gov/32563403/>

**Lane keeping**

- Verster, J. C. and Roth, T., _Standard operation procedures for conducting the on-the-road
  driving test, and measurement of the standard deviation of lateral position (SDLP)_,
  International Journal of General Medicine, 2011. <https://doi.org/10.2147/IJGM.S19639>
- Verster, J. C. and Roth, T., _Excursions out-of-lane versus standard deviation of
  lateral position as outcome measure of the on-the-road driving test_, Human
  Psychopharmacology, 2014. <https://doi.org/10.1002/hup.2406>

**Cyclist overtaking**

- _Naturalistic study of vehicle-bicycle lateral passing distance on high-speed
  rural two-lane roadways with paved shoulders_, Transportation Research Part F, 2024.
  <https://www.sciencedirect.com/science/article/abs/pii/S1369847824000512>
- _Driver compliance and safety effects of three-foot bicycle passing laws_,
  Transportation Research Interdisciplinary Perspectives, 2020.
  <https://www.sciencedirect.com/science/article/pii/S2590198220300841>
- _Modelling duration of car-bicycles overtaking manoeuvres on two-lane rural
  roads using naturalistic data_, Accident Analysis & Prevention, 2021.
  <https://www.sciencedirect.com/science/article/abs/pii/S0001457521003481>

**Trajectory datasets**

- Krajewski, R., Bock, J., Kloeker, L. and Eckstein, L., _The highD Dataset_,
  ITSC 2018. <https://arxiv.org/abs/1810.05642>
- Bock, J., Krajewski, R., Moers, T., Runde, S., Vater, L. and Eckstein, L., _The inD
  Dataset_, IV 2020 (preprint 2019). <https://arxiv.org/abs/1911.07602>
- Krajewski, R., Moers, T., Bock, J., Vater, L. and Eckstein, L., _The rounD Dataset_,
  ITSC 2020. <https://doi.org/10.1109/ITSC45102.2020.9294728>
- _openDD: A Large-Scale Roundabout Drone Dataset_, ITSC 2020. <https://arxiv.org/html/2007.08463>
  and <https://doi.org/10.1109/ITSC45102.2020.9294301>
- Mirlach, J., Wan, L., Wiedholz, A., Keen, H. E. and Eich, A., _R-LiViT: A LiDAR-Visual-Thermal
  Dataset Enabling Vulnerable Road User Focused Roadside Perception_, ICCV 2025.
  <https://arxiv.org/abs/2503.17122>
- Chen, Y.-H. et al., _HetroD: A High-Fidelity Drone Dataset and Benchmark for Autonomous Driving
  in Heterogeneous Traffic_, ICRA 2026. <https://arxiv.org/abs/2602.03447> and
  <https://levelxdata.com/hetrod-dataset/>

**Enforcement programmes**

- FMCSA, _Use of Lidar-based Measurements of Headway Gap for Detecting, Enforcing, and
  Preventing "Following Too Closely" Violations_, active research project with the Mississippi
  Department of Public Safety; no report published. Reviewed in the
  [October 2026 briefing](../lidar/operations/brief/fixed-sensor-research-briefing-2026-10-09.md).
  <https://www.fmcsa.dot.gov/research-and-analysis/use-lidar-based-measurements-headway-gap-detecting-enforcing-and-preventing>

**Weekly literature review**

- [October 10, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-10-10.md):
  post-encroachment forecasting (PRISA) against the PET rows above; nothing adopted.
- [October 12, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-10-12.md):
  the SSAM user manual confirms the 5 s PET default (B8); a motorway LiDAR tracker scored against
  RTK GNSS and a snow study, neither adopted.
- [October 19, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-10-19.md):
  Chu et al. cited for the Waymo Open Motion caveat in Section 11; a roadside camera-radar extent
  paper and a sports tracker's gating finding, neither adopted.
- [November 9, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-11-09.md):
  Salah, Li and Wang (`Salah2026`), a structured review of surrogate safety measures from roadside
  sensing, agrees with the interaction-type rule in Section 8 and the PET gates; its 6 s PET and
  1.15 s TTC values are secondary and do not enter Section 5.1. Open: Q1 (read Singh et al. 2024
  for Section 5.1) and Q2 (a quantity for the longitudinal TTC rule from Li et al. 2024).
- [November 16, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-11-16.md):
  a camera conflict-extraction preprint (AgenticConflictLens) whose records match Sections 7.2, 7.6
  and 8.12; its TTC is a centre-to-centre time to closest approach evaluated at the
  minimum-separation instant, where it is zero by construction. Nothing adopted. Open: Q1 (one
  sentence in Section 8.4 on why that form is not TTC).
- [November 23, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-11-23.md):
  GateTrace, a camera study of missed line crossings under occlusion, and a Waymo brake-onset
  method that fits the knee of a piecewise linear acceleration model. A threshold onset, as in
  Section 8.2, lags that knee by the threshold over the jerk. Nothing adopted. Open: Q1
  (crossing recall per lane before the demand card publishes flows) and Q2 (`braking_onset` as a
  fitted knee, and the onset `response_latency` in Section 8.12 runs to).
- [November 30, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-11-30.md):
  a roadside LiDAR placement study (RSLaA) whose detector-free labels give boxes fitted to one
  window's points a mean IoU of 0.33 to 0.41 and a bottom-centre error of 0.31 to 0.45 m in
  simulation, which Section 8.3's temporal extent rule already answers, and a spinning LiDAR
  codec whose 2 cm bound the capture export plan's rule 6 excludes from the raw tier. Nothing
  adopted. Open: Q1 (a degraded-sensor replay input, plan not yet chosen).
- [December 7, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-12-07.md):
  AGI-Coop, a Purdue intersection dataset with a roadside LiDAR unit, whose labels fix each
  vehicle's dimensions from temporally aggregated points before per-frame refinement, as Section
  8.3 requires. Nothing adopted. Open: Q1 (its scripted GNSS/IMU passes as a rehearsal set for the
  external-reference scorer) and Q2 (ESRA3 as the attitudes source for a km/h edge).
- [December 14, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-12-14.md):
  a radar clustering front end whose reciprocal per-return radius the `range_adaptive_eps` option
  already uses, a review of collision-avoidance reference models, and an AAA Foundation
  questionnaire on alcohol-impaired driving countermeasures kept apart from the sober cohort.
  Nothing adopted. Open: Q1 (a sparsity diagnostic beside clustering results), Q2 (reference
  models in the crash-data plan) and Q3 (Vias motorway following times as an external
  distribution).
- [December 21, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-12-21.md):
  a Waymo hub release that removes its fatal comparison pending a new methodology, and a
  measurement of constant beam-elevation offsets that turn level ground into a cone in published
  LiDAR recordings. No correction adopted; the ground-plane design now records the distinction
  between screening and calibration. Open: Q1's screening experiment and Q2 (a reopening trigger
  on the crash-data plan's fatal-rate entry).
- [December 28, 2026 research briefing](../lidar/operations/brief/research-briefing-2026-12-28.md):
  a second, independent estimator of the uniform elevation offset (LEVEL), whose values agree on
  KITTI and Odyssey and whose pose-free method is not applicable to the Pandar40P by its own
  laser-count rule, and a roadside LiDAR digital shadow whose count accuracy reproduces as a net
  ratio. No correction or threshold adopted; the design records Q1's diagnostic and qualification
  boundary while the proposed screening experiment remains open.

**Roadside LiDAR perception**

Reviewed in the
[January 2025 to October 2026 briefing](../lidar/operations/brief/research-briefing-2025-01-to-2026-10.md),
which records what was read of each and why none changes a definition or a threshold.

- Schäfer, S., Alrifaee, B. and Hashemi, E., _Lidar-based tracking of traffic participants with
  sensor nodes in existing urban infrastructure_, Advanced Intelligent Systems, 2026; preprint
  <https://arxiv.org/abs/2509.20009>. Pose RMSE 0.52 m, dominated by a 0.46 m dimension RMSE;
  orientation RMSE 7.69°, worst at the field-of-view edges.
- Fontalvo, C. et al., _Spatial geometry analysis of roadside LiDAR for improved vehicle
  clustering accuracy_, Sensors 26(13):4068, 2026. <https://doi.org/10.3390/s26134068>
- Dong, M. et al., _Occlusion-aware trajectory discontinuity correction for roadside LiDAR using
  time-space analysis_, Sensors 26(12):3755, 2026. <https://doi.org/10.3390/s26123755>
- Luo, Q. et al., _Vehicle trajectory repair under full occlusion and limited datapoints with
  roadside LiDAR_, Sensors 25(4):1114, 2025. <https://doi.org/10.3390/s25041114>
- Baumann, A., Vosshans, M. and Dang, T., _Beam-wise statistical background subtraction for static
  roadside LiDAR: a cross-sensor benchmark study_, IEEE ITSC 2026.
  <https://arxiv.org/abs/2608.14868>
- Iglesias, A. et al., _A fully interpretable statistical approach for roadside LiDAR background
  subtraction_, IEEE ICVES 2025. <https://arxiv.org/abs/2510.22390>
- Bang, T. et al., _PRISA: proactive infrastructure LiDAR framework for intersection safety
  assessment_, IEEE ITSC 2026. <https://arxiv.org/abs/2607.16156>. Its 1.5 s predicted
  post-encroachment time is an operating point from a sensitivity sweep, not a severity finding,
  and does not enter Section 5.1.
- Shang, B. and Li, Y., _Roadside LiDAR for cooperative safety auditing at urban intersections_,
  CVPR DriveX workshop 2026. <https://arxiv.org/abs/2604.10419>
- Laureshyn, A., Svensson, Å. and Hydén, C., Accident Analysis and Prevention, 2010: the following
  and crossing taxonomy by conflict angle that PRISA adopts, relevant to B5. **Not yet consulted
  directly**; cited as PRISA cites it.
- Cui, S. et al., _MR-LiDAR: a multi-resolution roadside LiDAR benchmark for perception diagnostics
  and deployment guidance_, 2026. <https://arxiv.org/abs/2605.24777>
- Ding, S., Song, L., De Vincenzi, M. and Suo, D., _RESOLVE: a multi-resolution and multi-modal
  dataset for roadside cooperative perception_, ECCV 2026. <https://arxiv.org/abs/2606.31895>
- Shahbaz, M. and Agarwal, S., _UrbanTwin: high-fidelity synthetic replicas of roadside lidar
  datasets_, IEEE Open Journal of Intelligent Transportation Systems 7, 2026.
  <https://arxiv.org/abs/2509.06781>

**Citation hygiene.** Every link above was returned by a literature search during drafting and
points at a real record; none has been read in full. Where a DOI was not directly observed,
the publisher URL is given instead of a constructed DOI, deliberately. Before this plan
justifies any production threshold, each numeric value in Section 5.1 must be checked against
the primary document and the check recorded against that row. Section 5.1 is the list that
matters, and B8 is the first item on it.
[d28]: ../DECISIONS.md#d-28--research-briefing-decisions-october-2026
