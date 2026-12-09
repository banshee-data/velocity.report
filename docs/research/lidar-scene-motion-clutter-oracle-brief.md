# Oracle brief: sensor motion, scene clutter and an accountable foreground

Decide how the pipeline should respond when a static sensor is knocked, nudged or picked up, and
how it should separate road users from motion that is not traffic: tree branches, flags, shop
signs, awnings. Every return, cluster and track the pipeline drops or demotes must carry a reason
an operator can review. The same machinery must carry over to a moving sensor, where in-motion
SLAM tracking looks for people, bikes and cars in a scene that moves for other reasons. The
answers set the order of work, the experiments that gate it, and the rules each experiment is read
against before its results exist.

- **Status:** Answered by one oracle run, [B (Opus)](lidar-scene-motion-clutter-oracle-response-opus.md); run A (Fable) could not start and the owner dropped it. The response's Evidence section corrects E1's onset (departure began at −1.5 s, over five rotations, not one), the step's size (the clean pair gives 0.54° with a yaw of 0.37°), the precursor, how the grid recovers, and the l6cls0002 gate (it failed). An unblinded [Astera cross-check](lidar-scene-motion-clutter-oracle-response-astera.md) followed. The [plan](../plans/lidar-sensor-motion-scene-clutter-plan.md) carries what was adopted from both; nothing here changes a default or a gate.
- **Scope:** Static-site pose steps (knock, creep, pickup, set-down) and the response to them;
  non-road-user scene motion at a static site; the disposition record and operator review; what
  of each transfers to the route and quasi-static regimes.
- **Trigger:** Scott at Clay (clip `808580ced`, run
  `replay-5a63a96c-f01c-45c6-9e2f-93d3146fcc79-48706b54`): at frame 12430 the operator saw nearby
  trees tracked as pedestrians until the background relearned them.
- **Related:** [scene-change recovery sprint](../plans/lidar-scene-change-recovery-sprint-plan.md)
  (its S3 is the static response), [route capture plan](../plans/lidar-route-capture-plan.md) (the
  stop stabiliser, stability gate and world-anchored foreground),
  [unified scene semantics](../../data/maths/proposals/20260905-unified-scene-semantic-classification-maths.md)
  (class, behaviour and quality as separate attributes),
  [static-sensor nudge tolerance](../plans/static-sensor-nudge-tolerance-plan.md),
  [clutter origin](../../data/experiments/l6cls/l6cls0004.md)
- **Baseline:** `main` at `4e0639ffe`; record the exact head in the execution record when a run
  starts.

## Request to the oracle

You are Euler: a patient, rigorous reviewer of algorithms and statistics for a traffic measurement
project whose numbers go to public meetings. Interrogate the proposal below rather than adopting
it. Say what is missing, what is wrong, what is more than the problem needs, and which of the
experiments decide anything.

- Restate the problem in at most ten bullets first, so misunderstandings surface early.
- Tag every claim as **fact** (cite the evidence item), **derivation** (show it) or **judgement**
  (say so). Say "I don't know" where you don't.
- Every number you propose carries units, a domain where it holds and what happens outside it.
- Read the named code and reports before proposing something that may already exist. If you
  propose a dependency or a learned model, say why the existing statistics cannot do the job.
- Give every recommendation a falsifier: the observation in an experiment that would show it
  wrong.
- Be adversarial about the evaluation: say how each experiment could pass while the pipeline is
  wrong, and how it could fail while the pipeline is right.
- Missing a road user costs more than keeping a branch. A removal nobody can review costs more
  than either.

## The problem

**velocity.report** measures traffic with a Hesai Pandar40P (40 rings, 10 Hz, 0.2° azimuth bins)
on a tripod at about 2.3 m, without cameras. L3 learns a polar background per ring and azimuth
cell; returns that disagree with it are foreground; L4 clusters them, L5 tracks them, L6 classes
the tracks. Published figures (counts, p85, p98) come from the tracks.

Three things make returns disagree with the background without a road user being there:

1. **Ego motion.** The sensor moves. A knock or nudge is a step that then holds; a mount settling
   is a slow creep; a pickup or set-down is sustained motion at the edges of a placement; a drive
   or a walk is the route regime. Every static surface then disagrees with the learned grid by an
   amount that grows with range, and the grid relearns at its update rate.
