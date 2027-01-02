# LiDAR classification evaluation harness and optional model training

This plan establishes measured classification accuracy and compares explainable classifier candidates before considering a less interpretable research baseline.

- **Status:** Parked (D-32, October 20, 2026): its rows are in v0.5.8 and later, or it has none, and nothing in v0.5.2 to v0.5.7 needs it; revisit when the slot holding its rows becomes next. Was: Draft
- **Layers:** L6 Objects, L8 Analytics, sweep/evaluation platform
- **Target:** v0.5.7-v2.0; scorecard and corpus contracts follow the headway critical path, and candidate models stay parked at v2.0 until the scorecard exists.
- **Companion plans:** [lidar-shape-descriptors-plan.md](lidar-shape-descriptors-plan.md), [lidar-maths-coherence-plan.md](lidar-maths-coherence-plan.md), [lidar-track-labelling-auto-aware-tuning-plan.md](lidar-track-labelling-auto-aware-tuning-plan.md), [lidar-test-corpus-plan.md](lidar-test-corpus-plan.md), [unpopulated-data-structures-remediation-plan.md](unpopulated-data-structures-remediation-plan.md), [platform-data-science-metrics-first-plan.md](platform-data-science-metrics-first-plan.md)
- **Canonical:** [data/maths/classification-maths.md](../../data/maths/classification-maths.md) (single source of truth)
- **Related:** [ML solver expansion](../lidar/architecture/ml-solver-expansion.md) (the optimisation platform this work reuses; **not** canonical for classification)

## Motivation

The [PointPillars comparison](../lidar/operations/pointpillars-traffic-trials.md)
sets a separate baseline for a detector that reads complete rotations. Its class-only
test can reuse the scorecard below on frozen tracks. Its position and detection tests
also change the inputs to L5 and need passage and speed checks. The later
[per-frame class measure](../../internal/lidar/perframeeval/class.go) covers the
following gate on runs with solid-body evidence. The full scorecard remains open.

The project has a standing rule that classification must stay explainable, and a
standing question about whether that rule costs accuracy. Neither can be settled,
because **nothing in the repository measures classification accuracy**. The
ground-truth evaluator scores whether a track was detected; it never scores
whether the track was given the right class. There is no confusion matrix, no
per-class precision or recall, and no calibration measurement anywhere in the
tree.

The consequence is already visible in the runtime. Truck and motorcyclist
classification are commented out in
[internal/lidar/l6objects/classification.go](../../internal/lidar/l6objects/classification.go),
with source comments attributing the decision to insufficient labelled data
rather than to model capacity. Two classes were switched off because nobody could
demonstrate they worked. That is a measurement failure, not a modelling failure,
and it will repeat for every future class until a scorecard exists.

The previous version of this document was a policy statement rather than a plan:
guardrails and a promotion gate, with no phases, no metric definitions, and three
named implementation files that do not exist. It also declared
[ml-solver-expansion.md](../lidar/architecture/ml-solver-expansion.md) canonical,
which is a category error — that document specifies a _parameter-optimisation_
platform and never discusses object classification. This rewrite fixes the
pointer, defines the scorecard, and sequences the work.

## Current state

| Fact                                                                                                                                                        | Evidence                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Classifier is a fixed-priority rule cascade, model string `rule-based-v1.2`                                                                                 | `l6objects/classification.go` `ClassifyFeatures`               |
| All ~20 class thresholds are Go `const`, not config; only `min_observations_for_classification` is tunable                                                  | `classification.go` const block; `config/tuning.defaults.json` |
| Confidence is 29 scattered `confidence += 0.05` / `+= 0.1` / `-= 0.15` statements with no governing equation                                                | `classification.go` confidence helpers                         |
| Truck and motorcyclist branches are commented out for lack of labelled data                                                                                 | `classification.go` rules 3 and 5                              |
| Live cascade consumes 11 features; `TrackFeatures` already computes ~20 (elongation, compactness, intensity std, heading variance)                          | `l6objects/features.go`                                        |
| Ground-truth evaluator scores detection, fragmentation, false positives; `DetectionRateByClass` is detection recall per reference class, not class accuracy | `internal/lidar/adapters/ground_truth.go`                      |
| No confusion matrix, macro-F1, or calibration measurement exists                                                                                            | No occurrences in `l8analytics/` or `adapters/`                |
| Runtime track labels and capture-bound label sets exist; a frozen classification feature corpus remains unimplemented                                       | [label sets](../lidar/operations/label-sets.md)                |
| Five-PCAP proposal predates the larger archive; reviewed classification coverage remains limited                                                            | `docs/lidar/operations/test-corpus.md`                         |
| No training-data export path; spec parked at v0.8.0                                                                                                         | `unpopulated-data-structures-remediation-plan.md` Phase 5      |

