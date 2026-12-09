# Sensor knocks, scene clutter and an accountable foreground

Keep a knocked, creeping or lifted tripod, and wind-moved scenery, out of published traffic
figures. The same work puts a reviewable reason on every track the pipeline withholds, and builds
the pose and disposition contracts that in-motion tracking will reuse. The first change works at
report time on runs that already exist. Live detection and response follow, default-off, and only
once real knocks show they pay.

- **Status:** Proposed. Rests on one oracle run: the Fable run could not start and the owner
  dropped it. The Opus response's corrections were checked against the data and code before
  adoption.
- **Decisions:** none yet. Withholding tracks from published figures (item 4) needs a decision
  entry before it ships; this plan proposes it, it does not take it
- **Layers:** L1/L2 offline tooling (`lidar-pose-step`), L3 grid, L4 pose hook, L5 lifecycle, L6
  disposition, reports, visualiser
- **Target:** unscheduled; backlog rows to be agreed with the owner. Items 1 to 5 need no live
  pipeline change
- **Companion plans:** [scene-change recovery sprint](lidar-scene-change-recovery-sprint-plan.md)
  (this plan supplies its S2 evidence and narrows its S3), [route capture](lidar-route-capture-plan.md)
  (the stop stabiliser shares item 6's per-rotation fit),
  [nudge tolerance](static-sensor-nudge-tolerance-plan.md) (item 2's census is its measurement A)
- **Evidence:** [oracle brief](../research/lidar-scene-motion-clutter-oracle-brief.md) and
  [response B (Opus)](../research/lidar-scene-motion-clutter-oracle-response-opus.md)

## Motivation

At Scott and Clay (clip `808580ced`), the operator saw nearby trees tracked as pedestrians from
frame 12430 until the background absorbed them. The raw returns show a knock. The sensor began to
move 1.5 s before that frame and reached 0.54° of rotation and 4 cm of translation in two stages
over about 6 s, then held that pose. A pickup followed 32 s later, and its last 1.3 s are inside
the clip. The knock produced 92 confirmed tracks in 8 s against 5.7 expected. The pickup produced
121 more, half of them faster than 2 m/s. All of them are in the run's track table.

Knocks are not rare. Seven of 23 corpus placements hold at least one, none recorded, and six
scored corpus cases straddle one. Nothing in the live or replay pipeline responds. If nothing
changes, every published figure from a knocked placement includes phantom counts, and a pickup's
phantoms can set its p98. The same contracts are on the route regime's path, and the moving sensor
cannot be built without them.

## Current state

Each fact below was checked against `main` at `4e0639ffe` unless a report is cited.

- **Detection.** `EvaluateSensorMotion`
  ([background_drift.go](../../internal/lidar/l3grid/background_drift.go)) is called only by
  `pcapsplit`. Its drift ratio needs half the settled cells to move 0.5 m from the lock, so it would
  probably not see a 0.5° knock (oracle derivation, unmeasured). The mask it reads is one-sided:
  far returns are background under foreground refinement, so the sign of a departure is lost.
- **Recovery.** Only background-like returns update a cell's EMA
  ([foreground.go](../../internal/lidar/l3grid/foreground.go)), so after a step the grid recovers
  through other paths:
  - neighbour confirmation;
  - the far-return relearn;
  - the drain of `TimesSeenCount`, which has no cap;
  - the deadlock breaker;
  - the region windows.

  Which of these ended Scott's phantoms is not known.

- **Offline fit.** `lidar-pose-step` fits a robust rigid transform between windows of raw returns,
  with abstentions. It reads pcapng only; the December captures are classic pcap.
- **Pose in the pipeline.** `PoseProvider` exists only in plans. `TransformToWorld` in
  [cluster.go](../../internal/lidar/l4perception/cluster.go) already takes a pose, and every
  caller passes nil: that is the hook for a site frame.
- **Clutter gates.** The l6cls0002 track-level gates all failed, because stopped cars share clutter's
  kinematics ([l6cls0002](../../data/experiments/l6cls/l6cls0002.md)). No such gate ships.
  Region terciles rank each site's settling spread, and lanes are volatile for what lies behind
  them, so a tercile is not a vegetation label.
- **Vocabulary.** L6 emits car, bus, pedestrian, cyclist, bird and `dynamic`; truck and motorcyclist
  are disabled. `noise` is a human label only. Nothing records why a track is not a road user.

## Findings

| Area           | Current state                                                     | Severity | Release view                                |
| -------------- | ----------------------------------------------------------------- | -------- | ------------------------------------------- |
| Clip bounds    | Scott's clip includes 1.3 s of pickup and its 121 phantom tracks  | High     | Trim before any figure is published         |
| Knock phantoms | 92 tracks in 8 s at Scott; median life 9.3 s; none marked         | High     | Withhold at report time first (item 4)      |
| Live response  | None; the grid recovers by side paths over seconds to minutes     | Medium   | Default-off, after item 5's attribution     |
| Accountability | No disposition field; withheld tracks would vanish without reason | High     | Field and report reconciliation first       |
| Scene motion   | No working rule; tercile and kinematic gates fail on stopped cars | Medium   | Track-level rule only after held-out grades |
| Moving sensor  | Needs the same epoch and disposition contracts                    | Low now  | Reuse; build nothing static-only for it     |

## Design

The oracle's verdicts change the brief's proposal as follows. The response gives the derivations;
this section records what the plan adopts.

### The pose of a placement

A placement is a list of pose epochs: piecewise-constant segments and the transition intervals
between them. Each epoch carries an id, its capture-time span, its transform to the registered
epoch, the transform's covariance and the fit that produced it, under the tool's written
convention, x_before = R·x_after + T. Raw returns stay unchanged in recordings, with the transform
beside them. L4 to L6 work in the registered epoch's site frame through `TransformToWorld`. An
epoch's world pose is the registered pose composed with its transform. X6 checks the composition
against a fresh registration once; Gerardus then holds an epoch table per clip, not a second
record.

Creep is absorbed by the background and recorded as a revision of the epoch: no new epoch, no
track break.

### Detecting a step

The monitor fits a robust rigid transform every rotation against the epoch's frozen reference, on
a seeded sample of about 3,000 planar cells spread over all twelve sectors, and runs a CUSUM on the
fitted rotation. A sign-and-sector screen rejects occluders. A pose change departs in both
directions across at least four sectors; a bus only shortens ranges in one region. The departure
share stays as a diagnostic: a bus can match a knock's share. The per-rotation fit is the stop
stabiliser's registration, built once for both. Thresholds are provisional until X2 measures the
fit's null: ν 0.015°, h 0.05°, a trigger within three rotations, so before `hits_to_confirm`
confirms a phantom.

### Responding

- **Suspect means hold, not drop.** Background learning freezes; existing tracks still associate
  but emit no speed samples; new births are held as tentative with a candidate reason. A false
  alarm costs a delayed confirmation and nothing else.
- **Rebuild first.** After 5 s of stationarity, rebuild with protection for tracks confirmed before
  onset, carried into the new epoch by the transform. Hold births in cells younger than the lock
  threshold.
- **Correction only if attribution says it pays.** Mapping points into the reference rays (never
  resampling the grid) is fine on planar cells. Near-field parallax, depth edges and uncovered
  background defeat it, and the Scott trees are near-field. Item 5 decides whether to build it.
- **Pickup and set-down** end or begin the placement, and clip bounds are trimmed to them.
- A track crosses an unavailable interval only within the coast budget (2.5 s), with projected pose
  uncertainty under 0.25 m, and with no speed sample taken across the gap.

### Disposition

Disposition is a new field on the track, separate from its class. Published figures read
`road_user` only. A stationary road user is `road_user` with a stationary behaviour, never a
withheld track. Withholding reasons, in reporting precedence, with the rest retained:

| Disposition             | Meaning                                                      |
| ----------------------- | ------------------------------------------------------------ |
| `pose_unavailable`      | Observed only while the pose was unknown or the sensor moved |
| `ego_motion_transition` | An artefact of a step under a valid pose                     |
| `sensor_artefact`       | Edge veil, mixed return, multipath, weather                  |
| `fragment`              | Part of another track's body                                 |
| `structural_change`     | A static object that is not a road user arrived or left      |
| `scene_motion`          | Bounded, anchored motion: vegetation, flag, sign, awning     |
| `not_road_user`         | A real object outside scope, such as a bird                  |
| `unresolved`            | The pipeline could not decide; reported as a bound           |

- A recording from before the field shows no disposition ("not assessed"), never `unresolved` or
  `road_user`.
- Dispositions use the existing stage tokens. Figures read `final` only: deletion plus a lag of at
  most 30 s.
- A car whose track crosses an unavailable interval stays `road_user`, with the interval's samples
  excluded.
- Every report states, per figure and period:
  - published, withheld by reason, and unresolved counts;
  - seconds unavailable;
  - the epochs;
  - how many withheld or unresolved tracks exceed the published p85 and p98;
  - each percentile recomputed with `unresolved` included.

### Scene motion

Decide at L6, after the fact. Never refuse at birth: four frames cannot separate a walker from a
swaying shrub, and a refused cluster leaves nothing to review.

- **Evidence kept:**
  - each return's depth against its cell's envelope (a return in front of the tree is not the
    tree);
  - ground contact;
  - net-to-path ratio;
  - anchor radius;
  - extent instability;
  - canopy and lane overlap.
- **Evidence dropped:** per-cell flicker, multimodality and sway frequency. They summarise the
  same range series the terciles rank, and lanes confound them.
- **The canopy prior** is context only, dilated by its uncertainty. It raises review priority and
  never withholds on its own.
- **Merged or growing tracks** go to `unresolved`, never `scene_motion`.
- **No learned segmenter.**

A rule withholds tracks only after held-out operator grades show no road user among at least 30
withheld tracks at every site. That gives a 95% bound of 10% per site; anything tighter is out of
reach with the grades available.

## Scope

### Item 1: classic pcap in `lidar-pose-step`

**Summary:** Read the December captures directly; positive control is the brief's Scott fit,
figure for figure.

**Milestone:** unscheduled (S)

### Item 2: pose census and boundary trim (X1 with X5)

**Summary:** An epoch table for every December clip and corpus placement, and trimmed bounds where
a pickup or set-down falls inside a clip.

**Steps:**

1. Sweep each placement as l3bg0014 did. Class each change as step (persistent, over 0.03° or
   0.3 cm), transient, creep, or boundary motion (under half the median static cells in 10 s, or a
   median departure over 0.5 m for 1 s).
2. Controls: Lombard–Laguna's +0, +121 and +285 s; Scott's −1.5, +2.7 and +32 s. A miss voids the
   census.
3. Trim 1 s before the first rotation over three times the null; report the tracks removed and the
   figures moved. Fail if a trim removes a track with at least 2 m of net displacement that began
   2 s or more before onset.
4. Report births against the base rate around every change over 0.01°, so the 0.03° floor's misses
   are visible.

**Milestone:** unscheduled (M)

### Item 3: the disposition field, minimum

**Summary:** Persist a disposition on track rows and reconcile reports. No live logic.

**Steps:**

1. The field, its closed vocabulary and precedence, beside the L6 class; no class enum changes.
2. Report reconciliation: published plus withheld by reason plus unresolved equals total.
3. Old recordings and rows read as "not assessed".

**Milestone:** unscheduled (M)

### Item 4: withholding at report time (X12), the first change

**Summary:** Withhold near-static tracks born from 0.5 s before a step's onset to 10 s after it
settles as `ego_motion_transition`, mark pickup phantoms `pose_unavailable`, and back-test both.

**Steps:**

1. Apply to every December clip and the six scored corpus cases; report what each figure moves.
2. Falsifier: births in [settle + 10 s, settle + 60 s] above the base rate's Poisson 99% bound, or
   a reviewer finds a road user among the withheld tracks.
3. Owner decision before any published figure changes.

**Milestone:** unscheduled (M)

### Item 5: phantom attribution (X13)

**Summary:** With the per-return decision trace on, attribute Scott's and Lombard–Laguna's phantom
returns to depth edge, grazing ground, near-field parallax or uncovered background. Name the
recovery path that ends each phantom.

**Rule:** if under half the phantom returns come from mechanisms a per-point correction fixes
(planar cells beyond the near field), correction is not built.

**Milestone:** unscheduled (M)

### Item 6: the per-rotation monitor, offline (X2)

**Summary:** The fit, the sign-and-sector screen and the CUSUM, shared with the stop stabiliser.
Compare against the existing test and a departure-share CUSUM on the known events and the quiet
exposure.

**Rule:** the monitor ships only if all of these hold:

- it detects every persistent step of 0.1° or more within three rotations;
- it detects every step of 0.03° or more within 10 s;
- the quiet exposure shows no false confirmed step, and at most one false trigger per hour, each
  resolving to the identity within 2 s;
- every labelled occlusion resolves to the identity;
- it costs at most 2 ms per rotation at p95 on the Pi.

State the exposure: the corpus's static parts are about 7.1 h.

**Milestone:** unscheduled (L)

### Item 7: the live suspect state and rebuild (X4)

**Summary:** Default-off hold, rebuild with pre-onset track protection, and the L4 pose hook.
Correction joins only as R3, if item 5 allows it.

**Rule:** adopt the first of R1, then R3, that meets all of these:

- it cuts confirmed phantom-track time in the 30 s after each step of 0.25° or more by at least
  90%, wherever the defaults make 10 or more phantom tracks;
- no transition sample reaches a published speed;
- valid coverage is at least 95% over 5 minutes, with recovery within 10 s;
- no reviewed road user is lost outside the unavailable span, and every reviewed stopped road user
  survives;
- the quiet exposure shows no false confirmed step;
- it stays within item 6's cost.

Cases are the real steps, item 10's staged knocks, and kirk0 injections at one per replay.
Injections test plumbing and detection only: a correction inverts them by construction.

**Milestone:** unscheduled (L)

### Item 8: the visualiser's disposition layer and review queue

**Summary:** A layer per disposition, with reasons and evidence, and a queue of the
smallest-margin decisions. The queue serves review, not evaluation: its grades are a selected
sample.

**Milestone:** unscheduled (M)

### Item 9: scene motion at track level (X7 then X8)

**Summary:** Pre-register the kept features on the development sites (Scott, California, Polk,
kirk0). Then grade a stratified probability sample on held-out placements in calm and windy
regimes, blind to the rule.

**Rule:** a feature becomes a candidate only if its stratum medians differ by more than the larger
within-stratum IQR at three of four development sites. A rule withholds only if every held-out site
has at least 30 graded withheld tracks with no road user, and a second grader reaches κ ≥ 0.6 on at
least 50.

**Milestone:** unscheduled (L, plus operator time)

### Item 10: staged knocks (X11)

**Summary:** At the next field capture, about ten logged taps of graded size, with a walker passing
and a person standing near the sensor. This is the only physical positive control for correction
and retention.

**Milestone:** next capture day (field time)

### Item 11: the moving sensor

**Summary:** Reuse the epoch contract, the dispositions, the review layer and the per-rotation fit.
Detrend track positions over about 5 s so odometry drift is not read as sway. Build no per-cell
scene-motion evidence. X10 runs when world-frame tracks exist.

**Milestone:** with route capture item 5

## Dependencies

- Item 1 gates items 2, 4 and 5 on the December captures.
- Item 3 gates item 4; item 4 needs an owner decision before figures change.
- Item 5 decides whether item 7 includes correction; item 6 gates item 7.
- Item 8 gates item 9's grading.
- Gerardus needs an epoch table per clip (item 2's output) before X6 can run.

## Risks

| Risk                                                                | Likelihood | Impact | Mitigation                                                              |
| ------------------------------------------------------------------- | ---------- | ------ | ----------------------------------------------------------------------- |
| Withholding removes a real road user born during a knock            | Medium     | High   | Only near-static tracks under 2 m net; all reviewable; item 4           |
| A bus or crowd triggers the monitor                                 | High       | Low    | Hold, not drop; sign-and-sector screen; resolves to identity            |
| The per-rotation fit is noisier than 0.005° and the thresholds move | Medium     | Medium | Thresholds provisional until item 6 measures the null                   |
| Injected knocks flatter correction                                  | High       | Medium | No adoption from injections; real and staged knocks decide              |
| One oracle: no independent cross-check of its derivations           | Certain    | Medium | Its corrections checked against data and code; rules frozen before runs |
| Operator grades too few for tight bounds                            | High       | Medium | Per-site bounds stated; withheld counts always reported                 |

## Design decisions

Adopted from the Opus response after checking against the data and code (2026-12-09):

- Rebuild before correction; correction only if item 5 shows it can work.
- Suspect holds rather than drops.
- Scene motion is decided at L6, never at birth, and no learned segmenter is used.
- Compose an epoch's world pose from the registered pose rather than registering each epoch.
- The brief's evidence is corrected as follows:
  - **Onset:** departure began at −1.5 s and rose over five rotations (2.2% at −1.5 s, 12.2% at
    −1.0 s), not in one rotation.
  - **Size:** the clean pair gives 0.54°, a yaw of 0.37° (1.86 bins) and a tilt of 0.39°.
  - **The 0.007° precursor** is the onset leaking into the comparison window.
  - **Recovery:** the grid does not relearn by its EMA.
  - **l6cls0002:** its gates failed, so there is no gate to build on.

## Open questions

- Which classes and filters feed the published LiDAR counts and speeds? That decides how much of
  Scott's knock and pickup reached a figure.
- What uncertainty does a Gerardus registration state, and which snapshot was each December record
  registered against?
- 3DEP's collection date and horizontal accuracy for San Francisco, before the canopy prior is used
  even as context.
- Has any published scene asset included Scott's knock or pickup?
- Should a confirmed step stop a recording, or only mark it? An operating decision.

## Checklist

- [ ] Item 1: classic pcap in `lidar-pose-step`
- [ ] Specs written for items 2, 4, 5, 6 and 9 under `data/experiments/`, with these rules frozen
- [ ] Item 2: census and trims
- [ ] Item 3: disposition field and report reconciliation
- [ ] Item 4: report-time withholding back-test; owner decision
- [ ] Item 5: phantom attribution
- [ ] Item 6: offline monitor and its operating curve
- [ ] Item 7: live hold and rebuild, default-off
- [ ] Item 8: visualiser layer and review queue
- [ ] Item 9: scene-motion census and held-out grades
- [ ] Item 10: staged knocks at the next capture
- [ ] Item 11: reuse in the route regime