2. **Scene motion that is not traffic.** Branches, foliage, flags, signs and awnings move in the
   wind. Their returns are valid measurements of irrelevant motion, not sensor noise. Parked
   objects arrive and leave: structural change.
3. **Sensor artefacts.** Mixed returns at depth edges, veils, multipath, rain and dust.

Ego motion is global and rigid: one transform explains every static return at once, so it should
be estimated, not classified point by point. Scene motion is local, bounded and often oscillatory:
it should be described per cell and per track and decided at track level, where there is time to
see it go nowhere. Road users are what remains: coherent, translating, ground-contacting bodies
with plausible kinematics, which may also stand still.

The moving sensor is the same problem with the first item always present. In-motion SLAM tracking
must find road users in a scene where the platform moves, trees move and parked cars come and go,
and it cannot lean on minutes of per-cell history the way a tripod can.

## Evidence

Each item is labelled **observed** (measured, with its source) or **reported** (an operator's
account or an earlier report's finding).

### E1. Scott at Clay, frame 12430: a knock, then a pickup inside the clip (observed)

Measured for this brief with `lidar-pose-step` (the [pose step](../lidar/operations/l3-scene-change-pose-step-2026-10.md)
tool: a robust six-degree point-to-plane fit between the static cells of two windows of raw
returns, before any background model). Times are seconds from the frame-12430 timestamp,
2026-12-08T01:57:49.227Z.

| Pair                          |    rx° |    ry° |    rz° | \|rot\|° | \|t\| cm | Median \|Δr\| cm | Changed > 10 cm | Inliers |
| ----------------------------- | -----: | -----: | -----: | -------: | -------: | ---------------- | --------------- | ------: |
| Quiet, three pairs over 250 s |      — |      — |      — |  ≤ 0.002 |   ≤ 0.03 | 0.0 → 0.1        | ≤ 1.3%          |   ≥ 99% |
| [−20, −10] against [−5, 0]    | −0.000 | −0.007 | −0.001 |    0.007 |      0.1 | 0.4 → 0.2        | 0.0%            |    100% |
| [−10, −1] against [+1, +10]   |  0.207 | −0.322 |  0.296 |    0.484 |      3.8 | 4.8 → 0.6        | 38.1% → 3.8%    |     93% |
| [−60, −50] against [+15, +25] |  0.213 | −0.325 |  0.372 |    0.538 |      4.0 | 6.4 → 0.7        | 43.3% → 6.6%    |     89% |

Per rotation, the share of returns departing more than 15 cm from the pre-event static medians:

| Seconds          | −3   | −2   | −1.0 | −0.3 | 0.0 | 0 to 2.6 | 2.7 to 5.0  | 5 to 31 | 32.0 | 32.5 | 33.0 | 36.0 |
| ---------------- | ---- | ---- | ---- | ---- | --- | -------- | ----------- | ------- | ---- | ---- | ---- | ---- |
| Changed share    | 1.0% | 1.4% | 12%  | 21%  | 40% | 34.5%    | rising      | 47.3%   | 4.7% | 49%  | 77%  | 99%  |
| Median departure | 0.4  | 0.8  | 1.6  | 2.4  | 6.8 | 4.8 cm   | 5.2 → 13 cm | 13 cm   | 1.2  | 14   | 64   | 673  |

- The sensor stepped about 1 s before frame 12430, in two stages: a first move complete within
  about 0.3 s, a plateau of 2.6 s, then a second move over about 2.3 s to a pose it held for the
  next 26 s. A 0.007° tilt in the 5 s before is about three times the quiet pairs' largest.
- The changed share went from 1.4% to 12% in one rotation. The window [+1, +10] kept 47,560
  static cells against about 64,000 in quiet windows: the sensor was still moving inside it.
- The 3.8 cm translation is more than a tilt about the tripod's base explains (0.38° over 2.3 m is
  1.5 cm; derivation), so the tripod probably slid as well as tipped (judgement).
- From +32.0 s the sensor is being picked up: the median departure passes a metre by +33.5 s. The
  clip's recording ends at +33.3 s, so its last 1.3 s are the sensor in someone's hands.