## Findings

| Area                    | Current state                                                                                                    | Severity | Release view                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------- |
| Canonical pointer       | Declares a parameter-optimisation doc canonical; that doc never mentions object classification                   | High     | Fix in this rewrite                                            |
| Scorecard definition    | Promotion gate demands "the agreed scorecard"; no scorecard is defined anywhere in the repository                | High     | Phase 1, v0.5.7                                                |
| Class accuracy metric   | Absent. Detection is measured, classification is not                                                             | High     | Phase 1, v0.5.7                                                |
| Confidence calibration  | Uncalibrated by construction; a reliability diagram over additive increments is meaningless                      | High     | Owned by [maths coherence plan](lidar-maths-coherence-plan.md) |
| Platform reuse          | Plan proposes a parallel Python stack; the Go sweep platform already provides versioning and score decomposition | Medium   | Phase 1 design decision                                        |
| Proposed language       | Names `tools/ml-training/*.py` in a repo that removed its Python PDF generator                                   | Medium   | Rejected in this rewrite                                       |
| Feature-set duplication | Restates the feature list in prose instead of referencing `TrackFeatures`                                        | Low      | Fixed in this rewrite                                          |
| Corpus availability     | No frozen classification export; available label-set revisions do not establish multi-class coverage             | Medium   | Phase 2, v0.5.7                                                |

## Design / approach

### Reuse the optimisation platform; do not build a second one

Phase A of [ml-solver-expansion.md](../lidar/architecture/ml-solver-expansion.md)
shipped the substrate this work needs, and the previous plan did not know it
existed:

| Capability                               | Where it already lives                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| Score component decomposition            | `ScoreComponents`, `ScoreExplanation`, `topContributors` in `sweep/score_explain.go` |
| Experiment schema versioning             | `SchemaVersion`, `RoundRecordSchemaVersion` in `sweep/schema_contracts.go`           |
| Objective version stamping               | `ObjectiveVersion` in `sweep/runner.go`, persisted per sweep                         |
| Explainability endpoint                  | `GET /api/lidar/sweep/explain/{sweep_id}` in `server/sweep_handlers.go`              |
| Label provenance + carry-over confidence | `sweep/hint.go`, HINT state                                                          |
| Class and temporal coverage gates        | HINT continue validation                                                             |

Versioned experiment schema, score decomposition, explainability, and coverage
gating are precisely the reproducibility contract the promotion gate requires.
Classification metrics become an additional scored component inside that
platform, in Go, and inherit persistence and explainability for free. The
`tools/ml-training/*.py` proposal is withdrawn.

### The candidate ladder, and the ceiling probe

Candidates are tiered by auditability. The final tier exists to answer the
open policy question with a number rather than an argument.

| Tier | Method                                    | Deployable | Purpose                                         |
| ---- | ----------------------------------------- | ---------- | ----------------------------------------------- |
| 0    | Current rule cascade                      | Shipped    | Permanent baseline                              |
| 1    | Data-derived threshold tables, same shape | Yes        | Fitted cuts on features already computed        |
| 2    | Logistic regression                       | Yes        | Coefficients are the explanation                |
| 3    | Decision tree, depth ≤ 4, emitted as Go   | Yes        | Ships as generated readable source, not weights |
| X    | Gradient-boosted trees or small MLP       | **Never**  | Research-only headroom probe                    |

Tiers 1–3 operate on the feature vector, whatever it contains. Their ceiling is
therefore set by feature quality, not by tier: the bbox-and-speed features
available today cannot separate truck from long car at any threshold, because the
distinction is where mass sits rather than how large the extents are. The
geometric descriptors specified in
[lidar-shape-descriptors-plan.md](lidar-shape-descriptors-plan.md) are what raise
that ceiling, and the two currently-disabled classes are the first test of whether
they do.

