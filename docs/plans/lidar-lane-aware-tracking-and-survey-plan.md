# Lane-aware tracking and survey overlays

Use reviewed Gerardus lanes to interpret how tracks move through a junction, test whether that
context helps the tracker retain real objects, and give survey readers separate views of
traffic coming from Broadway and Columbus Avenue. Start with motor traffic at Columbus–Broadway
and extend the same evidence contract to walking paths once the vehicle pilot is reviewed.

- **Status:** Proposed for review
- **Layers:** L5 tracking, L6 classification, L8 attribution and aggregation, L9 scene export, public surveys
- **Target:** Unscheduled
- **Decisions:** D-18, D-32, D-34, D-36, D-38 and D-39
- **Companion plans:** [lane snapshot and attribution](lidar-lane-snapshot-and-attribution-plan.md), [lane-constrained stitching](lidar-lane-stitching-plan.md), [survey lane exports](lidar-survey-lane-exports-plan.md), and [public survey direction histograms](public-survey-direction-histograms-plan.md)

## Starting point

The [four-survey replay](../lidar/operations/approved-survey-lane-replay-comparison.md)
found no improvement in adherence on matched observations with approved
lanes. Review the Embarcadero–Folsom class changes against the physical
passages before using that association term.

| Anchor   | Proposed change                                   | Existing path and evidence                                                                                                                                                                                                                                                                                                                                         |
| -------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| World    | Pin the lanes used on a recording.                | The [lane snapshot](../../internal/lidar/lanes/snapshot.go) and [projection helpers](../../internal/lidar/lanegeom/lanegeom.go) already carry lane versions and geometry. The [Columbus lane-field report](../lidar/operations/lane-field-columbus-broadway-2026-11.md) found repeatable ridges for both streets. The field records traffic support in one replay. |
| Data     | Update association confidence using lane context. | [L5 association](../../internal/lidar/l5tracks/tracking_association.go) already gates candidates using track and measurement information. [L8 attribution](../../internal/lidar/lanes/attribution.go) can label completed tracks; the causal L5 update needs separate validation.                                                                                  |
| UI, Data | Offer density, turns and speed by approach.       | The [scene player](../../public_html/src/js/scene-player.js) already has a lanes layer. The [direction reducer](../../internal/scene/directions.go) and [survey charts](../../public_html/src/js/survey-charts.js) are the foundations for plots and counts.                                                                                                       |

The [five-recording audit](../lidar/operations/survey-box-lifecycle-audit.md) found that grey
starts and permanently unresolved tracks both occur. It demonstrated whole-track peak labels
in a local prototype. The current public survey player uses instantaneous speed for the box
and label. Finish the recording- and part-scoped peak lookup independently of the lane pilot.
Use one observed lifecycle peak for the number and box speed tier from the first displayed
frame, including on direct seeks and loops. Keep the short trail's time-varying speed legible
as motion history. Publish a stable road-user class only when the track's evidence supports it.

