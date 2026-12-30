# Sensor knocks, scene clutter and an accountable foreground

Keep a knocked, creeping or lifted tripod, and wind-moved scenery, out of published traffic
figures, and give every measurement or track the pipeline holds back a reason an operator can
review. The work starts with an audit of the figures Scott at Clay actually feeds and with one
observation-support contract shared with the Marina shared-detection guard. Live detection and
recovery follow, default-off, and only once real knocks show they pay. The pose, support and
assessment contracts are the ones in-motion tracking will reuse.

- **Status:** Proposed. Revised after the owner's review of PR #1443. Rests on oracle run B
  (Opus) and the unblinded [Astera cross-check](../research/lidar-scene-motion-clutter-oracle-response-astera.md);
  run A (Fable) could not start and was dropped
- **Decisions:** none yet. Any change to which tracks a published figure counts needs a decision
  entry with its measured effect (item 10); this plan proposes, it does not take one
- **Layers:** L1/L2 offline tooling (`lidar-pose-step`), L3 grid, L4 pose hook, L5 observation
  support and lifecycle, L6 assessment, filter record, scene export and reports, visualiser
- **Target:** unscheduled; backlog rows to be agreed with the owner. Items 1 to 7 change no live
  default
- **Companion plans:** [scene-change recovery sprint](lidar-scene-change-recovery-sprint-plan.md)
  (this plan supplies its S2 evidence and narrows its S3), [route capture](lidar-route-capture-plan.md)
  (the stop stabiliser shares item 8's pose fit), [nudge tolerance](static-sensor-nudge-tolerance-plan.md)
  (item 4's census is its measurement A), [state estimation](lidar-state-estimation-plan.md)
- **Evidence:** [oracle brief](../research/lidar-scene-motion-clutter-oracle-brief.md),
  [response B (Opus)](../research/lidar-scene-motion-clutter-oracle-response-opus.md),
  [Astera cross-check](../research/lidar-scene-motion-clutter-oracle-response-astera.md),
  [Marina shared detection](../lidar/operations/marina-broderick-track-continuity-audit.md#confirmed-shared-detection-on-homepage-track-001b)
- **Change log:** each behaviour change this plan lands gets a line in the
  [tracker update index](../lidar/operations/tracker-update-index.md) with its activation,
  evidence and any later promotion or rollback

## Motivation

At Scott and Clay (clip `808580ced`), the operator saw nearby trees tracked as pedestrians from
frame 12430 until the background absorbed them. The raw returns show a knock. The sensor began to
move 1.5 s before that frame and reached 0.54° of rotation and 4 cm of translation in two stages
over about 6 s, then held that pose. A pickup followed 32 s later, and its last 1.3 s are inside
the clip. In the run's track table, 92 confirmed tracks were born in the knock's 8 s against 5.7
expected, and 121 in the pickup's 1.4 s.

Those are run-table counts, not figure counts. The scene's vehicle speed summary reads the maxima
of car-class tracks ([timeline.go](../../internal/scene/timeline.go)); direction summaries and
timeline categories select their own tracks. How much of either burst reached a published figure
is not yet known, and finding out is the first item.

Knocks are common: seven of 23 corpus placements hold at least one, none recorded. Nothing in the
live or replay pipeline responds. The same weakness in L5 shows at Marina, where a joined cluster
updated track `001b`'s filter, box and speed for six rotations. A pose hold and a shared-detection
guard need the same thing: an observation the pipeline does not trust must not change a track's
trusted state.

## Current state

Checked against `main` at `189764dd7`, unless a report is cited.

- **Detection.** `EvaluateSensorMotion`
  ([background_drift.go](../../internal/lidar/l3grid/background_drift.go)) is called only by
  `pcapsplit`. The L3 mask it reads is one-sided under foreground refinement, so the sign of a
  departure is lost before it gets there.
- **Recovery.** Only background-like returns update a cell's EMA
  ([foreground.go](../../internal/lidar/l3grid/foreground.go)), so after a step the grid recovers
  through other paths:
  - neighbour confirmation;
  - the far-return relearn;
  - the uncapped drain of `TimesSeenCount`;
  - the deadlock breaker;
  - the region windows.

  Which of these ended Scott's phantoms is not known.

- **Tracker state.** A matched observation updates motion, support and hits before the merge flag
  is read, and the box and bumper read it later in the same frame
  ([tracking.go](../../internal/lidar/l5tracks/tracking.go)). `UpdateGap` advances prediction and
  expiry in capture time without an observation. Confirmed tracks coast for 25 rotations (2.5 s).
- **Filter record.** The opt-in replay sidecar
  ([filter_record.go](../../internal/lidar/l9endpoints/recorder/filter_record.go)) records applied
  observations, prediction, posterior and support. It cannot say an observation was withheld.
- **Offline fit.** `lidar-pose-step` fits a robust rigid transform between windows of raw returns,
  with sector, conditioning and held-out checks. It reads pcapng only.
- **Pose in the pipeline.** `PoseProvider` exists only in plans. `TransformToWorld` in
  [cluster.go](../../internal/lidar/l4perception/cluster.go) takes a pose, and every caller passes
  nil.
- **Clutter gates.** The l6cls0002 gates all failed, because stopped cars share clutter's
  kinematics. Region terciles rank settling spread; lanes are volatile for what lies behind them.
- **Vocabulary.** L6 emits car, bus, pedestrian, cyclist, bird and `dynamic`. Nothing records why a
  track, or one of its observations, was not trusted.

## Findings

| Area            | Current state                                                            | Severity | Release view                                    |
| --------------- | ------------------------------------------------------------------------ | -------- | ----------------------------------------------- |
| Figure exposure | Scott's bursts are in the run table; their reach into figures is unknown | High     | Audit first (item 1), before any exclusion      |
| Trusted state   | Untrusted observations still update filter, hits, box and bumper         | High     | One support contract for pose and Marina        |
| Clip bounds     | Scott's clip includes 1.3 s of pickup                                    | High     | Trim reviewed intervals (item 4)                |
| Live response   | None; the grid recovers by side paths                                    | Medium   | Default-off hold and protected rebuild (item 9) |
| Accountability  | No withheld-observation record; no assessment field                      | High     | Filter record and assessment first (item 5)     |
| Scene motion    | No working rule                                                          | Medium   | Track-level rule after blind held-out grades    |
| Moving sensor   | Needs the same pose, support and assessment contracts                    | Low now  | Share interfaces; qualify separately            |

## Design

### One observation-support contract

An observation that the pipeline does not trust is withheld from trusted tracker state. Two causes
need this now: a pose that is suspect or unavailable, and the Marina shared detection. A withheld
observation contributes:

- no filter update;
- no hit;
- no geometry or extent;
- no velocity;
- no bumper estimate;
- no classifier feature.

The track advances by prediction alone, through `UpdateGap` in capture time. A track with no
independent observation coasts with its last supported extents. Withholding happens before
assignment is final, so a withheld cluster cannot claim a track or birth one.

The support reason is recorded on the sample: `pose_suspect`, `pose_unavailable`,
`ego_motion_transition` or `shared_detection`, beside the existing observation support states.
The opt-in filter record gains the withheld observation, the tracks it would have updated and the
reason, plus a flag saying the diagnostic was on, so an absent event can be read. `Observed` keeps
its meaning.

The contract's regression is the first resumed sample after a hold or a guarded merge. It must be
a qualified observation, and its state must equal a replay in which the withheld observations
never existed. A candidate that removes a visible spike by hiding output while the estimator still
learns from it fails.

### The pose of a placement

A placement is a list of pose epochs: piecewise-constant segments and the transition intervals
between them. Each epoch records:

- an id and its capture-time span;
- its transform to the registered epoch, rotation and translation;
- the transform's covariance in a declared tangent frame, and its unobservable directions;
- the fit and source digests that produced it.

The convention is the tool's, x_before = R·x_after + T, and
T_world,after = T_world,before · T_before,after. Raw returns stay unchanged in recordings, with the
transform beside them. L4 to L6 work in the registered epoch's site frame through
`TransformToWorld`. X6 qualifies composition against independent anchors; when neither
composition nor a direct fit meets the spatial budget, the epoch publishes local coordinates with
world registration marked unavailable.

Creep is tracked against the frozen reference. Refits are logged in capture time, and published
coordinates stay reproducible. A new epoch opens, or the interval is marked unavailable, when
accumulated creep exceeds the analysis budget.

### Detecting a step

Three monitor arms are compared at matched cost:

- a departure-share screen on signed raw departures;
- an uncertainty-scaled pose statistic from a per-rotation rigid fit, translation included;
- the combination: the screen triggers the fit.

Sign balance and sector spread are diagnostics, not decision rules. Real translation on one-sided
support can depart with one sign, and a near vehicle can hide several sectors. The fit abstains on
weak observability in the information matrix. No threshold, sample size or CUSUM drift and limit
is set until item 8 calibrates them on observable tripod rotations, stratified by support. The
0.007° pre-onset comparison is not used: its window overlaps the onset.

### Responding

- **Suspect.** From the trigger, L3 learning freezes and every observation is withheld under the
  support contract. Tracks advance by prediction; births are held. One event id spans a two-stage
  move such as Scott's 2.6 s plateau. A shadow-association arm, which associates but writes
  nothing, is compared if availability under the plain hold is poor.
- **Expiry and reacquisition.** The hold does not extend the coast budget. A confirmed track with
  no trusted observation for 25 rotations (2.5 s) ends by the ordinary expiry. After recovery, a
  detection that would have continued it starts a new track, linked to the ended one by an explicit
  continuation record with its reason and gap, never by reusing the identity silently. Speed is
  unsupported across the gap. A track carried inside the budget keeps its identity only after a
  supported reacquisition in the common frame, with no competing match.
- **Stopped occupancy.** The footprints of tracks confirmed and stationary before onset are
  retained for the rebuild's protection even when those tracks expire during the hold.
- **Rebuild first.** After the pose is stationary (5 s of qualified support is the development
  arm), rebuild L3, reinitialising or explicitly remapping dependent state and keeping the old
  snapshot. Births in cells younger than the lock threshold are held.
- **Correction only if attribution says it pays.** Mapping points into the reference rays is
  compared with the rebuild only after item 6 shows what share of phantom-track time a correction
  could remove.
- **Clocks.** Onset-to-usable and settlement-to-usable times are measured separately. A false
  trigger is charged as lost coverage and any expiry it causes.

### Measurement validity and actor assessment

Measurement validity and actor assessment are recorded separately, as are publication policy and
both of them:

| Level          | Field                  | Values                                                                                                       |
| -------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| Observation    | Support reason         | Existing support states plus `pose_suspect`, `pose_unavailable`, `ego_motion_transition`, `shared_detection` |
| Interval       | Pose availability      | Epoch id, transition, unavailable, with capture-time bounds                                                  |
| Track          | Actor assessment       | `road_user`, `scene_motion` (with a sub-reason), `not_road_user`, `unresolved`                               |
| Track relation | Fragment, continuation | An explicit link to the other track, with its reason                                                         |
| Legacy         | Assessment absent      | Read as `not_assessed`, never as `road_user` or `unresolved`                                                 |

A real car with one ambiguous interval stays `road_user`; only the interval's samples are
withheld. Stationary is a behaviour. Assessments carry a capture-time watermark, a reason and a
revision; they may change before a named finality boundary. A correction that silently changes a
final figure fails. During shadow evaluation, legacy and `unresolved` tracks keep their current
eligibility.

### Figures reconcile to their own populations

Each figure is reconstructed in shadow against the population it actually uses:

- the vehicle speed summary, which reads car-track maxima including accumulated `MaxSpeed`;
- direction summaries;
- timeline categories.

For each period the report shows:

- the baseline and changed denominators;
- eligible track ids and samples;
- unique passages where the figure counts them;
- losses by reason;
- availability;
- p85 and p98 recomputed from eligible observations.

Including all `unresolved` tracks is a sensitivity scenario, not a bound, because it can move a
rank either way. A figure that cannot reconcile to its recorded population fails. Every exported
scene names its producer build, effective config fingerprint and source VRLOG digest, as the
tracker index's logging proposal sets out.

### Scene motion

Decide at track level, after the fact. Never refuse at birth.

- **Starting evidence:**
  - depth in front of an anchored surface, relative to the cell's envelope;
  - ground contact, with visibility and uncertainty;
  - bounded repeat displacement;
  - patch recurrence.
- **Added only on held-out gain:** canopy overlap, heading and extent features, each tested by a
  stratum-matched ablation (site, range, visibility). A feature with no gain after matching is
  dropped.
- **The canopy prior** prioritises review only, and is disabled where its vintage and registration
  are not validated.
- **Association damage** is measured separately: clutter-adjacent association errors are
  inspected, and ambiguous samples are marked before they update L5.
- **Controls:** a shrub beside a slow pedestrian and a queue under foliage must survive.
- **No learned segmenter** until a frozen simple baseline leaves a stable, labelled residual.

## Scope

Items 1 and 2 run in parallel and come first. Rules are frozen in each item's spec before it is
scored.

### Item 1: Scott figure audit, in shadow

**Summary:** Reconstruct one exact Scott figure or candidate export end to end and measure how much
of the knock and pickup reached it.

**Steps:**

1. Freeze the run, capture bounds, queries, scene export revision, class and speed policy and the
   output population.
2. List the eligible track ids and samples inside the knock and pickup windows, and reviewed
   stopped road users who enter those windows.
3. Show each figure's denominator and p85/p98 with and without the candidate exclusions, with
   legacy and `unresolved` handling stated.
4. Rule: a figure whose baseline population excludes the affected tracks needs no exclusion for
   them, and claims no Scott benefit.

**Milestone:** unscheduled (M)

### Item 2: Marina shared-detection guard, shadow then opt-in

**Summary:** The first user of the support contract. Owned by the
[Marina proposal](../lidar/operations/marina-broderick-track-continuity-audit.md#proposed-shared-detection-guard);
listed here because items 5 and 9 share its contract.

**Steps:**

1. Freeze both `001b` merge intervals as development evidence. Hold out close passes, stop cases,
   and single wide or articulated vehicles.
2. Define which retained cluster members are available in production, and when the guard abstains.
3. Shadow arm: record what the guard would withhold, why, and which separate observations remained.
4. Opt-in enforcement before any public replay is regenerated. Reject the shared cluster before
   assignment and birth, and keep independent detections eligible. Check identity, extrema, box
   and bumper state, following metrics and Pi p99 against the shipped Student-t baseline.

**Milestone:** unscheduled (M)

### Item 3: classic pcap in `lidar-pose-step`, qualified

**Summary:** Read the December captures directly. Qualify against the pcapng path on timestamps,
selected packets, decoded rotations and fit tolerances across a part boundary, using the brief's
Scott fit as the reference.

**Milestone:** unscheduled (S)

### Item 4: pose census and boundary trim (X1 with X5)

The [eight-recording end check](../lidar/operations/survey-end-motion.md) gives four candidate
boundaries, the IDs affected and the peak tables to review before changing an export.

**Summary:** An epoch table for every December clip and corpus placement, and trimmed bounds where
an independently reviewed pickup or set-down falls inside a clip.

**Steps:**

1. Coarse discovery as in l3bg0014, then rotation-level boundary refinement. Freeze the known
   positives (Lombard–Laguna's +0, +121 and +285 s; Scott's −1.5, +2.7 and +32 s) with matched
   quiet and occluder windows. A missed positive voids the census.
2. Report every labelled miss, unobservable interval and candidate event. Infer no prevalence rate
   from reviewed positives.
3. A trim reports the passages and usable samples on both sides, stopped users and short crossings
   included. It must not remove an eligible passage, or assign movement beyond a track's last valid
   observation.

**Milestone:** unscheduled (M)

### Item 5: support contract, filter record and assessment fields

**Summary:** The contract's records, without live pose logic: withheld-observation events in the
filter record, the support reasons, the assessment field and its revisions, and report
reconciliation.

**Steps:**

1. Filter record: the withheld observation, the affected tracks, the reason and the
   diagnostic-enabled flag; older runs stay readable.
2. Assessment and continuation records as in the design; legacy rows read `not_assessed`.
3. Acceptance (X9):
   - round-trip of legacy and current records;
   - a mixed-validity passage;
   - end of file during a suspect state;
   - a late revision;
   - each candidate reconciled once in the track ledger, and each figure in its own baseline
     population.

**Milestone:** unscheduled (M)

### Item 6: phantom attribution

**Summary:** Join the per-return decision trace to source returns, clusters and confirmed
phantom-track time at Scott and Lombard–Laguna, with a durable join on the same capture clock.

**Rule:** compare unchanged processing, a perfect-pose correction and a protected rebuild on the
same events. Correction is built only if it removes a material share of confirmed phantom-track
time without losing reviewed road users; a return-level gain alone does not justify it.

**Milestone:** unscheduled (M)

### Item 7: state contamination control

**Summary:** Run real steps through the support contract item 2 exercises on Marina.

**Rule:** check L3 updates, the L5 correction, hit and miss counts, box and bumper state, and the
first resumed qualified sample. A candidate that hides output while the estimator learns the step
fails.

**Milestone:** unscheduled (S), after items 2 and 5

### Item 8: the monitor, offline (X2)

**Summary:** The three monitor arms on checked-in parameter sets, with Scott and Lombard–Laguna
assigned to development or held-out roles before anything is scored.

**Steps:**

1. Calibrate on development placements: per-rotation fit noise by support stratum, cell budget
   and CUSUM parameters. Freeze one configuration.
2. **Development screen**, on the corpus's quiet static parts (about 7.1 h). Zero false confirmed
   steps there bounds the rate only at 0.42 per hour (one-sided 95%, −ln 0.05 / 7.1 h). That
   guides development; it does not qualify release.
3. **Release gate**, on held-out placements. Target 0.10 false confirmed steps per hour, which
   needs at least 30 h of quiet exposure with none. Report the exposure, episodes, site-level
   concentration and event coverage.
4. **Event cases:**
   - observable rotation steps of 0.1° or more, detected within three rotations of the first
     affected capture time, with packet, frame-close and trigger times kept apart;
   - translation-only disturbances;
   - simultaneous occlusion and knock, scored as bus-only, step-only and bus-plus-step windows;
   - weak-geometry cases where the fit must abstain.

   A confidently wrong transform in any case fails the arm.

5. **Cost:** at most 2 ms per rotation at p95 on the Pi under full pipeline load; check drops and
   p99 too.
6. **Choosing an arm:** the screen is rejected if it hides a held-out step the fit catches. Routine
   fitting is rejected if it adds neither recall nor latency within budget.

**Milestone:** unscheduled (L)

### Item 9: live hold and protected rebuild (X4)

**Summary:** Default-off. A prediction-only hold under the support contract and a protected rebuild.
Correction joins only if item 6 allows it.

**Cases:** the real steps; item 12's staged knocks; kirk0 injections, one per replay, for plumbing
only. A correction inverts an injection by construction, so injections qualify nothing.

**Rule:**

- zero unsupported speed extrema;
- no reviewed road user lost outside declared gaps;
- no reviewed stopped actor lost or learned into the background;
- the first resumed sample qualified (item 7);
- a qualified sample from either stage of a two-stage move, or a second commit after the plateau,
  fails;
- identity breaks, false activations, unavailable time and both recovery clocks reported.

**Milestone:** unscheduled (L)

### Item 10: report-time exclusion policy

**Summary:** Only if item 1 shows the knock or pickup reached a figure. Shadow-report the
counterfactual with qualified pickup trimming and reviewed transition artefacts removed, then bring
the measured effect to the owner for a decision.

**Rule:** a reviewed road-user removal is a hard failure. A low speed criterion still admits
genuine stationary onsets, so every candidate is reviewed, not just screened.

**Milestone:** unscheduled (M), owner decision

### Item 11: review layer and scene-motion rules (X7 then X8)

**Summary:** A visualiser layer per support reason and assessment, with a low-margin queue for
triage. Then feature selection on development sites, and blind grades on held-out sites.

**Rule:**

- Reviewers are blind to the candidate rule.
- Sampling is stratified by site, scene regime and actor risk, with episode-aware uncertainty.
- A harm ceiling and a benefit floor are frozen first. Zero errors in 59 independent removals gives
  a 5% upper bound (one-sided 95%, 1 − 0.05^(1/n)); 30 gives 9.5%. Field tracks from one wind
  burst are not independent.
- A rule that cannot support the approved ceiling, or that almost never acts, stays in shadow.

**Milestone:** unscheduled (L, plus operator time)

### Item 12: staged knocks

**Summary:** At the next field capture, about ten logged taps of graded size. They include
transitions within one rotation, a two-stage move, depth discontinuities, a walker passing and a
person standing near the sensor. Physical results govern the field claim when they disagree with
injections.

**Milestone:** next capture day (field time)

### Item 13: the moving sensor

**Summary:** Share the pose, support, assessment and lineage interfaces. Replace epoch-constant pose
with a deskewed trajectory, and keep the static grid and its thresholds tripod-only. Compare
within-pass, repeat-pass and canopy-prior arms separately, with slow actors and crossings as
controls. X10 runs after route pose qualification.

**Milestone:** with route capture item 5

## Dependencies

- Items 1 and 2 first, in parallel. Item 10 waits on item 1.
- Item 3 gates item 4 and the December cases in items 6 and 8.
- Items 2 and 5 gate item 7; items 6, 7 and 8 gate item 9.
- Item 5 and the review layer gate item 11's grading.
- Gerardus needs an epoch table per clip (item 4) before X6 runs.

## Risks

| Risk                                                               | Likelihood | Impact | Mitigation                                                    |
| ------------------------------------------------------------------ | ---------- | ------ | ------------------------------------------------------------- |
| The bursts never reached a figure, and exclusion work buys nothing | Medium     | Low    | Item 1 measures it before item 10 is built                    |
| A hold hides output while the estimator still learns the step      | Medium     | High   | Support contract; item 7's first-resumed-sample regression    |
| A guard or hold withholds a real road user's observation           | Medium     | High   | Shadow first; held-out close passes, stops and wide vehicles  |
| The monitor looks clean on 7 h and fails in the field              | High       | Medium | Development screen and release gate kept apart; 30 h held out |
| Injected knocks flatter correction                                 | High       | Medium | Injections test plumbing only; real and staged knocks decide  |
| Grades too few or too correlated for the harm ceiling              | High       | Medium | Episode-aware intervals; the rule stays in shadow             |

## Design decisions

Adopted on 2026-12-09 from run B (Opus), the Astera cross-check and the owner's review, after
checking against the data and code:

- One observation-support contract for pose holds and the Marina guard: withheld observations
  change no trusted tracker state, and the first resumed sample must be qualified.
- Audit the actual figure population before any exclusion.
- Rebuild before correction; correction only after attribution.
- Measurement validity, actor assessment and publication policy are recorded separately.
- Monitor thresholds stay unset until calibrated; sign and sector are diagnostics.
- Scene motion is decided at track level, never at birth; no learned segmenter for now.
- The brief's evidence is corrected as follows:
  - **Onset:** departure began at −1.5 s and rose over five rotations.
  - **Size:** the clean pair gives 0.54°, a yaw of 0.37° and a tilt of 0.39°.
  - **The 0.007° precursor** is the onset leaking into the comparison window.
  - **Recovery:** the grid does not relearn by its EMA.
  - **l6cls0002:** its gates failed.

## Open questions

- What uncertainty does a Gerardus registration state, and which snapshot was each December record
  registered against?
- 3DEP's collection date and horizontal accuracy for San Francisco, before the canopy prior is used
  even for review priority.
- Has any published scene asset included Scott's knock or pickup? Item 1 answers it for the
  current export.
- Should a confirmed step stop a recording, or only mark it? An operating decision.

## Checklist

- [ ] Item 1: Scott figure audit in shadow
- [ ] Item 2: Marina shared-detection guard, shadow then opt-in
- [ ] Item 3: classic pcap in `lidar-pose-step`, qualified
- [ ] Specs written for items 1, 4, 6, 8, 9 and 11, rules frozen before scoring
- [ ] Item 4: census and trims
- [ ] Item 5: support contract records, assessment fields and reconciliation
- [ ] Item 6: phantom attribution
- [ ] Item 7: state contamination control
- [ ] Item 8: monitor comparison, development screen and release gate
- [ ] Item 9: live hold and protected rebuild, default-off
- [ ] Item 10: exclusion policy, if item 1 finds exposure; owner decision
- [ ] Item 11: review layer, feature selection and blind grades
- [ ] Item 12: staged knocks at the next capture
- [ ] Item 13: shared interfaces in the route regime
- [ ] Tracker update index lines for each behaviour change as it lands

## Scott declared-event replay

The replay experiment `scott_pose_fixture` uses the capture-time anchor of frame 12430,
1796695069226558330 ns. Its input is the evidence cut of parts 5–7, SHA-256 prefix
`dd5eb90c12f41828`, from the [original measurement](../research/lidar-scene-motion-clutter-oracle-brief.md#provenance).
It withholds any rotation overlapping the declared onset at −1.5 s. One hold spans the
2.6 s plateau, the second movement and five seconds of declared stable pose ending at +10 s.
The later pickup begins at +32 s and stays unavailable through the end of the cut.

During the hold the filter record carries the pose reason, prediction and ordinary expiry.
After old identities expire, the replay saves the frozen grid in `pre_bump_grid.json`,
resets L3 and protects pre-event confirmed boxes, including stopped actors. It expands
these boxes by the displacement implied by the measured rotation and translation. During
the rest of this short epoch it admits foreground measurements only from cells with locked
background. An actor at a previously unobservable cell can therefore remain unavailable.
A post-rebuild birth starts a separate identity. The earlier and later identities require
field review for a continuation across the change of sensor coordinates.

On Hydra, set `SCOTT_CUT` to the original evidence cut and `OUT` to a fresh directory on
directly attached storage. From the checkout of the tested revision run:

```sh
make build-velocity TYPST_EMBED=0
./velocity lidar pcap-replay --pcap "$SCOTT_CUT" --config config/tuning.defaults.json \
  --clip-id 808580ced --include-points --include-debug --output "$OUT/control" \
  --observations "$OUT/control-observations"
./velocity lidar pcap-replay --pcap "$SCOTT_CUT" --config config/tuning.defaults.json \
  --clip-id 808580ced --include-points --include-debug --output "$OUT/fixture" \
  --observations "$OUT/fixture-observations" --experiment scott_pose_fixture
```

Use the exact production tuning file in both commands if run provenance identifies a
different one. Verify both manifests' input digest, build and scoring bounds. Keep the
bump, stable recovery and pickup windows separate, and restrict clip-level counts to
the original clip bounds. Compare false births and trails against raw points in each
window. Use `filter_record.ndjson.gz` to distinguish applied observations from coasting,
report onset-to-usable and settlement-to-usable times, and review every lost identity,
occluded road user and stopped actor. Check speed, stored lifetime maximum, class
evidence and trail length on the first supported row and subsequent clean rows.
The synthetic 1/9/1 m/s case compares those fields to a replay with the bad displacement
removed before tracker update. A clean row inheriting a 9 m/s (20.13 mph) peak fails.
Report field counts and continuity breaks before making any claim about the real scene.