Tier X is run offline, never wired to the pipeline, and never promoted. Its only
output is a number: the accuracy gap between the best transparent candidate and
an unconstrained one. If Tier 3 lands close to Tier X, the explainability rule is
demonstrably free and the question is closed on evidence. If the gap is large,
the project has a measured cost to weigh rather than a principle to defend. This
is Tenet 3 applied to the project's own methodology.

### Boundary with the maths coherence plan

The L6 confidence arithmetic is a mathematical defect, not a classification
feature, and is owned by
[lidar-maths-coherence-plan.md](lidar-maths-coherence-plan.md). This plan
consumes the corrected confidence channel. Phase 1 calibration measurement
therefore depends on that item landing first.

## Scope

### Phase 1: classification scorecard

**Summary:** Make classification accuracy measurable inside the existing
evaluation platform.

**Steps:**

1. Introduce a `Classifier` interface in `l6objects`; make the rule cascade the
   first implementation and the default. Additive, no behaviour change.
2. Add classification metrics to the ground-truth evaluation path: confusion
   matrix over the emitted class set, per-class precision, recall, and F1,
   macro-F1, and an unknown/`dynamic` fallthrough rate.
3. Add confidence calibration measurement (reliability curve and expected
   calibration error) against the corrected confidence channel.
4. Surface the new components through `ScoreComponents` so they persist and
   explain alongside the existing detection metrics; bump `ObjectiveVersion`.
5. Record the scorecard definition in `data/maths/classification-maths.md`:
   metric formulae, class set, and the matching rule inherited from
   `computeTemporalIoU`.
6. Apply the [OQ-10 evaluation contract](../lidar/operations/pcl-classification-corpus-requirements.md):
   true truck and motorcyclist rows remain present even when the baseline emits neither. Separate
   detection/matching failures from class errors, count independent objects, retain invalid
   descriptors and fallthrough, and report paired deltas and per-site/stratum uncertainty.
   The 100-object class/contrast and 30-object cell floors support coarse screening only.

**Milestone:** v0.5.7

### Phase 2: corpus contract and feature export

**Summary:** Turn labels from runtime database rows into a versioned, replayable
artefact.

**Steps:**

1. Implement the training-export path in Go over `TrackFeatures` and
   `SortedFeatureNames`, pulling forward the endpoint spec from the
   [unpopulated data structures plan](unpopulated-data-structures-remediation-plan.md)
   Phase 5.
2. Define the corpus artefact: feature vectors plus labels plus provenance
   (run id, objective version, schema version, labeller source, label-set id/revision/digest,
   capture hash, object correspondence, and split identity). Consume existing capture-bound label
   sets; do not replace them with predictions or infer independent identity from track IDs.
3. Freeze a development baseline from kirk0 in the external dataset/output store. Commit the
   contract, provenance identifiers, and human-readable report here, not generated feature rows,
   labels, predictions, recordings, or metric dumps. Use hand-authored fixtures for repository tests.
4. Add a regression test for the scorecard over those fixtures and a reproducible external-corpus
   check, so classifier changes surface as scorecard deltas.
5. Before descriptor comparisons, satisfy the [OQ-10 corpus requirements](../lidar/operations/pcl-classification-corpus-requirements.md):
   100 independent held-out objects per target class/contrast, 30 per claimed class × aspect ×
   range cell, separate development/validation/test sites, and a reviewed long-car definition.
   The four primary groups need at least 400 test objects; whole-classifier claims need additional
   controls. Freeze selection and aggregation before scoring. Missing cells remain unsupported;
   training size and confirmatory power require separate planning.

**Milestone:** v0.5.7

### Phase 3: transparent candidate ladder

**Summary:** Fit Tiers 1-3 against the frozen corpus and benchmark them on the
Phase 1 scorecard.

