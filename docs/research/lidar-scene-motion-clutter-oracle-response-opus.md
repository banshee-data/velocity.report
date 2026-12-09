# Oracle response B (Opus): sensor motion, scene clutter and an accountable foreground

This answers the [scene motion and clutter oracle brief](lidar-scene-motion-clutter-oracle-brief.md)
question by question: how to detect and respond to a knocked, creeping or lifted tripod, how to
separate wind-moved scenery from road users with a reviewable reason on every removal, and what
carries over to a moving sensor. It also corrects several readings in the brief's own evidence.

- **Status:** Answered as run B of the brief's two independent oracle runs. Reasoning review only:
  nothing was executed, and nothing here changes a default, a gate or a spec. Compare it with run A
  question by question before any spec is written.
- **Brief:** [lidar-scene-motion-clutter-oracle-brief](lidar-scene-motion-clutter-oracle-brief.md)
  at 3d3692eff
- **Oracle:** Euler persona, Opus; read-only, nothing executed
- **Code read at:** 3d3692eff on `claude/scene-motion-clutter-brief` (the brief on top of `main`
  at 4e0639ffe)
- **Tags:** **fact** (cited to an evidence item or a file), **derivation** (shown), **judgement**
  (said so). "I don't know" where I don't.

## 1. Restatement

1. A Pandar40P on a tripod at about 2.3 m learns a per-cell polar background. Returns that disagree
   with it become foreground, then clusters, tracks and classes. Published counts, p85 and p98
   come from the tracks.
2. When the sensor moves, every static surface is misregistered against the grid. Face-on, the
   error is small and falls inside L3's metre-wide windows. At depth edges, on grazing ground and
   in the near field it becomes metres of range. That makes foreground, then tracks, then speeds
   (E1, E2).
3. Knocks are common (7 of 23 corpus placements) and unrecorded. The live pipeline neither detects
   them nor responds; the only motion test runs offline in `pcapsplit`.
4. At Scott and Clay, a two-stage step of about 0.54° and 4 cm, held for 26 s, then a pickup in the
   clip's last 1.3 s. Together they added about 86 excess births at the knock and about 120 at the
   pickup, and those tracks are now in the run's table.
5. Separately, branches, flags and awnings make valid but irrelevant foreground. The only
   track-level gates tried (l6cls0002) failed because stopped cars share clutter's kinematics.
6. Every drop or demotion must carry a reason an operator can review. Losing a road user costs more
   than keeping a branch, and a removal nobody can review costs more than either.
7. The proposal explains apparent motion in order (ego, then scene, then actor) and publishes only
   `road_user`, keeping everything else with reasons.
8. The same contract must carry over to a moving sensor, which has no minutes of per-cell history.
9. I am asked for statistics, thresholds and frozen rules, for what each experiment can and cannot
   decide, and for the order of work.
10. Out of scope: whether a knock should stop a recording, and any claim of physical truth beyond
    what the captures show.

## 2. Answers

### A. Detecting a step

#### 1. The statistic, its threshold, sample and CUSUM

**Recommendation:** Monitor with a robust rigid fit per rotation, run against the epoch's frozen
reference on a stratified sample of about 3,000 planar reference cells. Put a CUSUM on the fitted
rotation, and use a sign-and-sector check as the occlusion screen. Keep the departure share as a
reported diagnostic, not as the decision statistic.

- **Fact** ([cells.go](../../cmd/tools/lidar-pose-step/cells.go)): the departure share is the share
  of a rotation's returns on reference-static cells with |r − median| > τ (τ = 0.15 m in the
  series). It counts an occluder, a branch and a pose change alike, so a scalar threshold on it
  cannot tell them apart.
- **Derivation (occlusion matches a knock in size):** a 12 m bus broadside at 10 m subtends
  2·atan(6/10) = 62° of azimuth; at 3 m it subtends 127°. In the rings it covers, that is 17% to 35%
  of the static cells. E1's first departing rotation was 12% and its plateau 34.5%. A share
  threshold that catches the knock also catches the bus. The pose step report saw this signature at
  Lombard–Laguna's +60 s pair: 5 to 9 m residuals at 90° to 150° with the transform unchanged
  (fact, [pose step](../lidar/operations/l3-scene-change-pose-step-2026-10.md)).
- **Derivation (a fit is cheap here):** the polar grid gives correspondence for free. The return in
  cell (ring, bin) is compared with that cell's reference plane, as the tool's `deltaRange` does
  ([fit.go](../../cmd/tools/lidar-pose-step/fit.go)), so no nearest-neighbour search is needed.
  Five Gauss–Newton iterations over 3,000 cells, each accumulating a 6 × 6 normal matrix, cost
  about 3,000 × 5 × 60 ≈ 1 Mflop. That is around a millisecond on a Pi-class core (**judgement** on
  the core's speed), about 1% of the 98 ms frame budget (**fact**,
  [tuning.defaults.json](../../config/tuning.defaults.json) `frame_budget_ms`).
- **Derivation (noise per rotation):** with one return per cell, σ_r ≈ 2 cm (the specification's
  ±2 cm to 30 m), a median range L ≈ 15 m, N = 3,000 cells and a conditioning loss c of 10 to 30
  (the information is not isotropic), the rotation error per axis is about
  σ_r / (L·√(N/c)) = 0.0044° to 0.0076°. I take 0.005° as nominal (**judgement**). X2 must measure
  it: every threshold below scales with it.
- **Derivation (domain of validity):** the tool compares the same cell across windows and predicts
  range from the before-window plane. That holds while the shift stays inside the plane's support,
  ±3 bins (0.6°) in azimuth and ±1 ring (about 0.33° in the dense band). E1's clean pair, 0.54°,
  sits near that edge and still fitted 89% of cells as inliers (**fact**, E1). Beyond about 0.6°
  the per-rotation fit must abstain and report the sensor as moving or unobservable, which is the
  right reading of a pickup.
- **Derivation (threshold and CUSUM):** take m_k = |ω̂_k|, the fitted rotation magnitude in
  degrees, and g_k = max(0, g_{k−1} + m_k − ν), with ν = 0.015° and h = 0.05°. ν is half the
  corpus's 0.03° step floor, fact from the
  [corpus pose sweep](../lidar/operations/l3-corpus-pose-sweep-2026-10.md). Under a Gaussian null
  with σ = 0.005° per axis, m_k follows a chi distribution with 3 degrees of freedom: mean 0.008°,
  SD 0.0034°. The increment's mean is then −0.007°. A step of s degrees adds about s − 0.015° per
  rotation, so the alarm comes after ⌈0.05 / (s − 0.015)⌉ rotations: one at 0.1°, two at 0.05°,
  four at 0.03°. Domain: σ ≤ 0.005°; above it, scale ν and h by σ / 0.005°.
- **Derivation (the Gaussian false-alarm rate means nothing):** for that null the Brownian
  approximation gives an average run length of order exp(2·0.007·0.05/0.0034²) = exp(60) rotations,
  effectively never. Real false alarms will come only from the tails: occluders, wind and traffic.
  The null must therefore be measured empirically, and the occlusion screen in answer 2 does the
  work the arithmetic cannot.
- **Derivation (latency budget):** `hits_to_confirm` is 4 (**fact**, tuning defaults). At 10 Hz, a
  phantom cluster that appears at rotation k is confirmed at k + 3. To hold every phantom before
  confirmation, the suspect state must be raised within three rotations of the first departing one.
  Domain: 4 hits at 10 Hz. If `hits_to_confirm` changes, the budget changes with it. Answer 17 makes
  this a live-view requirement only, because final dispositions may be revised after the fact.
- **Sample:** about 3,000 cells, at least 150 in each of the 12 sectors so the held-out-sector check
  has support, all three ring bands, plane OK and |n·d| ≥ 0.3. The tool's offline floor of 0.05 is
  too oblique for a single return (**judgement**). Draw the sample once per epoch with a seed
  recorded in the epoch record (reproducibility).