### E2. What the tracker made of it (observed)

From the run's 1,111 confirmed tracks (`GET /api/lidar/runs/{run}/tracks`, 0.5.1-pre53 at
45b4390):

| Window          | Births | Expected at base rate | Classes                                        | Median life | Alive 30 s later | Max speed > 2 m/s |
| --------------- | -----: | --------------------: | ---------------------------------------------- | ----------: | ---------------: | ----------------: |
| Base, 0–1,239 s |    884 |            0.71 per s | —                                              |           — |                — |                 — |
| Knock, [−2, +6) |     92 |                   5.7 | dynamic 48, pedestrian 32, car 8, bird 4       |       9.3 s |               10 |                 6 |
| Pickup, ≥ +32   |    121 |                   1.0 | dynamic 57, pedestrian 32, car 18, bird 8, ∅ 6 |       0.8 s |       (clip end) |                62 |

- The knock's tracks are near-static (median of mean speed 0.11 m/s), but 42 lived more than 10 s
  and 6 reached more than 2 m/s.
- The pickup's 121 tracks lasted under 1.2 s each, ended only because the clip did, and half of
  them reached more than 2 m/s. They are in the run's track table now.
- A surface misplaced by δ between consecutive frames looks like a body moving at δ / 0.1 s. A
  0.48° rotation moves a surface 8 cm at 10 m, 17 cm at 20 m and 34 cm at 40 m, which is 0.8,
  1.7 and 3.4 m/s for one frame (derivation). A knock therefore makes speed, not just count.

### E3. Knocks are common and unrecorded (reported)

- Lombard–Laguna: a 0.262° yaw step with 0.094° of tilt in about 0.2 s, held; a second change at
  +121 s; pickup from +285 s ([pose step](../lidar/operations/l3-scene-change-pose-step-2026-10.md)).
- Seven of 23 corpus placements hold at least one persistent change, 0.03° to 0.27°; six corpus
  cases are scored across one; three placements creep up to 0.088° over 20 minutes; the site
  index catches the large steps and misses 0.11° and 0.13° ([corpus pose sweep](../lidar/operations/l3-corpus-pose-sweep-2026-10.md)).
- The null at Lombard–Laguna: 18 quiet 10 s pairs, largest 0.009° and 0.035 cm.
- Van Ness and Sacramento: the tripod on a camping chair, knocked repeatedly for twelve minutes;
  the classifier split 21 minutes into five segments and no site survived
  ([nudge tolerance](../plans/static-sensor-nudge-tolerance-plan.md)).

### E4. The live pipeline does not respond to sensor motion (observed in code)

- `EvaluateSensorMotion` in
  [background_drift.go](../../internal/lidar/l3grid/background_drift.go) reads a foreground
  fraction (0.20) or a drift ratio (0.5) and is called only by
  [pcapsplit](../../internal/lidar/pcapsplit/classifier.go), which cuts captures into static and
  motion parts offline. Nothing in the replay or live path reads it.
- After a step every cell relearns at its own rate. There is no pose epoch, no suspend, no
  rebuild, and nothing in a track, VRLOG or export says a step happened.

### E5. What already exists to build on (observed)

- **Offline pose fit:** `cmd/tools/lidar-pose-step` (pairs, per-rotation series, abstention on
  one-plane or one-sector support). It reads pcapng only; the December captures are classic pcap
  and needed `mergecap` and `editcap` for this brief.
