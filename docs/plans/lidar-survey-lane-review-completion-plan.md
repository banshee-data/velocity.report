# Complete lane review for the 24 public surveys

Bring every observed survey approach to the review standard established at Ashbury–Downey.
Use VelocityVisualiser and Gerardus to close supported gaps, record where the evidence runs out,
and ship verified changes in site batches.

- **Status:** Proposed follow-up to PR #1396
- **Target:** Unscheduled
- **Canonical:** [Survey lane approval review](../lidar/operations/survey-lane-approval-review.md)
- **Companion plans:** [Survey lane exports](lidar-survey-lane-exports-plan.md) and [lane-aware tracking and surveys](lidar-lane-aware-tracking-and-survey-plan.md)

The [crosswalk inventory](../lidar/operations/survey-crosswalk-inventory.md) tracks marked pedestrian crossings and their own source and placement evidence. A lane review and a crossing review each keep their own disposition.

For [Beach and Buchanan](../lidar/operations/beach-buchanan-drive.md),
check the two sides of the island separately. Keep the mobile correction
local to the drive and verify the Webster junction on its own evidence.

At [Broadway and Franklin](../lidar/operations/broadway-franklin-placement.md),
check the elevated returns and the second wall direction on a recording
limited to the stationary interval. Recheck the east crossing ends before
changing the count. Preserve all nine lane proposals for review.

Before changing a placement, [compare the points used for the ground check](../lidar/operations/accumulated-scan-ground-review.md).
At Fulton–Divisadero and Lombard–Broderick, changing the time window can
select a different surface. Check fixed kerbs and the disputed returns independently.