Fitting is offline analysis work and belongs in the analysis lane rather than the
runtime. It sits in `data/explore/classification/`, alongside the existing
exploration directories, as plain modules carrying `# %%` cell markers so they run
interactively in an editor without introducing a notebook format to the repository.
Diffs stay readable, `black` and `ruff` apply through the existing pre-commit hook,
and the modules import cleanly under pytest.

No new dependencies. `requirements.in` already pins numpy, pandas and matplotlib.
Estimator libraries are deliberately excluded: the fitting routines are small
enough to write out in full, and writing them out is what keeps the decision path
auditable end to end. New test modules are added to `PYTHON_TEST_PATHS` in the
Makefile and to the pytest list in `tox.ini`.

**Input contract.** The Phase 2 export supplies one row per labelled track: the
feature vector named by `SortedFeatureNames`, the descriptor set from
[lidar-shape-descriptors-plan.md](lidar-shape-descriptors-plan.md) with its
validity flags, point count and range band, the assigned label with its provenance,
and the run and schema versions the row was produced under.

**Work items.** Each carries a deliverable and an acceptance condition.

| #   | Work item                  | Deliverable                                                                                                                               | Acceptance                                                                                           |
| --- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1   | Lane setup                 | Directory, module layout, test wiring into `PYTHON_TEST_PATHS` and `tox.ini`                                                              | `make test-python` and `make lint-python` pass with the new modules present                          |
| 2   | Corpus loader              | Loader returning a feature frame and label vector; validity flags respected; range band retained                                          | Round-trips a small committed CSV fixture with no database present                                   |
| 3   | Feature survey             | Per-class distribution plots for every feature and descriptor; per-feature separability ranking, stratified by range band                 | Ranking identifies which descriptors earn a place and which do not, with the range band they hold in |
| 4   | Tier 1 threshold tables    | Cuts fitted from labels, in the shape of the existing cascade; side-by-side comparison against the current hand-set constants             | Scorecard reported against the rule baseline on the same corpus                                      |
| 5   | Tier 2 logistic regression | Multinomial logistic regression with the gradient and the descent loop written out rather than called; coefficients as the model artefact | Converges; coefficients readable per class per feature                                               |
| 6   | Gradient verification      | Finite-difference check of the analytic gradient                                                                                          | Analytic and numerical gradients agree to ~1e-6 relative, as a pytest case                           |
| 7   | Training instrumentation   | Loss curve and per-epoch metrics; run manifest per fit                                                                                    | Manifest carries corpus hash, feature list, hyperparameters, and final scorecard                     |
| 8   | Tier 3 decision tree       | Depth-limited tree, emitted as generated Go source                                                                                        | Generated source compiles, is reviewable as ordinary code, and reproduces the fitted tree's output   |
| 9   | Class reactivation         | Truck and motorcyclist re-evaluated as live classes                                                                                       | Per-class recall on the frozen corpus supports reactivation; proto values already allocated          |

**Cross-check.** Any tier fitted here must reproduce the same macro-F1 the Go
scorecard reports for the rule baseline on the same corpus. Agreement proves the
two implementations share a metric definition; disagreement is a defect in one of
them and blocks the tier.

**Run manifests** mirror the `SchemaVersion` and `ObjectiveVersion` fields the sweep
platform already stamps, so offline fits and in-tree sweeps stay comparable without
a separate experiment-tracking service.

**Milestone:** v2.0

### Phase 4: headroom probe

**Summary:** Measure what the explainability constraint costs.

**Steps:**

1. Train an unconstrained model offline against the frozen corpus.
2. Report the macro-F1 gap against the best transparent tier as a published
   scorecard figure.
3. Record the result as a decision entry. No runtime integration, in any outcome.

**Milestone:** v2.0

## Dependencies

- L6 confidence equation from
  [lidar-maths-coherence-plan.md](lidar-maths-coherence-plan.md) gates Phase 1
  calibration measurement.
- MOTA/MOTP (gap ID M1) and the L8 analytics maths note share the metric
  substrate with Phase 1; sequence them together to avoid two metric layers.
- Phase 2 needs the reviewed class/aspect/range coverage in
  [OQ-10](../lidar/operations/pcl-classification-corpus-requirements.md). The larger archive is
  not a labelled classifier corpus; the old five-PCAP proposal is not its current inventory.
  The Phase 1 scorecard and Phase 2 export prototype can start on one development scene;
  completing the comparison corpus requires the coverage and site splits above.