- **Stop stabiliser design:** the route plan's keyframe point-to-plane registration, re-render
  into the reference rays (option A), world-anchored grid (option B) and stability gate: a frame
  that fails the gate updates nothing and tracks coast
  ([route capture plan](../plans/lidar-route-capture-plan.md#stabiliser-for-stops)). Not built.
- **Scene-change sprint:** a four-state contract (healthy, suspect, recovering, healthy or
  unavailable), protection for stopped road users, epoch identity in observations and exports;
  S3 not started ([sprint](../plans/lidar-scene-change-recovery-sprint-plan.md#s2s3-select-recovery-from-evidence)).
- **Scene variation in L3:** region map terciles and their overrides (volatile cells get wider
  windows), the track guard, foreground refinement, the decision trace per return
  ([decision_trace.go](../../internal/lidar/l3grid/decision_trace.go)).
- **Clutter at track level:** the l6cls0002 quality gate (brief under 1 s, or near-static under
  2 m net with p95 speed under 0.5 m/s), which also removed stopped cars on kirk0;
  `scripts/lidar_noise_screen.py`; `scripts/lidar_clutter_origin.py` for the proposed
  [l6cls0004](../../data/experiments/l6cls/l6cls0004.md).
- **Vocabulary:** L6 classes are car, truck, bus, pedestrian, cyclist, motorcyclist, bird and
  `dynamic` (the fallback); `noise` is a human label only
  ([label vocabulary](../lidar/architecture/label-vocabulary.md)). The behaviour vocabularies
  already use closed token lists with reporting precedence and retained secondary reasons. The
  unified semantics proposal keeps class, behaviour and quality as separate attributes and says
  vegetation returns are valid measurements, not noise.
- **Priors:** Gerardus lane fields for Polk and California (this week); kerbs, footprints and
  streets; a 1 m canopy model of San Francisco's trees from 3DEP multi-return points in the
  [city map](../ui/sf-city-map-review-brief.md) (3DEP here has no vegetation class).
- **Registration:** an accepted Gerardus record is one pose per clip. A 0.48° step leaves a
  record 17 cm wrong at 20 m (derivation from E2's figures).

### E6. The operator's account (reported)

At frame 12430 of the Scott replay in the visualiser, trees near the sensor were tracked as
pedestrians and `dynamic` until the background resettled and absorbed them.

## The proposal to interrogate

The author's candidate, written to be attacked. The guiding rule is to explain apparent motion in
order: ego first, then scene, then actor, and to record every decision.

```mermaid
flowchart TB
  L2[L2 rotation] --> D{Pose monitor<br/>static-cell departure}
  D -- healthy --> L3
  D -- suspect --> F[Rigid fit against the epoch's static cells]
  F -- confident step --> R[New epoch: correct points into the reference rays]
  F -- not confident or still moving --> U[Unavailable: no learning, tracks coast]
  R --> L3
  U --> L3
  L3[L3 foreground, per-return evidence:<br/>cell volatility, canopy prior] --> L4[L4 clusters]
  L4 --> L5[L5 tracks in the site frame]
  L5 --> L6[L6 class and disposition]
  L6 --> P[Published figures: road users only]
  L6 --> V[VRLOG, exports and review: everything, with reasons]
```

### P1. One pose interface for every regime

A static site is piecewise-constant pose: identity until a detected step, then a new epoch with a
measured transform. The quasi-static stop and the route are the same interface with more motion.
Every observation, track, VRLOG frame and export carries its pose epoch. The site's world pose for
an epoch is the registered pose composed with the epoch's transform. L4 to L6 always work in the
site frame, so a corrected step never reaches the tracker as motion.

### P2. A cheap online pose monitor

Per rotation, the share of a sample of the epoch's static cells whose range departs more than a
threshold, accumulated by a CUSUM. On a trigger, fit the rigid transform over a short window with
the pose-step fit and its abstentions. Classify the event as a step (fit holds across windows), a
creep (slow drift under a step threshold), sustained motion (the fit does not hold) or
unobservable (abstention). The existing foreground and drift-ratio test stays for `pcapsplit`
until replaced.

### P3. A response ladder

- **Suspect:** from the trigger, no background learning and no track observations; tracks coast;
  no births.
- **Confident step:** re-render the background into the new rays (option A), or keep it and map
  incoming points into the reference rays; resume when the corrected departure returns to the
  null. Real tracks keep their identity.
- **Not confident, sustained motion, or a step past the re-render budget:** an unavailable
  interval, then a bounded rebuild that protects stopped road users, with tracks ended at the
  epoch boundary.
- **Pickup or set-down:** the placement ends or begins there, and clip bounds are trimmed to it.
- Births in the first seconds after recovery need extra confirmation and carry the transition as
  a candidate reason.

### P4. A disposition on every track, separate from its class

Class says what a track is; disposition says what the pipeline did with it and why. A closed
vocabulary with reporting precedence, the earliest stored and the rest retained:

| Disposition             | Published | Meaning                                                               |
| ----------------------- | :-------: | --------------------------------------------------------------------- |
| `road_user`             |    yes    | A road user, moving or not                                            |
| `pose_unavailable`      |    no     | Observed only while the pose was unknown or the sensor was moving     |
| `ego_motion_transition` |    no     | Born at a pose step and explained by it                               |
| `scene_motion`          |    no     | Bounded, anchored motion: vegetation, flag, sign, awning (sub-reason) |
| `structural_change`     |    no     | A static object arrived or left                                       |
| `sensor_artefact`       |    no     | Edge veil, mixed return, multipath, weather                           |
| `fragment`              |    no     | Part of another track's body                                          |
| `unresolved`            |    no     | Not enough evidence either way; kept for review                       |

Published figures read `road_user` only, and every report states how many tracks each other
disposition withheld. No enum value of the L6 class changes; the disposition is a new field.
Online dispositions may be revised; the final one is the one figures use.

### P5. Scene motion decided at track level, from evidence gathered lower down

- **L3 attaches evidence, it does not suppress:** per-cell flicker rate, range multimodality,
  dominant sway frequency, height above the ground surface, and overlap with the canopy prior.
- **L6 decides with time:** anchor radius (how far the track's centre strays from its mean),
  net-to-path ratio, oscillation frequency, ground contact (lowest return above the surface),
  height band, extent instability, adjacency to background at the same range, and overlap with
  lane and footway fields.
- A pedestrian under a tree is retained when it translates or touches the ground away from the
  trunk, whatever the cell statistics say.

### P6. Review is part of the product

The visualiser shows each disposition as a layer, with its reasons and evidence, and a queue of
the decisions with the smallest margin. An operator's correction is a label-set entry, scored as
ground truth for the next experiment and never used to tune the rule it grades.

### P7. Transfer to the moving sensor

The disposition vocabulary, the evidence contract and the review layer carry over unchanged.
`pose_unavailable` and `ego_motion_transition` become odometry and deskew residual reasons.
Per-cell history does not exist on the move, so the scene-motion evidence must come from the
canopy prior, the world-anchored map's repeat observations within a pass, repeated passes, and
the track-level signature.

## Proposed experiments

Each would become a spec under `data/experiments/` once the answer settles it. Rules are drafts
for the oracle to sharpen or replace before any run.

| Id  | Question                                                                  | Labels | Needs first                                  | Cost      |
| --- | ------------------------------------------------------------------------- | ------ | -------------------------------------------- | --------- |
| X1  | Where are the steps, creeps, pickups and set-downs in the December clips? | none   | classic pcap in `lidar-pose-step`            | 1 h       |
| X2  | Does the existing motion test, or a static-cell CUSUM, see them in time?  | none   | X1; a per-rotation signal dump               | 2 h       |
| X3  | What does a known step do to the pipeline, by size?                       | kirk0  | a pose-step injector in replay               | 4 h       |
| X4  | Which response removes the phantoms without losing road users?            | kirk0  | X3; the suspend, re-render and rebuild arms  | 8 h       |
| X5  | Do clip bounds include pickup and set-down, and what does trimming cost?  | none   | X1                                           | 2 h       |
| X6  | Does a step's measured transform carry the registered pose?               | none   | X1; Gerardus                                 | 2 h       |
| X7  | What separates scene motion from road users, label-free?                  | none   | l6cls0004's script; ground surface; canopy   | 3 h       |
| X8  | How precise is each X7 rule against an operator's grades?                 | review | X7; the review layer                         | 6 h human |
| X9  | Does the disposition record reconcile, load and display?                  | none   | the field, its persistence and the layer     | 3 h       |
| X10 | Does the track-level signature survive a moving sensor?                   | none   | route phase 1 trajectory; world-frame tracks | deferred  |

### X1. Pose census of the December clips

Run the pose-step sweep of l3bg0014 (a reference window early in each static part, compared every
30 s; steps above 0.03° or 0.3 cm, persistent or transient) over Polk at Jackson, Scott at Clay and
California, and over the first and last 60 s of each clip. Report each change's size, duration and
stages, and the tracks born within 10 s of it. **Rule:** any clip whose bounds include a pickup or
set-down goes through X5 before its figures are published; any clip with a persistent step inside
its scored span is read in epochs until X4 is answered.

### X2. Detector operating curve

Dump per rotation the foreground fraction, the drift ratio and the static-cell departure share
over the known events (Scott, Lombard–Laguna, marina-webster-beach 0.11°, embarcadero-bryant
0.13°, van-ness-sacramento's sequence) and over at least ten hours of quiet placements. For the
existing test and a CUSUM on the departure share: detection latency, smallest step detected, false
alarms per hour, behaviour when a bus or truck fills a sector (the Lombard +60 s occlusion), and
cost per rotation. **Rule (draft):** a monitor ships only if it detects every persistent step of
0.1° or more within 0.5 s and raises at most one false alarm per ten quiet hours.

### X3. Step injection, dose and response

Add an injector to replay that applies a rigid transform to every return after a chosen time. A
pure yaw is an exact azimuth shift; a tilt or translation is re-binned into rings and azimuths,
with its aliasing reported. Inject steps of 0.05°, 0.1°, 0.25°, 0.5° and 1° (with 0 and 3 cm of
translation, and one two-stage step shaped like E1) at three times in kirk0. Positive control:
`lidar-pose-step` recovers each injected transform within its stated error. Measure under the
defaults: phantom births and their lives, phantom speeds, reviewed road-user frames lost, and the
time back to the base birth rate. This gives the cost of doing nothing as a function of step size.

### X4. Response arms

On X3's injections and on the real steps at Scott and Lombard–Laguna:

- **R0:** the defaults.
- **R1:** suspend at the trigger, then rebuild, with stopped-object protection and tracks ended at
  the epoch.
- **R2:** suspend, then correct the points into the reference rays with the fitted transform;
  tracks continue.
- **R3:** R2 when the fit is confident, R1 otherwise.

Measure phantom births in the 30 s after the step, phantom speeds entering figures, reviewed
road-user frames lost outside the declared unavailable span, identity of real tracks spanning the
step, stopped-object retention, seconds unavailable, and cost per rotation. **Rule (draft):** adopt
the smallest arm that removes at least 90% of R0's phantom births after a step of 0.25° or more,
loses no reviewed road-user frame outside the unavailable span, and keeps every reviewed stopped
road user.

### X5. Clip boundary guard

Find each clip's set-down and pickup from the departure share and trim the clip there. Over the
December clips and the corpus, count the tracks removed and check that no track reaching 2 m
before the boundary is cut. **Rule:** trimming must move no figure except by removing tracks that
begin within the boundary motion.

### X6. Registration per epoch

For a clip with a step and a registered pose (Polk or California if X1 finds one, otherwise
Lombard–Laguna's archive record), register the post-step background separately and compare it
with the registered pose composed with the pose-step transform. **Rule:** if they agree within the
registration's stated uncertainty, epochs inherit their world pose by composition; otherwise each
epoch is registered.

### X7. Scene-motion census, label-free

Extend l6cls0004's definitions with P5's features for every near-static, brief or `dynamic` track
at Scott, California, Polk, kirk0 and two corpus placements. Report each feature's distribution
for tracks inside the canopy prior, inside lane and footway fields, and elsewhere, and where
spurious clusters recur. Predeclare which separations would justify a rule.

### X8. Operator grades

Grade a stratified sample of about 300 tracks from X7 in the visualiser as road user, stationary
road user, vegetation, fixture, ego-motion artefact, sensor artefact, fragment or unresolved.
Report each candidate rule's precision and recall with intervals that respect correlation within
a site, the cost per grade, and the disagreements a second grader finds on a subset.

### X9. Disposition record

Implement the field, its persistence on track rows, its FrameBundle form and a visualiser layer.
Replay Scott: every track has a disposition, the withheld counts by reason plus the published count
equal the total, and VRLOGs recorded before the field load and show `unresolved` or nothing, never
a fabricated `road_user`.

### X10. Moving-sensor probe

On one archive drive with a phase 1 trajectory, compute the track-level signature in the world
frame and report which features survive the ego uncertainty. Deferred until world-frame tracks
exist; the oracle should say whether anything here should wait for it.

## Questions

### A. Detecting a step

1. Is the static-cell departure share the right statistic, or does a per-rotation rigid fit on a
   small cell sample do better at the same cost? What threshold, sample size and CUSUM drift and
   limit follow from E1 and the Lombard null?
2. Can a bus, a truck or a crowd near the sensor trigger it? What abstention or sector rule stops
   that without missing a knock that happens while a bus passes?
3. E1's precursor is 0.007°, three times the quiet maximum. Is anything worth doing with a
   precursor, or is it noise at this sample size?
4. How should creep (E3: up to 0.088° over 20 minutes) be handled: periodic re-fit, absorption by
   the background's update, or epochs?

### B. Responding

5. Option A's error budget was stated for stops. A 0.38° tilt is about 1.1 dense-band ring spacings
   and 0.30° of yaw is 1.5 azimuth bins (derivation). Is re-rendering still within the background's
   tolerance at E1's size, and at what step size should the response switch to a rebuild?
6. Should points be mapped into the reference rays, or the background into the new rays? Which
   keeps the region map, the track guard and the settled snapshots consistent?
7. E1 had two stages 2.6 s apart. How long must the suspect state last before a fit is trusted,
   and how is the second stage kept from being read as a new step on a half-corrected grid?
8. Is ending every track at an unconfident epoch boundary right, or can a track be carried across
   an unavailable interval when it is a moving vehicle with a good prediction?

### C. The world frame

9. Should a step's transform be composed onto the registered pose, or should each epoch be
   registered? What does Gerardus need to hold more than one pose per clip?
10. What should exports and the scene assets do with a clip that has two epochs?

### D. Scene motion

11. Which of P5's features carry information that the existing region terciles and the l6cls0002
    gate do not? Which are redundant?
12. Where should the decision sit: refused at birth, held as a separate class of track that does
    not compete in association, or decided at L6 after the fact? What does each cost a pedestrian
    walking past a shrub?
13. Is the canopy prior from 3DEP multi-return points accurate enough at a 0.5 m cell to be
    evidence, and how stale can it be?
14. How many operator grades does X8 need for a stated precision on each rule, given correlation
    within a site and a wind regime?
15. Is anything here a job for a learned moving-object segmenter, and if so, what would it need
    that the project does not have?

### E. The disposition contract

16. Is P4's vocabulary complete and minimal? Is `stationary road user` a disposition, a behaviour
    or neither, given the unified semantics proposal?
17. Online against final: how far may a disposition change after the live view shows it, and what
    does a published figure say about tracks still `unresolved`?
18. What must a report state about withheld tracks so that a reader can check the figures without
    the evidence?

### F. The moving sensor

19. Which parts of P1 to P6 transfer unchanged to the route regime, which change, and which do not
    survive? Is anything here a detour from what in-motion tracking needs?
20. Without minutes of per-cell history, what replaces it for scene motion: repeated passes, the
    canopy prior, or the track signature alone?

### G. Evaluation and order

21. How could X3 and X4 pass while the response fails on a real knock (injection lacks the wobble,
    mixed returns at moving edges, the two stages)? How could they fail while it works?
22. Which experiments decide something and which only describe? Drop or merge what does not
    decide.
23. Give the order of work: what to build, what to run, and what to leave until a moving sensor
    exists. Name the first change that would have kept the Scott trees out of the figures.

## Output format

1. Restatement (at most ten bullets).
2. Answers 1–23, each opening with a one-line recommendation, then the reasoning, tagged fact,
   derivation or judgement.
3. A verdict on each of P1–P7: keep, change (how) or drop (why).
4. A verdict on each of X1–X10 with its rule rewritten as you would freeze it, or the reason to
   drop it, and any experiment missing.
5. A table of proposed thresholds and defaults: name, value, units, domain, derivation reference.
6. The ordered work list.
7. What you are least sure of, and the measurement that would settle it.

## Appendices

- **Code:** [background_drift.go](../../internal/lidar/l3grid/background_drift.go),
  [decision_trace.go](../../internal/lidar/l3grid/decision_trace.go),
  [track_guard.go](../../internal/lidar/l3grid/track_guard.go),
  [background_region.go](../../internal/lidar/l3grid/background_region.go),
  [classification.go](../../internal/lidar/l6objects/classification.go),
  [quality.go](../../internal/lidar/l6objects/quality.go),
  [lidar-pose-step](../../cmd/tools/lidar-pose-step/main.go),
  [pcapsplit classifier](../../internal/lidar/pcapsplit/classifier.go),
  [visualiser.proto](../../proto/velocity_visualiser/v1/visualiser.proto).
- **Reports:** [pose step](../lidar/operations/l3-scene-change-pose-step-2026-10.md),
  [corpus pose sweep](../lidar/operations/l3-corpus-pose-sweep-2026-10.md),
  [region tercile mechanism](../lidar/operations/l3-region-tercile-mechanism-2026-10.md),
  [region levers](../lidar/operations/l3-region-levers-kirk-2026-10.md).
- **Plans and proposals:** [route capture](../plans/lidar-route-capture-plan.md),
  [scene-change sprint](../plans/lidar-scene-change-recovery-sprint-plan.md),
  [nudge tolerance](../plans/static-sensor-nudge-tolerance-plan.md),
  [motion capture architecture](../plans/lidar-motion-capture-architecture-plan.md),
  [unified scene semantics](../../data/maths/proposals/20260905-unified-scene-semantic-classification-maths.md),
  [route SLAM minimum](../plans/lidar-route-slam-minimum-plan.md).
- **Literature to weigh, not adopt:** ERASOR (`Lim2021ERASOR`) and Kreutz et al. 2023
  (`Kreutz2023`) in [references.bib](../../data/maths/references.bib); 4DMOS (`Mersch2022`).
  Removert, Dynablox, DUFOMap and roadside background-filtering work are not in the bibliography;
  cite them only after checking them.

## Provenance

- **Measurement:** `lidar-pose-step` built stamped at v0.5.1-pre53, f7bfc066f (the frame-builder
  fix branch; the tool is unchanged from `main`), run on a pcapng cut of parts 5 to 7 of capture
  `hesai-2026-12-08T012809Z-7c992962-e851-48fe-81fa-dd7582912d9f` from −320 to +40 s around the
  anchor (SHA-256 prefix `dd5eb90c12f41828`). Outputs and the track table are kept on the LiDAR
  volume under `work/sf3-20261209/posestep`, outside the repository.
- **Anchor:** VRLOG frame 12430 of the run, capture time 1796695069226558330 ns.
- **Tracks:** the run's table as the local server returned it on 2026-12-09.

## Execution record

Run the brief on at least two independent oracles before any answer changes a gate. The primary is
the Euler persona (`.claude/agents/euler.md`) on Fable; the cross-check is a second model with the
same persona and no sight of the first answer. Write each response to
`docs/research/lidar-scene-motion-clutter-oracle-response-<oracle>.md` with Status, Evidence and
Open questions sections, then compare them question by question before any spec is written. With run A dropped, the [plan](../plans/lidar-sensor-motion-scene-clutter-plan.md) records which of run B's corrections were checked against the data and code before adoption.

| Run | Oracle               | Brief at commit | Started    | Response                                                       | Notes                                                                                    |
| --- | -------------------- | --------------- | ---------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A   | Euler persona, Fable | `3d3692eff`     | 2026-12-09 | not run                                                        | Refused before starting: the account had no Fable usage credits. The owner dropped run A |
| B   | Euler persona, Opus  | `3d3692eff`     | 2026-12-09 | [response](lidar-scene-motion-clutter-oracle-response-opus.md) | Read-only; nothing executed. No sight of any other answer                                |

The [Astera review](lidar-scene-motion-clutter-oracle-response-astera.md) examines the amended
brief and accompanying plan. It is a post-review cross-check with access to run B's conclusions.

## Open questions

- Did someone touch the Scott tripod 33 s before the pickup? Nothing records it; the operator may
  remember.
- Should a knock stop the recording, or only mark it? That is an operating decision, not this
  brief's.
- Until a response exists, Scott at Clay is two epochs (before about frame 12420, and after) and
  its last 1.3 s are the pickup; any figure read from it should say so.
