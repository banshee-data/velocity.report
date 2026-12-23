# LiDAR tracker update index

Find when tracker behaviour changed, what evidence supported the change, and which recording
actually used it. The [implementation history](#implementation-history) reaches the original
foreground tracker. The [logging proposal](#logging-proposal) connects the existing Git,
experiment and replay records. The [surface continuity experiments](../../plans/lidar-visualiser-run-comparison-plan.md#experiments-after-delayed-recovery)
describe the proposed evidence for the next split recovery comparison.

## Tracker milestones

| Change                                                                   | Where it took effect                                                                                                                                                                        | Evidence and provenance                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foreground detections to live tracks, then viewer and replay integration | Original LiDAR tracking API, followed by the first Web and native replay consumers. The tracker moved into `internal/lidar/l5tracks` during layer alignment.                                | [#144](https://github.com/banshee-data/velocity.report/pull/144), [#158](https://github.com/banshee-data/velocity.report/pull/158), [#262](https://github.com/banshee-data/velocity.report/pull/262), [#280](https://github.com/banshee-data/velocity.report/pull/280)                                                                                                                                                                       |
| State-estimation evidence and exact rectangular assignment               | Reproducible baseline, capture-time prediction/coast boundaries and exact assignment. The later empty-frame change advances lifecycle on unavailable input too.                             | [State-estimation baseline](state-estimation-phase01-corpus-baseline.md), [#597](https://github.com/banshee-data/velocity.report/pull/597), [#600](https://github.com/banshee-data/velocity.report/pull/600), [#928](https://github.com/banshee-data/velocity.report/pull/928)                                                                                                                                                               |
| Observation support, filter record and retrospective trails              | Support-aware continuity and online filter evidence enabled research and opt-in fixed-assignment smoothing. Native trails subsequently preserved capture gaps, display anchors and support. | [#603](https://github.com/banshee-data/velocity.report/pull/603), [#605](https://github.com/banshee-data/velocity.report/pull/605), [#789](https://github.com/banshee-data/velocity.report/pull/789), [#947](https://github.com/banshee-data/velocity.report/pull/947)                                                                                                                                                                       |
| Published box model                                                      | Introduced in `geom0005`, then enabled in the shipped tracker defaults. The box and the estimated motion state have separate anchors.                                                       | [#764](https://github.com/banshee-data/velocity.report/pull/764), [#765](https://github.com/banshee-data/velocity.report/pull/765), [foreground tracking](../architecture/foreground-tracking.md)                                                                                                                                                                                                                                            |
| Foreground refinement and cluster mean                                   | Shipped defaults upstream of L5. The mean changed the measurements available to association and the filter.                                                                                 | [#901](https://github.com/banshee-data/velocity.report/pull/901), [foreground refinement report](l3-foreground-refinement-2026-10.md)                                                                                                                                                                                                                                                                                                        |
| Student-t association                                                    | The Marina identity study informed the later promotion in the `0.5.1-pre53` defaults. Other likelihood, containment and birth-gate options have their own evidence and settings.            | [#1399](https://github.com/banshee-data/velocity.report/pull/1399), [#1411](https://github.com/banshee-data/velocity.report/pull/1411), [Marina continuity audit](marina-broderick-track-continuity-audit.md)                                                                                                                                                                                                                                |
| Bumper-referenced speed                                                  | Opt-in L5 implementation and Marina profile. The profile ran for the published stride-two survey export. The homepage still uses its separately recorded stride-one export.                 | [#1438](https://github.com/banshee-data/velocity.report/pull/1438), [#1439](https://github.com/banshee-data/velocity.report/pull/1439), [bumper study and frozen provenance](marina-bumper-stop-study.md)                                                                                                                                                                                                                                    |
| Offline intersection identity                                            | The scene movements command links compatible observed fragments and keeps the raw associations for comparison. Live association stays unchanged.                                            | [Marina turn validation](marina-intersection-movements.md), [six-survey split shadow](intersection-split-shadow.md), [competitor guard](intersection-split-shadow.md#competitor-guard-on-five-additional-junctions), [turn comparison](passage-turn-comparison.md), [face comparison](passage-turn-comparison.md#face-comparison-on-arrow-worker), [partial visibility](passage-turn-comparison.md#partial-visibility-on-five-fresh-surveys) |
| Shared detection before the filter update                                | Replay shadow mode. Marina confirmed all seven known joins and 111 of 244 other flagged clusters. The review found 70 single-vehicle flags and left 63 unresolved.                          | [Known case](marina-broderick-track-continuity-audit.md#confirmed-shared-detection-on-homepage-track-001b), [return-level review](marina-shared-detection-shadow.md#return-level-review)                                                                                                                                                                                                                                                     |

### Trials and publication changes

- [Identity and association](../../../data/experiments/l5id/README.md) records duplicate and
  overlap policies, lane-constrained stitching, containment claims, reacquisition and birth gates.
  Read the outcome in each linked report. For example, the [S3 screen](l5-likelihood-containment-2026-10.md)
  retained the baseline and the [near-edge common-gate trial](near-edge-identity-kirk0-2026-11.md)
  failed its adoption rule.
- [L5 estimation](../../../data/experiments/l5est/README.md) and
  [solid-body geometry](../../../data/experiments/geom/README.md) index near-edge anchors, heading,
  containment, extent state, smoother, two-point initialisation, CA and IMM work. The
  [November benchmark](tracking-geometry-fixes-benchmark-2026-11.md) and
  [experiment review](experiment-review-2026-11-10.md) cover the batch of opt-in changes and their
  outcomes. The [clustering](../../../data/experiments/l4clus/README.md),
  [classification](../../../data/experiments/l6cls/README.md) and
  [ground](../../../data/experiments/ground/README.md) ledgers cover neighbouring mechanisms.
- The playback and publication history explains visible changes independently of tracker adoption.
  [#1422](https://github.com/banshee-data/velocity.report/pull/1422) adjusted Marina presentation,
  [#1427](https://github.com/banshee-data/velocity.report/pull/1427) recorded the full-rate trail
  spike, and [#1428](https://github.com/banshee-data/velocity.report/pull/1428) added native identity
  review. [#1432](https://github.com/banshee-data/velocity.report/pull/1432),
  [#1433](https://github.com/banshee-data/velocity.report/pull/1433) and
  [#1434](https://github.com/banshee-data/velocity.report/pull/1434) changed playback-source controls
  and defaults. [#1440](https://github.com/banshee-data/velocity.report/pull/1440) and
  [#1442](https://github.com/banshee-data/velocity.report/pull/1442) changed speed captions and
  accents. The [full-rate report](marina-broderick-full-rate-trails.md) identifies the scene sources.

The default-off [Scott declared-event replay](../../plans/lidar-sensor-motion-scene-clutter-plan.md#scott-declared-event-replay) holds unsupported rotations before L3 and L5 and qualifies new births after a protected rebuild. Field qualification is pending.

[Offline motion tracking](offline-motion-tracking.md) transforms returns into a fixed frame before foreground selection and centre tracking. A labelled control kept both IDs through a simulated bump. Scott's real-capture clock gaps prevent a claim of continuity.

## Logging proposal

### One line in the index, linked to the evidence

Use the merged PR or commit as the change key. Record the subsystem, behavioural delta,
activation, and one evidence or decision link. For a substantial change, link the before/after
config fingerprints, corpus and frozen split, correctness and performance results, known gaps,
and deployment or publication provenance through the report. The same PR can contain a fix and
an opt-in arm. Give each its own activation. A later promotion, rollback or supersession gets
its own dated entry and links back to the original change.

| Question                                  | Record to use                                                                                                                                                                                                                                                              |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What landed, and when?                    | PR, first-parent commit and [development-log fragment](../../devlog-fragments/README.md). The index is the route in by subsystem and activation.                                                                                                                           |
| What was tried, with which settings?      | [Experiment slug and status](../../../data/experiments/README.md), [checked-in parameter set](../../../config/experiments/README.md), run note and authored report. Record an inconclusive or failed arm with its evidence so it can be found later.                       |
| What was actually adopted?                | The merge that changes defaults or a named profile, and the [decision record](../../DECISIONS.md) when a project decision is required. Keep implementation, promotion, profile rollout and scene publication individually traceable.                                       |
| What produced this recording or export?   | VRLOG run ID and source digest, capture ID and digest, producer build SHA and effective config fingerprint. Match the scene source digest and keep the exporter SHA, stride, source speed/estimator and any review transformation alongside it.                            |
| Why did this track take that observation? | Replay filter sidecar and, where available, the [L4 observation record](../../plans/lidar-cluster-observation-log-and-async-tracking-plan.md). Use the run, capture rotation and timestamp, frame-local observation ID, and run-local track identity or creation sequence. |

Start with a Markdown entry in the same PR as each meaningful change, using the existing fragment
for the human-readable engineering record. Once enough examples answer real lookup questions,
consider a read-only check for links, duplicate keys and uncovered tracker paths. An author should
be able to explain tests, refactors and bookkeeping in one line. Keep the index for lookup and
maintain detailed methods and numbers in the reports. Git remains the historical record of
commits, and the experiment ledger remains the record of specs and their status.

### Defect prevalence after a tuning change

Scan the same native rotations from the baseline and tuned VRLOG. Keep each screen's
eligible sample count alongside its positives. Carry the capture identity, effective
parameter hash and label head into the experiment report. Use stable capture rotations
and packet identities when reviewing the ranked results. Treat proposed masks and
box-overlap counts as review prompts. [Marina track defect audit](marina-grandma-track-defect-audit.md)

### Runtime evidence for a disputed association

The existing [filter record](../../../internal/lidar/l9endpoints/recorder/filter_record.go)
already carries applied observations, prediction, posterior and support. Extend that evidence in
an opt-in review run. A rejected or withheld observation can warrant a diagnostic even when
no track update was applied. Keep the `Observed` meaning intact and record whether the diagnostic
was enabled so an absent event is interpretable. Reuse a compatible optional field where possible.
For a breaking schema change, version the format and preserve the ability to read older runs.

| Field group          | Proposed contents                                                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Run header           | Build SHA and version, effective config hash and `execution_config.json`, source capture identity, estimator and guard modes, diagnostic window and schema version.                                                                                                                  |
| Flagged frame        | Capture rotation and timestamp, measurement timestamp if distinct, local cluster ID or immutable observation reference, its count and span, and the candidate tracks and support against their priors.                                                                               |
| Decision and effects | Stable reason, shadow or enforced disposition, what the baseline would have assigned, what updates ran, and which tracks had independent observations or coasted. Reuse the filter step's prior and posterior. Record box and speed eligibility where they diverge from association. |
| Coverage and costs   | Count flagged frames, coasts, reacquisitions and incomplete records by reason. Measure bound, throughput and memory overhead. In live operation prefer aggregate counters and an explicit diagnostic enablement for detailed records.                                                |

For cross-run review, match the same capture window and native rotations first. A compact web ID,
cluster ordinal or a track UUID from one run does not by itself identify the same vehicle in another.
For `001b`, the useful search is the Marina capture plus rotations 12299–12304 and 12311, then the
matching local run IDs and their observation decisions. Keep raw rows, captures and any detailed
log on directly attached storage under the [local evidence policy](../../platform/operations/local-evidence-storage.md).
Use Git for the evidence identities, interpreted results and decisions.

## Implementation history

This backfill takes all first-parent touches of the current L5 package, the tracking pipeline, the
pre-layer tracker paths and the original assignment files through `4e0639ffed48509febe6e30a7d57aa6231c9e609`.
It includes tests, wiring, refactors, opt-in code and shipped changes. The selection below also checks
for relevant defaults-file diffs. The evidence links above cover selected adjacent changes whose
code lives outside these paths, and the experiment family directories give the complete spec lists.
A historical commit title records what landed at the time. Consult the linked report and effective
config for its outcome and activation.

```sh
git log --first-parent --format='%as %H %s' 4e0639ffed48509febe6e30a7d57aa6231c9e609 -- \
  internal/lidar/l5tracks internal/lidar/pipeline/tracking_pipeline.go \
  ':(glob)internal/lidar/track*.go' internal/lidar/hungarian.go internal/lidar/hungarian_test.go
```

The backfill contains 125 commits.

### December 2026

- 2026-12-06 · [df69b48e0](https://github.com/banshee-data/velocity.report/commit/df69b48e036684a664c1f6c2895693660879e3ab) · Measure bumper-referenced speed at Marina stops (#1438)
- 2026-12-04 · [cb6f498fd](https://github.com/banshee-data/velocity.report/commit/cb6f498fd5e489dbe750db193718a26f700e4d04) · Ship Student-t association and refresh survey trails for 0.5.1-pre53 (#1411)
- 2026-12-02 · [e4dadf8fb](https://github.com/banshee-data/velocity.report/commit/e4dadf8fba2df10fd0e80d9c87fed9ad34ca33ee) · Compare Marina–Broderick tracker identity errors on labelled passages (#1399)

### November 2026

- 2026-11-10 · [d312599e9](https://github.com/banshee-data/velocity.report/commit/d312599e98e235ce86363d0b2d756d4cdbafe705) · November 10 experiment review and run: eleven experiments answered, none adopted (#1006)
- 2026-11-09 · [c0f06d4b0](https://github.com/banshee-data/velocity.report/commit/c0f06d4b02c0695527dd4311e764f2cb1fdfb64f) · Box takes only measured dimensions from the solid body (geom0017) (#998)
- 2026-11-09 · [a49209dd9](https://github.com/banshee-data/velocity.report/commit/a49209dd91b80e4f6fa63408e1795d53217c81a1) · Join membership on six placements: target holds, two-track joins fail the screen (l4clus0011) (#1003)
- 2026-11-09 · [ccfcf1879](https://github.com/banshee-data/velocity.report/commit/ccfcf18793652f7c5e327c3dffaa83e2b733be95) · Default-off artefact birth gate and absorb; both fail l6cls0005 on kirk0 (#999)
- 2026-11-09 · [b8ea18d4f](https://github.com/banshee-data/velocity.report/commit/b8ea18d4f1018b331335d9e95b8c5e8249c2e106) · Locate near_edge_track's identity loss on kirk0; common-gate fix fails l5id0022 R3 (#1000)
- 2026-11-09 · [c12cec150](https://github.com/banshee-data/velocity.report/commit/c12cec1500f0aa0bfccda217b23bd1a5797a6741) · Extent bound accrual: truck 2's shortening traced; option fails geom0018 on kirk0 (#1002)
- 2026-11-09 · [091e21ed8](https://github.com/banshee-data/velocity.report/commit/091e21ed8dca3105a902b052cf9d35c8edac345b) · Fragment birth gate for the robust likelihood cost: passes l5id0021 on kirk0 (#1001)
- 2026-11-09 · [24bb1d7bf](https://github.com/banshee-data/velocity.report/commit/24bb1d7bf83816415a0f0f8f909bc7e6eaa817be) · Guard two-point velocity initialisation against reflections (l5est0006) (#997)
- 2026-11-09 · [473434a6e](https://github.com/banshee-data/velocity.report/commit/473434a6e2561b7ebab539675ade0f2ec0ce5260) · Shared orientation: keep box_extent_solid_body's axis test honest; heading NIS at other scales (#996)
- 2026-11-08 · [fe6549b39](https://github.com/banshee-data/velocity.report/commit/fe6549b39ef487d20693b17b2e48e5d1743878c0) · Guard partial span bounds and rebalance replay CI (#990)
- 2026-11-08 · [6c0f3b507](https://github.com/banshee-data/velocity.report/commit/6c0f3b507640ebdd6897b3e4d4b8168d04d42dbe) · l4clus0010: truck membership on kirk0's labels, and track-conditioned joining (default-off) (#986)
- 2026-11-08 · [1f768b1ef](https://github.com/banshee-data/velocity.report/commit/1f768b1ef296b1e029fdef77dbbf91217a8ccc67) · One orientation belief shared by the box and the solid body, with a heading NIS (default-off) (#985)
- 2026-11-08 · [1ae1c3b51](https://github.com/banshee-data/velocity.report/commit/1ae1c3b51910ea2f07d17d422aff8779161db2e5) · Fix main: two box digests move with #989's span-bound projection (#991)
- 2026-11-08 · [fc9d89792](https://github.com/banshee-data/velocity.report/commit/fc9d89792187b3a524dd0f7bde03c3330c3ac7a2) · Extent state: span bounds as a projection; a floor on the half-extents (default-off) (#989)
- 2026-11-08 · [50c7790b5](https://github.com/banshee-data/velocity.report/commit/50c7790b581838f9542e3edd22d8b3d8d722d245) · Published box takes its extents from the solid body's extent state (default-off) (#984)
- 2026-11-08 · [c0e5822b5](https://github.com/banshee-data/velocity.report/commit/c0e5822b5f479ec0159f03f3cfba5043c5b6961a) · l5est0005: G-EST-1 on face-referenced residuals (kirk0 screen) (#987)
- 2026-11-08 · [fbe4c5d1c](https://github.com/banshee-data/velocity.report/commit/fbe4c5d1c08fff378757e02bafc53adc26f40c34) · One robust likelihood for association and the IMM (default-off) (#983)
- 2026-11-08 · [4622e4060](https://github.com/banshee-data/velocity.report/commit/4622e4060f648668bc86300ffaf6053e3f7981cd) · Extent state on the tracked path; joint covariance and a correlated bumper bound (#982)
- 2026-11-07 · [ff71d9658](https://github.com/banshee-data/velocity.report/commit/ff71d9658fe42cb8741254db246295361c88bbac) · Solid body: extents in the state, censored extent evidence and face noise (default-off) (#970)
- 2026-11-07 · [3d0aed0a8](https://github.com/banshee-data/velocity.report/commit/3d0aed0a80c17f14aa59ae04662b784b686ac6db) · L5: two-point velocity initialisation and covariance hygiene (default-off) (#969)
- 2026-11-07 · [277c34167](https://github.com/banshee-data/velocity.report/commit/277c34167e052335258ecdd11118c859305abe8f) · Offline CA and CV/CA IMM estimators, coast rule and G-EST-1 analyses (#968)
- 2026-11-05 · [615a8dc04](https://github.com/banshee-data/velocity.report/commit/615a8dc04e53ac1bad2766ba14a4a8a25774af63) · Add ground-screen steadiness to replay window summaries (#955)
- 2026-11-05 · [1e8a42ce0](https://github.com/banshee-data/velocity.report/commit/1e8a42ce04cf390c3bde0453621b16f13312134c) · Preserve native trail anchors, support and capture gaps (#947)
- 2026-11-05 · [0fbc5a754](https://github.com/banshee-data/velocity.report/commit/0fbc5a754a9c8a5cd0274893b1f854e1406effe3) · Preserve assignment cardinality when filtering containment claims (#938)
- 2026-11-05 · [5f1af7bf6](https://github.com/banshee-data/velocity.report/commit/5f1af7bf6e4e5e3a38fd11a68adf7e445b7f04da) · Wire opt-in surface ground through live tuning and bounded refits (#936)
- 2026-11-05 · [55ccefccc](https://github.com/banshee-data/velocity.report/commit/55ccefcccbe33da1b7b2b4925972c026c107b422) · Cloud run on kirk0: labels rebuilt, observation speed fix, bootstrap, and seven experiments (#935)
- 2026-11-04 · [9f13d2ae6](https://github.com/banshee-data/velocity.report/commit/9f13d2ae659c54dc32e76686135227c9a595e7a4) · S3 association screen: reproducible arms, no candidate adopted (#934)
- 2026-11-04 · [d7f51d563](https://github.com/banshee-data/velocity.report/commit/d7f51d563722da7074a4c55e654a97195974790a) · Add bounded motion-supported fragment joining and record the cloud screen (#930)
- 2026-11-04 · [5b1eed53d](https://github.com/banshee-data/velocity.report/commit/5b1eed53d0d7ea2c07dc08144ba97b361d5b75fd) · Make reacquisition candidates reproducible and add held-out identity scoring (#929)
- 2026-11-04 · [b24e2bfe7](https://github.com/banshee-data/velocity.report/commit/b24e2bfe7f76020d8dbce90065d69c27bf4ab2df) · Advance tracker lifecycle through empty and unavailable frames (#928)
- 2026-11-02 · [f7b3fbf81](https://github.com/banshee-data/velocity.report/commit/f7b3fbf8149dd8db1340d3af47346bd860705bb7) · PCL noise and splits run: six specs answered, no default changed (#907)
- 2026-11-01 · [fdcadb059](https://github.com/banshee-data/velocity.report/commit/fdcadb059f2ecbd945665771b5532d0946f8e372) · Make foreground refinement and the mean cluster centre the defaults; fix L4 tuning (#901)

### October 2026

- 2026-10-27 · [94a1fb9d6](https://github.com/banshee-data/velocity.report/commit/94a1fb9d6053a284bc068be0d2c230c15f24e785) · ground0001: where the ground is, on 23 corpus sites (#874)
- 2026-10-27 · [0c71ca726](https://github.com/banshee-data/velocity.report/commit/0c71ca72624811aa58f4cf850e02cc93371e3485) · l3bg0024: where a vehicle's lower body goes, on 23 corpus sites (#877)
- 2026-10-27 · [1abd6ec7a](https://github.com/banshee-data/velocity.report/commit/1abd6ec7abda33929d0d7e7d2e2e8eb48665df70) · l4clus0004: the subsampled frames on 23 corpus sites (#875)
- 2026-10-24 · [d8a3aeb56](https://github.com/banshee-data/velocity.report/commit/d8a3aeb568686f7bc4df07c2c2d7b0c135d6ad86) · Track boxes stand on their base: the track guard and leak measure held boxes half their height too low (#858)
- 2026-10-23 · [423df27a5](https://github.com/banshee-data/velocity.report/commit/423df27a55bad140624e74457ddb6bafffaf4bcb) · L3 track guard: moving vehicles stay out of the background; transient boxes and capture time on Gerardus uploads (#854)
- 2026-10-23 · [a0a404212](https://github.com/banshee-data/velocity.report/commit/a0a4042121201c0fb1a411114704bb5239ef2cf5) · Locate static periods on a map; the Gerardus site model, refinement and full-frames replays in the visualiser (#850)
- 2026-10-22 · [cfa9c94af](https://github.com/banshee-data/velocity.report/commit/cfa9c94afd73c260ccab681a7511063d1ffaa397) · l5id0011: approve, and build its containment_claim experiment (#847)
- 2026-10-22 · [2094c7ed4](https://github.com/banshee-data/velocity.report/commit/2094c7ed49fc5a3f5e88538b0d2ef65892ef09c9) · Land the D-31 clip, labels and sites renames (#844)
- 2026-10-20 · [ee9fe54d7](https://github.com/banshee-data/velocity.report/commit/ee9fe54d75ce217194b57d0b0810949ecf34a9ca) · solid body: degraded, not established, when a slow track loses its geometry; field run holds invalid rows as gaps (#813)
- 2026-10-20 · [c7952b067](https://github.com/banshee-data/velocity.report/commit/c7952b0670affa3a59f279c1d7fdb8872eb8183b) · l8fol0003: the published box as the following endpoint source (headway --boxes) (#806)
- 2026-10-20 · [341d3a53c](https://github.com/banshee-data/velocity.report/commit/341d3a53ca1a055d986614c1847b4a49149b5f68) · l5: the overlap end chooses its survivor in creation order, so a replay repeats (#803)
- 2026-10-19 · [49ab3183b](https://github.com/banshee-data/velocity.report/commit/49ab3183b63ddb9968e294cfafd4fcbbe1b18fb2) · Scene export: the trail as the whole-track smoother's estimate (--smoothed-trail), the filter record a replay keeps, and l5est0002 (#789)
- 2026-10-19 · [06716e961](https://github.com/banshee-data/velocity.report/commit/06716e961b1a756cc8e46cd1ebaad1b04dc6d3c9) · Stand the published box on the ground surface (box_ground), and specs for the trail's noise model and the lost lower body (#788)
- 2026-10-17 · [a474b2dc3](https://github.com/banshee-data/velocity.report/commit/a474b2dc32268cd648b73dfcdb0fa47624ce1a2b) · The published box on every track observation, drawn in the web live view; schema detection's early exit fixed (#769)
- 2026-10-17 · [959eaa020](https://github.com/banshee-data/velocity.report/commit/959eaa020e3381f3f3957b7d01cac513f2fa3f5b) · Held extents that yield (geom0010): the trucks' length given back, stays off (#772)
- 2026-10-17 · [25fe020b2](https://github.com/banshee-data/velocity.report/commit/25fe020b20f831ce77572c523ed4d052282bc993) · The published box's merge guard (geom0009): admitting a growing body's spans fails by a tenth of a point, stays off (#770)
- 2026-10-17 · [62623bd4a](https://github.com/banshee-data/velocity.report/commit/62623bd4a4f5a5340599af33e1ecf3adc12707cd) · Overlap end on the body's returns, keeping the older track (l5id0004): passes held out, stays off pending label0001 (#768)
- 2026-10-17 · [fddc65f8c](https://github.com/banshee-data/velocity.report/commit/fddc65f8c79caf7d6ec624bbb3dddd768afb2c5b) · Duplicate tracks counted; identity options and a new overlap end scored (l5id0001-0003), all stay off (#767)
- 2026-10-17 · [3acd80aa9](https://github.com/banshee-data/velocity.report/commit/3acd80aa90b228813dbfb0caaa00d657146ae170) · Exclusive published box (geom0008): tried, failed its rule, stays off (#766)
- 2026-10-16 · [79ac3feec](https://github.com/banshee-data/velocity.report/commit/79ac3feec0dc449dd7fc996939b01025be1d6d5b) · Published box model on by default; geom0006 and geom0007 refinements answered (#765)
- 2026-10-16 · [fd48d1b46](https://github.com/banshee-data/velocity.report/commit/fd48d1b46881e9c0ed320ea8d2706c73f5b43a51) · Published box that holds its returns and turns like a vehicle (box_model, geom0005) (#764)
- 2026-10-16 · [c521e4d34](https://github.com/banshee-data/velocity.report/commit/c521e4d346f01fb11a9d7f8d82b2c31b31577156) · Follow-up experiments: sensor knocks in the corpus, where reviewed returns are lost, the dwell policy's clock, and CMR on both corpus segments (#758)
- 2026-10-16 · [d7dec541a](https://github.com/banshee-data/velocity.report/commit/d7dec541a21e2ecf4c7899e78825f613bf453153) · Experiment progress tracking, and four experiments answered overnight: W3, the region map, a dwell policy and a range-adaptive eps (#756)
- 2026-10-11 · [bd4907d79](https://github.com/banshee-data/velocity.report/commit/bd4907d79bb013c497e5373124399600359401ed) · Geometry convergence W0, W7, W2, W1a, W1b: predeclared levels, box containment, the rectangle fit and the heading observed from it (#720)
- 2026-10-09 · [a8f9fd596](https://github.com/banshee-data/velocity.report/commit/a8f9fd596bd5378004572833b5e86d38c0f83d0a) · Solid body against kirk0's physical references: opt-in heading and extent corrections, guarded on the corpus, and the geometry convergence plan (#717)
- 2026-10-08 · [b9430bc37](https://github.com/banshee-data/velocity.report/commit/b9430bc37d228262cdcc4743c75aa8d0243c0745) · Facet follow-ups: F0 backlog items, the 2.3 m LiDAR mount height, slope-aware ground (#714)
- 2026-10-06 · [607a7088f](https://github.com/banshee-data/velocity.report/commit/607a7088f8b55841e8c12620f3942f4b349472cd) · l5tracks: measure track length across a gap from the last observed point (#701)
- 2026-10-06 · [5c2deadfd](https://github.com/banshee-data/velocity.report/commit/5c2deadfd4fa0aea2ca5d8dbd4c5e903572f0084) · run statistics and track quality columns: store what the tracker counts (#690)
- 2026-10-06 · [c98a552c5](https://github.com/banshee-data/velocity.report/commit/c98a552c5508463675ecf7b449f1ca12140e3ac0) · select the span and near-edge percentiles, balanced timing, D2 corpus refresh, and #676's records (#678)
- 2026-10-05 · [901b250ee](https://github.com/banshee-data/velocity.report/commit/901b250eeb8baadbd73e5a855db5bf4f36822fe0) · near-edge follow-ups: S2.4 persistence, update-cost profile, coverage survey, D2 re-run (#676)

### September 2026

- 2026-09-29 · [c962e3233](https://github.com/banshee-data/velocity.report/commit/c962e3233831267f6849bee2e6ae85e05a045d53) · S2.3: the A1 ablation arm (near_edge_track_a1) (#650)
- 2026-09-29 · [7c94be9d5](https://github.com/banshee-data/velocity.report/commit/7c94be9d5fbe5ba1548359fa10d2f95e817c3c56) · S2 T5: the rank-one medoid holds the lateral position an end face leaves open (#649)
- 2026-09-29 · [353d3107e](https://github.com/banshee-data/velocity.report/commit/353d3107edfa1f2b7b9dee1d41ad3b33dcadda7b) · S2.2: the near-edge state machine on the tracked filter (#633)
- 2026-09-29 · [e05168cde](https://github.com/banshee-data/velocity.report/commit/e05168cde23e3aafd0e52dde7193047ff098d138) · S2.4: each point estimate states its reference point and support token (#634)
- 2026-09-27 · [10d4c5204](https://github.com/banshee-data/velocity.report/commit/10d4c52045282ee4f74743bc4d0872d7661d6bb3) · S2.1 T3: course-aligned faces on the solid body (#624)
- 2026-09-27 · [283bf70b0](https://github.com/banshee-data/velocity.report/commit/283bf70b0b442edc90d4ae818ff09de9aaf07b2c) · S2.1: face-transition remedies, full cluster members and a declared sensor origin for the solid body (#621)
- 2026-09-27 · [d8c873656](https://github.com/banshee-data/velocity.report/commit/d8c87365634d83a5bf15e31884dcd5e83a785fee) · S1: honest body anchors, support detail, and a solid-body reader for the field run (#618)
- 2026-09-27 · [251c2ee6b](https://github.com/banshee-data/velocity.report/commit/251c2ee6b859f56a6fd707f7a7bae8be2276a5a5) · S0: coverage-qualified continuity replay, static-occluder scene, VRLOG shed test (#617)
- 2026-09-27 · [ec5dc799c](https://github.com/banshee-data/velocity.report/commit/ec5dc799ce49f24365cb66fc184b592c8109bd34) · 0.5.2.x consolidation: solid bodies, adaptive noise, identity options, provisional headway field run (#614)
- 2026-09-25 · [bf07c38b3](https://github.com/banshee-data/velocity.report/commit/bf07c38b36d2b26c03f17b08f4033b6ef5aef181) · l5tracks: fixed-assignment RTS smoother, refined-estimate persistence and horizon comparison (opt-in) (#605)
- 2026-09-25 · [ce2efb664](https://github.com/banshee-data/velocity.report/commit/ce2efb6640360a4ffdc1c2e8ad276e02acdc08a9) · l5tracks: occlusion continuity — existence separate from observation (default-off) (#603)
- 2026-09-24 · [4dfbab401](https://github.com/banshee-data/velocity.report/commit/4dfbab401fb51103d99aea64f8a7fd558b73145d) · l4bobserve: foreground-complete observation profile, frame records and an opt-in L4 tap (#599)
- 2026-09-24 · [eefe270d7](https://github.com/banshee-data/velocity.report/commit/eefe270d7e8ac8d5bace8e9738447eed1775a18b) · l5tracks: capture-time boundary for prediction, coast age and expiry (#597)
- 2026-09-24 · [2a885309c](https://github.com/banshee-data/velocity.report/commit/2a885309c8be5d8fa27ff4913fd90b3ac6739ad9) · l5tracks: exact rectangular Hungarian assignment (1e18 sentinel precision defect) (#600)
- 2026-09-24 · [978fa7557](https://github.com/banshee-data/velocity.report/commit/978fa7557436eb2fd472dae3a727d045d6dba8df) · state estimation: reproducible evidence and measurement baseline (#559)
- 2026-09-06 · [2c6191ae6](https://github.com/banshee-data/velocity.report/commit/2c6191ae6ac699c740aa0b6cc40dc55ea9c06b7b) · VRLOG web profile (#567)
- 2026-09-03 · [fb876804e](https://github.com/banshee-data/velocity.report/commit/fb876804ebfba8067834fb92fa48f88ef713c5d3) · pipeline profiles (#566)

### August 2026

- 2026-08-31 · [a88159a46](https://github.com/banshee-data/velocity.report/commit/a88159a46901ef5efc5d9540d46ed765403b1270) · LiDAR state sync (#555)

### April 2026

- 2026-04-12 · [4e1505fb8](https://github.com/banshee-data/velocity.report/commit/4e1505fb8bc4bfba041fd3119ac96355e0ee85dc) · deprecate Python PDF, STYLE (#463)

### March 2026

- 2026-03-22 · [c19ef62aa](https://github.com/banshee-data/velocity.report/commit/c19ef62aacd27fd3247583c5c3662e0d6615b3ee) · lidar tracks cleanup (#419)
- 2026-03-21 · [9cab67465](https://github.com/banshee-data/velocity.report/commit/9cab674657913eb6209f255d9b35603c932bce78) · tech debt removal (#416)
- 2026-03-21 · [385953178](https://github.com/banshee-data/velocity.report/commit/3859531780f64ee65408eaf004ee3c96fc646e4a) · breakup big'uns (#412)
- 2026-03-21 · [cc31d7a75](https://github.com/banshee-data/velocity.report/commit/cc31d7a7543b3046acd8efc8c4317eb1e5d03ea9) · l8-l10 refactor 😱 (#409)
- 2026-03-20 · [a67a8b496](https://github.com/banshee-data/velocity.report/commit/a67a8b4967ff05c49deb8ae233397afa73752d71) · config refactor (#407)
- 2026-03-19 · [bba5e1aff](https://github.com/banshee-data/velocity.report/commit/bba5e1aff3cc5e685133c5a5b9b8eb0e01af1a05) · set db boundary (#406)
- 2026-03-19 · [45a2d1573](https://github.com/banshee-data/velocity.report/commit/45a2d1573d714b616f993c9eeffd36e2a6368253) · breaking migration, cleanup (#400)
- 2026-03-14 · [a605076ed](https://github.com/banshee-data/velocity.report/commit/a605076edcc5e0a74a889ca90c8837c35619d14a) · vrlog update (#381)
- 2026-03-11 · [230e21964](https://github.com/banshee-data/velocity.report/commit/230e2196490e6e8fa940a2ee59e3aab568e038b6) · tagged logger and speed ratio (#370)
- 2026-03-11 · [99c7b99ba](https://github.com/banshee-data/velocity.report/commit/99c7b99ba35e6653f5ea3a1f1f37d6066f8956c0) · standardise naming conventions (#366)
- 2026-03-11 · [2933f1ac9](https://github.com/banshee-data/velocity.report/commit/2933f1ac903a38fc2f1e4b168ad61dad0ed2be39) · rename PeakSpeedMps to MaxSpeedMps (#361)
- 2026-03-11 · [9984c2df9](https://github.com/banshee-data/velocity.report/commit/9984c2df9187cdc80402bcd2285b6caacd1b0fa6) · LidarFrame Points + PolarPoints (#364)
- 2026-03-09 · [d28fcddf1](https://github.com/banshee-data/velocity.report/commit/d28fcddf1088d38f75045e177cb440dc8fb25d26) · pcap playback fix (#352)

### February 2026

- 2026-02-24 · [fe1b34a7f](https://github.com/banshee-data/velocity.report/commit/fe1b34a7ff62859e65ccfe0e0d8483c32031f3c7) · ui polish (#328)
- 2026-02-22 · [da569eef0](https://github.com/banshee-data/velocity.report/commit/da569eef013a9752c0510b0e39645081c19a1042) · pcap performance fixes (#313)
- 2026-02-22 · [d6d8f031a](https://github.com/banshee-data/velocity.report/commit/d6d8f031a44b6775d7934a2de42c018396e2e3bf) · LiDAR OBB heading stability, bbox dimension standardisation, and geometry-coherent tracking proposal (#310)
- 2026-02-22 · [0af7a1b4f](https://github.com/banshee-data/velocity.report/commit/0af7a1b4f317670ef93c4353a67bb81577c844c9) · implement region-adaptive parameters (#307)
- 2026-02-20 · [eed272281](https://github.com/banshee-data/velocity.report/commit/eed272281e98787cf5a64651045887e7b1e3c61b) · add more tests (#289)
- 2026-02-19 · [ff03ce26d](https://github.com/banshee-data/velocity.report/commit/ff03ce26dce9ea34f9aa6d52f3d1a79963d1f04c) · migrate Debugf to Opsf, Diagf, Tracef (#287)
- 2026-02-19 · [0b6a9ee6a](https://github.com/banshee-data/velocity.report/commit/0b6a9ee6a02fbd030110bfda2a02337b152cbdbe) · LiDAR layer alignment (#280)
- 2026-02-16 · [2ab3346f9](https://github.com/banshee-data/velocity.report/commit/2ab3346f9f5aca409987c2c234d8d48a97589a34) · improve LiDAR tracks (#276)
- 2026-02-15 · [a79bf65df](https://github.com/banshee-data/velocity.report/commit/a79bf65dfd504e96e37972e711230f22261bdeed) · Human-Involved Numerical Tuning (HINT) (#270)
- 2026-02-11 · [7d3e48f46](https://github.com/banshee-data/velocity.report/commit/7d3e48f46701bcfcdb63ea0921924660850615ce) · but wait, there's more (tests) (#267)
- 2026-02-11 · [83e71df28](https://github.com/banshee-data/velocity.report/commit/83e71df2873b9f6d73c8b884eafe517331473f86) · .vrlog replay and track labelling (#262)
- 2026-02-10 · [3138ee915](https://github.com/banshee-data/velocity.report/commit/3138ee9159214cea2b04573e656e83770775ab59) · lidar tuning refinement (#259)
- 2026-02-10 · [43a50b0e5](https://github.com/banshee-data/velocity.report/commit/43a50b0e5914c5541ff62a940f1f4585d45fc83e) · tune pcaps analysis (#254)
- 2026-02-09 · [7e86b5f0c](https://github.com/banshee-data/velocity.report/commit/7e86b5f0cc824fbce182396b607f1dcaf6559cf5) · track label-aware auto-tuning (#250)
- 2026-02-07 · [d89ff9a28](https://github.com/banshee-data/velocity.report/commit/d89ff9a2803844a37ece253e09199f94bf33d628) · single config, param sweep dashboard (#245)
- 2026-02-06 · [89b90de6e](https://github.com/banshee-data/velocity.report/commit/89b90de6e1d525c2a22448c81605820b1545e9d5) · visualiser m5 + m6 (#243)
- 2026-02-05 · [bce3f3e1b](https://github.com/banshee-data/velocity.report/commit/bce3f3e1bd84f8eac0d7b6f1f8d762707dfb42e5) · visualiser m3.5 + m4 (#240)
- 2026-02-04 · [6a79f89f5](https://github.com/banshee-data/velocity.report/commit/6a79f89f500e9014aa5d9e0cc24a8d32d9a1a46c) · visualiser m2 + m3 (#239)
- 2026-02-02 · [5d2551bec](https://github.com/banshee-data/velocity.report/commit/5d2551bec8998bbf6cd7482b91d7db2453544b12) · refactor CI, add e2e test (#232)

### January 2026

- 2026-01-31 · [27eed7c32](https://github.com/banshee-data/velocity.report/commit/27eed7c32d8f7d0aaa3d39821aa05bd4a4a4996b) · Increase test coverage for internal/lidar and internal/db packages (#223)
- 2026-01-30 · [b3d7852ef](https://github.com/banshee-data/velocity.report/commit/b3d7852ef7932121f2f8de9661dfe940e6f70fe1) · update tests (#217)
- 2026-01-30 · [7a5258042](https://github.com/banshee-data/velocity.report/commit/7a5258042299e4139ae2b867ccdc496c7f7e1e66) · improve test coverage (#213)
- 2026-01-17 · [a2f54d00c](https://github.com/banshee-data/velocity.report/commit/a2f54d00cd9b097661046a893dde1ad5586544f9) · adaptive LiDAR background grid + dash (#190)
- 2026-01-13 · [a9808a591](https://github.com/banshee-data/velocity.report/commit/a9808a591b75534770874c39855fa753e494f583) · lidar trails investigation (#188)
- 2026-01-11 · [fb50d00f3](https://github.com/banshee-data/velocity.report/commit/fb50d00f3dc551ca8da2711aca013a0dbbd5afc1) · extend `pcap-analyze`, add benchmarking (#187)
- 2026-01-06 · [17ce439cc](https://github.com/banshee-data/velocity.report/commit/17ce439cc64fffa382df85b4f5aa68072561dbca) · foreground forwarding + debugging (#176)

### December 2025

- 2025-12-10 · [1f11236bd](https://github.com/banshee-data/velocity.report/commit/1f11236bd26ab9306c6c7f89bb220342784f1ce3) · LiDAR track visualisation UI (#158)
- 2025-12-02 · [958186e9a](https://github.com/banshee-data/velocity.report/commit/958186e9a49bf380e330570860ee5eccbbb55e66) · LIDAR foreground tracking API (#144)