- **Falsifier:** on the quiet corpus, the per-rotation fit's 99.99th percentile of |ω̂| exceeds
  0.03°. Or, on Lombard–Laguna, Scott, marina-webster-beach and embarcadero-bryant, the first alarm
  comes more than three rotations after the first departing rotation of the tool's series.

#### 2. Buses, trucks and crowds

**Recommendation:** Yes, an occluder can trigger a share-based monitor. Gate the fit-based trigger
on two signed tests. The departed cells must hold both signs, with a farther share between 0.2 and
0.8. They must also span at least 4 of the 12 sectors. A knock during a pass is then read from the
unoccluded sectors; if the fit abstains, hold in suspect-unobservable until support returns.

- **Derivation (sign balance):** under a small rigid motion an object keeps its angular extent. The
  cells it gains on one side balance the cells it loses on the other, and a tilt raises the ground
  on one side and lowers it on the other. Departures from a pose change are therefore two-signed,
  with a farther share near 0.5. An occluder can only shorten a range (farther share 0), and a
  departing parked object can only lengthen one (share 1, and local). Wind is two-signed but
  confined to a few sectors, and it oscillates around zero.
- **Fact** ([foreground.go](../../internal/lidar/l3grid/foreground.go)): with foreground refinement
  on, as it is by default, a return beyond the learned surface is background (`farReturn`). The L3
  mask is one-sided by design. A monitor fed by the mask, like `EvaluateSensorMotion`'s foreground
  fraction, has already thrown the sign away. The monitor must read raw signed departures.
- **Cost of a knock during a pass (derivation):** a bus clears a 60° sector in a few seconds. Tracks
  coast for up to 2.5 s (**fact**: `max_misses_confirmed` 25 at 10 Hz), and births are held, not
  discarded (P3 verdict). The cost is a few seconds of unavailable time.
- **Falsifier:** in X2's labelled occlusion events (the large object near Lombard–Laguna from about
  +31 s, and buses in the December clips), the trigger fires and then confirms a transform outside
  the null: a false step. Or a real knock during an occlusion stays undetected for more than 5 s
  after the occluder leaves.

#### 3. The 0.007° precursor

**Recommendation:** Do nothing with it. It is very probably the onset leaking into the [−5, 0] s
window.

- **Fact (E1):** the series shows 12% changed at −1.0 s, 21% at −0.3 s and 40% at 0.0 s. Window
  [−5, 0] therefore holds at least 10 of its 50 rotations (20%) during the onset.
- **Derivation:** when 20% of a cell's samples are displaced by δ ≫ σ, its median moves to the
  62.5th percentile of the undisplaced noise, about +0.32σ, whatever δ is. With σ of 1 to 2 cm
  (**judgement**; the static filter allows an IQR of up to 8 cm) at 15 m, that is 0.012° to 0.024°
  per cell. Over the fit's mixed sign pattern it averages down to a few thousandths of a degree. The
  observed 0.007° fits that.
- **Judgement:** one pair at 3.5× the largest of three quiet pairs is not a rate. Even a real
  precursor of 0.007° could only justify a "watch" state; it would prevent no phantom.
- **Falsifier:** refit [−20, −10] against [−6, −1.5], a window that ends before the first departing
  rotation. A tilt that stays at or above 0.006° is a precursor worth a second look.

#### 4. Creep

**Recommendation:** Let the background absorb creep. Re-reference the monitor by composition when
accumulated creep passes 0.03°, and record creep as a sub-revision of the epoch (no new epoch and no
track break). Raise a registration flag only when accumulated creep exceeds the registration's
stated tolerance.

- **Derivation:** 0.088° over 20 minutes moves a face-on surface 3.1 cm at 20 m. The default window
  at 20 m is at least 2·(0.02·20 + 0.01) + 0.3 = 1.12 m (**fact**,
  [background_closeness.go](../../internal/lidar/l3grid/background_closeness.go) and the defaults).
  The EMA (α = 0.02 per accepted return, a time constant of about 50 rotations, 5 s) and the locked
  baseline (0.001, about 100 s) both follow 0.0044° a minute easily. At depth edges, creep moves an
  edge 0.44 bins in 20 minutes, inside the azimuth jitter those mixed cells already show.
- **Derivation:** the monitor's frozen reference does not absorb creep. With ν = 0.015° its CUSUM
  alarms once 0.02° to 0.03° has accumulated, about 5 to 7 minutes at california-leon-baker's rate.
  Confirmation then finds no step (two windows 10 s apart differ by under 0.03°) while the
  accumulated rotation exceeds 0.03°. That is the creep case: refresh the reference medians and
  compose the transform. Learning does not pause and no track ends.
- **Falsifier:** at the three creep placements, foreground in planar cells rises with accumulated
  creep (the background is not absorbing it), or the monitor confirms a step at a creep placement.

### B. Responding

#### 5. Option A's budget at E1's size, and when to rebuild

**Recommendation:** Set the budget per cell, not per step. Re-rendering is within tolerance on
locally planar cells for any step up to the fit's 0.6° validity. It fails at depth edges, on grazing
ground beyond about 40 m, and in the near field, where translation parallax and disocclusion
produce returns no reference cell describes. Compare each return against the reference cell's
plane where that plane exists. Relearn locally, under track protection, where it does not. Rebuild
the whole grid only when the fit abstains, |rotation| > 0.6°, |translation| > 10 cm, or the
corrected departure stays above three times the null for 2 s.

- **Correction:** E1's clean pair ([−60, −50] against [+15, +25]) gives a tilt of
  √(0.213² + 0.325²) = 0.389°, about 1.18 dense-band spacings, and a yaw of 0.372°, which is 1.86
  bins, not 1.5. The brief's figures come from the pair whose after-window contains the second
  stage. See Evidence.