The [offline lane visit audit](../lidar/operations/grey-box-lane-visit-audit.md)
checked whether an existing car label could explain grey boxes elsewhere
on the same ID. Review physical identity through interruptions before
borrowing later measurements. A continuous lane match alone cannot
distinguish a car from a cyclist. In the
[Kirkham mask check](../lidar/operations/grey-box-lane-visit-audit.md#did-larger-footprints-recover-reviewed-cars),
using the five clusters with the most returns left the car count at 68 of
107 decisions on reviewed cars. Include slow trucks and cyclists in the
next independent review.

## Import lanes once per recording

When Gerardus is reachable, use the existing operator pull or painter snapshot to import
authored or approved directed lanes. Freeze the local snapshot and its content digest, feature
and row revisions, accepted registration, transform, capture window, and
supported portions of each lane. Select geometry and limits applicable to the capture time.
An unknown width, uncertain registration, pose gap, or unknown historical lane layout must
remain visible as uncertainty. A current edit may be viewable as dated reference geometry.
Its applicability as a tracking prior requires evidence for that recording.

Use the same frozen source for L5 context, L8 attribution, and the scene's lane overlay.
Take snapshots outside the tracker loop and keep a version stable over each replay or accepted
coverage interval. Use a valid cached snapshot offline. If neither source supplies usable
coverage, run the baseline tracker, show ordinary playback, and mark lane analysis unavailable.
Keep proposals and field ridges as review evidence. Promote context for tracking through
the existing operator approval path, with no per-track uploads to Gerardus.

## Lane context and tracker confidence

For each predicted track, project the state and its uncertainty against relevant directed
corridors. Use lateral offset, relative heading, progress along the corridor, lateral motion,
pose quality, and observed support. Carry plausible alternatives and a free-motion option
through ambiguity. A box overlapping paint can occur even during ordinary lane keeping.

| Context from recent observations | Proposed confidence update and expected path                                                                                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Keeping a lane                   | Consistent position, heading and progress add bounded support to a candidate inside the predicted corridor. Show a short ahead corridor with uncertainty. A queued vehicle can retain its lane from earlier evidence while heading is weak.                                          |
| Crossing a lane or turning       | Sustained lateral progress or evidence of a turn shifts support towards neighbouring lanes or reviewed turn connections. Keep several hypotheses at a junction and widen the expected path during the transition. A centreline intersection alone gives no evidence of connectivity. |
| Outside a covered lane           | Reduce confidence in lane membership and rely on free motion and sensor observations. Preserve genuine off-lane vehicles, manoeuvres, wrong-way movement, and other road users.                                                                                                      |
| Ambiguous, stale, or unmapped    | Treat lane evidence as unavailable or weak, and fall back to the existing motion model and gating. Drop the expected corridor when its support expires.                                                                                                                              |

Keep association confidence, lane membership confidence, and L6 class evidence distinct.
Run a **shadow arm** first and record how the lane term would rank already-admitted sensor
observations. Compare a **bounded association arm** next. Use a finite, configurable contribution
inside the existing motion gate, favouring better evidence among competing observations.
Keep geometry and registration uncertainty in that contribution. Never create a hit, confirm
a track, tighten covariance, or snap a measured box to a lane on map evidence alone. Include
lane membership as a weak L6 feature only in a separate experiment, especially where bicycles
and pedestrians use the roadway. Keep the prediction causal. Use only evidence available
at that frame, let support decay while coasting, and record the contribution and fallback reason.
Use the past lane state to score the candidate update without treating the same observation as
independent evidence twice.

An expected path is a short-horizon inference from past observations and usable topology.
Show it separately from observed trails and available lane geometry. Start in the operator
replay. For the public overlay, use aggregate observed flow unless the replay product is
approved to show individual predictions under the existing scene-export policy.

## Survey overlay and approach charts

Define each **approach** by an inbound street and bearing, a supported entry and exit region,
and reviewed connections. An approach remains the entry approach through the turn. At
Columbus–Broadway, offer **From Broadway** and **From Columbus Avenue** first and retain
directional arms for a drill-down. Use observed samples on both sides of the junction to
assign an exit; retain incomplete or ambiguous passages as unknown. Derive left, straight,
right and U-turn from the configured entry–exit pairs. Count at most one movement per
reviewed or continuity-qualified passage and report split or duplicate uncertainty separately.

- **Density.** Start with distinct observed passages per covered spatial cell for the stated
  recording interval, extending the lane-field view. State the units and coverage and distinguish
  a suppressed cell, a gap in measurement, and a covered cell with zero passages. For a
  lane-length density in a later slice, divide concurrent occupancy integrated over supported
  time by the supported lane length and observed time.
- **Turns.** Show counts and proportions for each inbound approach. Divide movements by all
  eligible entrants, keeping incomplete or ambiguous exits in the denominator as unknown.
  State the sample size and coverage. Apply the existing minimum support and suppression
  rules jointly to cells, totals, slices and ratios so the page cannot reveal a suppressed count
  by subtraction. Build the table in L8 from the full permitted observation window.
- **Interaction.** A lane or approach click selects the same state as the labelled, keyboard-
  accessible approach control. Update the flow layer, turn table, and speed chart together.
  Provide **All approaches**, an explicit unknown/unassigned count where publishable, and a
  stable selection on seek and loop. Reset or revalidate it when the recording changes.
  Use local playback joins to highlight measured tracks in the operator viewer. A public
  recording can highlight individual replay objects only where the existing publication
  policy permits the necessary linkage. Otherwise the click selects aggregate traffic for
  that approach.
- **Survey list.** Show two vertically stacked speed distributions on a shared mph axis and
  share scale when both groups have adequate publishable support and have materially
  separated speeds or different verified limits. Use a preregistered split rule, with a
  candidate gate of a one-bin P85 separation, tested for stability across time windows.
  Plot each approach's own applicable limit, name and sample size. For a limit comparison,
  compute the peak within the supported approach or limit section. The scene's lifecycle
  peak and the single all-traffic distribution remain available. Use one distribution when
  the split is too weak, either group lacks support, or attribution is unavailable. Reuse the
  two-row listing design from the [direction histograms plan](public-survey-direction-histograms-plan.md).

Build all aggregates from the same recording, snapshot and attribution version. Carry those
identities, the measurement window, coverage, support rules and the speed definition through
the export. Keep row-level evidence on the attached LiDAR volume and use the existing
[publication boundary](../DECISIONS.md#d-39--lanes-and-limits-proposals-in-gerardus-a-snapshot-here-street-data-outside-git)
for shared geometry and thresholded aggregates.

## Delivery and validation

1. **Freeze and review Columbus.** Use the exact Columbus–Broadway PCAPNG, a validated snapshot
   with both approaches, and separate development and held-out time blocks. Freeze labels for
   vehicles, vulnerable road users, turns, lane changes, wrong-way and genuine off-lane traffic,
   queue stops, and occlusions. Review predicted identities against actual passages and use
   lanes drawn or reviewed independently of the scored windows.
2. **Compare baseline, shadow, and bounded association.** Run pinned experiment configs on
   identical inputs. Measure the fraction of reviewed visible observations matched to the
   correct identity, missed tracks, false matches, ID switches, fragmentation, and confirmation
   delay. Score car precision and recall separately. Check calibration against reviewed matches
   and report how often the expected corridor contains the observed position at 0.5, 1 and 2 s.
   Report corridor width alongside coverage and show results by lane context with uncertainty
   and replay cost.
   Advance only with a hit-rate or continuity gain that preserves tracking of turns, crossing
   users, and off-lane objects within preregistered margins. A missing or invalid map must
   reproduce the baseline. A detector change to recover missing L4 observations is a later arm.
3. **Review the overlay across scenes.** Reconcile density, movements, unknowns and shares with
   the recording totals and manually review each Columbus entry–exit pair. Check the stacked
   charts for materially split speeds, different signed limits, sparse samples, and missing
   maps. Exercise pointer and keyboard selection, a reload, backward seeks, recording changes,
   and mobile. Repeat tracking and UI checks on both published Folsom recordings and
   Lombard–Broderick where usable lane coverage exists. Include a no-map recording for the fallback.
4. **Extend to walking paths.** Import separately reviewed crosswalk, pavement (sidewalk) and roadway
   walking context with versioned coverage. Allow a free-walking state, slower and more varied
   motion, pauses, and transitions between these surfaces. Map walking support through the
   same shadow process. Validate separately on observed walking passages including mid-block
   and unmapped crossings. Keep motor-corridor and pedestrian-path evidence independent.

### First implementation and rollout

1. **Reproduce the Ashbury lane workflow.** Build the full-run lane field and its two halves
   using the same velocity.report reducer as VelocityVisualiser. Send the fields against
   the approved capture placement. Use Gerardus's existing proposal fitter and the painter's
   saved lane marks. Check the Ashbury replay and saved geometry first, then review each
   site's coverage using the full trail inventory. Retain every saved directed vertex in the
   web exporter. Record capture-time support separately and leave gaps visible in the review.
   The [survey lane exports plan](lidar-survey-lane-exports-plan.md#ashbury-pilot-and-corpus-review-in-velocityvisualiser)
   defines the corpus workflow and parity checks.
2. **Ship and verify the replay peak.** Use the peak observed inside the selected scene window
   for the speed label and box speed tier. Audit existing peak tables and regenerate affected
   timelines from the original exports or recordings. Check first appearance, backward seeks,
   and loops at Columbus–Broadway, 3rd–Folsom, Embarcadero–Folsom, and Lombard–Broderick.
   Exercise the lane switch and seek across a reviewed window boundary in those scenes, and
   verify the vector scopes for all 24 surveys in the public build.
3. **Qualify matching per lane before a tracker release.** Review missing approaches, including
   Folsom Street at both Folsom surveys and eastbound Haight at Haight–Divisadero. Report the
   number of independently reviewed passages, correct and incorrect assignments, unassigned
   passages, and uncertainty for each lane and direction. Score car precision and recall on
   those labels and track unresolved car passages separately. Set the acceptance margins before
   comparing arms. Keep the baseline tracker active when lane evidence is ambiguous, missing,
   or below the support threshold.

### Review decisions

- Agree the minimum observation support and error margins before comparing tracker arms.
- Choose the first two approaches and the listing split rule on frozen development data.
- Confirm which public replay product can carry an approach-to-object link under D-34.

The [Marina–Broderick continuity audit](../lidar/operations/marina-broderick-track-continuity-audit.md)
provides exact-replay cases for comparing lane-aware association with cluster and
box stability changes.
