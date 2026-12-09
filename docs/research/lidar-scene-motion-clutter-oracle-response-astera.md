# Astera review of sensor motion and scene clutter

Reconstruct Scott's actual figure population before adopting an exclusion. For the live pipeline,
test whether a pose hold prevents unqualified measurements from changing trusted tracker state.
This review examines which experiments can support each decision and where their controls need
to change.

- **Status:** Design and source review. Gates below are proposals for experiment design.
- **Inputs:** [Amended oracle brief](lidar-scene-motion-clutter-oracle-brief.md) and
  [accompanying plan](../plans/lidar-sensor-motion-scene-clutter-plan.md) at PR #1443 head
  `63fa2363f6b78676bb70f413a78ecc310d3f2078`.
- **Method:** Adversarial review following the [Astera handover](../lidar/operations/pcl-astera-handover.md#purpose-and-starting-state).
  The brief and plan exposed run B's conclusions, so this is an unblinded cross-check. Scott
  measurements come from the brief and its corrections. The Marina Codex chat and PR #1444
  document the shared detection. No capture, physical test, replay or device benchmark was rerun
  for this response.

## Restatement

- **Fact (E1–E2).** Scott and Clay has a persistent two-stage pose change, followed by pickup.
  The run has bursts of confirmed tracks around both events. Their contribution to a specific
  published population still needs measurement.
- **Fact (E3–E5).** The offline corpus includes static pose changes and creep. The split detector and
  pose-fit tooling exist. The live pipeline has neither a pose epoch contract nor this recovery.
- **Fact (E5).** A past near-static clutter gate removed real stopped vehicles. Slow motion and
  class are insufficient grounds for withholding a track.
- **Judgement.** Separate capture availability, observation support, road-user assessment and
  eligibility for each figure. A sound track can contain an unusable measurement.
- **Judgement.** A motion monitor, a recovery policy and a clutter classifier need separate
  acceptance evidence. Static captures can establish only the static operating domain.

## Answers 1–23

### A. Detecting a step

1. **Compare a range-departure screen with an observable rigid fit at matched cost.**
   **Fact (E4–E5).** The old foreground/drift test and the offline fit are executable comparators.
   **Derivation.** The magnitude of an unbiased noisy three-axis rotation estimate has positive
   expectation. A CUSUM on that norm needs its own quiet distribution, stratified by support.
   Rotation alone also misses a sufficiently observable translation with negligible rotation.
   **Judgement.** Try departure share as a cheap screen, an uncertainty-scaled pose statistic, and
   the combination. Include translation, fit abstention, and latency from first affected capture
   time. Sweep cell budgets on development placements and freeze one before scoring. Reject the
   screen if it hides a held-out step the fit would catch, and reject routine fitting if it adds
   neither recall nor latency benefit within the device budget.

2. **Make sector/sign information a diagnostic and abstain on weak pose observability.**
   **Derivation.** For a small motion, signed point-to-plane residuals depend on the visible
   normals and lever arms. One-sided supports can give predominantly one-sign changes under real
   translation. A nearby vehicle can obscure multiple sectors. **Judgement.** Test the fit on
   static cells outside the suspected occluder, including held-out sectors and weak directions
   in the information matrix. Score bus-only, step-only and bus-plus-step windows separately.
   A confidently wrong transform on any of these invalidates a sign-only decision rule.

3. **Keep the 0.007° comparison out of the trigger.** **Fact (amended E1).** Its comparison
   window overlaps the measured onset. **Judgement.** Reconsider a precursor if time-disjoint
   pre-onset windows separate future events from the quiet and occluded null on held-out data.

4. **Track creep against a frozen reference with a spatial error budget.** **Derivation.**
   For a pure rotation of 0.088°, the maximum transverse displacement at 40 m is approximately
   6.1 cm, using range times radians. Translation adds range-independent displacement, and the
   projection into a lane boundary can be much smaller than this bound. **Judgement.** Log
   slow refits in capture time, keep already published coordinates reproducible and open a new
   epoch or mark unavailable when the analysis budget is exceeded. Compare against independent
   landmarks. A refit that moves lane assignments on quiet controls is evidence against the rule.

### B. Responding

5. **Switch on measured spatial support and residuals instead of a universal angle.**
   **Derivation (E1).** At 40 m, 0.54° yields an upper bound of about 0.38 m rotational
   displacement, or about 0.42 m including 4 cm translation. That is a geometric bound for
   Scott's measured rotation, with no claim about radial error or the number of changed bins.
   **Judgement.** Compare residuals, uncovered and multiply occupied reference rays, and linked
   road-user retention by range and depth edge. Rebuild when the correction fails these checks.
   A good planar fit paired with lost foreground behind poles or cars falsifies fit-only approval.

6. **Keep the raw returns and map points into reference rays for the correction experiment.**
   **Fact (E5).** Grid confidence, the region map and the guard are tied to the grid's cells.
   **Judgement.** Compare reference-ray correction with a protected rebuild. Preserve source
   return identity and make uncovered or ambiguous rays explicit. For a rebuild, reinitialise
   or explicitly remap dependent state and retain the old snapshot. Reject either arm for learning
   a stopped vehicle into the background or for losing labelled foreground at changed visibility.

7. **Keep suspect and recovering open until independent support settles, with bounded
   publication finality.** **Fact (E1).** Scott moved in two stages with a 2.6 s plateau.
   **Judgement.** Carry one event ID through the plateau. L3 learning and trusted L5 measurement
   updates must hold while pose is unresolved. Coast committed tracks through the existing gap
   path. Compare that arm with isolated shadow association if availability is poor. A false
   trigger can reduce speed coverage and cause expiry. Log it as a cost. Measure onset-to-usable
   and settlement-to-usable times separately. A qualified sample from either stage, or a second
   commit after the plateau, fails the two-stage control.

8. **Bridge identity only after supported re-acquisition in a common frame.** **Fact (source).**
   `UpdateGap` advances prediction and expiry in capture time. **Judgement.** Separate a
   continued identity from observed velocity. If the gap exhausts the track's tested budget
   or a competing match remains, end or link tracklets explicitly. Preserve pre-onset stopped
   occupancy for rebuild protection even when the track itself expires. The plan's 5 s
   stationarity trial already exceeds its 2.5 s coast budget for a vehicle with no trusted
   observations in that interval. Score the explicit break or re-acquisition case. Leave speed
   unsupported across the gap. Falsify the bridge on swaps, duplicates or loss of labelled stops
   and close pairs.

### C. The world frame

9. **Compose with uncertainty, and qualify composition against independent geometry.**
   **Derivation.** With the brief's convention, `T_world,after = T_world,before · T_before,after`.
   Uncertainty must be propagated through that composition in a declared tangent frame. Shared
   reference data can correlate the inputs and the comparator. **Judgement.** Record source
   digests, transform direction, time span, covariance convention and unobservable directions in
   the epoch record. Compare using surveyed or disjoint held-out anchors and lane coordinates.
   When neither fit meets the spatial budget, publish local coordinates with explicit unavailable
   world registration. A small residual on the shared fit points cannot qualify composition.

10. **Export epoch spans and sample validity with the same capture clock.**
    **Judgement.** A compatible export may use a common site frame while preserving epochs and
    gaps. Otherwise keep independent segments. Prohibit cross-gap speed differences, interpolation
    and implicit duplicate counts from track splits. Test the same recording in native and
    retained-cadence views. Fail on a trail drawn across an unavailable span, an epoch becoming
    invisible on seek, or a split counted as two passages without an explicit rule.

### D. Scene motion

11. **Start with direct background-relative and temporal evidence.** **Fact (E5).** Region
    terciles encode settling spread and the prior kinematic gate failed. **Judgement.** Compare
    depth in front of an anchored surface, ground contact with visibility and uncertainty,
    bounded repeat displacement, and patch recurrence, using a stratum-matched ablation. Test
    canopy, heading and extent features for incremental held-out value. A shrub beside a slow
    pedestrian and a queue under foliage must survive. Drop a feature that adds no gain after
    matching for site, range and visibility.

12. **Start with a post-track decision and measure association damage separately.**
    **Judgement.** Birth refusal can suppress a real walker before temporal evidence accumulates.
    A separate association pool can hide competition and create duplicates. Late assessment keeps
    evidence but cannot undo a clutter cluster already fused into a road-user track. Inspect
    clutter-adjacent association errors and mark ambiguous samples before they update L5.
    Reopen early intervention only if labelled clutter competition causes a measured failure
    that a bounded guard resolves without suppressing eligible actors.

13. **Use the canopy prior to prioritise review.** **Fact (E5).** The brief names a 1 m derived
    canopy model and no vegetation class in the source. **Judgement.** A 0.5 m analysis cell cannot
    add source resolution. Check acquisition vintage, seasonal change, plot-level registration
    and the false overlap with people under trees. Establish a spatial uncertainty envelope before
    using overlap as a feature. Disable it where metadata or validation are missing, or where an
    ablation shows no gain.

14. **Choose sample size from the harm limit and independent field episodes.**
    **Derivation.** For zero errors in n independent reviewed removals, the one-sided 95%
    binomial upper bound is `1 − 0.05^(1/n)`. Thirty give 9.5%, 59 give about 5%, and
    299 give about 1%. These are independent removal decisions in the stated population.
    Tracks from the same wind burst or actor are correlated. **Judgement.** Sample sites and
    episodes, cover high-harm groups, report false removals per road-user passage and road-user
    share of removals, and adjudicate disagreement. An effective sample or interval that cannot
    support the approved harm limit leaves the rule in shadow. Also require minimum benefit
    with a fixed population, so a rule that almost never acts cannot pass on precision alone.

15. **Defer a learned segmenter until simpler evidence leaves a stable, labelled residual.**
    **Judgement.** A learned candidate needs cross-site and cross-weather labels, independent
    actor-level retention tests, a measured device budget and interpretable failure examples.
    A consistent residual under a frozen simple baseline can justify a proposal. Gains on
    random frames of the same site or a loss of protected actors defeat that justification.

### E. The disposition contract

16. **Version track assessment and sample validity independently.** **Judgement.** Put
    `road_user`, `scene_motion`, `not_road_user` and `unresolved` in actor assessment. Keep
    pose availability, transition and association support on observations or intervals.
    Treat stationary as behaviour, a fragment as an explicit relation, and absent assessments
    on legacy data as `not_assessed`. Allow ledgers to retain secondary reasons. The contract
    fails if a real car with one ambiguous interval must be withheld or treated as fully observed.

17. **Allow revision before a named finality boundary.** **Judgement.** Provide a capture-time
    watermark, reason, and assessment revision. Keep existing figure eligibility for legacy and
    unresolved cases during shadow evaluation. A later policy may withhold them after a decision
    with measured effects. If the figure policy changes, version the resulting dataset and
    revision. Fail if a correction silently changes a final figure, or if end-of-file invents a
    final assessment.

18. **Reconcile each figure against the population it actually uses.** **Fact (source).** The
    scene speed accumulator uses qualifying car-track peaks. Timeline categories and direction
    summaries have their own selection. **Judgement.** For each period and product, show the
    baseline and changed denominator, unique passages when applicable, losses by reason,
    availability, and the effect on p85 and p98 after recomputing from eligible observations.
    These percentiles are over track maxima. Including all unresolved tracks is a sensitivity
    scenario. A quantile bound needs assumptions on which unresolved tracks and values can be
    eligible, since including all can move the rank in either direction. A figure that cannot
    reconcile to its recorded population and metric definition fails.

### F. The moving sensor

19. **Share the pose and evidence interfaces, and qualify the moving implementation independently.**
    **Judgement.** Keep capture-time, transform uncertainty, observation support and evidence
    lineage. Replace epoch-constant pose with a deskewed trajectory on the route. Keep the static
    grid and its thresholds specific to tripod data. Test static landmarks during turns and
    accelerations. Coherent apparent motion on landmarks falsifies transfer of the estimated pose
    into object motion at that accuracy.

20. **Start with uncertainty-aware repeat observations in the world frame.**
    **Judgement.** Compare a within-pass track and visibility baseline, repeat passes, and a canopy
    prior as separate arms. Keep slow actors and crossing paths as controls. Blind detrending
    can erase a slow actor and leave apparent sway when odometry is unstable. A repeat-pass rule
    fails if it reads a parked or waiting road user as fixed clutter or loses gain when registration
    uncertainty is carried through.

### G. Evaluation and order

21. **Use injections for plumbing and real movements for qualification.** **Derivation.** A
    rigid transform of already observed points preserves their source visibility. Its inverse
    can remove the injection without recovering occluded physical returns. Re-binning can also
    add errors absent from a real step. **Judgement.** Use independent real and staged controls
    that include transitions within one rotation, a two-stage move, depth discontinuities and
    moving or stopped actors. If physical and synthetic rankings disagree, investigate stage and
    visibility effects. The physical results govern the field claim.

22. **Make attribution and consumer reconciliation decide before building a recovery arm.**
    **Judgement.** X1, X5 and X7 describe an eligible cohort and design space. X2, X4, X6, X8 and
    X9 decide a detector, a recovery policy, world registration, a clutter rule and a data
    contract respectively. Fold X3 into X4 as controls. Add an exact Scott figure reconstruction,
    independently staged pose events, and a transition-contamination control shared with the
    Marina L5 review. If the downstream population never contains the Scott tree tracks, the
    corresponding figure has no demonstrated Scott-tree removal benefit.

23. **First annotate Scott and back-test the exact affected figure population in shadow.**
    **Derivation.** E2 counts births in a time window. That establishes temporal coincidence,
    and a low speed criterion still admits genuine stationary onsets. **Judgement.** Preserve
    capture bounds and candidate reasons, reconstruct the published population, and show the
    counterfactual with qualified pickup trimming and reviewed transition artefacts removed.
    Hard-fail a reviewed road-user removal. A figure that excludes the affected tracks at baseline
    needs no exclusion for those tracks. For live work, establish the detector's field operating
    curve, then prototype an isolated hold and protected rebuild. Keep the moving-sensor arm
    behind route trajectory qualification.

## Verdicts on P1–P7

| Proposal          | Verdict                                                                                                                                                               | What would change the verdict                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| P1 Pose interface | **Change.** Record frame time, transform convention, covariance and support. Add an epoch reference for static segments and a trajectory reference for moving frames. | The same raw sample mapped twice with different undocumented conventions.                      |
| P2 Monitor        | **Change.** Compare three monitor arms at matched cost and carry observability, uncertainty and abstention through the result.                                        | Held-out detection or device results showing that a cheaper arm suffices.                      |
| P3 Response       | **Change.** Isolate suspect inputs from trusted state, qualify protected rebuild first and retain correction as a measured candidate.                                 | Recovery loses stops, contaminates the first resumed speed or misses the availability budget.  |
| P4 Disposition    | **Change.** Record measurement validity separately from actor assessment and publication policy.                                                                      | A mixed-validity passage fails to reconcile in a report or loses its supported observations.   |
| P5 Scene motion   | **Change.** Begin with a small, uncertainty-aware feature set, add only validated signals and track L5 interference separately.                                       | Held-out ablation showing a stable gain from an extra signal with protected actor retention.   |
| P6 Review         | **Keep.** Use a low-margin queue for triage and a blind probability sample for evaluation.                                                                            | Rule-dependent samples presented as corpus estimates or disagreement hidden by consensus.      |
| P7 Route transfer | **Keep interfaces.** Defer thresholds and detection policy pending a deskewed trajectory and reference data.                                                          | Common evidence fields fail to represent unavailable pose or timing through a route manoeuvre. |

## Verdicts on X1–X10 and missing experiments

| Experiment                                 | Rule to freeze before scoring                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1 Pose census                             | **Keep with X5.** Freeze known positives and matched quiet and occluder windows. Use coarse discovery plus rotation-level boundary refinement. Report every labelled miss, unobservable interval and candidate event. Do not infer a prevalence rate from reviewed positives.                                                                                         |
| X2 Detector                                | **Keep.** Hold out whole placements and events. Measure detection and wrong-confirmation rates with exposure intervals, wall-clock and capture-time lag, abstention, and device cost. Evaluate translation-only and combined occlusion cases in addition to the supported rotation stratum.                                                                           |
| X3 Injection                               | **Fold into X4.** Require expected transforms, packet/return lineage and a null injection with production-equivalent behaviour. Record within-rotation and re-binning artefacts.                                                                                                                                                                                      |
| X4 Response                                | **Keep.** Compare current defaults, prediction-only hold plus protected rebuild, and correction only after attribution. Freeze physical events and two-stage controls. Require zero unsupported extrema, no reviewed road-user losses outside declared gaps and no loss of reviewed stopped actors. Report any identity break, false activation and unavailable time. |
| X5 Bounds                                  | **Combine with X1.** Require independently reviewed pickup and set-down intervals. Report genuine pre-boundary passages and usable samples on both sides, including stopped users and crossings shorter than the displacement screen. A trim must not remove an eligible passage or assign movement beyond the last valid observation.                                |
| X6 Epoch registration                      | **Keep.** Freeze spatial tolerances by intended use, reserve independent anchors, and test composition and direct registration on more than one geometry. On insufficient support the output records unavailable world registration.                                                                                                                                  |
| X7 Scene census                            | **Keep as feature selection.** Match range, class/actor, scene region and visibility. Freeze candidates without touching held-out sites. Report when a feature is unavailable.                                                                                                                                                                                        |
| X8 Grades                                  | **Keep.** Blind reviewers to candidate rule, stratify by site, scene regime and actor risk, and freeze a harm ceiling and a benefit floor. Use episode-aware uncertainty and retain unresolved labels. No withholding when the harm ceiling cannot be supported.                                                                                                      |
| X9 Accounting                              | **Keep.** Round-trip legacy and current records, mixed-validity passages, EOF during suspect state, and late revisions. Reconcile every candidate once in the track ledger and each figure in its own baseline population.                                                                                                                                            |
| X10 Route                                  | **Defer.** After route pose qualification, compare alternatives on stationary landmarks, stopped actors and independent moving passages through turns. A single drive is exploratory.                                                                                                                                                                                 |
| Missing: publication audit                 | Reconstruct one exact Scott figure or candidate export end to end. Freeze run, capture bounds, queries, scene export revision, class/speed policy and output population. Quantify actual overlap with the reviewed event tracks before an exclusion decision.                                                                                                         |
| Missing: attribution and physical controls | Join trace decisions to source returns, clusters and confirmed phantom track time. Compare unchanged, perfect-pose correction and protected rebuild on the same events. Log independent staged motion and actor passage timing. A return-level gain by itself cannot justify correction.                                                                              |
| Missing: state contamination               | Run real steps through the same support contract exercised by the Marina merged-cluster control. Check L3 updates, L5 correction, hit/miss and box/bumper state, and the first resumed qualified sample. Reject a candidate that removes the visible spike by hiding output while the estimator learns it.                                                            |

## Proposed thresholds and operating conditions

These values are development conditions or illustrative calculations. The live defaults require
held-out measurements, and the publication eligibility policy requires its recorded decision.

| Quantity                                            | Value and units                                                                     | Domain and behaviour outside it                                                                                                                                                     | Basis                                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Pose event latency                                  | Within 3 rotations, nominally 0.30 s at 10 Hz                                       | Initial target for observable persistent rotation steps of at least 0.10° on settled tripod captures. Report separate sensitivity, abstention and elapsed time outside the stratum. | X2 and question 1. Separate the first affected packet time, frame close and trigger time. |
| Stationarity challenge                              | 5 s of qualified support as a development arm                                       | Two-stage static steps. Missing or weak support pauses acceptance. Report alternative hold durations and both recovery clocks.                                                      | Plan candidate and the 2.6 s Scott plateau in E1.                                         |
| False confirmed events                              | For a target of 0.10 events/h, at least 30 h with zero events under a Poisson model | Quiet static exposure. Also report episodes and site-level concentration. Data below that exposure can guide development.                                                           | One-sided 95% upper rate with zero events is `−ln(0.05)/T`. At 7.1 h it is 0.42 events/h. |
| Device budget                                       | 2 ms per rotation at p95, candidate ceiling                                         | On the target Pi with full pipeline load. Also check drops, p99 and bounded worst-case recovery; exceeding the ceiling keeps the arm offline.                                       | Plan's item 6 budget, unmeasured in this review.                                          |
| Qualification errors                                | Zero unsupported speed extrema and zero reviewed stopped-actor losses               | Frozen physical and negative-control suite. Count residual unknowns and report limited coverage.                                                                                    | Questions 7, 8 and 21. A zero count on a small suite is a regression gate.                |
| Example removal audit                               | 59 independent removals with zero errors for a 5% upper bound at 95% confidence     | Independent, identical-risk binomial illustration. Use episode-aware intervals for field tracks and sample to the actual owner-approved harm ceiling.                               | Question 14.                                                                              |
| Pose increment, sample count, CUSUM drift and limit | Unset                                                                               | Calibrate on observable tripod rotations by support and cadence. Abstain on unsupported fits.                                                                                       | Questions 1–4. E1 and the Lombard quiet comparisons do not set online defaults.           |

## Ordered work

1. Record the Scott capture and run, recover the figure's exact input population, and produce a
   shadow report with counts, speed-eligible maxima, exclusions and unchanged-score controls.
   In parallel, qualify classic pcap versus the existing pcapng path on timestamps, selected
   packets, decoded rotations, and pose-fit tolerances across the part boundary.
2. Freeze the Scott and Lombard development/hold-out roles and mark usable bounds with stopped
   and moving controls. Instrument the existing return-fate trace through to cluster and track
   identity. Run the pose monitor comparison offline with checked-in parameter sets.
3. Test the prediction-only L5 hold and a protected L3 rebuild on real and staged steps. Trial
   point correction if attributed phantom-track time and actor retention indicate enough benefit.
   Use the Marina merge as a distinct observation-level regression for the same support contract.
4. Implement review and report reconciliation for mixed-validity and legacy records. Compare the
   shadow report with the established figures and resolve the owner decision before a policy
   changes them.
5. Collect blind clutter grades and evaluate simple L6 rules. Defer route-specific features and
   automatic point partitioning to their existing plans and evaluation gates.

## Evidence

- **Source checks.** The [pose fit](../../cmd/tools/lidar-pose-step/fit.go) already measures
  sector support, conditioning and held-out residuals. The
  [pcapng reader](../../cmd/tools/lidar-pose-step/pcapng.go) currently rejects classic pcap.
  The [motion test](../../internal/lidar/l3grid/background_drift.go) is called by
  [pcapsplit](../../internal/lidar/pcapsplit/classifier.go). The
  [return trace](../../internal/lidar/l3grid/decision_trace.go) is a reused, opt-in classification
  record. Attribution needs a durable diagnostic join on the same input and capture clock.
- **State boundary.** [L5](../../internal/lidar/l5tracks/tracking.go) updates matched motion,
  support and hits before the merge flag. Box and [bumper motion](../../internal/lidar/l5tracks/bumper_motion.go)
  read later in that frame. The [Marina continuity audit](../lidar/operations/marina-broderick-track-continuity-audit.md#tracker-changes-to-compare)
  locates the earlier eligibility boundary. The [Marina evidence in PR #1444](https://github.com/banshee-data/velocity.report/blob/2c12221574e8639c05ff9fab5790004ce51e8e84/docs/lidar/operations/marina-broderick-track-continuity-audit.md#confirmed-shared-detection-on-homepage-track-001b)
  records a six-rotation shared detection, a 2.61 m to 5.24 m width jump and 1.33 m lateral
  movement of the box centre. Its 1.65 mph minimum is unsupported as a single-vehicle estimate.
  Freeze the observation sequence as a regression.
- **Publication path.** [Scene timeline and vehicle speed summary](../../internal/scene/timeline.go)
  and [direction summaries](../../internal/scene/directions.go) provide concrete consumers.
  The exact overlap of their eligible population with the Scott run remains unknown. The
  [failed l6cls0002 gate](../../data/experiments/l6cls/l6cls0002.md) supplies a stationary false-removal
  control. Legacy `MaxSpeed` can carry history into an otherwise eligible frame, so tests must
  cover accumulated maxima as well as instantaneous sample filters.

## Open questions

- **Least certain.** How much of Scott's phantom-track time a geometrically valid correction
  could prevent, and how long nearby genuine actors would remain observable during rebuild.
  Settle this with matched physical events and a trace from reference-ray coverage through
  confirmed tracks, charging unavailable time and every reviewed actor loss to the arm. A
  cleaner picture or lower selected birth count cannot establish that result.