- **Fact** ([route plan](../plans/lidar-route-capture-plan.md#stabiliser-for-stops)): option A's
  budget, "about 0.1 m at 20 m … well inside the 0.5 m safety margin", assumes a face-on surface.
  The shipped safety margin is 0.3 m, not 0.5 m (tuning defaults).
- **Derivation (grazing ground):** a ray reassigned to the nearest ring is off by up to half a
  spacing, 0.165° (0.00288 rad). On ground seen from h = 2.3 m, Δr ≈ (r²/h)·Δe. That is 0.50 m at
  20 m, 1.13 m at 30 m and 2.00 m at 40 m. The default window (spread 0.02 m) is 1.16, 1.56 and
  1.96 m at those ranges, so the error is inside it to about 40 m. Stable-tercile cells, at four
  times the noise term, are far wider.
- **Derivation (near-field parallax):** a 4 cm translation shifts a surface's direction by t/r:
  0.76° at 3 m, 0.46° (2.3 bins) at 5 m, 0.23° at 10 m and 0.1° at 23 m. A rotation of the grid
  cannot undo a translation at every range at once. Correcting each point with its own range can,
  but the background it newly uncovers has no reference. The trees "near the sensor" in E6 sit in
  exactly this regime: their edges moved 2 to 4 bins against the far background.
- **Derivation (depth edges):** at an edge, any residual shift that crosses the cell centre flips
  the range by the full depth gap. Nearest-cell re-rendering therefore leaves a share of edge cells
  flipped roughly in proportion to the residual's fraction of a cell. In azimuth the residual is
  within the jitter the cell learned, since firing azimuths wander within a bin. In elevation it is
  not, because the beam is fixed. The plane-predicted range, as in the tool's `deltaRange`, removes
  the planar part. Edges and vegetation have no valid plane and must be relearned.
- **Judgement (the 10 cm switch):** at 10 cm the parallax at 5 m is 1.1°, beyond any plane patch.
- **Falsifier:** on Scott and Lombard–Laguna (real steps, not injections), the share of planar
  reference cells departing by more than 0.15 m after correction stays above three times the
  pre-event null for 10 s. Or the corrected arm leaves more confirmed phantom-track time than the
  rebuild arm.

#### 6. Points into the reference rays, or the background into the new rays

**Recommendation:** Map points into the reference rays and never resample the grid. Apply the
integer-bin part of the yaw as an exact index shift and the remainder per point, with the ring
reassigned. Keep raw returns unchanged in the recording and store the transform beside them.

- **Fact** ([foreground.go](../../internal/lidar/l3grid/foreground.go),
  [background_region.go](../../internal/lidar/l3grid/background_region.go),
  [track_guard.go](../../internal/lidar/l3grid/track_guard.go)): per-cell state includes average,
  spread, locked baseline and spread, `TimesSeenCount`, freeze, recent foreground, region and
  tercile, guard cool-down and refinement state. All of it is indexed by (ring, bin), and snapshots
  carry `TimesSeenCount` per cell.
- **Derivation:** mapping points keeps every per-cell quantity meaning the same direction in the
  site frame. Resampling the grid would have to interpolate categorical terciles, and spreads
  across depth edges, which is undefined: an edge cell's spread is not the mean of its neighbours'.
- **Fact:** the [sprint](../plans/lidar-scene-change-recovery-sprint-plan.md#s2s3-select-recovery-from-evidence)
  already requires that "rotated XYZ points must not retain incompatible original ring indices".
  The route plan already describes yaw as "a circular shift of the azimuth index, exact to a bin".
- **Fact** ([visualiser.proto](../../proto/velocity_visualiser/v1/visualiser.proto)): frames carry
  `packet_keys` and `return_refs`, so a corrected point can still cite its raw return. The guard's
  boxes come from L5 in the site frame and stay consistent.
- **Falsifier (plumbing):** inject a yaw of exactly k bins and correct it. Any per-cell field or
  output that differs from the uninjected replay means the mapping is wrong, because the operation
  is a pure relabelling.

#### 7. How long suspect lasts, and E1's two stages

**Recommendation:** Hold suspect until the pose is stationary: two consecutive 1 s windows agree
within that window length's null tolerance and the per-rotation residual is back at its null. Always
fit against the frozen pre-event reference, never the live grid. The second stage is then one more
transform against the same reference, and no grid is ever half corrected. If the response is a
rebuild, require 5 s of stationarity before starting it.

- **Derivation:** under correction by point mapping, the grid never relearns in another frame.
  Confirming an intermediate pose that later moves costs only a second composition and a second
  hold. Under a rebuild, a premature start wastes the rebuild and teaches the grid a pose that is
  about to change. E1's plateau was 2.6 s (**fact**), so 5 s (**judgement**) waits out a plateau of
  that length.
- **Judgement:** the null tolerance for 1 s windows is unknown. The 10 s null is 0.009°. The
  per-cell noise part grows as √10 at the shorter window, the systematic part does not, so I expect
  0.02° to 0.03°. X2 measures it.
- **Falsifier:** on Scott, the correction arm confirms at about +2 s and its corrected departure
  during the second stage exceeds the uncorrected one. Or the rebuild arm starts before +5 s.

#### 8. Ending tracks at an unconfident boundary

**Recommendation:** Carry a track across an unavailable interval only when three things hold: the
interval fits the coast budget (2.5 s), the pose uncertainty projected to the track's range is under
0.25 m, and no speed sample is taken across the gap. End it otherwise. Split "not confident" into
"transform bounded but abstained" (carry, with inflated covariance) and "sensor moving" (end).

- **Fact:** `max_misses_confirmed` 25 and `max_predict_dt` 0.5 s (tuning defaults). The sprint
  contract: "never compare a new-pose measurement with an old-pose Kalman state to infer speed".
- **Derivation:** the position error from pose uncertainty is about r·σ_θ + σ_t. At σ_θ = 0.05°,
  σ_t = 1 cm and r = 30 m that is 3.6 cm, small against a vehicle's prediction spread over 2.5 s. An
  abstention on sector support alone does not make the pose unknown at that scale. A fit that fails
  with large residuals does.
- **Falsifier:** on staged knocks with a passing car (X11), carried tracks show identity switches,
  or their speed differs from a reference by more than 0.5 m/s.

### C. The world frame

#### 9. Compose, or register each epoch

**Recommendation:** Compose. Give Gerardus an epoch table per clip, and register per epoch only to
check conventions (X6).

- **Derivation:** composition carries the pose-step fit's error, a jackknife 0.002° to 0.004° and at
  most 0.3 cm (**fact**, Lombard–Laguna). That is 0.14 cm at 20 m from rotation. I don't know
  Gerardus's stated uncertainty, but a registration against priors is unlikely to beat that.
- **Fact (E5):** an accepted record is one pose per clip. **Judgement:** the record belongs to the
  epoch whose background was registered. A record built from a snapshot taken after the step and
  partway through relearning describes no epoch. The epoch table must therefore name the snapshot's
  capture time.
- **What Gerardus needs:** an epoch id, [start, end) in capture-time nanoseconds, the transform to
  the registered epoch and its covariance, the fit's provenance (tool version and windows), and
  which epoch the accepted record was registered against. The convention must be written down. The
  tool's is x_before = R·x_after + T (**fact**, fit.go).
- **Falsifier:** in X6, the composed pose and a per-epoch registration differ by more than twice the
  registration's 1σ.

#### 10. Exports and scene assets with two epochs

**Recommendation:** One asset in the site frame (the registered epoch's), with its epoch table and
its unavailable intervals. Tracks and background both go in the site frame, and frames inside an
unavailable interval are marked unavailable, not empty.

- **Fact (sprint S4):** exports need lifecycle, model-epoch and quality fields, with unknown history
  shown as unknown.
- **Derivation:** under a rebuild (R1), the new background lives in the post-step sensor frame and
  must be transformed by the epoch transform before export. Cells uncovered in only one epoch are
  flagged as single-epoch.
- **Fact (Euler's forbidden list):** speeds pooled across epochs are one population of max speeds,
  read once. Never average per-epoch p85 values.
- **Falsifier:** overlaid in the site frame, the two epochs' backgrounds misalign by more than the
  composed transform's error (doubled street furniture).

### D. Scene motion

#### 11. Which P5 features add information

**Recommendation:** Keep return-relative depth adjacency, ground contact, net-to-path ratio, anchor
radius, extent instability and prior overlap. Drop per-cell flicker, range multimodality and sway
frequency as separate L3 evidence: they are collinear with the spread the terciles already rank,
and confounded by lanes. Height band is mostly applied in L4 already.

- **Fact** ([background_region.go](../../internal/lidar/l3grid/background_region.go)): terciles are
  the 33rd and 66th percentiles of each site's own settling spread. A third of seen cells is
  volatile at every site by construction; a tercile is a rank, not "vegetation".
- **Fact** ([tercile mechanism](../lidar/operations/l3-region-tercile-mechanism-2026-10.md)): lanes
  are volatile "for what is behind them". 47% of the cells moving road users cross after settling
  are volatile, and a road user's return falls in a volatile cell in front of an above-ground
  surface 67% of the time. Cell volatility describes the surface behind a return, not the return.
  P5's flicker, multimodality and sway frequency are all summaries of that same per-cell range
  series.
- **Derivation:** the information lies in the return relative to the cell's envelope. A return
  inside the volatile surface's depth envelope is plausibly that surface; one well in front of it is
  something else. P5's "adjacency to background at the same range" captures this. It is cheap per
  return, since the cell's average and spread are at hand, and it is what the unified semantics
  proposal asks for ("a 2D cell mask alone cannot distinguish a pedestrian in front of a tree from
  the tree itself", **fact**).
- **Fact** ([l6cls0002](../../data/experiments/l6cls/l6cls0002.md)): its features are kinematic
  (brief under 1 s; near-static under 2 m net with p95 speed under 0.5 m/s). All four candidates
  failed, because stopped cars share them.
- **Derivation (what separates sway from standing still):** sway has a path much longer than its net
  displacement and an extent that deforms. A stationary car has a short path and a rigid extent. A
  standing pedestrian has a short path, a nearly rigid extent and ground contact. Net-to-path ratio
  and extent instability carry exactly what l6cls0002 lacked.
- **Derivation (height):** the L4 band runs from −2.8 to +1.5 m about the sensor (**fact**,
  defaults). At a 2.3 m mount the ceiling is about 3.8 m above the road, so canopy above that never
  reaches a cluster. The branches that become tracks are in the 0 to 3.8 m band, where people are.
  Ground contact separates them except for shrubs, which touch the ground and are the hard case.
- **Falsifier:** in X7, a dropped feature (say, per-cell flicker) still separates canopy-prior
  tracks from lane tracks at 4 or more of 6 sites after conditioning on the kept features.

#### 12. Where the decision sits

**Recommendation:** Decide at L6, after the fact, for publication. In L5, scene-motion candidates are
ordinary tracks. Never refuse at birth. Send any track with a merge event, or with extent growth
over 1.5× (**judgement**), to `unresolved`, never to `scene_motion`.

- **Derivation (at birth):** the evidence spans four frames (0.4 s). A walker at 1.4 m/s moves
  0.56 m in that time, inside a shrub's plausible sway of 0.2 to 1 m (**judgement**). Birth refusal
  cannot separate them, and what it refuses leaves no track to review.
- **Fact:** DBSCAN ε is 1.0 m (defaults). A pedestrian within 1 m of a shrub's foreground merges
  with it into one cluster, and the merged track's centroid motion is diluted. P5's "retained when
  it translates" fails exactly there, which is why merged tracks go to `unresolved`.
- **Cost to a pedestrian passing a shrub:**
  - Refused at birth: possibly lost for good, and unreviewable.
  - A separate class outside association: the shrub track can take the pedestrian's clusters when it
    is nearer.
  - L6 after the fact: nothing lost in L5. The risk is a mis-disposition of a merged track, which
    `unresolved` and review cover.
- **Falsifier:** in X8's graded sample, a pedestrian track with no merge in its history is withheld
  as `scene_motion`.

#### 13. The canopy prior

**Recommendation:** Use it only as dilated context. It may raise review priority or break a tie; it
never withholds a track on its own. I don't know 3DEP's horizontal accuracy or the date of the San
Francisco collection; check both before citing them. The brief's 0.5 m cell (Q13) and 1 m model
(E5) disagree.

- **Derivation:** the combined horizontal error is √(σ_3DEP² + σ_reg² + σ_cell²), where a 1 m cell
  gives 1/√12 = 0.29 m. With σ_3DEP and σ_reg each between 0.2 and 1 m (I don't know which), a 2σ
  dilation runs from about 1.2 to 2.3 m. A footway is 2 to 4 m wide, so a dilated canopy covers much
  of it and cannot tell a pedestrian from a branch by location. That is why it stays context only.
- **Judgement (staleness):** street trees are pruned, removed and planted. The site's own grid is
  current, and the prior is not.
- **Falsifier:** in X7, fewer than 70% (**judgement**) of a site's above-ground volatile cells, taken
  from its own region map, lie within the dilated canopy. The prior is then not evidence at that
  site.

#### 14. How many grades X8 needs

**Recommendation:** Treat the site as the unit. At least 30 graded withheld tracks per site per rule
with no road user among them gives a 95% upper bound of 10% on road-user removal at that site. That
puts about 180 grades on each rule across six sites, so 300 grades test one or two rules, not P5's
whole list. A 1% bound would need about 300 error-free grades per site, which is out of reach. The
withheld counts in every report must carry the residual risk.

- **Derivation (rule of three):** with no errors in n, the 95% upper bound is about 3/n: 10% at
  n = 30, 1% at n = 300.
- **Derivation (design effect):** 1 + (m − 1)ρ. With m = 50 tracks per site and ρ = 0.1, it is 5.9,
  so 300 grades act like 51. At p = 0.95 the Wilson half-width is about ±0.06.
- **Judgement:** grade each site in at least two wind regimes (calm and windy). Correlation is
  highest within a regime, and the windy one is where scene motion happens.
- **Stratification:** weight the estimates by inclusion probability. A sample drawn from P6's
  smallest-margin queue cannot estimate precision (P6 verdict).
- **Falsifier:** Cohen's κ between two graders under 0.6 on 50 or more tracks. The grades are then
  not ground truth, and every precision claim built on them is void.

#### 15. A learned moving-object segmenter

**Recommendation:** No, not now.

- **Judgement:** 4DMOS (`Mersch2022`) is supervised on moving-object labels from driving datasets,
  where vegetation is static by convention. It learns that convention from appearance, on another
  sensor at another height.
- **Judgement:** Kreutz et al. (`Kreutz2023`) work unsupervised on occupancy time series in
  stationary settings. They are the closest in spirit and inspectable: weigh them as a reference for
  the per-cell envelope, not as a dependency. ERASOR (`Lim2021ERASOR`) cleans static maps offline
  for a moving platform. It is relevant to the route regime's map, not to tripod clutter.
- **What one would need:** thousands of per-point masks from this sensor (the project has one
  labelled site, kirk0), an accelerator on the Pi, and an exception to the no-black-box tenet,
  which is absolute.
- **Why the existing statistics suffice (judgement):** the per-cell envelope, the track kinematics
  above and the priors cover the separation at track level, and each is inspectable.
- **Falsifier:** X8 shows that no inspectable rule reaches a per-site 90% bound at any site while
  keeping every graded road user. Even then, try better features before any learned model.

### E. The disposition contract

#### 16. Is the vocabulary complete and minimal

**Recommendation:** Almost. A stationary road user is a class plus a behaviour, so its disposition is
`road_user` with behaviour `stationary` (unified semantics, **fact**). Restrict `structural_change`
to objects that are not road users: a parked car is a stationary car. Add `not_road_user` for real
objects outside scope, such as a bird. Never use `unresolved` for "not assessed".

- **Fact** ([label vocabulary](../lidar/architecture/label-vocabulary.md)): "`unspecified` is never a
  token: an unset field refuses to serialise rather than defaulting". A VRLOG recorded before the
  field existed has no disposition, and the viewer shows "not assessed". `unresolved` is a pipeline
  judgement and must not be fabricated for it.
- **Precedence (judgement):** `pose_unavailable`, `ego_motion_transition`, `sensor_artefact`,
  `fragment`, `structural_change`, `scene_motion`, `not_road_user`, `unresolved`. Causes that
  invalidate the measurement come first. Then come causes that explain why the track exists, then
  real but irrelevant objects. `road_user` applies only when no withholding reason does. Keep
  `pose_unavailable` and `ego_motion_transition` apart: one means no valid pose, the other an
  artefact of a step under a valid pose. The route regime needs both.
- **Falsifier:** in X8, 5% or more of graded tracks cannot be expressed without `unresolved`. The
  vocabulary is then incomplete.

#### 17. Online against final

**Recommendation:** Reuse the existing stage tokens `online`, `fixed_lag` and `final` (**fact**,
label vocabulary). A disposition becomes final at track deletion plus a lag L, set to the larger of
the pose confirmation latency and the recovery time, at most 30 s (**judgement**). Online
dispositions may change freely, and the live view marks them as online. Figures read final only.
`unresolved` tracks are reported as a count and as the upper end of each figure (answer 18).

- **Falsifier:** two replays of one capture give different final dispositions, or a final
  disposition changes after L.

#### 18. What a report must state

**Recommendation:** For each figure and period, state:

- total confirmed tracks, the number published, the number withheld by reason, and the number
  unresolved;
- seconds unavailable and their share of the period;
- the epochs: their count, times and transforms;
- for speeds: n, the percentiles, how many withheld or unresolved tracks have a max speed above the
  published p85 and above the published p98, and each percentile recomputed with `unresolved`
  included.

- **Derivation (why the counts above the percentiles matter):** add k values, all above the true q
  quantile, to N real max speeds. The reported quantile becomes one of the added values once
  k ≥ (1 − q)(N + k). For p98 that is k ≥ 0.0204·N, about 6 tracks in 300. Below that, it reads the
  real quantile at level 1 − ((1 − q)(N + k) − k)/N. With N = 300 and k = 18 (the pickup's
  `car`-class tracks), the reported p85 is the real p90 and the reported p98 is a phantom. Domain:
  the added values all lie above the real quantile, which is plausible for a pickup, where the
  tracker allows speeds up to 30 m/s (**fact**, `max_reasonable_speed_mps`). I don't know whether
  those tracks pass the class and speed filters that feed published figures.
- **Falsifier:** a reader given only the report cannot reproduce its bounds from the stated counts.

### F. The moving sensor

#### 19. What transfers

| Part                           | Route regime           | Why                                                         |
| ------------------------------ | ---------------------- | ----------------------------------------------------------- |
| P1 pose interface, epoch id    | Changes form           | Piecewise-constant pose becomes the trajectory file         |
| P2 frozen-reference monitor    | Does not survive       | No fixed reference; the stability gate on odometry replaces |
| Per-rotation point-to-plane    | Transfers              | The stop stabiliser's keyframe registration is the same fit |
| P3 response ladder             | Partly                 | Unavailable and coast transfer; re-render does not          |
| P4 dispositions and precedence | Unchanged              | Two reasons get odometry and deskew sub-reasons             |
| P5 per-cell L3 evidence        | Does not survive       | No per-cell history                                         |
| P5 track-level signature       | Transfers, with filter | Odometry drift must be separated from sway (answer 20)      |
| P6 review layer                | Unchanged              |                                                             |

- **Fact:** `PoseProvider` is specified in the plans, but nothing in Go implements it. The L4 entry
  point `TransformToWorld` already takes a pose, and the pipeline passes nil
  ([cluster.go](../../internal/lidar/l4perception/cluster.go),
  [dwell_policy.go](../../internal/lidar/pipeline/dwell_policy.go)). That is the ready hook for P1's
  site frame.
- **Judgement (detours):** the per-cell L3 scene-motion evidence and option A are static-only. Build
  them only if X13 and X7 show they pay. The epoch contract, dispositions, review layer and the
  per-rotation fit are on the route's path, so they are not detours.

#### 20. What replaces per-cell history

**Recommendation:** The track signature plus the observations within one pass, with the position
signal high-passed so odometry drift is separated from sway. Repeated passes clean the static map;
the canopy prior is context.

- **Derivation (time in view):** a scene element stays within 30 m of the path for about 2R/v: 43 s
  at walking pace (1.4 m/s), 12 s on a bike (5 m/s) and 6 s in a car (10 m/s). That is 60 to 430
  scans, enough for a few sway periods, so anchor radius and net-to-path ratio are estimable within
  one pass.
- **Derivation (drift):** odometry drift of 0.5% over a 56 m walk is about 28 cm, the same size as
  branch sway. Drift is low-frequency and sway is about 0.3 to 3 Hz (**judgement**). Detrending
  track positions over a 5 s window keeps the sway and removes the drift. Without that, anchor
  radius in the world frame is inflated by drift. This is what X10 must check.
- **Falsifier:** on an archive drive, detrended anchor radii of reviewed parked cars exceed 0.3 m at
  walking speed.

### G. Evaluation and order

#### 21. How X3 and X4 could mislead

Ways they could pass while the response fails on a real knock:

- **The injection inverts exactly (derivation):** an injected step applies T to the very returns
  the scene produced. A correction by T̂ ≈ T hands the pipeline back the original returns, so R2
  passes by construction. A real knock points the physical beams elsewhere. They meet new surfaces,
  make new mixed returns at edges, uncover background and hide other background. None of that
  exists in an injection.
- **Fractional yaw (derivation):** an injected fractional yaw only relabels returns, adding an
  aliasing the sensor never produces and removing the edge effects it does produce.
- **Missing motion:** injection lacks the overshoot (E1: 6.8 cm at 0.0 s falling to a 4.8 cm
  plateau; Lombard–Laguna overshoots in the next rotation), the within-rotation skew while the head
  sweeps, and E1's two stages unless they are injected deliberately.
- **Long unavailable spans (derivation):** a response that declares long unavailable spans passes
  "no road-user frame lost outside the span". The Lombard protocol's coverage clause (at least 95%
  over 5 minutes, recovery within 10 s) closes that gap. Keep it.

Ways they could fail while the response works:

- **Too few phantoms to count:** at 0.05° to 0.1°, R0 may make almost no phantoms, because L3's
  windows are metres wide. A 90% reduction is then undefined or noise. Apply the rule only where R0
  makes 10 or more phantom tracks.
- **Injector artefacts:** re-binning aliasing (cells emptied, cells hit twice) penalises the
  correction arms for something the sensor never does.
- **kirk0 is too short (fact):** kirk0 is one 83 s capture as replayed in l3bg0007. Three injections
  in one replay, each followed by 30 s of measurement, do not fit. Use one injection per replay at
  three different times.
- **The positive control cannot run:** `lidar-pose-step` reads pcapng only. The injector must write
  pcapng, or the tool must read the replay stream.

The conclusion: injections test the detector and the plumbing (lifecycle, identity, coverage,
protection of stopped objects). Claims of correction accuracy come only from real steps, which is
why the staged knocks of X11 are needed.

#### 22. Which experiments decide

| Id  | Decides or describes           | Verdict                                                   |
| --- | ------------------------------ | --------------------------------------------------------- |
| X1  | Describes; gates publication   | Keep, merged with X5                                      |
| X2  | Decides the monitor            | Keep, rule rewritten                                      |
| X3  | Describes the dose             | Merge into X4 as R0 and the plumbing test                 |
| X4  | Decides the response           | Keep, rule aligned with the Lombard protocol              |
| X5  | Decides trimming               | Merge into X1                                             |
| X6  | Checks conventions             | Keep, reframed and small                                  |
| X7  | Describes                      | Keep as X8's pre-registration, on development sites only  |
| X8  | Decides the scene-motion rules | Keep, on held-out sites                                   |
| X9  | Acceptance test                | Keep as a test, not an experiment                         |
| X10 | Describes                      | Deferred; nothing waits on it except per-cell L3 evidence |
| X11 | Physical positive control      | New                                                       |
| X12 | Decides the first change       | New: back-test of withholding at report time              |
| X13 | Decides whether R2 can work    | New: phantom attribution by mechanism                     |

#### 23. The order of work, and the first change

**Recommendation:** Section 6 gives the full order. The first change that would have kept the Scott
trees out of the figures is report-time, not live: a pose census of each clip feeding two rules.
First, tracks born from 0.5 s before onset to 10 s after the pose settles, with net displacement
under 2 m, are withheld as `ego_motion_transition` and counted in the report. Second, the clip is
trimmed at the pickup (`pose_unavailable`). Both work on existing runs, need no live code, and
every withheld track keeps a reviewable reason.

- **Derivation (from E2's counts):** 1,111 − 884 − 92 − 121 = 14 births fall outside the three
  windows, in [−4, −2) s and [+6, +32) s if frame 12430 sits at about 1,243 s of run time. That is
  14 in 28 s, 0.5 per second, at or below the base rate of 0.71. The excess is confined to the knock
  window, so a birth-window rule catches it.
- **Judgement (the cost):** the knock window's expected 5.7 real births, about 0.5% of the clip.
  Those that translate 2 m or more are kept, flagged for review.
- **Falsifier (X12):** births in [settle + 10 s, settle + 60 s] exceed the base rate's Poisson 99%
  bound. Or a reviewer finds a road user among the withheld near-static tracks.

## 3. Verdicts on P1 to P7

- **P1, keep, changed.** Express the pose as a `PoseProvider`-shaped record: piecewise-constant
  segments plus transition intervals, each with an epoch id, transform, covariance and a written
  frame convention. L4 to L6 work in the registered epoch's site frame, through the existing
  `TransformToWorld` pose hook. Raw returns stay unchanged in recordings, with the transform beside
  them. An epoch's world pose is composed only from the epoch the registration was made against.
- **P2, change.** The statistic is the rotation from a robust rigid fit per rotation, screened by
  sign balance and sector spread, under a CUSUM calibrated on the empirical null (answers 1 and 2).
  Use two levels: a trigger whose false alarm costs a hold of about a second, and a confirmation
  over multiple windows whose false alarm would create an epoch and must be essentially zero. The
  per-rotation fit is the stop stabiliser's registration, so build it once. Keep `pcapsplit`'s test
  until the census replaces it for site splitting; the nudge tolerance plan's aim of one site per
  episode depends on that.
- **P3, change.** Suspect means hold, not drop. Background learning freezes, existing tracks still
  associate but emit no speed samples, and new births are held as tentative with a candidate
  reason. Resolving to the identity releases the holds, so a false alarm costs only a delayed
  confirmation. For arm order, follow the sprint: rebuild first (R1), correction (R2) only inside
  R3 and only if X13 shows the correctable share is large. Rebuild protection is new machinery: the
  guard holds only tracks moving at 1 m/s or more (**fact**, `hold_min_speed_mps`), so protect the
  tracks confirmed before onset, carried into the new epoch by the transform. After a rebuild, hold
  births in cells younger than the lock threshold (50 observations, about 5 s) instead of using
  "extra confirmation". Pickup and set-down trim, as written.
- **P4, keep, changed.** Apply answer 16's precedence, `not_road_user`, the narrower
  `structural_change` and the absent field for old recordings. Disposition attaches to the track,
  and unavailability to the observation: a car whose track crosses an unavailable interval stays
  `road_user`, with secondary reason `crossed_unavailable` and the interval's samples excluded.
  Reports follow answer 18.
- **P5, change.** L3 attaches return-relative evidence (depth against the cell's envelope) and
  nothing per-cell beyond what the terciles hold. L6 decides with answer 11's kept features. Merged
  or growing tracks go to `unresolved`. "Retained when it translates" needs a number: net
  displacement of 2 m or more along a coherent path (**judgement**, aligned with l6cls0002's 2 m),
  or ground contact more than 1 m from the anchor.
- **P6, keep, changed.** The smallest-margin queue is for review, not evaluation. Its grades are a
  selected sample and cannot estimate precision. X8 needs a probability sample with known inclusion
  probabilities, graded blind to the rule's output.
- **P7, keep in part.** The vocabulary, the review layer and the track signature carry over, with
  drift high-passed. Per-cell evidence, option A and the frozen-reference monitor do not. In the
  route, the ego-velocity uncertainty is the speed uncertainty (the route plan's rule), and that is
  the main risk to the figures.

## 4. Verdicts on X1 to X10, and the missing experiments

### X1 with X5: pose census and placement bounds (keep, merged)

Teach `lidar-pose-step` to read classic pcap natively. Positive control: on Scott, the same fit as
the brief's pcapng cut, figure for figure.

**Rule (frozen):**

1. Each clip and corpus placement gets an epoch table that classes each change:
   - step: persistent, more than 0.03° or 0.3 cm (the corpus definition);
   - transient;
   - creep: more than 0.03° accumulated against the reference, with no step;
   - boundary motion: a 10 s window with fewer than 50% of the placement's median count of static
     cells, or a per-rotation median departure above 0.5 m for 1 s.
2. A clip with boundary motion inside its bounds is trimmed before its figures are published. The
   trim falls 1 s before the first rotation whose median departure exceeds three times the null.
3. Every trim reports the tracks it removes and how each figure moves. It fails if it removes any
   track with net displacement of 2 m or more that began at least 2 s before the boundary onset.
4. A clip with a persistent step in its scored span is read in epochs, with the transition
   withholding of answer 23, until X4 answers.

**Controls:** Lombard–Laguna's changes at +0 s and +121 s and its pickup at +285 s; Scott's −1 s,
+2.7 s and +32 s. A miss voids the census. It could pass while wrong by missing a step under the
0.03° floor that still makes phantoms, so report births against the base rate around every change
over 0.01°.

### X2: detector operating curve (keep, rule rewritten)

Compare M0 (the existing foreground and drift-ratio test), M1 (a CUSUM on the departure share) and
M2 (answer 1's fit, with answer 2's screen).

**Rule (frozen):** M2 ships if it meets all five clauses below.

1. It detects every persistent step of 0.1° or more in the event set within three rotations of the
   first departing rotation.
2. It detects every step of 0.03° or more within 10 s.
3. Over the quiet exposure, false confirmed steps are zero and false triggers are at most 1 per
   hour. Each hold resolves to the identity within 2 s. The exposure is stated, with its 95% upper
   bound by the rule of three.
4. Each labelled occlusion either does not trigger or resolves to the identity.
5. Cost is at most 2 ms per rotation at p95 on the target Pi (**judgement**: 2% of the frame
   budget).

M0 and M1 are reported so the replacement is justified.

**Exposure (fact and derivation):** the corpus's static parts are about 848 windows × 30 s = 7.1 h.
Ten quiet hours need the December captures as well. A claim of at most 0.1 false alarms per hour
needs about 30 h with none. State the exposure; do not claim a rate.

**Predicted for M0 (derivation and judgement):** the drift ratio needs the EMA to move more than
0.5 m from the lock in half the settled cells. Only grazing ground beyond about 13 m in the
lowered half does that at 0.4° of tilt, so the drift ratio will not fire. The foreground fraction
might, but probably not within 0.5 s. The falsifier is M0 firing on Scott within 0.5 s.

### X3: step injection (merge into X4)

Keep the dose-response of R0 (phantom-track time and max speeds against step size) and the
plumbing tests: a k-bin yaw gives bit-identical outputs after correction, and the tool recovers
each injection within 0.01° and 0.5 cm, its synthetic tolerance (**fact**, pose step report). No
adoption decision is taken from injections (answer 21).

### X4: response arms (keep, rule aligned with the Lombard protocol)

**Cases:**

- real steps: Scott; Lombard–Laguna ×2; marina-webster-beach at 175 s and 446 s;
  embarcadero-bryant at 205 s; van-ness-sacramento's sequence;
- the staged knocks (X11);
- kirk0 injections, one per replay, for its reviewed road users.

**Phantom, defined label-free:** a track confirmed after onset with at least 80% of its returns
within 0.15 m of the pre-event reference surface once the measured transform is applied. After
correction such a track lies on the static scene.

**Rule (frozen):** adopt the first of R1, then R3, that meets all six clauses below. R2 is assessed
only inside R3.

1. Confirmed phantom-track time in the 30 s after each step of 0.25° or more falls by at least 90%
   against R0, case by case, where R0 makes 10 or more phantom tracks.
2. No sample from a pose transition appears in any published speed.
3. Valid coverage is at least 95% over the 5 minutes after each step, with recovery within 10 s.
4. No reviewed road user is lost outside the declared unavailable span, and every reviewed stopped
   road user is present after recovery.
5. Zero false confirmed steps over the quiet exposure.
6. X2's cost clause holds.

R3 is preferred over R1 only if it also keeps the identity of real tracks spanning the steps,
reported per case, and is no worse on clauses 1 to 6.

### X6: registration per epoch (keep, reframed)

First a convention test: a synthetic known step, composed, must return the known world pose in both
orders. Then one real comparison (Lombard–Laguna's archive record, or a December clip if X1 finds a
step there).

**Rule (frozen):** compose if the two poses agree within twice the registration's stated 1σ. This
test can pass while composition is centimetres off when the registration's error is in decimetres.
That is acceptable, because the fit's error is smaller still. It catches sign and order errors,
which are twice the step.

### X7: scene-motion census (keep as X8's pre-registration)

Run it on development sites only: Scott, California, Polk and kirk0. Report answer 11's kept
features for three strata: inside the dilated canopy, inside lane and footway fields, and
elsewhere.

**Rule (frozen):** a feature justifies a candidate rule only if, at 3 or more of the 4 sites, the
stratum medians differ by more than the larger within-stratum IQR. Each candidate rule and its
thresholds are written down before X8 reads anything.

### X8: operator grades (keep, on held-out sites)

Use placements X7 did not read, each graded in two wind regimes. Draw a stratified probability
sample, with graders blind to the rule's output.

**Rule (frozen):** a rule may withhold tracks only if, at every site, the graded withheld tracks
(at least 30) contain no road user, and a second grader on at least 50 tracks reaches κ ≥ 0.6.
Report the cost per grade.

### X9: the disposition record (keep, as an acceptance test)

The brief's checks, plus four more:

- replays are deterministic;
- precedence is applied as specified;
- old VRLOGs show "not assessed" (an absent field), never `unresolved` or `road_user`;
- each report reconciles: published plus withheld by reason plus unresolved equals total.

### X10: moving-sensor probe (deferred)

Nothing waits for it except per-cell L3 evidence, which this response would not build anyway. When
world-frame tracks exist, test answer 20's falsifier.

### Missing experiments

- **X11, staged knocks:** at the next capture, tap the tripod on purpose: about 10 knocks of graded
  size, times logged by hand, with a walker passing and a person standing near the sensor. This is
  the only physical positive control for correction accuracy and for retaining road users through a
  knock. Its cost is field time.
- **X12, report-time withholding back-test:** apply answer 23's rules to every December clip and
  the six scored corpus cases. Report what each figure moves, with answer 23's falsifier. It decides
  the first change.
- **X13, phantom attribution:** at Scott and Lombard–Laguna, turn on the existing per-return
  decision trace ([decision_trace.go](../../internal/lidar/l3grid/decision_trace.go)). Attribute
  each phantom track's returns to depth edge, grazing ground, near-field parallax or disocclusion,
  and name the L3 path that ends it. Rule: if under 50% of phantom returns come from mechanisms a
  per-point correction can fix (planar cells, not near field), R2 is not built.

## 5. Proposed thresholds and defaults

All values are provisional until the experiment named in the last column measures them. "Answer n"
refers to section 2.

| Name                          | Value                                                    | Units           | Domain                                   | Derivation                    |
| ----------------------------- | -------------------------------------------------------- | --------------- | ---------------------------------------- | ----------------------------- |
| Monitor sample                | 3,000; ≥ 150 per sector                                  | cells           | Per epoch, seeded; planar, \|n·d\| ≥ 0.3 | Answer 1                      |
| Per-rotation rotation noise   | 0.005 (nominal)                                          | ° per axis      | 3,000 cells, L ≈ 15 m; X2 measures       | Answer 1                      |
| CUSUM reference ν             | 0.015                                                    | °               | σ ≤ 0.005°; else scale by σ / 0.005°     | Answer 1, half the 0.03° step |
| CUSUM limit h                 | 0.05                                                     | °               | As ν; empirical null governs             | Answer 1                      |
| Trigger latency budget        | ≤ 3                                                      | rotations       | `hits_to_confirm` 4 at 10 Hz             | Answer 1                      |
| Departure τ (signed)          | 0.15                                                     | m               | 2.5 to 120 m, raw returns                | Tool series                   |
| Sign balance, pose change     | Farther share in [0.2, 0.8]                              | share           | ≥ 100 departed sampled cells             | Answer 2                      |
| Sector spread                 | ≥ 4 of 12                                                | sectors         | As above                                 | Answer 2                      |
| Confirmation windows          | 2 consecutive × 1                                        | s               | Correction arms                          | Answer 7                      |
| Window agreement              | 0.03 and 0.5 (provisional)                               | ° and cm        | 1 s windows; 3× null, X2 measures        | Answer 7                      |
| Stationarity before rebuild   | 5                                                        | s               | R1 only; E1 plateau 2.6 s                | Answer 7                      |
| Step against creep            | > 0.03 or > 0.3                                          | ° or cm         | 10 s windows, persistent                 | Corpus sweep                  |
| Creep re-reference            | Accumulated > 0.03                                       | °               | No step in the interval                  | Answer 4                      |
| Per-rotation fit validity     | \|ω\| ≤ 0.6                                              | °               | Tool plane patch ±3 bins, ±1 ring        | Answer 1                      |
| Rebuild switch                | Abstain, > 0.6°, > 10 cm, or > 3× null departure for 2 s | mixed           | Per step                                 | Answer 5                      |
| Track carry across a gap      | ≤ 2.5 and r·σ_θ + σ_t < 0.25                             | s and m         | Bounded transform only                   | Answer 8                      |
| Transition withholding window | [onset − 0.5, settle + 10]                               | s               | Default tuning; X12 checks               | Answer 23                     |
| Withhold only if net under    | 2                                                        | m               | Born in the window                       | l6cls0002 prior               |
| Phantom, label-free           | ≥ 80% returns within 0.15 m                              | share, m        | After the measured transform             | X4                            |
| Boundary motion               | < 50% static cells or > 0.5 m                            | share, m        | 10 s or 1 s windows                      | X1                            |
| Disposition final lag L       | ≤ 30                                                     | s               | After track deletion                     | Answer 17                     |
| Merge guard                   | Merge event or extent > 1.5×                             | ratio           | Scene-motion rule only                   | Answer 12                     |
| Canopy dilation               | 2σ, about 1.2 to 2.3                                     | m               | Until 3DEP's accuracy is known           | Answer 13                     |
| X8 grades per site per rule   | ≥ 30, no road user                                       | tracks          | 95% bound ≤ 10% per site                 | Answer 14                     |
| Second grader                 | ≥ 50, κ ≥ 0.6                                            | tracks          | Per rule set                             | Answer 14                     |
| Monitor cost                  | ≤ 2 at p95                                               | ms per rotation | Target Pi                                | X2                            |

## 6. Ordered work list

1. `lidar-pose-step` reads classic pcap (small; the prerequisite for everything below).
2. X1 with X5: the census over the December clips and the corpus, with each epoch table stored
   beside the site index's static parts.
3. Schedule X11 at the next field capture, in parallel, because it costs field time and not code.
4. The disposition field at minimum: persistence on track rows and reconciliation in reports (the
   part of X9 needed for step 5). No live logic yet.
5. X12, the first change: withholding at report time and the pickup trim. Republish nothing until it
   is back-tested.
6. X13: attribute the knock phantoms by mechanism with the decision trace. This decides whether R2
   is worth building.
7. The per-rotation fit monitor, offline first, shared with the stop stabiliser, then X2 on the
   quiet exposure and the events.
8. The live suspect state, default-off: freeze learning, hold births, emit no speed samples. The L4
   pose hook for R1 comes with it.
9. X4: R1, then R3, on real steps, X11's staged knocks and the kirk0 injections.
10. The visualiser's disposition layer and review queue (P6).
11. X7 on development sites, then X8 on held-out sites, for track-level scene motion only.
12. The route regime: reuse the dispositions, epoch contract and fit, and run X10 when world-frame
    tracks exist. Build no per-cell L3 scene-motion evidence.

## 7. What I am least sure of, and what would settle it

| Doubt                                                                         | Settling measurement                                                    |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| The per-rotation fit's real noise (0.005° assumed) and its tails              | X2: per-rotation fit over the quiet corpus; quantiles and occluder tail |
| Which L3 path ends knock phantoms (median life 9.3 s)                         | X13 with the decision trace, by code and by cell age                    |
| Whether near-field parallax defeats per-point correction at tree-dense sites  | X13 attribution, then X4's R2 inside R3 on Scott                        |
| Whether pickup and knock phantoms reach the published vehicle speed figures   | Read the report path's class and speed filters; count them in X12       |
| 3DEP's horizontal accuracy and date for San Francisco; Gerardus's uncertainty | Read the collection metadata and the registration records               |
| E1's onset timing (0.3 s claimed; the table suggests about 1 s, overshooting) | The full per-rotation series from −3 s to +6 s                          |
| Whether the 0.03° floor misses phantom-making steps                           | X1's births against the base rate around changes over 0.01°             |
| The correlation ρ within sites and wind regimes for X8                        | A pilot of 50 grades over 2 sites and 2 regimes                         |

## Evidence

### What I read

- **Code:**
  - [background_drift.go](../../internal/lidar/l3grid/background_drift.go) (`EvaluateSensorMotion`
    is called only from [pcapsplit](../../internal/lidar/pcapsplit/classifier.go), confirmed by
    search)
  - [foreground.go](../../internal/lidar/l3grid/foreground.go) (the per-return decision, learning,
    freeze, drain and deadlock breaker)
  - [background_closeness.go](../../internal/lidar/l3grid/background_closeness.go)
  - [decision_trace.go](../../internal/lidar/l3grid/decision_trace.go)
  - [track_guard.go](../../internal/lidar/l3grid/track_guard.go)
  - [background_region.go](../../internal/lidar/l3grid/background_region.go)
  - `effectiveCellParams` in [background.go](../../internal/lidar/l3grid/background.go)
  - [absorb.go](../../internal/lidar/l3grid/absorb.go) and
    [dwell_policy.go](../../internal/lidar/pipeline/dwell_policy.go) (off by default)
  - `lidar-pose-step`'s [main.go](../../cmd/tools/lidar-pose-step/main.go),
    [fit.go](../../cmd/tools/lidar-pose-step/fit.go) and
    [cells.go](../../cmd/tools/lidar-pose-step/cells.go)
  - [classification.go](../../internal/lidar/l6objects/classification.go) and
    [quality.go](../../internal/lidar/l6objects/quality.go)
  - [cluster.go](../../internal/lidar/l4perception/cluster.go)
  - [visualiser.proto](../../proto/velocity_visualiser/v1/visualiser.proto)
  - [tuning.defaults.json](../../config/tuning.defaults.json)
- **Reports and plans:**
  - the [pose step](../lidar/operations/l3-scene-change-pose-step-2026-10.md),
    [corpus pose sweep](../lidar/operations/l3-corpus-pose-sweep-2026-10.md) and
    [tercile mechanism](../lidar/operations/l3-region-tercile-mechanism-2026-10.md) reports
  - the [sprint](../plans/lidar-scene-change-recovery-sprint-plan.md) and its
    [experiment protocol](../../data/experiments/try/lombard-laguna-scene-change-recovery.md)
  - the [route plan](../plans/lidar-route-capture-plan.md) (rigs, route pipeline, stabiliser,
    stability gate) and the [nudge tolerance plan](../plans/static-sensor-nudge-tolerance-plan.md)
  - the [unified semantics proposal](../../data/maths/proposals/20260905-unified-scene-semantic-classification-maths.md)
    (Sections 3 to 8)
  - [l6cls0002](../../data/experiments/l6cls/l6cls0002.md),
    [l6cls0004](../../data/experiments/l6cls/l6cls0004.md) and the
    [label vocabulary](../lidar/architecture/label-vocabulary.md)
  - [references.bib](../../data/maths/references.bib), for the three cited keys

### Corrections to the brief's evidence

1. **E1's onset timing is not shown by its table.** "A first move complete within about 0.3 s" and
   "1.4% to 12% in one rotation" do not follow from columns that are 1 s apart (−2 s, then
   −1.0 s). The table shows departure growing from −1.0 s to 0.0 s and overshooting (6.8 cm at
   0.0 s, then a 4.8 cm plateau). That is about 1 s for the first stage, with a damped wobble. The
   full series may support the claim; the table does not.
2. **The precursor is very probably the onset inside window [−5, 0]** (answer 3).
3. **The step's size.** The headline transform (0.484°, yaw 0.296°, tilt 0.383°) comes from
   [−10, −1] against [+1, +10], whose after-window holds the second stage (the brief notes 47,560
   static cells). The clean pair gives 0.538°, yaw 0.372° (1.86 bins) and tilt 0.389°. The E2
   derivation becomes 9.4, 18.8 and 37.6 cm at 10, 20 and 40 m. The E5 registration error becomes
   about 19 cm at 20 m.
4. **E2's speeds and censoring.** E2's one-frame speed derivation assumes the misplacement arrives
   within one frame. It arrived over about 1 s, then 2.3 s. Phantom speeds more plausibly come from
   centroid jitter as cluster membership flickers at edges (**judgement**). The conclusion, that a
   knock makes speed, stands. Separately, "alive 30 s later" is censored by the clip's end at
   +33.3 s for births after +3.3 s.
5. **"The grid relearns at its update rate" (the problem statement and the pose step report) is
   not what the code does.** A return that diverges never enters the EMA: only background-like
   returns update a cell. Recovery after a step runs instead through five paths:
   - neighbour confirmation along the ring;
   - the far-return relearn (10 agreeing returns beyond the surface);
   - the drain of `TimesSeenCount`, one per divergent return down to the floor of 3, which widens
     the warm-up window below 100;
   - the deadlock breaker, only within three times the closeness window;
   - the metre-wide region windows.

   `TimesSeenCount` has no cap, so a cell seen for 20 minutes (about 12,000 rotations) can drain
   for up to about 20 minutes where neighbour confirmation fails. The dwell absorption, at 20 s
   stationary, is off by default. Which path ended Scott's phantoms is not established (X13).

6. **The existing test would probably not see Scott in time.** The drift ratio needs half the
   settled cells' EMA to move 0.5 m from the lock (X2, predicted for M0). E4's "Nothing in the
   replay or live path reads it" is confirmed.
7. **No track-level gate exists to build on.** E5's "l6cls0002 quality gate" was never shipped:
   all four candidates failed (g1 to g3 added 11 to 13 false negatives on kirk0; g4 added 2 and
   missed the 50% target).
8. **Six classes, not eight.** The L6 classifier emits car, bus, pedestrian, cyclist, bird and
   `dynamic`. Truck and motorcyclist are reserved and disabled, and `cyclist` includes motorcycles.
9. **P3 swaps option A's direction.** It calls option A "re-render the background into the new
   rays". The route plan's option A projects corrected points onto the reference rays.
10. **The route plan's margin.** It cites a 0.5 m safety margin; the shipped value is 0.3 m.
11. **Canopy cell size.** Q13 says 0.5 m and E5 says a 1 m canopy model.
12. **Tilt against translation.** The comparison should use vectors with jackknife errors, as the
    pose step report did at Lombard–Laguna, not magnitudes. The conclusion that the tripod slid is
    plausible: a yaw about a foot would need a 6 m lever to give 4 cm.
13. **X2's exposure.** Ten quiet hours exceed the corpus's static parts (about 7.1 h). Even ten
    hours could not support a bound of one false alarm per ten hours.
14. **X3's "three times in kirk0".** kirk0 is an 83 s capture.
15. **`PoseProvider` is design only.** It exists in plans, not in Go. The live hook is
    `TransformToWorld`'s pose argument.

## Open questions

- Which classes, and which speed and length filters, feed the published LiDAR counts and speeds?
  The answer decides how much of E2 reached a public figure (answer 18).
- What uncertainty does a Gerardus registration state, and which snapshot was Scott's record (if
  any) registered against?
- What is 3DEP's collection date and horizontal accuracy for San Francisco?
- Can the next field capture include staged knocks with a logged walker (X11)?
- Should a confirmed step request a re-registration automatically, or only flag the clip?
- Has any published scene asset already included Scott's knock or pickup? If so, it needs the X12
  back-test before it is described further.