- Labelling throughput from the
  [track labelling plan](lidar-track-labelling-auto-aware-tuning-plan.md)
  Phases 1-5, which are complete.
- Descriptor availability from
  [lidar-shape-descriptors-plan.md](lidar-shape-descriptors-plan.md) gates the
  descriptor half of Phase 3's input contract. Phases 1-2 here do not depend on it:
  the scorecard needs labels and predictions, and the export can ship the existing
  feature set first and gain descriptor columns when they land.

## Risks

| Risk                                                           | Likelihood | Impact | Mitigation                                                                          |
| -------------------------------------------------------------- | ---------- | ------ | ----------------------------------------------------------------------------------- |
| Single-scene corpus overfits the scorecard                     | High       | Medium | Phases 1-2 only claim per-scene validity; Phase 3 gated on additional captures      |
| Scorecard becomes a second metric layer beside MOTA/MOTP       | Medium     | Medium | Share the matching rule and the `ScoreComponents` channel; sequence with M1         |
| Tier X result is used to argue for deployment                  | Low        | High   | Tier X is non-deployable by plan; promotion gate unchanged                          |
| Class-set drift between classifier output and label vocabulary | Medium     | Medium | Scorecard fixes the class set explicitly; reuses the display/selectable label split |
| Adding the interface invites premature model wiring            | Low        | Medium | Rule cascade stays the default and the fallback; no config switch until Phase 3     |
| Tiers plateau because features, not tiers, are the ceiling     | High       | Medium | Phase 3.3 ranks separability before fitting; descriptors tracked in the shape plan  |
| Fitted tier and Go scorecard disagree on the metric            | Medium     | High   | Macro-F1 cross-check against the rule baseline blocks the tier until they agree     |

## Checklist

### Complete

- [x] Guardrails and promotion gate defined (carried forward from the previous revision)

### Outstanding

- [ ] Correct the canonical pointer and companion links; this revision (`S`)
- [ ] Phase 1: `Classifier` interface, rule cascade as first implementation (`S`)
- [ ] Phase 1: confusion matrix, per-class P/R/F1, macro-F1, fallthrough rate (`M`)
- [ ] Phase 1: calibration curve and expected calibration error (`S`)
- [ ] Phase 1: wire metrics into `ScoreComponents`, bump `ObjectiveVersion` (`S`)
- [ ] Phase 1: scorecard definition recorded in `classification-maths.md` (`S`)
- [ ] Phase 2: Go training-export path over `TrackFeatures` (`M`)
- [ ] Phase 2: corpus format, external frozen kirk0 development baseline, and OQ-10 coverage/split manifest (`M`)
- [ ] Phase 2: baseline scorecard regression test (`S`)
- [ ] Phase 3.1: analysis lane setup and test wiring (`S`)
- [ ] Phase 3.2: corpus loader with fixture round-trip test (`S`)
- [ ] Phase 3.3: feature and descriptor separability survey by range band (`M`)
- [ ] Phase 3.4: Tier 1 threshold tables fitted and benchmarked (`M`)
- [ ] Phase 3.5: Tier 2 logistic regression, gradient and descent written out (`M`)
- [ ] Phase 3.6: finite-difference gradient verification test (`S`)
- [ ] Phase 3.7: training instrumentation and run manifests (`S`)
- [ ] Phase 3.8: Tier 3 depth-limited tree with Go source emission (`M`)
- [ ] Phase 3.9: truck and motorcyclist re-evaluation (`S`)
- [ ] Phase 4: headroom probe and published gap figure (`M`)

### Deferred

- [ ] Rename the plan file to match its scope; deferred to avoid breaking the
      backlog link mid-cycle
- [ ] Exposing L6 thresholds as config, tracked by the config restructure
      Phase 3 backlog item; Phase 3 of this plan supersedes the need if fitted
      tables land first

### Accepted residuals (no action planned)

- [ ] The rule cascade remains order-dependent by design; the scorecard measures
      the cascade as shipped rather than each rule in isolation
- [ ] Tier X carries no reproducibility guarantee beyond its published gap figure,
      because it is never promoted