For Laguna–Eddy, California–Lyon–Baker, Broadway–Franklin and Franklin–McAllister,
check [the cost of shortening the recording](../lidar/operations/survey-end-motion.md#what-would-a-cut-cost-over-the-full-recording)
before reusing a lane window. Recheck both ends, the source fingerprint and
the observed passages against the exact interval proposed for publication.
The [Laguna export check](../lidar/operations/survey-end-motion.md#how-to-export-just-the-complete-tracks)
keeps the complete IDs and their observed peaks. The [background points agree](../lidar/operations/survey-end-motion.md#can-we-keep-the-published-background).
The [eastbound Eddy review](../lidar/operations/survey-end-motion.md#can-the-shorter-replay-keep-the-eddy-lane)
retains the original extent in the shorter replay. Check the bend near
the east end before adopting a different path. The revised window covers
this recording only.

At Lombard–Broderick, [the tilt check](../lidar/operations/survey-crosswalk-inventory.md#does-a-tilt-explain-the-low-southern-crossing)
improved the road heights but failed the whole-scan check. Leave extensions pending
until the placement and the 2525 Lombard frontage pass independently.

[Check the original lane lines](../lidar/operations/survey-crosswalk-inventory.md#which-original-lane-lines-can-we-recover)
before replacing scene vectors. The 137 public paths have matching
lines in Git. Use the later through-traffic fit at Lombard–Laguna.
Check the Arrow row and the replay window separately.
At Marina, [test the published placement first](../lidar/operations/marina-four-corner-registration.md)
against the complete current bundle before transferring lane or paint coordinates.
Include the [west Broderick kerb](../lidar/operations/marina-four-corner-registration.md#does-the-west-kerb-distinguish-the-placements)
at corresponding positions along the street. Check the last two east crossing
stripes and the northern access from a second viewpoint.

At Polk–Jackson, [check both low faces during the same bus pass](../lidar/operations/survey-crosswalk-inventory.md#could-the-polk-boxes-be-reflections).
[Review the last eight frames](../lidar/operations/survey-end-motion.md#what-would-a-cut-change-at-polk)
before using the peak of `3te` to count the vehicle.
Keep the four public lanes and verify the openings before changing the
placement. The [same comparison at North Point and Lombard](../lidar/operations/survey-crosswalk-inventory.md#does-the-polk-pattern-recur-at-these-two-sites)
leaves both sites awaiting ground-level checks.

At California–Steiner, [the south crossing](../lidar/operations/survey-crosswalk-inventory.md#what-do-the-californiasteiner-drives-add)
is saved. Check [movement in the last 14 published frames](../lidar/operations/survey-end-motion.md#did-the-scanner-move-at-californiasteiner)
before using the traffic field to judge the 13 proposals. Check the [station frontages](../lidar/operations/survey-crosswalk-inventory.md#do-the-two-station-footprints-contain-solid-walls)
separately. The [assigned returns](../lidar/operations/survey-crosswalk-inventory.md#which-points-reached-the-stations)
put the bus clear of its neighbouring building. Check the low station supports
and the bus box width before clearing the remaining conflicts.
The [seven-stripe preview](../lidar/operations/survey-crosswalk-inventory.md#what-does-the-southern-california-crossing-look-like-in-the-public-frame)
uses the published transform for comparison only.

At Polk–Jackson, [the east crossing](../lidar/operations/polk-jackson-east-crossing.md)
reopened on the matching run. Keep the four public lane windows until their
sources are reconciled. Check the two frontages and both placements before
releasing new vectors. All nine lane proposals remain open.

Run [the lane source check](../lidar/operations/survey-crosswalk-inventory.md#would-fresh-street-vectors-keep-the-public-lanes)
and [compare the stripe ends](../lidar/operations/survey-crosswalk-inventory.md#do-the-exported-stripe-ends-match-the-saved-paint)
before refreshing street geometry. Reconcile missing lanes with the saved reviews
and check the original recording windows. At California–Steiner all six paths
include the last 14 frames. Compare the [two drives past the stations](../lidar/operations/california-steiner-station-sightlines.md)
with the parked returns before deciding which parts of the forecourt are clear.

At Embarcadero–Broadway, keep the ten public lanes. Check the
[northwest stripe ends and the southeast rail median](../lidar/operations/survey-crosswalk-inventory.md#what-did-the-full-broadway-recording-add)
from a second position that reaches the three gaps in the first recording.

At California keep both lane windows. Check the [east crossings at Lyon and Baker](../lidar/operations/survey-crosswalk-inventory.md#how-many-stripes-cross-the-east-side-at-lyon-and-baker)
from a second position. Find a wall across the first set of controls at Lyon
and a closer view of all four approaches at Baker.

Scott–Clay's [north crossing](../lidar/operations/survey-crosswalk-inventory.md#which-scott-crossing-can-we-save)
is in the pre-bump scene with both reviewed lane windows. The
[stationary returns and fixed surfaces](../lidar/operations/survey-crosswalk-inventory.md#does-the-rendered-north-crossing-fit-the-recording)
support the measured position. Keep the other three approaches pending.
At the [west kerb](../lidar/operations/survey-crosswalk-inventory.md#can-one-rotation-locate-the-western-kerb)
measure across the rise at the stripe end and where the rise fades to the west.

The [Bryant proposal review](../lidar/operations/bryant-lanes-and-frontage-review.md)
records the full recording check, the four alternate placements and the evidence needed
before approving any of the ten proposals. [Open the run named by the
decision](../lidar/operations/survey-crosswalk-inventory.md#which-recording-does-the-saved-decision-name)
when checking the pose. At Bryant, a second view must cover the
[inland ends](../lidar/operations/survey-crosswalk-inventory.md#did-a-clear-interval-expose-both-inland-crossings-at-bryant)
nearest the west crossing. Check the
[short sightlines](../lidar/operations/survey-crosswalk-inventory.md#which-bryant-positions-need-a-side-view)
from the side. At Embarcadero–Folsom, look for a view between the
[original laser channels](../lidar/operations/survey-crosswalk-inventory.md#why-did-a-longer-recording-miss-the-inland-paint).
Retain both heights if a second scan is needed.

At North Point use the
[drive and fixed recording](../lidar/operations/bryant-lanes-and-frontage-review.md#what-does-the-drive-past-north-point-show)
to distinguish the transient returns from the stationary frontage.
Check [which fixed surfaces remained visible](../lidar/operations/bryant-lanes-and-frontage-review.md#did-the-scanner-move-during-the-frontage-observations)
before using either frontage to judge scanner movement.
At North Point [inspect the foreground track](../lidar/operations/bryant-lanes-and-frontage-review.md#which-foreground-track-crossed-the-sightlines)
before using the loss of wall returns as evidence for moving the crossing.

Use the [linked December recordings](../lidar/operations/bryant-lanes-and-frontage-review.md#does-the-december-drive-locate-both-recordings)
to check the Broadway start and the competing Union locations. Keep the opening
stationary returns and the later sensor movement separate from verified traffic.
At Union, [check the frontage at ground level](../lidar/operations/bryant-lanes-and-frontage-review.md#does-the-side-view-settle-the-union-frontage)
before using the building outline to judge the lane. Include the [change in
depth between 2.5 and 3 m](../lidar/operations/bryant-lanes-and-frontage-review.md#what-did-the-same-beams-see-at-union)
above the mapped base. The two heights favour different placements.
Use [the selected Union track](../lidar/operations/bryant-lanes-and-frontage-review.md#can-we-identify-the-union-object-in-the-inspector)
to compare identical points across all four placements.
Use the [approach grades](../lidar/operations/bryant-lanes-and-frontage-review.md#which-junctions-fit-the-city-grades)
to prioritise the two visits. The [longer sections](../lidar/operations/bryant-lanes-and-frontage-review.md#does-the-aerial-survey-cover-the-fillmore-kerb)
identify two places to measure. Check both halves of `5084#2` at Broadway
and the uncovered step on `5106` at Union. Retain the independent kerb
and façade checks.

## Baseline in PR #1396

- Every street survey has saved Gerardus lane geometry. The 24 exports contain 125 directed paths,
  of which 73 carry verified playback windows. The other 52 need exact window receipts or a
  documented evidence gap. The five distinct Ashbury–Downey paths all have verified windows.
- The whole-recording lane field and independent halves use the same reducer and Gerardus fitter
  as VelocityVisualiser. Existing saved marks came through the painter. The latest pass added five
  paths at Embarcadero–Bryant, Lombard–Laguna, and Van Ness–Sacramento. Van Ness also got a
  corrected public placement. Bryant and Laguna kept their public anchors and used additional
  placement records for particular capture windows.
- Marina–Broderick has four Marina through lanes, one measured turn into Broderick, and one path
  in each direction on Broderick. Two recorded vehicles kept their lane and identity through a
  full stop and restart. Marina's seven marks still need verified public playback windows.
- The final screen found directional corridor agreement on 438,306 of 967,389 moving observations
  (45.31%) and queued 125 road-direction cues. A cue can be an uncovered lane end, a turn,
  conflicting evidence, or a repeated trace already explained by a saved path. Work through the
  cues as well as each approach's coverage. Use Ashbury's review method and evidence standard.
  Its 67.58% replay agreement and two remaining cues describe that recording's traffic and visibility.

[Placement results and frozen corpus receipts](../lidar/operations/survey-box-lifecycle-audit.md#capture-window-placement-at-three-priority-sites) · [Marina stop and lane review](../lidar/operations/survey-box-lifecycle-audit.md#broderick-approaches-and-the-featured-survey)

## What counts as fully reviewed

Review each observed approach and direction from its first usable evidence to its last.
Record the lanes on each side of a junction, the supported through connections and turns,
and gaps at occlusions or recording edges. Include low-volume approaches in the review inventory.
A completed site review has a disposition for each approach and remaining cue. An approach can
have verified spans and unresolved gaps at the same time. The public claim extends only over
verified spans and capture windows.

1. **Pin the recording and placement.** Record the site, sensor, recording fingerprint, replay
   part and exact time windows, accepted pose and transform, reference bundle, and fit build.
   Test placement against independent early and late stationary returns. Where placement moves,
   check each affected window against its own held-out returns and retain the correct scope.
   Reconcile missing or stale street segments with the measured scene before interpreting a
   missing proposal.
2. **Review the whole observed approach.** Use the existing full-recording field and half fits.
   Check the plan view against measured paint, kerbs, walls, and ground where available. Compare
   both ends with the original applied forward passages. Review ambiguous lanes, parallel lanes,
   and low-volume turns individually. A matched street axis provides a review cue. A through
   connection or a turn needs an observed passage across the junction. At a stop, follow the
   same source ID into motion, through zero, and back into motion where the capture supports it.
3. **Corroborate before saving.** For an automatic candidate, use the established screen of at
   least 80% bidirectional overlap with each half fit within 0.20 m, with width agreement within
   0.25 m. Seek at least five aligned recording track IDs and a forward passage spanning 80%
   of the proposed extent in each of two separately reviewed stationary windows. Confirm distinct
   passages and check both ends. Use held-out passages beyond the fit inputs when available.
   For a manual mark or short turn, record the independent paint, kerb, or measured passage
   evidence that supports its width, direction, and endpoints. Record which evidence was
   independent of fitting. Keep a span unresolved if that evidence is missing or conflicts.
4. **Read back the saved result.** Save or revise it in the painter and compare the returned
   feature and row IDs, direction, width, ordered vertices, both endpoints, and any warnings.
   Explain partial overlaps before joining or extending a path. If a blinded drawn reference
   is available, run the existing lane scorer and keep its result alongside the passage and
   painter checks. Record unknown posted limits separately from geometry.
5. **Verify the exported replay.** Compare the saved mark with the exported sensor-frame
   geometry and check the feature ID, direction, extent and recording-window metadata. Test a
   seek to the start and end of a reviewed window, an inactive window, and the relevant approach
   and junction in the browser. For the window-aware viewer, verify the same eligibility for
   drawing, picking, and matching. Keep first-box peak labels and Marina's separate stop review
   in the regression pass. [Window-aware survey viewer](https://github.com/banshee-data/velocity.report/pull/1398)

For each cue, record whether it led to a saved or extended path, was explained by existing
geometry or another movement, fell outside observable coverage, or remains unresolved. Give
unresolved entries the affected direction, span and recording window, the missing evidence, and
the next check. A site is ready to close when a reviewer can account for every observed approach
and sign off the verified extents, geometry and windows. An unobserved area stays explicit.
Replay agreement helps prioritise review and compare changes on identical inputs. It is separate
from lane placement accuracy and vehicle classification precision.

## Site queue

The counts are pinned to the [audited #1396 revision](https://github.com/banshee-data/velocity.report/tree/b634bcf25a34709f705138533edafc7a083c4200).
**With windows** counts saved paths with at least one verified playback window. A count equal to
**Saved** still leaves road directions and extents to review.

| Batch   | Survey                |   Saved | With windows |    Cues | Review to close                                                                                                                                                                           |
| ------- | --------------------- | ------: | -----------: | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Control | Ashbury–Downey        |       5 |            5 |       2 | Reproduce the five directed paths and classify the two residual cues. Use the read-back and window checks as the reference for each batch.                                                |
| Control | Marina–Broderick      |       7 |            0 |       3 | Bind the four Marina through paths, the turn, and both Broderick directions to their verified windows. Recheck the three Marina cues and both recorded stops.                             |
| 1       | Embarcadero–Folsom    |       7 |            3 |       7 | Check Folsom's northeast approach, the junction connection, and the ends of the southwest mark. Review the four other paths for exact window scope.                                       |
| 1       | 3rd–Folsom            |       5 |            2 |       5 | Review the Folsom approach in the opposite direction, the two streets' junction coverage, and the unsupplied windows for three marks.                                                     |
| 1       | Embarcadero–Broadway  |      10 |            0 |       6 | Qualify the Embarcadero junction paths and Broadway approaches by capture window. Review the remaining ends in both directions against the restored reference.                            |
| 1       | Columbus–North Point  |       7 |            1 |       8 | Check the southeast Columbus approach north of the junction against a second window and resolve capture placement before extending it. Review North Point approach ends and window scope. |
| 2       | Laguna–Eddy           |       1 |            1 |       4 | Test both Laguna directions and the reverse Eddy approach with the field halves and original passages. The current mark covers eastbound Eddy.                                            |
| 2       | Haight–Divisadero     |       1 |            1 |       1 | Check the prepared reference and seek measured eastbound Haight support against the saved westbound path.                                                                                 |
| 2       | Pierce–Haight         |       2 |            2 |       4 | Confirm the missing active reference segments and check the eastbound Haight width and the Pierce approaches.                                                                             |
| 2       | California–Leon Baker |       2 |            2 |       2 | Verify the prepared street reference and the two California-direction cues against the existing eastbound and westbound paths.                                                            |
| 2       | Embarcadero–Bay       |       3 |            1 |       7 | Verify Bay Street coverage and corroborate the lateral placement and endpoints of the south-eastbound Embarcadero approaches.                                                             |
| 2       | Marina–Webster–Beach  |       2 |            2 |       2 | Resolve the capture-window placement controls and review the opposite Marina direction and Webster and Beach approaches where visible.                                                    |
| 3       | Embarcadero–Bryant    |       3 |            3 |       8 | Resolve placement for window 3. Review unsaved Bryant approaches and the genuinely uncovered ends of the overlapping southbound proposal.                                                 |
| 3       | Lombard–Laguna        |       9 |            9 |       8 | Review the eastbound candidate and both Laguna approaches. Recheck the original anchor and window 8 separately and retain the four-path playback case at 03:35.                           |
| 3       | Van Ness–Sacramento   |       6 |            6 |       5 | Check Sacramento Street coverage against the preserved reference and review any additional Van Ness junction connections from the corrected pose.                                         |
| 4       | Columbus–Broadway     |      15 |            6 |      10 | Review Broadway and Columbus approach ends and turn connections. Trace the remaining candidate that turns towards Columbus and pin the nine unscoped paths where supported.               |
| 4       | Lombard–Broderick     |       6 |            5 |       8 | Check the Broderick approaches and both ends of the remaining westbound candidates against independent passes.                                                                            |
| 4       | 1st–Mission           |       4 |            1 |       7 | Review lateral evidence for south-eastbound First and the other observed Mission approaches. Check scopes for the three remaining marks.                                                  |
| 4       | Broadway–Franklin     |       5 |            5 |       3 | Seek independent passages on Broadway and verify the supported ends of northbound Franklin.                                                                                               |
| 4       | Bush–Powell           |       5 |            4 |       6 | Review Powell approaches and confirm the remaining eastbound Bush width and window evidence.                                                                                              |
| 4       | Franklin–McAllister   |       6 |            6 |       5 | Review McAllister's unsupported ends with independent passages and check how the Franklin paths meet the junction.                                                                        |
| 4       | Fulton–Divisadero     |       6 |            6 |       5 | Compare the four saved directions with passages on both sides of the junction and resolve the five approach cues.                                                                         |
| 4       | Howard–6th            |       4 |            1 |       4 | Check the short south-westbound Howard trace and the width and endpoints of both 6th Street directions. Review three unsupplied window scopes.                                            |
| 4       | Hyde–O’Farrell        |       4 |            1 |       5 | Confirm southbound Hyde widths independently and check the O’Farrell approach and the three remaining scope receipts.                                                                     |
|         | **Total**             | **125** |       **73** | **125** |                                                                                                                                                                                           |

## Follow-up pull requests

1. **First follow-up.** Reproduce the Ashbury control and verify the Marina stop, turns, and
   playback windows as a regression fixture. Take the four Batch 1 sites through the same
   approach review, starting with Embarcadero–Folsom. Include only changes with read-back and
   replay evidence. Record an explicit missing-evidence outcome for any approach the batch
   cannot qualify.
2. **Reference and placement batches.** Take Batch 2's sparse and reference-dependent sites next.
   Refresh missing reference inputs and review new fields at the validated poses. Follow with
   Batch 3's remaining time-specific placement and junction cases. Continue through Batch 4 by
   junction or corridor. Let verified sites move ahead while unresolved placements stay in review.
3. **Review and close the corpus.** Each follow-up PR compares its sites with the frozen table
   and links an audit with before-and-after coverage by direction, approved extents and windows,
   evidence fingerprints, and unresolved cases. Update the site queue with the PR link and
   remaining work as each batch lands. Repeat the original corpus screen on the same samples
   and preview changed lanes at the relevant seek points. Keep raw recordings, row-level
   evidence and painter receipts on the directly attached LiDAR volume. The repo carries the
   auditable summary. Close the plan after all 24 site reviews have a recorded decision and
   the corresponding export and browser checks pass. [Local evidence storage](../platform/operations/local-evidence-storage.md)
