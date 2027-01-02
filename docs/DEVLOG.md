# Development log

<!-- ignore-style-length -->

This is the chronological engineering journal: what changed, why it mattered, and the evidence
that made it worth recording. Entries are historical records, so new work belongs at the top and
older entries stay put, however tempting hindsight may be.

**Formatting:** one `## Month DD, YYYY - Theme` heading per UTC date, newest first, with no date ranges. Each bullet is one line in the past tense and ends with the pull request(s) that delivered it, `(#NNN)`. New work is recorded in fragments; existing `{branch-name}` tags are historical. See `.github/STYLE.md` (Logs and registers).

Pending updates are recorded in [devlog fragments](devlog-fragments/pending/); see the [workflow](devlog-fragments/README.md).

## January 2, 2027 - Engineering updates

- Verified the [levelled replay of the angled drive](lidar/operations/route-sensor-clock.md#levelled-replay). The two directions still ended 318.88 m apart. The recorded inputs and worker procedure let us repeat the comparison while keeping the 25 receipt-time checks separate (#1557).

- Fixed development log consolidation for stacked PRs by preferring an exact same-repository merge commit already present in main history; ambiguous or unverified provenance still stops consolidation before writing (#1637).

- Recovered missing GitHub commit-to-PR associations in development log consolidation only when the squash subject's PR-number hint resolves to a merged record with the exact same repository and merge SHA (#1639).

## January 1, 2027 - Engineering updates

- Coloured saved lane lines and arrows by geographic travel bearing in the homepage and survey replays. The [continuous CIELAB wheel](ui/DESIGN.md#34-lane-direction-colours-in-web-replays) put opposing traffic half a turn apart and kept speed colours separate. The comparison tool stayed on the development server (#1596).

- Recovered the [Kirkham classifier comparison](lidar/operations/grey-box-lane-visit-audit.md#did-larger-footprints-recover-reviewed-cars) and verified its original tuning split. Of 38 extra car labels, the only one with a reviewed match belonged to a truck (#1599).

- Saved the seven stripes on [east Jackson at Polk](lidar/operations/polk-jackson-east-crossing.md) for historical display on Arrow and reopened them in VelocityVisualiser. Both export paths agreed. All seven appeared in the updated viewer’s local preview. The public scene still awaits checks on the frontages, placement and four lane windows (#1605).

- [Checked the full Folsom recording](lidar/operations/survey-crosswalk-inventory.md#why-did-a-longer-recording-miss-the-inland-paint) and found three bands between laser channels. At [Bryant](lidar/operations/survey-crosswalk-inventory.md#which-bryant-positions-need-a-side-view) nearer surfaces intercepted the beams. Kept the inland paint pending and identified where another view would help (#1615).

- Traced [scanner movement at Polk and Jackson](lidar/operations/survey-end-motion.md#did-the-scanner-move-at-polk-and-jackson) through the native inspector, recorded packets and public player. Identified one car that clears the histogram threshold only during the final eight frames (#1621).

- Added [survey review controls](ui/visualiser/gerardus-alignment.md#resume-a-survey-review) to VelocityVisualiser. Reviewers can copy the current context, check replay readiness, switch layers and resume a named approach without changing a Gerardus decision (#1630).

- Traced the ten published Embarcadero–Broadway lanes to twelve painter revisions and reproduced all 57 vertices in memory. Direct exports and staged swaps now refuse changes to existing lane geometry, placement identity or reviewed intervals during ordinary refreshes. The [Arrow recovery and backup plan](plans/lidar-arrow-lane-recovery-plan.md) covers selective recovery, recording checks and a restore drill independent of the live store (#1631).

- Checked [Hyde’s published crossings](lidar/operations/survey-crosswalk-inventory.md#what-does-the-published-scene-show-with-google-scenery) against Arrow and Google scenery, and recorded the hidden stripe portions and lane-source hold (#1632).

- Recorded the Lombard–Laguna crossing readback and scenery check and held the export pending reconciliation of nine lane IDs and their reviewed windows. See the [crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md#lombardlaguna-browser-and-source-check) (#1633).

- Recorded the 1st–Mission ground-reference comparison and retained the placement and crossing holds. See the [crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md#1stmission-two-ground-references) (#1634).

- Recorded city drawing leads for Haight–Divisadero, Pierce–Haight and Fulton–Divisadero, preserving the placement and crossing holds. See the [crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md#city-sheets-near-haight-and-divisadero) (#1635).

- Reopened the original Fulton–Divisadero and Pierce–Haight scan runs and recorded the [remaining pose and crossing evidence](lidar/operations/survey-crosswalk-inventory.md#reopening-the-fulton-and-pierce-scan-runs) (#1636).

## December 31, 2026 - Engineering updates

- Saved and reopened the [seven northern stripes at Scott–Clay](lidar/operations/survey-crosswalk-inventory.md#which-scott-crossing-can-we-save) on Arrow. The crossing-only preview kept both reviewed lanes. The combined imagery check remains open (#1580).

- Added a [read-only lane check](lidar/operations/survey-crosswalk-inventory.md#would-fresh-street-vectors-keep-the-public-lanes) before a scene refresh. It found 132 public lane IDs missing from Gerardus, including 80 with review windows. No published lanes changed (#1581).

- Added a [local crossing preview](lidar/operations/survey-crosswalk-inventory.md#can-we-compare-new-paint-without-replacing-lanes) to survey camera diagnostics. It checked the placement, recording, street vectors and ground before showing new paint alongside the existing lanes (#1582).

- Compared [eight saved crossings](lidar/operations/survey-crosswalk-inventory.md#what-did-the-combined-preview-show) with imagery and added an optional [GEOID18 height check](ui/google-3d-scenery.md#comparing-local-geoid18-with-the-city-height). At 27 sensors the city approximation placed the viewer 286–372 mm above the local conversion. The comparison left registrations and normal playback unchanged (#1583).

- Compared the [recorded ground with the city grades](lidar/operations/bryant-lanes-and-frontage-review.md#which-junctions-fit-the-city-grades) at Union and Broadway. The slopes favour checking Fillmore and Steiner first. Both placements remain open. [Eight crossing previews](lidar/operations/survey-crosswalk-inventory.md#did-the-local-height-explain-the-offset) showed where the scenery obscured saved paint (#1584).

- Added [Scott–Clay's seven northern stripes](lidar/operations/survey-crosswalk-inventory.md#does-the-rendered-north-crossing-fit-the-recording) to the pre-bump replay after checking the rendered edges against the recording. Both reviewed lane windows and the speed summaries are unchanged (#1585).

- Compared [Scott–Clay’s western kerb](lidar/operations/survey-crosswalk-inventory.md#where-does-the-surface-rise-on-the-west-approach) with two drives, the stationary recording and airborne heights. The mapped boundary cuts through paint. The western crossing remains pending (#1586).

- Checked [Laguna–Eddy at full rate](lidar/operations/survey-end-motion.md#which-part-of-laguna-can-we-use) and [all four crossings in the player](lidar/operations/survey-crosswalk-inventory.md#does-the-paint-clear-the-road-at-laguna). The fixed height band loses support on the southern approach. The original recording and public export remain unchanged (#1588).

- Checked [the December clip locations and six saved crossings](lidar/operations/bryant-lanes-and-frontage-review.md#does-the-clip-contain-an-independent-position). Neither extract includes a separate position stream. Bryant’s three spans are public. The other three remain in review (#1589).

- Checked [4,014 box overlaps at California–Steiner](lidar/operations/survey-crosswalk-inventory.md#do-the-two-station-footprints-contain-solid-walls) against tracker measurements and repeated beams. [Both views of the southern crossing](lidar/operations/survey-crosswalk-inventory.md#what-does-the-southern-california-crossing-look-like-in-the-public-frame) show scenery clipping the paint. The public files and both placements are unchanged (#1590).

- Added an optional [whole-track export for a measured time window](lidar/operations/survey-end-motion.md#how-to-export-just-the-complete-tracks). At Laguna–Eddy all 233 vehicle peaks matched the original observations and their timestamps. The published scene is unchanged (#1591).

- Kept the [track speed selection](lidar/operations/survey-end-motion.md#what-changes-in-the-shorter-laguna-player) when a reader chooses Max mph while the survey loads. Checked the shorter Laguna–Eddy player and [all 27 published backgrounds](lidar/operations/survey-end-motion.md#can-we-keep-the-published-background) against the original track recordings (#1592).

- Added [all four Laguna–Eddy crossings](lidar/operations/survey-end-motion.md#what-did-the-regenerated-site-show) to the web survey. Kept complete tracks before the scanner moved, verified 233 observed peaks and [checked the eastbound lane](lidar/operations/survey-end-motion.md#can-the-shorter-replay-keep-the-eddy-lane) against both halves of the shorter replay (#1593).

- Traced [all 137 public lanes](lidar/operations/survey-crosswalk-inventory.md#which-original-lane-lines-can-we-recover) to their published fits and checked the [Laguna–Eddy release](lidar/operations/survey-end-motion.md#what-did-the-regenerated-site-show) against Arrow and the live viewer (#1594).

- Compared [seven Marina placements](lidar/operations/marina-four-corner-registration.md) using four corners, the registration scan and separate recording windows. Kept the east rail and crossing ends open for review (#1595).

- Preserved versioned agent authorship in published label proposals and separated physical generation from operator review (#1598).
- Verified the original Kirk0 pack on Arrow and enabled the registered per-frame tuning protocol for reacquisition, retaining the existing domain and held-out gates (#1598).

- Checked the [west Broderick kerb and all four Marina approaches](lidar/operations/marina-four-corner-registration.md#does-the-west-kerb-distinguish-the-placements). Located stripe six at its western edge and confirmed a spacing discrepancy at stripe nine. Kept the historical display (#1597).

- Checked [road heights at Lombard–Broderick](lidar/operations/survey-crosswalk-inventory.md#does-a-tilt-explain-the-low-southern-crossing) against two airborne surveys. A small rotation reduced the southern p95 from 0.481 to 0.091 m but worsened the whole-scan fit. The placement and public overlay remain under review (#1602).

- Fixed a [scenery height check](ui/google-3d-scenery.md#when-a-close-up-loses-a-control) that could leave crossing paint hidden after zooming in. A coherent close-up fit can now replace the overview even if it covers fewer lane controls (#1606).

- Compared [California–Steiner station sightlines](lidar/operations/california-steiner-station-sightlines.md) on arrival, while parked and on departure. The two drives reached beyond 307,304 of 341,009 low returns. The parked check narrowed the remaining review to two southwest tracks. All six published lane windows included the moving end of the recording (#1604).

- Reopened [five accumulated scans](lidar/operations/accumulated-scan-ground-review.md) in VelocityVisualiser. At Fulton the ground check changed from a fail to a pass at the same pose. Neither nine-stripe group had repeated returns at both ends of a single stripe. All five placements remain unchanged (#1603).

- Recovered [California–Steiner cluster members](lidar/operations/survey-crosswalk-inventory.md#which-points-reached-the-stations) for 4,014 observed box hits. The nearest bus return lay 6.26 m outside the neighbouring building. Reopened the saved crossing and recording field in Street Painter. Both station frontages still need checks at vehicle height (#1600).

- Rechecked [six crossings and both unplaced recordings](lidar/operations/bryant-lanes-and-frontage-review.md#which-of-the-six-crossings-can-a-viewer-see) against Arrow. All 21 Bryant stripes were visible. Parts of the North Point and Lombard previews remained hidden by scenery (#1607).

- Compared the [Beach and Buchanan drive](lidar/operations/beach-buchanan-drive.md) with seven kerb sections and found a second three-bar span at the island. Kept both spans pending because the stationary sensor missed their ends and the drive left their limits uncertain (#1608).

- Compared [Broadway and Franklin](lidar/operations/broadway-franklin-placement.md) against the drive and two kerbs. The three late tracks with boxes over buildings started after the scanner moved. The east crossing appears to extend beyond its proposed end. Both the placement and the crossing remain under review (#1609).

- Located [two kerb sections to measure on Union and Broadway](lidar/operations/bryant-lanes-and-frontage-review.md#does-the-aerial-survey-cover-the-fillmore-kerb). The 2025 airborne survey missed the repeated Union step. At Broadway the apparent agreement over ten metres breaks down on the northern half (#1610).

- Made [hidden crossing paint](ui/google-3d-scenery.md) visible in amber during camera comparisons. A synthetic obstruction covered parts of four Lombard stripes in both views. The comparison preserved the visible white paint and the spaces between stripes (#1611).

- Checked [the Union corner](lidar/operations/bryant-lanes-and-frontage-review.md#what-did-the-same-beams-see-at-union) across five recorded frames. All 61 disputed directions repeatedly reached beyond the mapped outline. The higher surface and lower returns favoured different placements, leaving both candidates open (#1612).

- Show the frame range of an accumulated scan in [Street Painter](ui/visualiser/gerardus-alignment.md#from-traffic-to-lanes-the-steps). A reviewer comparing a saved pose can now see why reopening the same recording leaves its lane field unsent (#1601).

- Fixed VelocityVisualiser’s handling of an explicitly selected registration that names the open run within a clip. Kept the clip default separate and blocked sending a previous run’s field. [Checked the recording identities](lidar/operations/survey-crosswalk-inventory.md#which-recording-does-the-saved-decision-name) and [where the scanner could see the inland markings at Bryant](lidar/operations/survey-crosswalk-inventory.md#did-a-clear-interval-expose-both-inland-crossings-at-bryant) (#1613).

- [Compared all 398 published stripe ends](lidar/operations/survey-crosswalk-inventory.md#do-the-exported-stripe-ends-match-the-saved-paint) with the paint in Gerardus. The largest difference was 0.713 mm in the scene’s own frame. Swapping the placement at Marina would shift some ends by over a metre. Kept five further spans off the public map (#1613).

- Fixed a VelocityVisualiser crash when a connected replay client lost its last owner. Cleanup now detaches the delegate before closing the stream. An explicit disconnect still notifies the delegate once (#1614).

- Checked [both remaining Embarcadero–Broadway spans](lidar/operations/survey-crosswalk-inventory.md#what-did-the-full-broadway-recording-add) against the full recording. Two ends lay below the lowest beam. Reopening the original clip confirmed the three saved crossings. A fresh street export matched the surface and paint but would lose ten public lanes (#1616).

- Checked the [two California junctions](lidar/operations/survey-crosswalk-inventory.md#how-many-stripes-cross-the-east-side-at-lyon-and-baker) in VelocityVisualiser and the full recording. The east crossings show twelve likely stripe positions at Lyon and eleven at Baker. Both need independent control before placement (#1617).

- A survey refresh now checks the proposed vectors before replacing the public file or swapping the whole asset directory. Missing lane IDs or a missing review array leave the old survey in place. See the [source check](../tools/s2-archive/README.md#street-geometry-from-gerardus) (#1618).

- Checked [two apparent cars beside one Polk bus](lidar/operations/survey-crosswalk-inventory.md#could-the-polk-boxes-be-reflections) in the original recording and VelocityVisualiser. The [North Point and Lombard comparison](lidar/operations/survey-crosswalk-inventory.md#does-the-polk-pattern-recur-at-these-two-sites) found no similar match. All three placements stayed unchanged (#1619).

- Verified [the selected Union track](lidar/operations/bryant-lanes-and-frontage-review.md#can-we-identify-the-union-object-in-the-inspector) through five frames in VelocityVisualiser and compared 720 assigned returns under four placements. Checked [the five sites](lidar/operations/bryant-lanes-and-frontage-review.md#what-reached-the-five-public-sites) against Arrow and the public surveys (#1620).

- Checked [scanner motion at North Point and Lombard](lidar/operations/bryant-lanes-and-frontage-review.md#did-the-scanner-move-during-the-frontage-observations) against 95 rotations. Nearer returns obscured most upright controls during the final North Point observations. Both frontages remained open for measurement (#1623).

- Marked [classes inferred by the streaming server](../tools/visualiser-macos/README.md#labelling-tracks) in VelocityVisualiser so an operator can distinguish them from the source track’s class (#1622).

- Measured the [west kerb at Scott and Clay](lidar/operations/survey-crosswalk-inventory.md#can-one-rotation-locate-the-western-kerb) one rotation at a time. Both drives showed the rise. The closest points across it at the disputed corner were still 43 cm apart. Kept the seven northern stripes and both reviewed lanes (#1625).

- Enabled searches by compact or hyphenated Gerardus cell in both VelocityVisualiser site pickers. Recordings in the same cell remain separate choices (#1624).

- Traced [800 foreground returns at North Point](lidar/operations/bryant-lanes-and-frontage-review.md#which-foreground-track-crossed-the-sightlines) to the recorded packets. They lay within one observed box in plan. The recording also showed the change from pedestrian to dynamic to car. Kept the frontage check open (#1627).

- Refreshed the [Visualiser track list](../tools/visualiser-macos/README.md#labelling-tracks) on pause and single steps. A class change can now appear on the frame where it occurs even during slow replay (#1626).

## December 30, 2026 - Engineering updates

- Checked [five survey recordings](lidar/operations/bryant-lanes-and-frontage-review.md#five-recordings-checked-on-29-december-2026) against the map and web exports. Union–Fillmore gave the stronger fit, but held-out ground errors and uncertain kerbs kept the registration open. Packet checks separated a bus box overlap from assigned returns at another frontage (#1535).

- Compared [repeated terrain patches and frontage returns](lidar/operations/bryant-lanes-and-frontage-review.md#independent-checks-on-the-five-recordings) at the five open surveys. Fillmore remained the stronger Union location. The [public display comparison](lidar/operations/survey-crosswalk-inventory.md#arrow-and-public-display-on-29-december-2026) accounted for all 192 saved stripes, including 29 still held at North Point and Lombard–Broderick (#1537).

- Added a **Crosswalks** switch to surveys with recorded paint. In the [camera controls](ui/google-3d-scenery.md#framing-a-saved-crossing), reviewers can frame each saved span from above or at an angle, then return to the sensor (#1538).

- Checked the [mapped kerbs and exported walls](lidar/operations/bryant-lanes-and-frontage-review.md#kerb-and-wall-checks-on-29-december-2026) against two December recordings and 151 packet-matched observations at North Point and Lombard. The wall estimates narrow the check at 2525 Lombard to three panels. Both registrations and both crossing releases remain open (#1539).

- Checked all 19 published crossings [from overhead and at an angle](ui/google-3d-scenery.md#live-crossing-views-on-30-december-2026) with live imagery. The views show where the overlay obscures nearer objects and which approaches need a survey check (#1540).

- Followed [the same laser directions](lidar/operations/bryant-lanes-and-frontage-review.md#what-hid-the-north-point-track) through the last observation at North Point and compared the two Lombard frontages. Nearer returns obscured the view at North Point. At 2525 Lombard most of the surface reappeared (#1541).

- Compared [repeated vertical surfaces](lidar/operations/bryant-lanes-and-frontage-review.md#do-repeated-vertical-surfaces-distinguish-the-december-sites) at the two December sites and [checked the full recordings](lidar/operations/survey-crosswalk-inventory.md#what-did-the-longer-view-add-at-hyde-howard-and-ashbury) for the disputed crossing ends at Hyde, Howard and Ashbury. All five decisions remain open (#1542).

- Reopened [five surveys in VelocityVisualiser](lidar/operations/bryant-lanes-and-frontage-review.md#reopening-the-five-runs-on-30-december) and checked the recording fields against Arrow. Recovered [the Ashbury tracker assignments](lidar/operations/survey-crosswalk-inventory.md#which-ashbury-returns-did-the-tracker-assign) for all 154 observed frames. The frontage still needs a physical check (#1543).

- Fixed the [Visualiser record picker](ui/visualiser/gerardus-alignment.md#placement-controls) carrying Bryant’s coordinate frame into a North Point preview. Opening a saved decision before placement now reads the site reference in the decision’s own frame and checks for a newer decision before drawing it (#1536).

- [Frame a crossing](ui/google-3d-scenery.md#framing-a-saved-crossing) now lets nearer scenery hide the stripes. **Show paint through scenery** reveals the full pattern from the same camera. The survey overview and saved paint stay unchanged (#1544).

- [Velocity Visualiser](ui/visualiser/gerardus-alignment.md#placement-controls) reopens a saved decision when the same façade statistics are missing on both reads. Decision and capture IDs distinguish records that share a time and position (#1545).

- Checked [five full recordings in Street Painter](lidar/operations/survey-crosswalk-inventory.md#five-more-recordings-in-street-painter-on-30-december-2026) against Arrow and the public surveys. All 14 saved crossings matched. [Folsom and Laguna](ui/google-3d-scenery.md#checking-the-obstruction-control) now show the effect of foreground obstructions in the live player (#1546).

- Compared the [three recordings with no saved crossings](lidar/operations/survey-crosswalk-inventory.md#three-recordings-with-no-saved-crossings-on-30-december-2026) against fixed registrations, sampled stripe ends and the public viewer. Columbus’s current placement matched 613 of 617 repeated surfaces. The end samples left all three sites open (#1548).

- Cleared the previous survey’s registration, marks and run selection when the server supplied a different VRLOG outside the run browser. Velocity Visualiser held the new recording back while the reviewer had unfinished edits. Tests covered a replaced file, a seek, an explicit run selection and a Street Painter draft (#1547).

- Compared the [public and Arrow placements at California, Polk and Van Ness](lidar/operations/survey-crosswalk-inventory.md#three-placements-and-the-buildings-beside-them). Traced the Polk frontage discrepancy to different beam paths and gaps in terrain coverage. Kept all three crossing reviews open (#1549).

- Fixed Street Painter to show the reviewed stripe grid once, preserve blanks and flag historical overhang. Compared [all 192 stripes and the recorded ends at Scott and Marina](lidar/operations/survey-crosswalk-display.md#checking-the-pattern-in-street-painter) without changing the saved placements (#1550).

- Checked [the Divisadero and Pierce recordings](lidar/operations/survey-crosswalk-inventory.md#the-divisadero-and-pierce-recordings-on-30-december-2026) in Street Painter and the public viewer. Separated the tilt at Pierce from movement at the end of two recordings and matched eleven replay timelines (#1551).

- Kept narrow corners in [exported building footprints](plans/lidar-web-scene-export-plan.md#12-context-travels-with-the-export) when centimetre rounding would fold a simple outline. The player receives the original vertices at a finer storage step (#1552).

- Checked [eight recordings covering ten junctions](lidar/operations/survey-crosswalk-inventory.md#eight-recordings-covering-ten-junctions-on-30-december-2026) in Street Painter and the public viewer. Measured the tilt at Broadway–Franklin and checked the buildings beside the traffic at 1st–Mission and Bush–Powell. All ten junctions still need evidence at the crossing ends (#1553).

- Kept measured breaks within a crosswalk stripe in Street Painter and the web export. Both readers preserved the shared spacing and height and rejected overlapping or misplaced breaks. The [display checks](lidar/operations/survey-crosswalk-display.md#check-before-export) describe the saved intervals (#1554).

- Fixed a rounding error that could reject a regular crosswalk when its outer stripes met the 2 cm inset exactly. Moving a test footprint between four site origins now preserves that inset. A 1 mm shortfall still fails (#1556).
- Counted a split stripe once in the camera menu while keeping both pieces visible. Older exports retained their existing counts (#1556).

- Checked [the four Laguna–Eddy crossings](lidar/operations/survey-crosswalk-inventory.md#what-did-the-mobile-passes-at-lagunaeddy-show) against two mobile passes. The trial preserved a 1.23 m gap within one of 28 stripes. Arrow verification and the recording end check remained open (#1558).

- Recovered the [four-survey comparison of approved lanes](lidar/operations/approved-survey-lane-replay-comparison.md). A bounded association discount left adherence unchanged. All 21 in-lane car-label changes came from three Embarcadero–Folsom track pairs without reviewed physical classes (#1559).

- Matched the [Ashbury–Downey forecast check](lidar/operations/approved-survey-lane-replay-comparison.md#separate-forecast-check-at-ashburydowney) to its original lane inputs. The lane estimate was closer on 556 of 723 measured two-second targets. Another 129 issued targets lacked a measurement on the same track (#1561).

- Recovered the [four-survey grey-box audit](lidar/operations/grey-box-lane-visit-audit.md). It verified the original and candidate class at each measured frame before checking lane visits. All three archived comparisons matched. Production tracking and labels stayed unchanged (#1560).

- Measured [movement at the end of eight surveys](lidar/operations/survey-end-motion.md). Four recordings showed a shift. The review identified the affected building checks and speed peaks and left all four recording boundaries pending (#1564).

- Fixed the [Street Painter guidance](ui/visualiser/gerardus-alignment.md#from-traffic-to-lanes-the-steps) when viewing a saved pose beside an unlinked recording. VV showed the decision and capture IDs and directed the operator to the matching run. Lane uploads still required an accepted placement for the recording (#1563).

- Corrected crosswalk heights on tilted surveys. [Laguna–Eddy](lidar/operations/survey-crosswalk-inventory.md#saving-the-four-crossings-on-arrow) now has four crossings saved on Arrow. All 220 stripes at nine sites cleared the exported ground. The recording interval and combined imagery view still need checking before Laguna’s release (#1565).

- [Matched the last 150 rotations](lidar/operations/survey-end-motion.md#which-tracks-had-observations-on-both-sides) of four published surveys to their filter records. All four apparent incursions at Laguna–Eddy had fresh measurements after the sensor moved. The published recording remained intact. The [frontage comparison](lidar/operations/bryant-lanes-and-frontage-review.md#which-ids-should-a-reviewer-follow-on-the-website) matched all 151 measurements to the original North Point and Lombard runs (#1566).

- Fixed stale track labels in Street Painter. Selecting a crossing on a paused recording moved the map but left labels on the previous view until playback advanced. The labels now follow the plan camera, including after a resize or when shown again (#1567).

- Compared the [North Point drive](lidar/operations/bryant-lanes-and-frontage-review.md#what-does-the-drive-past-north-point-show) with the fixed recording. The drive found a surface on all 850 disputed sightlines within 0.20 m. The optical paths and [two crossing ends](lidar/operations/survey-crosswalk-inventory.md#which-north-point-stripes-repeat-on-the-drive) remained unresolved. Both saved crossings stayed off the public map (#1568).

- Compared the [December drive](lidar/operations/bryant-lanes-and-frontage-review.md#does-the-december-drive-locate-both-recordings) with both fixed recordings. The route favoured Union–Fillmore and narrowed the Broadway conflicts to the opening and closing seconds. Both placements stayed on hold (#1569).

- Checked [the Union frontage from two drives](lidar/operations/bryant-lanes-and-frontage-review.md#does-the-side-view-settle-the-union-frontage). The tilted departure gave a side view, but its low returns left the ground-floor wall unresolved (#1570).

- Compared [whole tracks across four survey cutoffs](lidar/operations/survey-end-motion.md#what-would-a-cut-cost-over-the-full-recording). The proposed Laguna cut falls during an apparent stop. All three earlier building conflicts at Broadway–Franklin were predictions (#1571).

- Saved the [south crossing at California–Steiner](lidar/operations/survey-crosswalk-inventory.md#what-do-the-californiasteiner-drives-add) on Arrow. The [last 14 public frames](lidar/operations/survey-end-motion.md#did-the-scanner-move-at-californiasteiner) show sensor movement. The public scene is unchanged (#1572).

- Fixed sweeps and auto-tunes that checked and logged web capture and clip requests against the live sensor. The guard still expected `pcap` after the web and runners adopted `capture`. Both start endpoints now pass the source they checked to the runner, including for older requests. Regression tests showed that both endpoints had allowed held-out and qualification captures when the live sensor belonged to development. They now refuse those requests before either runner starts and record each refusal against the capture’s hash (#1562).

## December 29, 2026 - Engineering updates

- Clarified the [fixed-LiDAR calibration evidence boundary](lidar/architecture/ground-plane-extraction.md#beam-elevation-bias) after #1531: settled-road residuals are diagnostic, not hardware attribution. Reject malformed correction tables and prevent missing ring elevations from producing or retaining a ground fit. Reject null ring values in persisted geometry and label approximate ASC fallbacks. No calibration offsets or tuning defaults changed (#1532).

- Distinguished a pending lane field, a failed read and a missing recording field in VelocityVisualiser. The [live Arrow check](lidar/operations/bryant-lanes-and-frontage-review.md#live-arrow-readback-after-maintenance) verified the saved crossing patterns at eight sites and compared the lane proposals at Bryant, North Point and Lombard–Broderick with observed traffic. The reviewed endpoints stayed unchanged (#1534).

## December 28, 2026 - Engineering updates

- Kept Visualiser’s recording-specific lane field request active during long VRLOG reads and documented the [Bryant timing and field fingerprint](ui/visualiser/gerardus-alignment.md#bryant-replay-timing) (#1529).

- Verified the full Bryant recording field in VelocityVisualiser and [reviewed the ten lane proposals and two disputed frontages](lidar/operations/bryant-lanes-and-frontage-review.md). The cycle lane lacked evidence at its far end, and the assigned returns at North Point and Lombard–Broderick left both releases on hold (#1530).

- Reviewed the week's roadside LiDAR and safety literature in the [December 28 research briefing](lidar/operations/brief/research-briefing-2026-12-28.md): no definition, threshold or metric changed; Zhong's LEVEL estimator (arXiv 2612.34621) independently reproduces the uniform beam-elevation offset on KITTI and Odyssey but, by its own laser-count rule, is not applicable to the Pandar40P at the deployed mount, and one open question adds the conditions an offset term in the ground-plane design would carry (#1531).

## December 26, 2026 - Engineering updates

- Recovered the [assigned LiDAR returns at the North Point and Lombard frontages](lidar/operations/survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages). Matched all 80 reviewed assignments and documented which overlaps contain recurring static returns and which need physical corroboration (#1519).

- Added a [read-only archive review](platform/operations/archive-review.md) for Hydra and Arrow. A local restore drill caught two ways a successful rsync exit could conceal missing or extra files. The review checks the full file list and keeps eviction separate (#1526).

- Compared the [competing Union and Broadway locations](lidar/operations/survey-crosswalk-inventory.md#competing-union-and-broadway-locations) with an independent city inventory and documented the limits of the placement evidence (#1527).

- Wrote a [future Skydive usability review script](ui/skydive-operator-usability-review.md) covering registration, native geometry editing, synthetic approach metrics, tracker identity, and evidence handoff, with timing and safety gates; no review run or implementation took place (#1516).

- Compared [queue starts and shared paths](lidar/operations/passage-queue-controls.md) on arrow-worker. The study verified 126 control pairs against LiDAR returns. Eight of 15 moving-off followers needed a longer approach to supply 3 m of observed travel (#1523).

## December 25, 2026 - Engineering updates

- Added the [six-stripe southeast bay-side crossing](lidar/operations/survey-crosswalk-inventory.md#southeast-bryant-bay-side-crossing) to Bryant using dated aerial paint and the original roadside LiDAR (#1512).

- Compared [road edges and inferred park boundaries](lidar/operations/route-edges.md) at the same 25 withheld crossings. Neither trial improved on the outline fit. Captures shows all four distances, estimates the local road height and lets operators adjust tilt on near-level scans, pan in three dimensions and zoom around the pointer (#1507).

- Compared [building outlines along the angled drive](lidar/operations/route-outlines.md) in Captures. The strongest set of 24 anchors reduced the root mean square miss from 8.95 to 8.01 m across 25 withheld crossings. Twelve improved and thirteen got worse. Captures now shows both routes and a change in metres for each check (#1507).

- Replayed the [angled drive](lidar/operations/route-map-anchors-2026-12.md) in both directions and added a pose graph to Motion review. Operators can fit each continuous leg to timed map picks, withhold a crossing and compare the original displacement error with the fitted residual (#1507).

- Added [motion review](lidar/operations/motion-capture.md#reviewing-a-moving-capture) to Captures. Operators can inspect short lulls alongside the point cloud, mark route ends and intersections on a map and export an unverified draft without changing static clips or Gerardus locations (#1507).

- Opened fresh Captures fits on the strongest available outlines and added a [review queue](lidar/operations/motion-capture.md#clocks-and-review-queue) for weak controls, drift and packet delays. Bound scans, drafts and trajectories to the recording hashes and selected clock. The [six-part check](lidar/operations/route-edges.md#reviewing-the-two-clocks) reproduced all 25 receipt-time comparisons and kept the [sensor replay](lidar/operations/route-sensor-clock.md) separate. Neither result established global placement (#1507).

- Searched the [angled drive against Gerardus stations](lidar/operations/route-station-checks.md). Motion review kept the four rejected locations off the map and gained separate station anchors and withheld checks. The two archived controls exposed the difference between an end handover and a prediction from the start (#1507).

- Added park roads to a separate [JFK and Sunset check](lidar/operations/route-park-check.md). The angled drive fitted the three connecting turns locally. Competing placements and drift farther away kept the proposed route out of the accepted anchors (#1507).

- [Checked the angled route against Gerardus stations](lidar/operations/route-station-corridor.md) around Fulton and south of Ortega. None of 6,840 comparisons qualified. Four provisional wall positions reduced the miss at Santiago, but using only the first two made it worse. Both trials stayed separate from the original fit (#1507).

- Replayed the [angled drive through the park and along Sunset](lidar/operations/route-sunset.md). Captures gained a comparison of the park turns alone with additional controls, 25 withheld crossing checks and a separate view of the approach. The last two Sunset checks showed drift beyond Ortega (#1507).

- Cleared previous [pass measurements](ui/city-view.md#compare-planned-and-actual-passes) when a replacement file was chosen so a failed import could no longer leave stale results labelled as loaded. Kept the corridor matches for a retry (#1528).

## December 24, 2026 - Engineering updates

- Proposed one primary tag and an optional list of extra tags from the same vocabulary for all 398 outstanding and 233 historical rows, replacing separate workstream, maths/frontend, domain and activity fields. Preserved deliverables and release priorities, integrated validation and filtering, and avoided a duplicate history index. [Classification review](plans/domain-tag-vocabulary-plan.md) (#1518).

## December 23, 2026 - Engineering updates

- Added a [private intersection coverage map](ui/city-view.md#private-intersection-coverage) to the SLAM debugger. Compare visits and local wall and kerb checks, inspect gaps and isolate the provisional Union–Fillmore start (#1508).

- Added shadow checks for body continuity and curved paths, with a four-arm comparison in VelocityVisualiser. The [eleven-site study](lidar/operations/passage-turn-comparison.md) recovered 5,465 more simulated turn cuts and added no false joins in the controls. The new arms left every original recording’s projected links unchanged from the recovery and competitor arm (#1509).

- Added a shadow comparison of vehicle faces across split tracks and exposed the evidence in VelocityVisualiser. The [eleven-site arrow-worker run](lidar/operations/passage-turn-comparison.md#face-comparison-on-arrow-worker) proposed one additional link at Bryant outside the junction. It recovered no additional turn and introduced no new wrong links in the control windows (#1511).

- Added a [next pass planner](ui/city-view.md#plan-the-next-passes) to the private SLAM coverage map. Compare repeat opportunities on Gough, Broadway and Lombard, inspect the effect of uncertain visits and shorten a pass while retaining its repeat targets (#1510).

- Separated [p-Capture socket reads and file writes](../tools/ipad-capture/README.md#distinguish-a-late-read-from-missing-packets) so a storage flush or five-minute file change could run while packets arrived. Added kernel arrival timestamps with a per-packet fallback, buffer and timing readings, and a missing-packet estimate that accounts for late arrivals (#1515).

- [Replayed the angled drive on the Pandar clock](lidar/operations/route-sensor-clock.md). The six PCAPs held a continuous numbered sequence. All 15,047 rotations passed the timing check, recovering 538 that the arrival clock had excluded. Forward and reverse estimates disagreed by 11.33 km at the far end, ruling out map placement from the raw trajectory (#1517).

- Added a [partial visibility check](lidar/operations/passage-turn-comparison.md#partial-visibility-on-five-fresh-surveys) to offline split review in VV. Measured returns supported one possible continuation at Lombard. The check withheld Third and changed no links on five fresh surveys. Live tracking stayed unchanged (#1514).

- Added [planned and actual pass comparisons](ui/city-view.md#compare-planned-and-actual-passes) to the private SLAM planner. Replay a previous drive or match later captures to the plan, then compare held-out registration errors, façade coverage by height and offline fixes where paired tests exist (#1513).

- Tested [delayed return recovery at Howard](lidar/operations/passage-turn-comparison.md#delayed-return-recovery-at-howard) on arrow-worker and exposed the paired errors in VV. Both local steps passed while the positions missed the approach path. The shadow check changed no links across seven surveys (#1520).

- Planned [surface continuity experiments](plans/lidar-visualiser-run-comparison-plan.md#experiments-after-delayed-recovery) with separate judgements for identity, visible surface and movement. The plan called for delayed negative controls, blinded review and at least five distinct encounters per site before a wider comparison (#1521).

- Tested [surface continuity and delayed negative controls](lidar/operations/passage-turn-comparison.md#surface-continuity-and-delayed-negative-controls) on arrow-worker. VV gained end counts and spread measurements. Neither Howard pair had enough support for a join. All 68 existing links and proposals survived across seven surveys (#1522).

- Updated the [experiment harness](platform/operations/experiment-harness.md) to check offline builds with Go 1.27.4, mirror heartbeats locally and alert the operator on failures. Disabled publication on arrow-worker and removed automatic merging from the publisher (#1524).

- Pinned the [23 first segments and Kirk0](../data/experiments/corpora/README.md) by byte count and SHA-256, resolved Arrow’s Ashbury link stub and added portable verification receipts. Made the D2 selection explicit in l5id0011 and blocked mismatched captures before a baseline or box replay could consume a retry (#1525).

## December 22, 2026 - Engineering updates

- Added offline identity links and signed intersection movements to the scene command. The [Marina survey audit](lidar/operations/marina-intersection-movements.md) recovered two split turns, checked later passages against controlled breaks and recorded where lower sampling changed the results (#1501).

- Added split review to VelocityVisualiser and shared its scanner with a batch command. The [Marina comparison](lidar/operations/marina-intersection-movements.md#reviewing-splits-in-velocityvisualiser) reproduced 250 cluster observations and found that five rejected pairs also showed a sharp loss and recovery of returns (#1501).

- Added an opt-in check for split passages and a shadow proposals filter in VelocityVisualiser. The [six-survey review](lidar/operations/intersection-split-shadow.md) found three plausible straight continuations and exposed false joins in masked controls for the existing offline rule. Live identities and reported movement counts stayed unchanged (#1502).

- Reviewed the week's roadside LiDAR and safety literature in the [December 21 research briefing](lidar/operations/brief/research-briefing-2026-12-21.md): no definition, threshold or metric changed; the December 16 Waymo Safety Impact Data Hub release, whose serious-injury rates reproduce from its counts and which removes its fatal comparison pending a new methodology, changes nothing the crash-data plan cites, and two open questions were raised, on naming a uniform beam-elevation offset (a static ground cone, per arXiv 2612.28101) in the ground-plane calibration design and on a reopening trigger for the crash-data plan's fatal-rate entry (#1498).

- Added a standalone radar/LiDAR survey importer with a disposable SQLite schema, signed radial comparison and a synthetic replay fixture. The tool retains ambiguous candidates and records the clock and correction evidence behind each comparison. The pairing gate respects contiguous coverage windows, preserves the LiDAR extraction and pose declarations per run and leaves earlier pilot provenance unknown (#1492).

- Ran IMU-free scan matching on the archived drives and December motion intervals, including the angled recording. The [façade study](lidar/operations/route-facade-passes-2026-12.md) measured repeat support at six pitches, kept the observations separate from accepted Gerardus geometry and set a four-pass field target (#1499).

- Checked [intersection registration](lidar/operations/route-intersections-2026-12.md) at ten fixed sites and 101 moving visits. Found the Lombard departure before its nominated start, tested Union at Fillmore against the Webster label and compared odometry grids with local vertical estimates on the tilted drive. Kept the candidate poses separate from accepted geometry (#1499).

- Added a private native approach review table for observed stops, crossing entry speeds and pedestrian encounters, with synthetic controls and source-bound Marina field-check instructions (#1493).

- Added a shadow check for competing tracks and exposed withheld joins in VelocityVisualiser. The [five-site review](lidar/operations/intersection-split-shadow.md#competitor-guard-on-five-additional-junctions) retained all three observed split turns and withheld 2,155 of 2,394 simulated wrong links with a visible competitor. No natural join triggered the initial guard. A review fix matches three common boundary timestamps even if the rival has additional intervening scans; on the archived synthetic controls, this withheld 2,179 of 2,394 wrong joins across the five sites without losing any baseline-accepted turn cuts. The natural-link audit has not been rerun (#1503).

- Audited checkout and cache growth, documented the [storage limits for unattended work](plans/platform-agent-storage-plan.md), and added an opt-in preflight that checks free space, projected checkout growth, and the identity of the attached evidence drive (#1495).

- Extended the [storage guard](plans/platform-agent-storage-plan.md#operate-the-shared-guard) to catch direct Git worktree additions, share build caches and pause managed jobs at critical free space. A disposable child stayed stopped after a failed check and resumed only after a successful recovery check. Managed Make goals that detach or outsource the evidence writer are refused rather than advertised as supervised (#1495).

- Added a sensor-frame travel direction check and a [four-pass motion review](lidar/operations/route-object-review-2026-12.md) to the web debugger. Comparing wall returns and ground heights favoured Steiner for the newest drive but left a one-block discrepancy at the finish. The review kept sign, tree and vehicle candidates separate from accepted map geometry (#1497).

## December 18, 2026 - Engineering updates

- Added screenshot-ready controller error codes, a recent-event log, and an analogue input check to the SF tech demo so players can distinguish loss of focus, browser API failures, and controller dropouts (#1496).

## December 17, 2026 - Engineering updates

- Reviewed the literature on LiDAR-only backpack motion, point time and encoding, and 3D traffic tracking. Recorded evidence from wearable odometry and the gaps in transferring vehicle and fixed roadside benchmarks to a moving Pandar40P. [Landscape review](research/backpack-lidar-traffic-landscape.md) · [Reading register](research/backpack-lidar-traffic-reading-register.md) (#1494).
- Separated single-stream replay checks from simultaneous traffic observations in the [sensor comparison review](research/lidar-traffic-sensor-comparisons.md) and [backpack experiment](../data/experiments/try/backpack-motion-spectrum-and-stabiliser.md). Documented how to isolate the value of a fixed map, a direct observation of the pack, and a second view of traffic (#1494).

- Checked [short intersection visits](lidar/operations/intersection-visits-2026-12.md) against one fixed Columbus and Broadway export. Splitting 25 minutes into ten-second windows retained the same 74 crossings but lost 22 of 37 same-lane intervals. Recorded the limits of moving LiDAR replay and proposed how to retain continuous observations and account for blind periods (#1494).

- Reproduced [SQLite, VRLOG and web discrepancies](lidar/operations/track-reconciliation-2026-12.md) with synthetic inputs. Settling doubled the frame count, failed writes left completed runs with missing or stale measurements, and display stride changed a car peak. Proposed [one recording and export path](plans/lidar-track-projection-plan.md) and [admin track browsing](plans/lidar-track-browser-plan.md) with a common selection and revision (#1494).

## December 16, 2026 - Engineering updates

- Switched the Marina–Broderick homepage to the verified full-rate bumper replay and matched the featured tracks to their previous recorded states. The [bumper speed study](lidar/operations/marina-bumper-stop-study.md#full-rate-homepage-replay) records the source and observed speed coverage (#1457).

- Recovered the initial 70-return, 1.135 m ground p95 check for the [northwest inland Folsom crossing](lidar/operations/survey-crosswalk-inventory.md#northwest-inland-embarcadero-crossing-at-folsom) and recorded it alongside the later checks that supported the save (#1491).

## December 15, 2026 - Engineering updates

- Restored a consistent centre-speed trace on the Marina–Broderick replay through bumper-estimate dropout and recovery, preserving observed gaps and leaving stop scoring unchanged. The [handoff comparison](lidar/operations/marina-bumper-stop-study.md#speed-reference-handoff-in-the-public-trace) matched the same rotations before and after the publication change (#1464).

- Added a standalone controller check at `/sf/tech-demo/` for inspecting analogue trigger travel and steering on paired controllers. Physical controller verification is pending (#1466).

- Documented [vehicle parameters and six calibration tests](research/sf-vehicle-calibration.md) for the electric sedan and grand prix alongside the existing hot-hatch, distinguishing instrumented comparisons, regulatory limits and game tuning assumptions (#1467).

- Added the [Race this circuit plan](plans/ui-sf-race-this-circuit-plan.md) for shareable SF loops, generic vehicle profiles and controller input, with physics and replay validation criteria (#1468).

- Reviewed the week's roadside LiDAR and safety literature in the [December 14 research briefing](lidar/operations/brief/research-briefing-2026-12-14.md): no definition, threshold or metric changed; a radar clustering paper's reciprocal per-return radius is the rule the `range_adaptive_eps` option already uses, the AAA Foundation's alcohol countermeasures questionnaire was kept apart from the crash-data plan's sober cohort, and three open questions were raised, on printing a sparsity diagnostic beside clustering results, on naming collision-avoidance reference models in the crash-data plan, and on reading the Vias motorway following-time measurement as an external distribution (#1463).

- Proposed an iPad flight-play plan that builds on verified SF map upgrades and the circuit work, with physical controller, offline restart and result export checks before selecting a native wrapper. [iPad and flight play plan](plans/ui-sf-ipad-offline-plan.md) (#1469).

- Added standard controller input to Race This Circuit using the physically verified iPad mapping. Fixed coasting and incline braking and documented the checks in the [circuit report](ui/sf-race-this-circuit.md) (#1465).

- Included the circuit and QR modules in the SF game’s offline cache so downloaded drives can start without a network connection (#1465).

- Added a one-press restart to Race This Circuit on the standard controller top face button. The same course and car start a fresh attempt without a page reload (#1465).

- Tuned [SF driving](ui/sf-driving-view.md) for 350 hp, 420 N·m and 1,280 kg, with a 155 mph limit and separate time trial records for the new tune. Centred the in-car mirror, added speed-sensitive cockpit roll with reduced motion support, and used a feathered circular cutout for buildings and trees that obscure the car. Draped kerb lines onto the terrain to eliminate floating strips and redrew City coverage with projected S2 L13 boundaries and a smaller car marker (#1465).
- Made the touch brake reverse when held after stopping and added a desktop coverage map with DataSF shoreline, park properties and major roads from the city tiles (#1465).

- Standardised vehicle labels and removed brand names from calibration links, game documentation and existing repository references. Kept the historical cockpit fragment under a neutral filename (#1465).

- Added shareable six-stop circuits to the SF driving game and verified the three car profiles, a timed city lap and the finish-card QR round trip in the [circuit report](ui/sf-race-this-circuit.md) (#1465).

- Audited all 29 survey sites, prepared the Broadway–Steiner and Union–Webster reference bundles on Arrow, and verified regular crossing paint at three additional sites. The [survey crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md) records the Arrow revisions and the remaining approach checks (#1470).
- Saved West Bryant through VelocityVisualiser and verified its eleven regular stripes in the Arrow-backed browser preview. The [west Bryant review](lidar/operations/survey-crosswalk-inventory.md#west-bryant-crossing) records the held-out images, original-capture measurements and saved revision (#1470).
- Saved the pre-bump Scott–Clay registration to Arrow after held-out fixed controls and an observed-vehicle footprint check. The [registration review](lidar/operations/survey-crosswalk-inventory.md#full-priority-replays-and-scottclay-pre-bump-acceptance) records the exact scope and the failed Broadway–Steiner and Union–Webster fits (#1470).
- Saved the twelve-stripe west Broadway crossing through VelocityVisualiser and verified its measured extent, Arrow revision and browser overlay. The [west Broadway review](lidar/operations/survey-crosswalk-inventory.md#west-broadway-crossing) records the capture and the remaining northwest approach evidence (#1470).
- Saved the eight confirmed east North Point stripes through VelocityVisualiser with the documented interior gap. The [North Point review](lidar/operations/survey-crosswalk-inventory.md#columbusnorth-point-east-approach-follow-up) records the dated images, the ground check, the unresolved southeast terminal and the Arrow revision (#1470).
- Saved the four-stripe northwest inland crossing at Folsom in VelocityVisualiser after three clear capture windows confirmed the road surface. The [Folsom review](lidar/operations/survey-crosswalk-inventory.md#northwest-inland-embarcadero-crossing-at-folsom) records the source checks and the separate rail median (#1470).

- Saved three Hyde–O’Farrell crossings through VelocityVisualiser on main and verified the 26-stripe overlay from Arrow. The [survey crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md#hydeofarrell-west-crossing) records the saved revisions and the registration and vehicle-footprint checks that remain open (#1470).

- Saved the north and south Hyde–O’Farrell crossings through VelocityVisualiser, verified their regular patterns from Arrow and compared the approaches in the browser. The [survey crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md#first-registration-batch) records the first native registration gates for Broadway–Steiner and Union–Webster (#1470).

- Added the [crosswalk display check](lidar/operations/survey-crosswalk-display.md), saved uniform patterns for five existing spans on Arrow, and rebuilt the 19 published Marina stripes from two historical Street Use rows (#1470).

- The survey player displays current Street Painter crosswalk paint from the standard scene-vector export. Legacy Marina assets retain their original display until a crossing snapshot is available (#1470).

- Screened 29 survey sites and 31 named nodes for historical crossing paint. Verified and saved five Arrow crossing rows at Lombard–Laguna, Embarcadero–Folsom and Columbus–North Point. Compared both Marina placements on offline fixed controls and confirmed their capture and scan lineage. The [crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md) records the remaining evidence (#1470).

- Added the two reviewed Embarcadero–Broadway crossing spans to the public survey export, with nine and twelve evenly spaced stripes. The accepted placement and full-rate building check are recorded in the [survey crosswalk review](lidar/operations/survey-crosswalk-inventory.md) (#1472).

- Added the measured northwest inland Embarcadero–Broadway crossing to the survey export. The [crosswalk review](lidar/operations/survey-crosswalk-inventory.md#northwest-inland-embarcadero-span) records the seven uniform stripes, native readback and full-rate building check (#1473).

- Audited two Ashbury–Downey footprint overlaps against the original VRLOG and recorded the frontage findings and remaining Broadway crossing evidence in the [survey crosswalk review](lidar/operations/survey-crosswalk-inventory.md#ashburydowney-full-rate-footprint-review) (#1474).

- Added two reviewed Embarcadero–Bryant crossing spans to the public survey export. The [survey crosswalk review](lidar/operations/survey-crosswalk-inventory.md#bryant-full-rate-release-check) records the native-rate replay and the coasted boundary overlaps (#1475).

- Documented the capture-era marking evidence at Laguna–Eddy and the held-out height discrepancy at Lombard–Broderick in the [survey crosswalk review](lidar/operations/survey-crosswalk-inventory.md) (#1476).

- Prepared the three verified Embarcadero–Folsom crossings for the web export and matched all 21 flagged published boxes to the native replay in the [survey crosswalk review](lidar/operations/survey-crosswalk-inventory.md#northwest-inland-embarcadero-crossing-at-folsom) (#1477).

- Published the three reviewed Hyde–O’Farrell crossing spans and matched the flagged building overlap to coasted tracker output in the [survey crosswalk review](lidar/operations/survey-crosswalk-inventory.md#hyde-web-release-check) (#1478).

- Recorded the measured Lombard–Broderick building-overlap cases, corrected the 3rd–Folsom frontage and documented the outstanding Broadway–Steiner and Union–Webster field controls in the [survey crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md) (#1479).

- Checked the 2025 NOAA LiDAR against the survey catalogue, validated the Lombard–Laguna stripe centres with NOAA’s epoch correction and updated the remaining Marina and Lombard release checks in the [survey crosswalk inventory](lidar/operations/survey-crosswalk-inventory.md#september-2025-airborne-reference-check) (#1480).

- Saved the south and west Lombard–Laguna historical crossing patterns in Gerardus and reopened all four in VelocityVisualiser. The [crosswalk review](lidar/operations/survey-crosswalk-inventory.md#lombardlaguna-south-and-west-crossing-save) records the evidence and the pending full-rate web release check (#1481).

- Published the reviewed southwest Folsom crossing with nine uniform stripes. The [crosswalk review](lidar/operations/survey-crosswalk-inventory.md#southwest-folsom-approach) records the Arrow revision, the independent terminal measurements and the full-rate replay comparison (#1482).

- Recorded the deployed Folsom check and the remaining pier-side placement and frontage evidence in the [survey crosswalk ledger](lidar/operations/survey-crosswalk-inventory.md#embarcaderobay-placement-and-pier-side-playback) (#1483).

- Checked curb-ramp neighbourhoods for the two pending registrations and matched city striping sheets to the Scott–Clay, Union–Webster and Broadway–Steiner approaches in the [survey crosswalk ledger](lidar/operations/survey-crosswalk-inventory.md#broadwaysteiner-and-unionwebster-curb-ramp-check) (#1484).
- Tested three additional packet windows at Embarcadero–Broadway and recorded the rail-side terminal gaps in the [crosswalk review](lidar/operations/survey-crosswalk-inventory.md#remaining-embarcaderobroadway-carriageways) (#1484).

- Added all four Lombard–Laguna crossings to the survey web export and recorded the exact playback, assigned returns and open-canopy evidence in the [crosswalk review](lidar/operations/survey-crosswalk-inventory.md#lombardlaguna-full-rate-release-check) (#1485).

- Compared current city drawings with the Third–Folsom capture period, checked independent aerial pavement at Third and Columbus, and traced the signed garage opening in the [crosswalk review](lidar/operations/survey-crosswalk-inventory.md#construction-and-capture-date-follow-up) (#1486).

- Checked [Ashbury and Marina crossing evidence](lidar/operations/survey-crosswalk-inventory.md) against city drawings and separated LiDAR windows. Reopened Ashbury's original replay and verified its existing Arrow lanes in Velocity Visualiser (#1487).

- Made Race This Circuit the default SF driving mode, added a progress map, explicit out-of-bounds feedback and physical turn guides, and restored cold offline startup with an online update path for existing installs. [Circuit release and checks](ui/sf-race-this-circuit.md) (#1488).

## December 14, 2026 - Engineering updates

- Kept rounded bumper-fallback samples in the speed trace while preserving the existing near-zero badges and scored minima, and [traced both cases in the Marina replay](lidar/operations/marina-bumper-stop-study.md#speed-graph-coverage-through-a-pass-by) (#1461).

- Added a native Street Painter workflow for a versioned kerb correction linked to an open DataSF kerb and accepted pose, without changing the source or published scoring (#1458).

## December 13, 2026 - Engineering updates

- Added a repeatable native-rotation tracker defect scan and a packet-level cluster witness. Used Grandma's Marina passage to separate filter jitter, fitted-box jumps, coasts and identity review evidence, including a frozen clustering-radius sensitivity probe. [Marina track defect audit](lidar/operations/marina-grandma-track-defect-audit.md) (#1460).

## December 12, 2026 - Engineering updates

- Added `make data-logistics`, a curses picker for freeing internal-disk space. It lists agent worktrees, `/private/tmp` and scratch folders with their size, idle time, uncommitted and unpushed work and pull-request state, and moves the chosen folders to lidar, the NAS or both. Each original is removed only after SHA-256 verification of every copy and a final check for changes and open files; see [data logistics](platform/operations/data-logistics.md) (#1426).
- Added `make data-logistics-growth`, which records folder sizes in a local SQLite file with thinned history (hourly for two days, then daily, weekly and quarterly) and shows which folders grew over the last hour, day and week, to find what refills the internal disk (#1426).
- Made data-logistics fast for source checkouts after a first real run copied a 54,000-file worktree to the NAS at about seven files a second: `w` saves only a checkout's uncommitted files, a patch and a bundle of unpushed commits to lidar, verified, before removing it, and NAS copies of folders with 2,000 or more files are written as one verified tar instead of file by file over SMB (#1426).

- Reviewed the remaining Marina shared-detection shadow flags against the recorded foreground returns. Of 244 distinct flagged clusters, 111 joined two road users, 70 belonged to one vehicle and 63 remained unresolved. The [return-level review](lidar/operations/marina-shared-detection-shadow.md#return-level-review) recommended keeping the guard in shadow mode and recorded the single-vehicle cases for validation (#1447).

- Reviewed the week's roadside LiDAR and safety literature in the [December 7 research briefing](lidar/operations/brief/research-briefing-2026-12-07.md): no definition, threshold or metric changed; the AGI-Coop intersection dataset labels each vehicle's dimensions from temporally aggregated LiDAR points before per-frame refinement, which the behaviour plan's temporal extent rule already requires, and two open questions were raised, on using its scripted instrumented-vehicle passes to rehearse the external-reference scorer and on whether the 39-country ESRA3 questionnaire can supply a km/h edge for the attitudes plan (#1441).

- Added signed position and along-path jitter to the native visualiser's Delta workspace. Kept pairing explicit at ambiguous rotations and linked the Variables browser, chart and 3D evidence to the existing replay cursor. See the [run comparison plan](plans/lidar-visualiser-run-comparison-plan.md#native-delta-and-variables) (#1456).

- Renamed the iPhone and iPad recorder to [p-Capture](../tools/ipad-capture/README.md), kept live chart headroom close to the measured rate, and shortened the gauge reading to fit (#1448).
- Saved new p-Capture runs in separate local-date folders for Finder transfer, with in-app deletion of a single file or all captures for one day. Runs spanning midnight kept all parts under their start date (#1448).
- Migrated the earlier flat Captures folder into dated folders using recorded start times, and kept split-run metadata, recoverable partial files and conflicting originals (#1448).
- Blocked bulk deletion when a date spans legacy and dated folders or its file list changes after confirmation (#1448).

- Stopped the in-server capture scan, period and clip backgrounds, lane-proposal and segment-clip replays, and settling evaluation from registering their private frame builders under the sensor ID. Each one replaced the server's registered builder, so the next clip replay switched on blocking sends and drained between passes on a builder it was not using: its real builder dropped frames whenever tracking fell behind, and the settling pass's queued frames were recorded at the head of the VRLOG. On 0.5.1-pre53, a Polk at Jackson clip replayed after its clip background recorded 7,746 rotations, began with 46 frames from the settling pass and wrote a header whose start followed its end; the same clip replayed on a freshly started server recorded 14,549 rotations over 1,455.8 s with neither fault, and the ops log reported the drops as "callback queue full". Regression tests in pcapsplit, replayeval and settlingeval check that a run leaves the sensor's registered builder in place. Until the fix is deployed, replay clips on a freshly started server before calling a background, capture scan, lane-proposal or segment endpoint (#1445).

- Streamed Google imagery by default on the homepage when configured, with provider credits in the scene footer (#1459).
- Slowed the Marina–Broderick Fly orbit to one fifth speed and restored Repeat all flights from a still aerial view (#1459).
- Replaced the rotating survey picker and featured card with one north-up map, larger site tap targets and an OpenStreetMap toggle (#1459).

## December 11, 2026 - Engineering updates

- Reviewed and staged [three December survey scenes](ui/december-survey-scene-review.md) from completed local replays, including the manually accepted Scott placement and the stable replay window used for its tracks and summaries (#1450).

- Proposed a read-only [LiDAR run comparison workspace](plans/lidar-visualiser-run-comparison-plan.md) and mocked up linked 3D and timeline views. Kept run, config and evidence browsing beside the scene and made shared-capture alignment, positional jitter, lateral motion, and cluster and fragmentation evidence part of the design review (#1451).

- Added [offline motion tracking](lidar/operations/offline-motion-tracking.md) with source-bound timed returns, world-frame foreground and continuous identities in a labelled control. The Scott field check exposed timing gaps that prevent a continuity claim (#1453).

- Made survey lane markings easier to read and shortened the opaque replay controls. Narrow fullscreen now switches between the speed trace, track list and distribution within one panel (#1455).
- Moved wide survey telemetry into two edge cards and shortened the playback strip to leave more of the street visible on desktop and television-sized displays (#1455).
- Kept track outlines and speed labels aligned with the WebGL canvas when fullscreen changes the scene size (#1455).
- Scaled the survey controls for 4K, restored Marina’s overall distribution on desktop, and gave the vertical speed key its own card beneath the overall distribution (#1455).
- Aligned the desktop survey map with its controls and moved attribution above the track chart, leaving the compass at the lower right (#1455).
- Gave the GitHub button a black background and placed the share above 30 mph after P98 in the recording card (#1455).

- Added the [first native recording comparison slice](plans/lidar-visualiser-run-comparison-plan.md#first-native-slice). A local indexed B recording follows the active replay's timeline and contributes an amber dashed box and trail overlay when the native rotation, capture packet keys and coordinate frame agree (#1452).

- Added exact box and trail Diff to the native visualiser, with recording spans and shared-detection flags linked to the same replay cursor. Kept diagnostic evidence separate from geometric changes and identified missing sidecar coverage. See the [run comparison plan](plans/lidar-visualiser-run-comparison-plan.md#linked-overlap-and-diff) (#1454).

## December 10, 2026 - Engineering updates

- Added a default-off [Scott pose fixture](plans/lidar-sensor-motion-scene-clutter-plan.md#scott-declared-event-replay) for testing a two-stage bump and a separate pickup, with prediction-only support, a protected background rebuild and regression coverage for lifetime speed contamination. Field qualification remains open (#1449).

## December 9, 2026 - Engineering updates

- Recorded the [Marina shared-detection case](lidar/operations/marina-broderick-track-continuity-audit.md#confirmed-shared-detection-on-homepage-track-001b) with native rotation IDs, replay provenance and a proposed guard before the filter update. Backfilled the [tracker update index](lidar/operations/tracker-update-index.md) and proposed linking future changes to their experiment, configuration and per-run evidence (#1444).

- Added a replay-only [shared-detection shadow guard](lidar/operations/marina-shared-detection-shadow.md) that logs when the assigned cluster spans two independently observed track footprints. Recorded the Marina parameter set and kept association, motion updates and published geometry on the baseline path (#1446).
- Replayed all 12,021 Marina rotations. The guard flagged all seven known `001b`–`001k` merges and 251 frame-local clusters overall. All 128,979 filter steps and scene rows matched the archived baseline after remapping replay identities (#1446).

- Measured the Scott at Clay event the operator saw at frame 12430, wrote an [oracle brief](research/lidar-scene-motion-clutter-oracle-brief.md) on sensor knocks, scene clutter and an accountable foreground, had it answered by an [Opus oracle run](research/lidar-scene-motion-clutter-oracle-response-opus.md) (the Fable run could not start and was dropped), and drew up a [plan](plans/lidar-sensor-motion-scene-clutter-plan.md). From raw returns, the sensor began to move 1.5 s before that frame and reached 0.54° and 4 cm in two stages, then held; the pickup began 32 s later, and its last 1.3 s are inside the clip. The knock produced 92 confirmed tracks in 8 s against 5.7 expected, and the pickup 121 more, half of them faster than 2 m/s. After an Astera cross-check and the owner's review, the plan starts by reconstructing the exact population of a Scott figure in shadow, because the burst counts come from the run table and the speed summary reads only car-track maxima. In parallel, the Marina shared-detection guard is the first user of one observation-support contract: a withheld observation changes no trusted tracker state, and the first resumed sample must be qualified. Clip trims, withheld-observation records in the filter record, and separate measurement-validity and actor-assessment fields come next. Then phantom attribution and an offline monitor comparison, whose 7.1 h development screen is kept apart from a 30 h held-out release gate. A default-off prediction-only hold and a protected rebuild follow. Exclusion from published figures happens only if the audit finds exposure, and only by owner decision. The oracle's corrections to the brief, among them that the grid does not relearn through its EMA and that the l6cls0002 gates failed, were checked against the data and code. Nothing ships (#1443).

## December 7, 2026 - Engineering updates

- Added a [survey Corner view](ui/survey-3d-lens.md) that displays Google imagery in the lower-right triangle of the shared replay (#1436).
- Made the speed chart follow the chase target and interpolate the chase camera between valid adjacent frames. Shortened the survey review controls and moved the track list to fullscreen (#1436).

- Tightened the minimum-speed replay badge, placed a pixel-font MIN MPH label above the number, and scaled the caption to the width of the displayed value (#1437).
- Ordered the survey replay legend from the fastest band down to zero and removed the repeated metric line beneath the track timeline (#1437).
- Anchored the survey imagery divider beside the playback button and kept its 45° angle as the viewport resized (#1437).
- Added object-box corner icons that stay visible for the whole track and pulse at speeds below 0.01 mph, at least 30 mph, or at least 40 mph (#1437).
- Added the three track icons to the survey speed legend, with a separate entry for measured speeds below 0.01 mph (#1437).

- Measured native tracker jitter through two reviewed Marina–Broderick stops and quantified the front-to-rear speed discontinuity on two passes. The paired return and box diagnostics record repeatability, coverage gaps and the remaining physical validation in the [Marina bumper speed study](lidar/operations/marina-bumper-stop-study.md) (#1438).
- Added the opt-in Marina bumper motion estimate to the tracked replay and scene export. The exporter keeps the full-rate measured peak separate from tracker fallback and coasted frames, and the supported stationary box holds its position through the stop (#1438).

- Regenerated the Marina–Broderick survey from 12,021 native rotations. Both reviewed stops held an observed zero through the scored plateaux, and the Web viewer uses each vehicle's verified peak from its first box. The [publication replay](lidar/operations/marina-bumper-stop-study.md#marina-publication-replay) records the coverage and verified identity bindings (#1439).

- Kept ⚠️ warnings visible for the full track and tied box captions, colours, roof beams, ground halos and trails to the observed speed (#1440).
- Anchored smaller speed icons to the box roof corners and outlined the warning icon in white (#1440).
- Kept maximum-speed callouts on the charts and labelled both extrema in each track chart (#1440).

- Kept the last observed speed in homepage and survey box captions for up to half a second of replay time during short tracking gaps. Hid captions when that observation expired or a usable speed had yet to be observed. Verified by seeking directly into a coast on Marina’s 30.46 mph track and checking that the box stayed neutral (#1442).
- Gave the near-zero speed checkmark the same white surround as the warning on replay boxes (#1442).

## December 6, 2026 - Engineering updates

- Unified web speed colours across surveys and the homepage, added a speed-tier legend and a 20 mph chart guide, and improved replay contrast with ground ribbons and dimmed Google scenery (#1423).
- Applied shared track review and speed annotations across public surveys, restored the Marina–Broderick histogram, and removed Soma1 from survey discovery (#1423).

- Added minimum and maximum track speed review, a matching distribution with counts and measurement scope, and a shared track loop across compact, desktop and fullscreen survey views (#1424).
- Kept the reviewed Marina–Broderick encounter annotations in fullscreen and simplified the inline replay charts (#1424).
- Updated the homepage’s opening camera framing at Marina–Broderick (#1424).

- Moved annotation pack and label journal verification off the main actor so other Visualiser windows stay available during a load. Kept the current pack open when a replacement fails (#1425).

- Made Visualiser pack and access pickers specific to one annotation window, added opening by folder path, and kept alternate review windows responsive during loading (#1425).
- Gave the last focused annotation window control of the shared replay loop and kept any edits made while a replacement pack was loading (#1425).

- Recorded [Marina’s revision 96 annotation checkpoint](lidar/operations/marina-broderick-annotation-checkpoint.md), including verified replay alignment, recovered car roof returns and the remaining review cases (#1425).

- Kept annotation windows responsive while Velocity Visualiser loads revision history for the Restore menu (#1425).

- Documented the [three higher-rate trail options](plans/lidar-higher-rate-trails-plan.md), the Astera review questions and the [Columbus playback comparison](lidar/operations/higher-rate-trails-spike.md), including the pre53 recheck (#1427).

- Extended the [Marina–Broderick foreground labelling baseline](lidar/operations/marina-identity-spike.md#foreground-labelling-baseline) from sparse anchors to native-frame draft masks and measured the remaining unassigned returns around the tracker occlusion cases (#1405).

- Added draggable lines, curves and stripe endpoints to Marina’s web geometry editor with a revision-aware Gerardus JSON handoff (#1429).
- Required an observed peak of at least 5 mph for the survey track distributions and maximum callouts while preserving replay positions and measured minima (#1429).

- Made the homepage replay one continuous stretch with four selected Marina cars, holding the chart through gaps and looping at the end (#1429).
- Reduced the homepage replay controls' vertical padding to give the 3D view more room (#1429).

- Aligned the Marina–Broderick scoring corners to the original DataSF kerbs, tripled both curves’ segment counts and recorded the scoring outline in Gerardus (#1429).

- Restored tall striped replay markers from 30 mph, with steady grey and white stripes at 40 mph and above (#1429).

- Added a system-driven light theme and deep-green navigation across the public site (#1429).
- Expanded the homepage speed chart and grouped its replay, imagery and track controls above the plot (#1429).

- Added a browser-local SLAM route debugger for Gerardus odometry, endpoint handovers, skipped rotations and mapped wall coverage by height. The [web app guide](../web/README.md#slam-route-debug) describes the inputs and height references (#1378).

- Added [Identity Review](ui/visualiser/split-merge-repair.md#identity-review-in-tracked-objects) to the macOS tracked-object inspector, with paired native replay, reversible timed decisions and a source-bound local journal (#1428).

- Replayed Marina–Broderick and [compared stride-two hold, stride-one hold and opt-in interpolation](lidar/operations/marina-broderick-full-rate-trails.md). The trial ties box and trail-tip movement to adjacent capture rotations and preserves recorded alignment with the foreground returns (#1430).

- Added a [Replay Source card](lidar/operations/marina-broderick-full-rate-trails.md#replay-source-controls) beside Layers in Debug on the survey, with paired Marina playback modes and counters for interpolation, dropped frames and chunk errors (#1432).

- Removed inherited section spacing from the homepage replay and fitted the mobile scene, controls and chart into the small viewport used with the browser toolbar visible (#1431).

- Added reviewed stop lines and editable directed approach zones to the native Street Painter, with revision-bound export and observed bumper scoring. See [directed approach stop zone](ui/visualiser/gerardus-alignment.md#directed-approach-stop-zone) (#1416).

- Set the Marina–Broderick Debug replay to stride 1 with interpolation at 1×, kept the playhead on elapsed visible time through slow redraws, and extended the filled ground ribbon to each interpolated position. The [Chromium timing check](lidar/operations/marina-broderick-full-rate-trails.md#interpolated-ground-ribbon-and-playback-timing) measured less than 1 ms of playhead drift at 1× and 0.25× (#1433).
- Set the homepage replay to stride‑1 interpolation at 1× and used that export for the track charts, after verifying the four opening cars, the featured pedestrian and the reviewed handoffs across shared capture rotations (#1433).

- Set the homepage and Marina–Broderick Debug to recorded stride-1 playback at 1×, with elapsed visible time driving the playhead and interpolation available in the Debug Source card (#1434).

- Added space above the homepage replay buttons on phones and moved the compact timeline beside the controls on desktop to give the 3D view more room (#1435).
- Made the homepage Google imagery consent dismissible and let the 3D tiles button reopen it until visitors consented (#1435).

## December 5, 2026 - Engineering updates

- Hid homepage trails for tracks shorter than three seconds and added a debug slider that previews affected trails and fills their boxes in red. The Marina recording contains 1,432 tracks shorter than five seconds, including nine classified cars, and 1,519 shorter than ten seconds, including 24 classified cars. These counts include tracks without visible trail segments (#1417).
- Made the homepage speed timeline seek on clicks and taps, let readers loop a selected track, and padded displayed survey track IDs to four characters (#1417).
- Applied the reviewed `0010` to `001s` identity handoff at 26.224231 s for one Marina export. The replay uses `0010` throughout, holds the original sampled positions and speeds on either side of the handoff, and breaks the trail and speed chart between them. Published recording files retain both original tracks (#1417).
- Moved the homepage speed badges above every tracked road user and put Granny’s name below her box in larger type. Showed each measured track minimum in its own colour beside the object for ten replay seconds before fading it (#1417).
- Centred two-line minimum badges below the objects and added a chart callout for the measured minimum. Granny’s replay shows her speed and omits minimums (#1417).
- Let readers select a track by clicking its box, speed badge or minimum. Current speed appears for the selected or hovered track, and the timed minimum badges stay visible independently (#1417).
- Kept minimum badges attached to their visible boxes and drew Granny’s box and labels above other homepage scene overlays (#1417).

- Added crossing surfaces to the Velocity Visualiser Street Painter and an independent 3DEP tracing view to Marina's survey debug tools. The reviewed geometry file now drives both the published outline and minimum-speed scoring (#1418).

- Scoped [crosswalk and scoring outline editing](plans/lidar-visualiser-crosswalk-editing-plan.md) in the Street Painter and checked the existing Marina scoring boundary against its published track samples (#1418).

- Renamed the featured Marina pedestrian to Grandma and drew independent lane lines, direction arrows and crossing paint over optional Google scenery at their registered positions (#1419).
- Added maximum-speed popups and speed-chart markers for sampled speeds inside the Marina homepage scoring box (#1419).
- Opened the Marina homepage on the reviewed 26-second car loop. The chart highlights its acceleration during Grandma's crossing and the closest estimated gap between their LiDAR boxes. Min and Max popups now clear within two seconds (#1419).
- Added a switch beside Play/Pause between the homepage's vector and Google 3D scenery views (#1419).

- Moved the full-survey link into the Marina homepage scene, removed the replay mini-map and crossing headline, and calculated Max across each full track (#1420).

- Filtered short tracks before drawing their boxes and trails, added Marina’s overhead scroll vantage, and made the replay controls and lane markings easier to read (#1421).

- Anchored the Marina Full survey link beside wrapped Google credits, removed Grandma’s speed extrema, and stabilised straight vehicle boxes and the four through-lane markings (#1422).
- Coloured speeds below 0.1 mph gold in Marina and trimmed the first 1.5 seconds from the homepage speed chart (#1422).
- Merged four reviewed Marina replay duplicates, removed two false tracks, and logged them with the existing turn split for tracker regression work (#1422).
- Merged the reviewed `0032`/`0033` split, ended Marina speed charts before the recorded coasting tail, and restored the homepage Google imagery consent card (#1422).

## December 4, 2026 - Engineering updates

- Reserved `report.velocity` for Perception and assigned `report.velocity.pcapture` to the standalone recorder. The [distribution plan](ui/ios-capture-and-perception.md#app-identities-and-distribution) covers provisioning, existing beta installs, and shared capture storage (#1410).

- Added `pcap-analyse` for Pandar40P sequence continuity, rotation timing and capture-clock jitter, with optional L1–L6 replay metrics. The [iPad capture fidelity audit](lidar/operations/ipad-capture-fidelity.md) found continuous packet sequences alongside burstier capture-clock timestamps (#1409).

- Split [field recordings](../tools/ipad-capture/README.md) into five-minute PCAP parts by default and grouped the parts by capture with the overall run duration. The same listener stays open across boundaries, and Capture settings allow one continuous file (#1407).

- Lowered the p-Capture minimum to iOS and iPadOS 16 for the iPhone X field trial. Kept the live chart, gauge and tap-to-inspect behaviour, and added a CI check for the built app's minimum OS (#1407).

- Added a read-only UDP preview to the [iPhone and iPad field recorder](../tools/ipad-capture/README.md). The live chart distinguishes preview and recording in five- or ten-second wall-clock bins, with a payload-size filter for the selected port. The app requests that the display stay awake throughout foreground use on battery or external power (#1407).

- Changed the [field recorder](../tools/ipad-capture/README.md) to use the system's capacity estimate for user-requested writes. The Storage panel shows that estimate alongside filesystem free blocks, and capacity rechecks leave the UDP receive queue free to process packets (#1407).

- Added passive UDP stream discovery, source IPv4 and destination-port selection, and general UDP recording to the [iPhone and iPad field recorder](../tools/ipad-capture/README.md). The app can listen across up to 32 consecutive ports and show traffic seen in the last five seconds or five minutes. It remembers one recording selection and defaults to the existing Pandar40P setup (#1407).
- Kept capture state visible while scrolling and added elapsed time, recent packet timing, and a stop confirmation. The iPad layout uses two columns when space permits (#1407).
- Changed the live graph to show five seconds of packet-arrival rates in completed 100 ms slots, with gaps for times when the recorder was unavailable and a separate rolling estimate for the current slot (#1407).
- Added structural checks and SHA-256 for completed capture parts, and allowed copying verified parts to Files while the next part records (#1407).

- [Replayed Student-t across 18 development sites](lidar/operations/student-t-development-sites-2026-12.md). With and without containment, it reduced overlapping pair-frames from 7,801 to 2,264 and affected one of 41 independently reviewed Marina passages (#1406).

- Replaced the homepage illustration with the full-width Marina–Broderick LiDAR replay, including a 63-second pedestrian loop and shared speed plot, two scroll-driven camera views, and click-to-load Google scenery (#1403).
- Scoped Marina minimum speeds to reviewed travel lanes within 4.5 m of the estimated junction. The homepage shows the sampled minimum on a plan of the counted area (#1403).
- Added clickable speed cards and a return to Granny’s autoplaying loop. Whole-track minima on cards include usable samples outside the counted lanes. The speed plot uses five-second time ticks (#1403).

- Simplified the mobile homepage replay around a compact chart and playback controls. Moved the imagery opt-in out of the scene after selection and kept Google attribution visible while imagery was shown (#1412).

- Enabled the Student-t association score for the shipped tracker in 0.5.1-pre53 after the [Marina and development-site comparisons](lidar/operations/student-t-development-sites-2026-12.md) (#1411).
- Replayed all 24 public surveys with the [pre53 tracker](lidar/operations/student-t-survey-refresh.md), updating the trails, speed summaries and reviewed lane playback windows (#1411).

- Extended the Marina minimum-speed area to a street-aligned box with one car length before both approaches. Limited homepage track minima to samples inside the box and showed the exact outline in camera debug (#1413).

- Set the Marina homepage opening camera to the reviewed angle and extended the scoring box another 9 m along each Marina Boulevard approach. Clipped the southern sidewalk at the kerb returns, aligned the north edge to the LiDAR kerb step, and kept the reviewed lane coverage (#1414).
- Marked measured zero-speed minima with a gold outline and moved Granny’s label below her track box (#1414).
- Showed the teal scoring boundary, reduced the lane stroke widths by 60%, and linked the homepage to the full survey with Granny highlighted at the start. Survey viewers open with Fly off and share the versioned Google imagery opt-in (#1414).

## December 3, 2026 - Engineering updates

- Added a roadside LiDAR tree audit and staged vector refresh for the survey corpus. The viewer now draws fitted trunk diameter and canopy offset. The [corpus workflow](lidar/operations/survey-background-tree-audit.md) records classification, accepted placement, independent registration targets and export coverage (#1400).

- Kept vehicle trails connected through recorded stops in the survey viewer and checked the Marina–Broderick lanes against original measured passages. The [Marina review](lidar/operations/survey-box-lifecycle-audit.md#marinabroderick-stop-continuity-and-lane-placement) records the two exact-zero replays and the lane reference recovery (#1396).

- Kept the survey lane layer on the saved VelocityVisualiser marks and fixed peak-speed labels from the first displayed box. [Audit and release checks](lidar/operations/survey-box-lifecycle-audit.md#public-overlay-and-replay-peak-release) (#1396).

- Reviewed capture-window placements at Embarcadero–Bryant, Lombard–Laguna and Van Ness–Sacramento. Added one northbound path at Bryant and two paths at the corrected Van Ness placement after checking measured passages and painter read-back. The [placement audit](lidar/operations/survey-box-lifecycle-audit.md#capture-window-placement-at-three-priority-sites) records agreement before and after the changes (#1396).

- Published 103 saved lane paths across the 24 street surveys and featured Marina–Broderick with four Marina through lanes, a turn and two Broderick directions. Recorded the original-measurement stop and lane checks in the [survey box and lane audit](lidar/operations/survey-box-lifecycle-audit.md#broderick-approaches-and-the-featured-survey) (#1396).

- Extended the reviewed survey overlays at Embarcadero–Broadway, Columbus–North Point, Columbus–Broadway and 3rd–Folsom. Added both northwest connections through the Embarcadero junction and recorded the original passage and all-site coverage checks in the [junction gap review](lidar/operations/survey-box-lifecycle-audit.md#priority-junction-gap-review) (#1396).

- Restored the local Folsom Street reference, extended its measured southwest lane in the Visualiser painter and staged 25 verified marks across eight survey sites. The [placement and trail audit](lidar/operations/survey-box-lifecycle-audit.md#remaining-placement-and-painter-review) records the before-and-after corridor agreement and the approaches still awaiting release review (#1396).

- Recorded the [lane review completion plan](plans/lidar-survey-lane-review-completion-plan.md) with the saved paths, verified playback windows, outstanding cues, and follow-up work for all 24 surveys (#1396).

- Added a westbound Lombard–Laguna section and a southbound Van Ness–Sacramento section after the Visualiser painter checks. The [placement audit](lidar/operations/survey-box-lifecycle-audit.md#capture-window-placement-at-three-priority-sites) records the independent fit, passage counts and unchanged set of active Lombard paths at 03:35 (#1396).

- Screened all 24 survey scenes with the native Gerardus fitter and published the [review evidence](lidar/operations/survey-box-lifecycle-audit.md#native-fits-for-the-24-surveys), including both independent northeast Folsom fits and the remaining approach gaps. Applied the replay peak speed tier to an unresolved first box when the part identifies its track as a motor vehicle (#1396).

- Preserved [reviewed lane playback windows](../tools/s2-archive/README.md#street-geometry-from-gerardus) in public scene vectors for 68 lanes whose geometry, placement and recordings matched the frozen Visualiser review. At 03:35 in Lombard–Laguna, four of the eight reviewed lanes fall inside their saved windows (#1396).

- Refit the Lombard–Laguna Web lane guides from [repeat vehicle passages](ui/survey-approach-speed.md#lombardlaguna-lane-review), with held-out track checks and local heading checks for approach matching (#1397).

- Added survey lane selection and compared peak car speeds by observed approach with the recording-wide baseline. Reported unresolved origins and unclassified moving tracks alongside the [directional speed comparison](ui/survey-approach-speed.md) (#1397).

- Fitted reviewed lane marks to the published survey ground and added a display-only height correction and dashed guides for hidden lanes in Google 3D imagery. Checked all 24 sites and recorded the remaining mesh occlusions in the [survey imagery review](ui/google-3d-scenery.md#reviewed-lane-height-and-visibility) (#1397).

- Opened the [Marina–Broderick identity spike](plans/lidar-marina-identity-spike-plan.md) and recorded the [discontinuity screen](lidar/operations/marina-identity-spike.md) for native-frame review (#1399).

- Scored four trackers on 41 complete [Marina passages](lidar/operations/marina-identity-spike.md#reserved-comparison). Student-t had one affected passage, Gaussian two and each control six. The comparison includes the checked-in Student-t setting, capture-bound labels and a check for alternating IDs (#1399).
- Verified all 60 Kirk0 frames preserve tracker decisions when coasts acquire more specific labels. Registered the [three-arm development-site comparison](../data/experiments/l5id/l5id0025.md) (#1399).
- On [Haight–Divisadero](lidar/operations/marina-identity-spike.md#pilot-at-haight-and-divisadero), Student-t with and without containment each reduced overlapping pair-frames from 137 to 15 while retaining 99.26% of observed vehicle-sized rows (#1399).

- Made more space in the Marina–Broderick Tracks view with a vertical speed key, a single row for camera controls, and a shorter track toolbar. Kept Recording and Share on phones and set the track chart grid to 5 mph intervals (#1404).

- Added Ethernet address selection, a live packet-arrival chart, storage controls and a persistent interruption notice to the [iPhone and iPad field recorder](../tools/ipad-capture/README.md). Captures use a full-screen Files copy picker and remain in the device’s library for retry or direct transfer. The iPad simulator test exercises capture, export cancellation and retry (#1402).

- Added Wireshark PCAPNG import to the [iPhone and iPad field recorder](../tools/ipad-capture/README.md). The capture viewer counts packets across interfaces, uses each interface’s timestamp settings and lists untimed packets separately. The app continues to read and write classic PCAP (#1402).

- Added a [capture library and PCAP validation](../tools/ipad-capture/README.md) to the iPad recorder, with packet arrival charts, automatic storage cutoff and recovery of complete packets after interruptions. The recorder requests a flush about once per second. The loss window during sudden iPad power loss remains a bench check (#1402).

- Added a foreground [velocity.report iPad recorder](../tools/ipad-capture/README.md) for wired Pandar40P point packets, with local PCAP export, sequence counters and an internal TestFlight target. The macOS loopback check does not qualify wired packet delivery; the guide specifies a mirrored reference test at both scan rates (#1402).

- Extended the [field recorder](../tools/ipad-capture/README.md) to iPhone and iPad in one TestFlight build. The compact layout stacks packet timestamps and gives the arrival chart fewer axis labels. CI and the archive check verify both device families (#1402).

- Added a [separate iPhone and iPad perception target](../tools/ios-perception/README.md) that opens PCAP and PCAPNG through the recorder's existing file inspector. Recorded the [product boundary](ui/ios-capture-and-perception.md), [job and packet contract](lidar/architecture/mobile-replay-contract.md) and [four-case physical iPhone gate](plans/lidar-ios-perception-replay-plan.md) for deciding whether to extract any replay code (#1408).
- Added cancellation for long capture inspections, included both iOS targets in CI and documented [five-minute capture joins, web trail parity and an iPad viewer shared with VelocityVisualiser](ui/ipad-scene-replay.md) (#1408).

## December 2, 2026 - Engineering updates

- Reviewed the week's roadside LiDAR and safety literature in the [November 30 research briefing](lidar/operations/brief/research-briefing-2026-11-30.md): no definition, threshold or metric changed; a simulated roadside LiDAR placement study showed boxes fitted to one window's points carry substantial extent and centre error even with perfect segmentation, which the behaviour plan's temporal extent rule already answers, a spinning LiDAR codec's 2 cm bound was found incompatible with the capture export plan's bytes-as-captured rule, and a sensor-fault taxonomy raised an open question on degraded-sensor replay inputs (#1373).

- Audited survey box classes and speed labels across five recordings and proposed [lane-aware tracker confidence and approach overlays](plans/lidar-lane-aware-tracking-and-survey-plan.md), with a Columbus–Broadway pilot and checks for turn counts, density and split speed charts (#1371).

- Matched the desktop imagery credits to the pipeline and research badges, placed Layers and camera hints beneath the desktop histogram, and removed its CSV download (#1394).
- Kept the framed position, elevation and distance when starting Fly, and added a collapsible live camera readout at `?debug=true` (#1394).
- Set every survey orbit to 50 m and the default elevation to 25°, with 12° at Bush at Powell and 15° at Embarcadero at Folsom. Defaulted the cutaway on after imagery opt-in at 1st at Mission, 3rd at Folsom and Embarcadero at Folsom (#1394).
- Added local major streets to the survey minimap and simplified its tooltips to multiline site names (#1394).

- Combined the Marina–Broderick track list and mph chart in a compact panel, with track type filters for the list and its playback. Applied the same speed colours to all tracks. The timeline counts motor vehicles above the line and people and bikes below, using each track's highest retained speed per interval (#1395).
- Linked timeline scrubbing and 3D picking to the track chart and added a clean-passage shortlist for the main Play button. Screened all Marina–Broderick track IDs and checked priority jumps against the full-rate filter record in the [continuity audit](lidar/operations/marina-broderick-track-continuity-audit.md) (#1395).
- Made Play resume the inspected track. Added Space and two-second step shortcuts to the 3D view, aligned the Survey, map and Layers controls, and moved Repeat site ahead of Next site (#1395).
- Locked Chase to the inspected or looping track and dimmed surrounding boxes and trails in other camera views (#1395).

- Added a Marina–Broderick track review with colour-coded minimum speeds, a speed chart for the selected track, a mobile histogram, and track replay. The [review guide](../public_html/README.md#reviewing-track-low-points-at-marinabroderick) describes the 5 Hz retained cadence and speed whiskers (#1395).

- Kept Marina–Broderick playback in capture order and highlighted long, continuous car passages with sampled minimum speeds of at least 5 mph. Added 3D hover previews, softened the surrounding tracks, and placed the mph chart and type-and-speed list side by side in the timeline card (#1401).

## December 1, 2026 - Engineering updates

- Added a live lane approvals view to the Web app and verified the local Gerardus survey review against saved proposal links. [Survey lane approval review](lidar/operations/survey-lane-approval-review.md) (#1377).

- Used upcoming recording frames to favour longer continuous Chase shots and spend brief gaps moving towards the next vehicle (#1376).
- Made the playlist countdown actionable in one tap on mobile, kept desktop hover and keyboard Go, and cancelled stale departures when scrubbing or stopping Fly (#1376).
- Damped speed label movement during Chase while keeping labels close to the vehicle roofs, and matched the space above the timeline to the gap between its badges (#1376).

- Reviewed the [intersection stop measurement plan](plans/lidar-variable-cadence-stop-measurement-plan.md) and scoped three 0.5.3 deliverables covering cadence evidence, independent reference admission and an offline minimum-speed and stationary-dwell prototype (#1379).

- Consolidated the survey listing into one table and one map using local public-domain San Francisco arterial centrelines. Added the three speed percentiles, the posted limit, strict shares above 20 and 30 mph, and site colours that give priority to P98 above 30 mph (#1381).
- Rendered the survey controls, research badge and pipeline version in their final HTML positions, and moved FAQ before Surveys in the navigation (#1381).

## November 30, 2026 - Engineering updates

- Refined the survey replay controls and mobile speed summary, capped automatic chase playback at two runs, and used the recorded median to distinguish sites on the survey map (#1368).
- Coloured vehicle outlines, two-second ribbons and timeline buckets from recorded speeds, reserved red for the recording’s P98, and separated the fixed 20 mph comparison from the share exceeding the posted limit. Checked the presentation and Google consent flow in Chromium with mock tiles (#1368).

- Made the P98 marker an opaque, vehicle-sized red beam with downward pulses during playback so it stays visible over aerial scenery (#1369).
- Grouped Google Maps credits with the pipeline version and Research Preview label so longer attribution wraps upwards without moving the playback controls (#1369).
- Opened a feathered view through near scenery on the aerial survey orbit so buildings near the camera no longer fill the view of the junction (#1369).

- Kept clear streets intact during the aerial survey orbit by limiting the wider, rounded cutaway to foreground building footprints and removing the speckled fade (#1370).

- Added the [driving-behaviour benchmark validation plan](plans/lidar-driving-behaviour-benchmark-validation-plan.md) and scheduled frozen external references, error propagation, derivative and interaction scoring, portable transfer and intervention comparisons in the 05x and 06x backlog; retained physical qualification and deferred conflict promotion gates (#1322).

- Applied fixed speed colours at 20, 30 and 40 mph across the survey charts, metrics, timeline and recorded vehicles. The 40 mph band uses white with black text and a slow, reduced-motion-aware trail and beacon pulse (#1372).

- Added a survey playlist ordered by S2 cell and site name. Viewers can repeat the current recording or advance through the playlist in full screen, with a camera zoom between sites once the next recording has drawn its first frame (#1372).

- Moved the survey Chase camera farther back and smoothed its path from the registered vehicle positions, holding the view through brief tracking gaps (#1372).

- Preserved surveyed ground beneath the aerial cutaway, opened intervening building faces up to the survey focus, and matched the rounded edge to the playback card on phones with wider margins on desktop (#1372).

- Grounded survey track boxes and paths on the registered terrain, and made the upright car trails more opaque from the ground to the rear roof edge (#1372).
- Aligned lane chevrons with the saved centrelines through bends and coloured opposite compass directions alike (#1372).

- Preserved raised floors and ramps in the aerial cutaway while clearing foreground walls and ceiling undersides (#1372).
- Added five-mph ticks to the percentile scale and made the 20 mph label prominent independently of the posted limit (#1372).

- Replaced the survey playlist's zoom-and-cut with a 4.2-second city flight between mapped surveys, aligned to the two site orbits and landed into the warmed replay (#1372).

- Hid trails below 1 mph and started a fresh trail when a stopped track moved again (#1372).
- Stacked timeline counts by current vehicle speed, using the published replay frames and the existing timeline buckets (#1372).

- Set the survey playback default to 4× and retained the viewer's chosen speed across playlist site changes (#1374).

- Kept the survey flight in one camera view with a smooth pitch between the two orbit angles, and showed the time to departure beside Next site (#1375).

- Made the Google 3D aerial cutaway opt-in for each survey and tapered the opening to the survey origin to preserve nearby and far-side façades outside it (#1375).

- Scaled survey flight height to distance, prepared Repeat all in the last 20 seconds of wall time, and kept traffic and opted-in Google imagery moving through the handoff (#1375).
- Removed the large green site markers from the flight view (#1375).

- Added a north-up fullscreen map and a Go control that joins the survey flight without waiting for the orbit to line up (#1375).

- Moved the map beneath the survey metadata on wide desktop and in fullscreen, showed the countdown as soon as Next site is selected, and eased the flight into the incoming orbit before landing (#1375).

- Made Next site and Repeat all use the same aerial departure and keep Fly orbiting after landing (#1375).

- Shared the survey credits and research labels across desktop and mobile, surfaced Google imagery failures in the viewport, and requested custom viewpoints only for recordings that publish them (#1375).

- Waited for the running survey orbit to meet the common tangent and kept the camera looking inward during the site flight. Extended the scenery cutaway through more foreground walls and made trails more visible against photo tiles (#1375).
- Aligned the survey and city camera bearings during flights. Resetting imagery permission also switches off any staged viewer and requires a fresh opt-in (#1375).

## November 29, 2026 - Engineering updates

- Drew Ashbury–Downey's saved lanes as colour-coded vector lines in the 3D survey viewer, with grey chevrons following the registered travel bearings. Suppressed duplicate geometry only in the rendering and left the export and traffic statistics unchanged (#1360).

- Added opt-in Google 3D scenery to the survey player and documented the [five-site spike](ui/google-3d-scenery.md). Checked the browser request boundary using synthetic tiles and reused the recording's accepted Gerardus pose. Live imagery and independent absolute accuracy remain open (#1359).
- Moved survey playback above the measurements, placed the camera picker alongside Fly, and strengthened track outlines over the streamed scenery. Speed labels stay by their vehicles, with the fastest label on top where they overlap (#1359).
- Added a survey camera-angle review page with rotating previews, 5° elevation sliders, opt-in scenery, checked-site presets and a JSON download once every published playback site has been reviewed (#1359).

- Ran a checksummed Madrid v2 driving session through an offline GNSS/CAN kinematics smoke test and [documented the clock and speed discrepancies](research/2026-11-27-madrid-kinematics-smoke.md) without qualifying the archive as physical ground truth (#1324).

- Validated mixed-cadence [following-exposure accounting](lidar/operations/headway-mixed-rate-validation.md), distinguished supported-time and accounted-time shares, and documented the duplicate-source gap before wider-period reporting (#1323).

- Added per-track peak speeds (`vehicle_speed.track_peaks`) to scene exports and a player API to highlight the tracks behind one histogram band in the 3D replay. The page does not offer it yet, because the tracker still splits tracks and a highlight would present fragments as whole vehicles. A frame's `mspd` is only the peak so far, so banding by it would misplace tracks until they peaked. A Go test checks that the list reproduces the histogram. `backfill-track-peaks.py` added the list to all 25 published timelines from their frames, writing only where it reproduced each histogram exactly; see the [Survey 3D design record](ui/survey-3d-lens.md) (#1363).

- Rebuilt the survey site page around the 3D replay (the Lens layout). The scene fills the first screen, with the P98 headline, the other speed figures, a speed card with a bins CSV and the timeline over it; on phones they move into a bottom sheet that folds to the timeline. A plain wheel now scrolls past the scene and Ctrl or ⌘ zooms. Below the scene the speed and data-and-methods cards share two columns, three on very wide displays, to cut scrolling. Speed-band highlighting is kept in code but not offered while the tracker splits tracks; see the [Survey 3D design record](ui/survey-3d-lens.md) (#1364).

- Added a 3D survey picker to `/surveys/`: a city overview with a pin per site, sized by P85 and coloured against the posted limit, beside a list of real links. Choosing a site flies the camera in, changes the address and swaps the site page in without a reload; Back and Forward reverse it, and a move made mid-flight waits for the flight. The site page's player now mounts from `survey-site.js` for both paths. Without WebGL or with reduced motion the 2D map stays. A browser test in the public-site CI job covers the flow; see the [Survey 3D design record](ui/survey-3d-lens.md) (#1365).

- Recorded [live street-level and chase comparisons](ui/google-3d-scenery.md#live-desktop-visual-comparison) at five survey sites, including the raised pavement at Ashbury and close chase obstructions at Lombard and Bush. Independent accuracy and live performance measurements remain open (#1367).

## November 28, 2026 - Engineering updates

- Corrected the Macalla browser regression steering around South Gate and verified both island exit and re-entry routes on the [live road bake](ui/sf-road-route-audit.md#live-macalla-round-trip-steering) (#1328).

- Fitted Corbett Avenue's pavement beside the Market Street structures to the 2023 survey, then drove both car lanes and neighbouring approaches without losing contact in the [Corbett road audit](ui/sf-road-route-audit.md#corbett-avenue-beside-the-market-street-structures) (#1329).

- Verified both Pennsylvania Avenue exit branches from the freeway and added them to the [keyboard driving regression](ui/sf-road-route-audit.md#pennsylvania-avenue-exit-from-the-freeway-approach) (#1330).

- Cleared two survey-verified inferred trunk rows on Mason Street and JFK Drive, and repeated the federal tunnel inventory checks in the [SF road audit](ui/sf-road-route-audit.md#mason-street-and-jfk-drive-crossing-clearance) (#1331).

- Verified both southbound Alexander Avenue fork choices after the Robin Williams Tunnel and recorded the [boundary tunnel repeat](ui/sf-road-route-audit.md#tunnel-crossings-at-the-package-boundary) (#1332).

- Rebaked the westbound I-80 fork towards the Central Freeway from surveyed pavement. Chrome completed the previously failing mapped lane and both fork choices without losing contact. The [SF road route audit](ui/sf-road-route-audit.md#westbound-i-80-towards-the-central-freeway) records the fit and browser results (#1333).

- Widened the surveyed eastbound seam from Fifth Street to the lower Bay Bridge approach. The [SF road audit](ui/sf-road-route-audit.md#fifth-street-onto-the-lower-bay-bridge-approach) records the mapped drive that previously lost contact and the grounded run on the rebake (#1334).

- Refitted the Fifth Street lanes on the lower southbound I-280 curve at Mariposa. The [SF road audit](ui/sf-road-route-audit.md#mariposa-curve-from-fifth-street-onto-southbound-i-280) records the street-level drop on the old bake and the grounded drive on the revised deck (#1335).

- Baked the missing northbound US 101 connector to northbound I-280 at Alemany, with distinct lower and upper contacts. The [SF road audit](ui/sf-road-route-audit.md#northbound-us-101-to-northbound-i-280-at-alemany) records the grounded keyboard drive and the survey limits (#1336).

- Shifted the westbound I-80 Harrison loop contact onto the [surveyed lane through the bend](ui/sf-road-route-audit.md#surveyed-lane-on-the-harrison-loop), where Chrome had reproduced a crash, and checked the separate I-80 through branch (#1337).

- Baked the [surveyed lower bend and street landing at Macalla Road](ui/sf-road-route-audit.md#lower-bend-and-touchdown-at-macalla-road) and verified the westbound I-80 exit and re-entry in Chrome (#1338).

- Baked the [mapped eastbound Southgate exit](ui/sf-road-route-audit.md#eastbound-lower-bore-exit-to-southgate-road) onto lower roadway contact and kept the East Span through bore on its own level (#1339).

- Added the [second surveyed westbound Macalla Road landing](ui/sf-road-route-audit.md#second-westbound-landing-at-macalla-road), where the mapped lane previously left the baked ramp before touching down (#1340).

- Replaced the obsolete [Treasure Island Road approach at Southgate](ui/sf-road-route-audit.md#treasure-island-road-ground-approach-at-southgate) with the mapped pavement leading to the existing bridge contact (#1341).

- Corrected the Forest and Sims Road detour pavement, cleared an inferred tree from the lane, and restored paired paint widths for the Southgate approach. Added a [Chrome drive up Hillcrest and onto eastbound I-80](ui/sf-road-route-audit.md#forest-and-sims-roads-to-eastbound-i-80) (#1342).

- Cleared two inferred faces from the [left lane beyond the Hillcrest merge](ui/sf-road-route-audit.md#left-lane-beyond-the-hillcrest-merge), retaining the surveyed upper structure. Chrome reproduced the old collision and drove the corrected lane without a scrape (#1343).

- Adjusted the span audit to place all four tyres inside skewed terminal cuts and added a [keyboard drive through the Pennsylvania Avenue north fork](ui/sf-road-route-audit.md#off-centre-audit-of-the-north-fork) (#1344).

- Removed an inferred tree from the [MacArthur south approach lane](ui/sf-road-route-audit.md#inner-lane-at-the-macarthur-south-approach), where the same Chrome drive stalled in both directions on the previous bake (#1345).

- Cleared four inferred trees from the [tested Potrero and Alemany freeway lanes](ui/sf-road-route-audit.md#potrero-and-alemany-freeway-lane-clearance), including two positions below upper decks (#1346).

- Cleared eight inferred tree rows from the two westbound Broadway portal approaches and preserved the reviewed row counts across later bakes. The [route audit](ui/sf-road-route-audit.md#broadway-westbound-portal-lanes) records both Chrome lane drives and the survey evidence (#1347).

- Cleared inferred tree collisions in the covered lanes at Tingley and Monterey and in the Branch East ramp. The [road route audit](ui/sf-road-route-audit.md#lower-lanes-near-tingley-monterey-and-branch-east) records the survey and Chrome checks (#1348).

- Cleared the wider lane through the Toll Plaza tunnel and removed four inferred trunks at the Alexander, Hester and Silliman approaches. The [road route audit](ui/sf-road-route-audit.md#toll-plaza-tunnel-and-four-approach-lanes) records the survey and Chrome checks (#1349).

- Cleared three inferred trunk collisions using repeat lidar pavement observations and fitted the SR 82 exit to the photographed median edge. The [route audit](ui/sf-road-route-audit.md#branch-east-bosworth-and-the-sr-82-pavement-edge) records the separate flightlines and Chrome drives (#1350).

- Updated the [SR 82 exit and return regression](ui/sf-road-route-audit.md#branch-east-bosworth-and-the-sr-82-pavement-edge) to check the Sickles Avenue underpass and follow the paved approach to the northbound entrance. The full live keyboard drive stayed grounded with zero scrapes (#1351).

- Cleared the lower lanes at Broadway and Yerba Buena, fitted the right pavement edge at the Potrero exit, and kept both tree reviews when rebaking the same tile. The [browser lane checks](ui/sf-road-route-audit.md#covered-lanes-at-broadway-and-yerba-buena-and-the-potrero-exit-edge) stayed grounded with zero scrapes (#1352).

- Fitted surveyed freeways at the [Fremont, lower SoMa and Alexander forks](ui/sf-road-route-audit.md#fremont-the-lower-soma-climb-and-alexander-pavement-edges). The two-metre lower-climb keyboard drive stayed on the eastbound deck after falling to the street on the parent game (#1353).

- Compared the [same 20 cross-city courses on both bridge-fork releases](ui/sf-road-route-audit.md#paired-20-course-check-after-the-bridge-fork-bake). Both finished the same ten courses. Direct browser drives cleared Stockton Tunnel in both directions and located the remaining delivery stops on the longer routes (#1354).

- Placed the Hyde Street pickup on its measured deck and kept its road level through checkpoint recovery. Updated the [Stockton and Broadway tunnel delivery checks](ui/sf-road-route-audit.md#chinatown-tunnel-delivery-approaches) to reach both pickups through the street approaches (#1355).

- Replayed all twenty [SF delivery pairs on the current road bake](ui/sf-road-route-audit.md#twenty-deliveries-on-the-current-road-bake) after reviewing the street approaches, the Dogpatch undercrossing and the I-280 ramp connections (#1356).

- Fitted both Third Street Bridge terrain tiles to the same surveyed pavement near the seam and added the [public crossing inventory replay](ui/sf-road-route-audit.md#public-crossing-inventory-and-third-street-bridge-terrain-seam) after the southbound lanes briefly lost contact (#1357).

- Recorded [live Bay Bridge, tunnel and crossing replays](ui/sf-road-route-audit.md#live-crossing-and-service-road-review) and reviewed the 22 remaining service-road flags against map connections and garage access records (#1358).

## November 27, 2026 - Engineering updates

- Added four [East Span outside-lane browser checks](ui/sf-road-route-audit.md#outside-lanes-near-the-east-span-observation-deck) around the observation deck inventory point. Each run kept the car grounded on its own carriageway (#1325).
- Checked the [combined road and tree bake](ui/sf-road-route-audit.md#compatibility-with-the-citywide-tree-classification) with all 487 directed traversals and 350 joins. The trial removed two scrape cases at the northbound US 101 entrance from Cesar Chavez (#1325).
- Reproduced both [Brotherhood Way lower-road crashes](ui/sf-road-route-audit.md#lower-street-checks-at-sloat-and-brotherhood-way) and isolated them to three tree colliders in a disposable diagnostic bake (#1325).

- Cleared three surveyed [Brotherhood Way tree colliders](ui/sf-road-route-audit.md#surveyed-clearance-beneath-junipero-serra-boulevard). Chrome completed both lower street lanes and both upper Junipero Serra decks (#1326).

- Retired the [obsolete South Gate Road trace](ui/sf-road-route-audit.md#retired-south-gate-road-ground-trace) across separate road levels at Yerba Buena Island. The surveyed ramp contacts and adjacent street record carry through the correction (#1327).

## November 26, 2026 - Engineering updates

- Connected both Bay Bridge East Span carriageways to pavement in Oakland. The [route audit](ui/sf-road-route-audit.md#bay-bridge-east-span-to-oakland) records the new cells, survey coverage, and keyboard drives in both directions (#1274).

- Cleared the terrain drawing through the Oakland approach pavement while preserving the driving surface. [Route audit](ui/sf-road-route-audit.md#oakland-shoreline-pavement-rendering) (#1275).

- Added pickup drives under the Moscone and I-280 spans, through the Stockton, Broadway and Toll Plaza tunnels, and down the I-280 and U.S. 101 exits. The browser verification checks the selected road levels, return to ground and both pickups. [Road route audit](ui/sf-road-route-audit.md#pickup-courses-on-the-published-map) (#1276).

- Verified both Bayview pickups in Chrome after the Salinas entrance, Hester exit and Third Street frontage handoff. The revised Hester approach stayed grounded through the fork. [Road route audit](ui/sf-road-route-audit.md#pickup-courses-on-the-published-map) (#1277).

- Verified both Dogpatch pickup routes below I-280 and through the open lane on 22nd Street. The second route raises the fixed-step city campaign to 15 of 20 completed courses. [Road route audit](ui/sf-road-route-audit.md#pickup-courses-on-the-published-map) (#1278).

- Kept street turns on the ground at Diamond and César Chávez while preserving the upper San Jose Avenue deck and the southbound US 101 entrance. Verified both choices with Chrome keyboard replays. [Road route audit](ui/sf-road-route-audit.md#diamond-street-and-césar-chávez-street-forks) (#1279).

- Verified the full Mission Bay pickup route around two street obstacles in Chrome and recorded the survey evidence at the remaining collisions. The Excelsior replay reached the next Bayshore obstruction after two suspect trunk footprints. [Road route audit](ui/sf-road-route-audit.md#survey-evidence-at-the-remaining-tree-collisions) (#1280).

- Verified pickup routes over Baden Street and Crossover Drive and beneath the Bay Bridge on Main Street in Chrome. The fixed-step campaign completed 19 of 20 courses. [Road route audit](ui/sf-road-route-audit.md#pickup-routes-over-baden-and-crossover-and-beneath-the-bay-bridge) (#1281).

- Cleared the simulated southbound lane beneath the Bay Bridge at The Embarcadero with a survey-backed scenery correction. The full waterfront pickup run finished grounded in Chrome. [Road route audit](ui/sf-road-route-audit.md#direct-embarcadero-passage) (#1282).

- Added a North Beach pickup regression that drives around the existing Columbus Avenue obstacles using the game's vehicle hull and collision data. [Road route audit](ui/sf-road-route-audit.md#columbus-avenue-at-street-level) (#1283).

- Cleared the two northbound Embarcadero spans in the survey-checked right lane and verified the street-level passage in Chrome. [Road route audit](ui/sf-road-route-audit.md#northbound-right-lane) (#1284).

- Added grounded turns between Dunshee Street and both approaches to the Oakdale Avenue overpass while retaining the rail cut below. [Road route audit](ui/sf-road-route-audit.md#oakdale-avenue-and-dunshee-street) (#1285).

- Cleared three survey-checked inferred trunks from the Geneva, Bosworth and Hester ramp lanes and verified the offset drives in Chrome. [Road route audit](ui/sf-road-route-audit.md#off-centre-ramp-lanes-at-geneva-bosworth-and-hester) (#1286).

- Added scenery checks to the road handoff audit, cleared three survey-checked approach trunks and verified the turn from Pennsylvania Avenue onto I-280. [Road route audit](ui/sf-road-route-audit.md#ground-approaches-at-broadway-alemany-and-tenth-street) (#1287).

- Drove twenty pickup routes with Chrome keyboard controls, cleared an inferred trunk on Lake Merced Boulevard in the static bake, and added the mapped San Jose Avenue approach to the Tingley undercrossing smoke tests. The [road route audit](ui/sf-road-route-audit.md#twenty-pickup-routes-with-chrome-keyboard-input) records the grade, airtime and route outcomes (#1288).

- Placed Main Post tunnel contact beneath the Presidio park and fitted the exposed Halleck–Girard causeway to surveyed pavement. Chrome exercised both mainline directions and the Gorgas exit, and the [road route audit](ui/sf-road-route-audit.md#main-post-portals-and-the-presidio-causeway) records the portal evidence and remaining inventory matches (#1289).

- Extended SoMa I-80 deck contact beneath surveyed outer lanes in both directions and capped an inferred face across the westbound pavement. The [road route audit](ui/sf-road-route-audit.md#soma-i-80-outer-lane-contact) records the reproduced falls, survey support and grounded browser runs (#1290).

- Widened the surveyed lanes on both I-280 approaches at Mariposa while keeping the ramp joins. The [road route audit](ui/sf-road-route-audit.md#i-280-mariposa-approach-lanes) records the reproduced falls and grounded browser runs (#1291).

- Carried the westbound I-80 outer lane from Fifth towards Fourth Street and distinguished the Harrison exit at the shared fork. The [road route audit](ui/sf-road-route-audit.md#fifth-street-to-fourth-street-outer-lane) records the surveyed lane support, scenery caps and manual drive checks (#1292).

- Refit the Fifth and Bryant I-80 entrance and the opposite Harrison exit around their surveyed divider. The [road route audit](ui/sf-road-route-audit.md#fifth-and-bryant-entrance-beside-the-harrison-exit) records the lane checks, rail intervals and manual merge drive (#1293).

- Carried the outside eastbound I-80 lane beyond the Fifth Street merge. The [road route audit](ui/sf-road-route-audit.md#outer-lane-beyond-the-fifth-street-merge) records the surveyed width and the browser drive that now stays on the climb (#1294).

- Widened the westbound Bay Bridge, city approach and SoMa contact to carry the outside lanes. The [road route audit](ui/sf-road-route-audit.md#outside-lanes-on-the-westbound-bay-bridge-and-city-approach) records the survey, scenery clearance and Chrome drives (#1295).

- Baked the surveyed Fremont Street exit into the Bay Bridge approach, shared its contact with the named drive, and verified the exit and I-80 through lanes with [Chrome keyboard runs](ui/sf-road-route-audit.md#measured-fremont-street-exit-alignment) (#1296).

- Baked the northbound CA 1 connector at John Daly Boulevard at its surveyed level and verified both terrain handoffs with a [keyboard drive in Chrome](ui/sf-road-route-audit.md#ca-1-north-connector-at-john-daly-boulevard) (#1297).

- Cleared two unsupported tree trunks from the southbound San Jose Avenue portal and [verified both Tingley undercrossing approaches in Chrome](ui/sf-road-route-audit.md#southbound-san-jose-avenue-at-tingley) (#1298).

- Matched the westbound city-approach contact to the surveyed outside lane and let automatic deliveries keep tyre contact on adjacent same-level pavement while following the guide at Fremont. [Road replay evidence](ui/sf-road-route-audit.md#surveyed-right-hand-lane-on-the-bay-bridge-city-approach) (#1299).

- Baked [the surveyed pavement grade at the Tingley undercrossing](ui/sf-road-route-audit.md#surveyed-ground-lead-in-to-tingley) so cars stay grounded on the southbound approach (#1300).

- Cleared three unsupported tree trunks from [the Alemany connector approach to Junipero Serra](ui/sf-road-route-audit.md#alemany-connector-to-junipero-serra) (#1301).

- Baked the [surveyed Candlestick Point exit over Alana Way](ui/sf-road-route-audit.md#candlestick-point-exit-over-alana-way) with a right-lane fork and grounded handoff onto Beatty Road (#1302).

- Cleared a survey-disproved obstruction on [the southbound Third Street Bridge approach over Mission Creek](ui/sf-road-route-audit.md#third-street-bridge-southbound-outside-lane) (#1303).

- Widened the Third Street deck over Islais Creek to cover the mapped northbound lanes and checked all four [bridge lanes](ui/sf-road-route-audit.md#third-street-deck-over-islais-creek) in Chrome (#1304).

- Baked the measured [Ocean Avenue deck width](ui/sf-road-route-audit.md#ocean-avenue-deck-over-i-280) into both owner tiles and verified the three lanes and the northbound I-280 entrance in Chrome (#1305).

- Limited the cockpit view to the baked tunnel interior, restoring the open approach view on the [Branch East ramp](ui/sf-road-route-audit.md#branch-east-tunnel-camera) (#1306).

- Added the surveyed [Hester approach to Third Street](ui/sf-road-route-audit.md#third-street-northbound-from-hester) and widened the north handoff to keep the mapped lane grounded (#1307).

- Baked the surveyed [Hillcrest entrance through the East Span merge](ui/sf-road-route-audit.md#hillcrest-lane-to-the-east-span) and verified that the mapped lane stays grounded in Chrome (#1308).

- Baked the [18th Street entrance lane through its I-280 merge](ui/sf-road-route-audit.md#18th-street-onto-northbound-i-280) and verified that Chrome now follows the measured lane without losing contact (#1309).

- Baked the [surveyed I-280 lane to the Fifth Street exit](ui/sf-road-route-audit.md#mariposa-approach-to-the-fifth-street-exit) and checked the exit and through lanes at the same fork (#1310).

- Baked the [southbound I-280 entrance from Sixth Street](ui/sf-road-route-audit.md#sixth-street-onto-southbound-i-280) through the measured merge while keeping the Fifth Street lanes on their own deck (#1311).

- Baked the [Central Freeway approach onto eastbound I-80](ui/sf-road-route-audit.md#central-freeway-onto-eastbound-i-80) through the surveyed merge and verified the approach from northbound US 101 (#1312).

- Verified both directions of Stockton Tunnel in Chrome, including the exterior view at the open approaches and the separate street above the bore (#1313).

- Baked both [Market Street viaduct carriageways](ui/sf-road-route-audit.md#market-street-viaduct) and verified that each stays on the surveyed deck through to street pavement (#1314).

- Added the [surveyed western Alemany Boulevard viaduct](ui/sf-road-route-audit.md#western-alemany-boulevard-viaduct) and verified both street handoffs in Chrome (#1315).

- Baked the [upper westbound Yerba Buena curve and the Macalla merge](ui/sf-road-route-audit.md#westbound-upper-deck-at-yerba-buena). Chrome verified the upper through drive and the Macalla exit and re-entry (#1316).

- Verified all three [Bay Bridge replays](ui/sf-road-route-audit.md#fremont-street-handoff-replay) through Fremont and back onto I-80 at Fourth using the game's city-route contact logic (#1317).

- Widened the [northbound I-280 entrance at Dogpatch](ui/sf-road-route-audit.md#outside-entrance-lane-at-the-northbound-dogpatch-merge). The mapped lane now reaches the mainline with continuous deck contact (#1318).

- Updated the [21-course pickup replay](ui/sf-road-route-audit.md#pickup-regression-on-the-dogpatch-release) for the baked Fifth Street and Hester connections and measured the driven grades and dips (#1319).

- Verified the [lower Yerba Buena exit and eastbound re-entry](ui/sf-road-route-audit.md#lower-yerba-buena-exit-and-eastbound-re-entry) via Macalla, Southgate and Hillcrest (#1320).

- Kept the [surveyed Bryant entrance and Sixth Street exit lanes](ui/sf-road-route-audit.md#surveyed-lanes-at-the-bryant-entrance-and-sixth-street-exit) on their elevated decks through the freeway merges (#1321).

## November 25, 2026 - Engineering updates

- Baked the [Music Concourse Garage drive](ui/sf-road-route-audit.md#music-concourse-garage-approach) from surveyed exterior approaches and an inferred interior profile. Kept JFK Drive above it, corrected the [Branch East landing](ui/sf-road-route-audit.md#presidio-yerba-buena-and-branch-east-checks), and extended the tunnel checks through the Golden Gate Bridge connection (#1230).

- Associated the remaining provisional spans with the reviewed game road surfaces and verified the [lower I-280 camera transition](ui/sf-road-route-audit.md#provisional-overpass-meshes) in Chrome (#1231).

- Separated the [Fillmore bridge, Geary through lanes and upper frontage roads](ui/sf-road-route-audit.md#geary-boulevard-and-fillmore-street), which previously shared a terrain grid and launched the car at the crossing (#1232).

- Drove [twenty live SF emoji courses](ui/sf-live-emoji-route-audit.md) over 63.14 km and measured ground-approach clearance separately from contact on the baked Geary roads (#1233).

- Baked independent contact for the [Williams and Paul Avenue bridges](ui/sf-road-route-audit.md#williams-and-paul-avenue-rail-crossings), where the old terrain dropped the car into the rail cut (#1234).

- Baked ten surveyed roadway contacts at seven San Francisco overcrossings, corrected the overlapping Lincoln Way entrances and kept the chase camera on the travelled level at downhill bridge exits. The [overcrossing audit](ui/sf-road-route-audit.md#seven-street-overcrossings) records the original drops, fitted grades and tests above and below the decks (#1235).

- Baked the lower Cortland Avenue, Bacon Street and Paul Avenue contacts under US 101. The [Bayshore underpass audit](ui/sf-road-route-audit.md#cortland-bacon-and-paul-beneath-us-101) records the former collisions and departures from the road surface, the fitted profiles and the Chrome drives in both directions (#1237).

- Added lower street contact on 22nd Street beneath the Dogpatch I-280 decks and verified that the wider terrain refinement preserves every previous detailed sample. The [22nd Street audit](ui/sf-road-route-audit.md#22nd-street-beneath-i-280-in-dogpatch) records the fitted grade and the Chrome drives in both directions (#1238).

- Added the surveyed Hyde Street deck above the Broadway Tunnel and checked the road contacts at both levels. The [Hyde and Broadway audit](ui/sf-road-route-audit.md#hyde-street-above-the-broadway-tunnel) records the baseline screening and the browser drives over the deck and through both bores (#1239).

- Baked the Bryant Street viaduct into both intersecting tiles and verified that each carries the complete contact. The [Bryant Street audit](ui/sf-road-route-audit.md#bryant-street-viaduct-beside-delancey-street) records the original terrain drop and the two browser drives through the tile seam (#1240).

- Baked the Sickles and San Jose Avenue contacts below I-280 and verified both levels in Chrome. The [crossing audit](ui/sf-road-route-audit.md#sickles-and-san-jose-avenues-beneath-i-280) records the survey limits, portal departures and freeway drives (#1241).

- Baked the lower Delancey Street pavement beside Bryant and drove both levels in Chrome. The [road route audit](ui/sf-road-route-audit.md#delancey-street-beside-the-bryant-viaduct) records the crossing, the remaining northeast approach dips and the federal tunnel inventory checks (#1242).

- Extended the Delancey pavement to the flatter northeast junction, carried the full contact across the tile boundary and recorded the [next I-280 crossing checks](ui/sf-road-route-audit.md#i-280-surface-screening-near-geneva-and-alemany) (#1244).

- Opened the baked tunnel mouths, limited tree cuts to elevated decks, kept momentum at unrailed edges, and moved crash and settled-tree replay work into bounded browser batches (#1243).
- Rechecked the Yerba Buena approaches against April 2023 LiDAR and rebaked the island tile without 28 unsupported inferred trunks. [Survey and release receipts](ui/sf-city-map.md#yerba-buena-tree-clearance) (#1243).

- Baked the Congdon Street overcrossing and its Justin Drive approach above both I-280 carriageways. The [road route audit](ui/sf-road-route-audit.md#congdon-street-at-the-justin-drive-overcrossing) records the surveyed pavement, both street drives and the freeway separation checks (#1245).

- Baked both Geneva Avenue carriageways and joined them to the four I-280 ramps. The [road route audit](ui/sf-road-route-audit.md#geneva-avenue-deck-and-i-280-ramp-loop) records the surveyed separation and the Chrome exit-and-reentry run (#1246).

- **SF game** [Baked the San Jose Avenue overpass and its Mount Vernon turns](ui/sf-road-route-audit.md#san-jose-avenue-at-mount-vernon), and checked both I-280 directions beneath them (#1247).

- Baked the [Saint Charles Avenue overcrossing and western Alemany undercrossing](ui/sf-road-route-audit.md#saint-charles-avenue-and-western-alemany-boulevard), with separate contact for the streets and I-280 (#1248).

- Added [citywide road contact checks](ui/sf-road-route-audit.md#packaged-contact-and-remaining-city-crossings) for complete tile ownership and connected terminals, and checked seven more crossings in Chrome (#1249).

- Baked the [Bayshore frontage road from Hester to Third Street](ui/sf-road-route-audit.md#bayshore-frontage-road-from-hester-to-third-street) at the surveyed pavement level and cleared collision volumes from the lane (#1250).

- Added a citywide game contact screen for packed road surfaces, ground portals and same-level joins. [Road contact audit](ui/sf-road-route-audit.md#citywide-baked-road-contact-screen) (#1251).

- Carry reviewed SF game tree removals into a road rebake and verify additional removals against the pinned contact export. [Tree review bake](ui/sf-city-map.md#yerba-buena-tree-clearance) (#1252).

- Read an optional per-portal ramp-entry probe from baked tiles so the Bosworth Street fork can distinguish drivers staying on the street from drivers joining I-280. [SF city map](ui/sf-city-map.md#ground-ramp-entry) (#1253).

- Added browser regression drives through the 23rd Street lower crossing and over it on both I-280 carriageways, checking support and camera cover through the handoffs. [Dogpatch 23rd Street road audit](ui/sf-road-route-audit.md#dogpatch-23rd-street-lower-deck) (#1254).

- Added an optional 120 Hz driving check for baked road joins and ground handoffs, and verified both lanes at the southbound Golden Gate fork. [Citywide road contact audit](ui/sf-road-route-audit.md#driving-across-baked-joins-and-portals) (#1255).

- Recorded [paired browser drives across three SF street crossings](ui/sf-road-route-audit.md#three-terrain-supported-street-crossings) on the public and local city bakes, including sampled clearance and grades (#1256).

- Added [full-span Golden Gate keyboard regressions](ui/sf-road-route-audit.md#full-span-golden-gate-exit-and-return-checks) for through travel, Vista Point and the Merchant Road tunnel loop, and verified the baked joins against both game packages (#1257).

- Preserved verified [offline SF tile downloads across a road bake](ui/sf-offline-map-upgrade.md#verified-upgrade-on-the-vista-point-bake), kept the old worker active while its game tabs were open, and included the tunnel portal module in the cached game (#1258).

- Made manual steering compare branches at a fixed distance from the fork so changing the spacing of road samples cannot change the chosen branch. Chrome took the northbound Alexander Avenue entrance and finished grounded after the merge. The [route audit](ui/sf-road-route-audit.md#alexander-avenue-northbound-fork) records the tested map revision (#1259).

- Kept the SF car on shallow terrain joins by comparing support over the wheelbase at both ends of each tick. The [Market Street audit](ui/sf-road-route-audit.md#market-street-terrain-contact-at-the-sidehill-structures) measured 0.41–2.97 m of airborne travel in four repeat drives and recorded the unresolved south-west browser crash (#1260).

- Fixed false tree scrapes on sloping bridge decks and ramps, then exercised 446 directions across 360 packaged spans with the game contact solver. The [road audit](ui/sf-road-route-audit.md#driving-each-packaged-span) records the three affected sites and the checked joins and ground handoffs (#1261).

- Added separate keyboard checks for the Fifth and Sixth Street branches of northbound I‑280 from the Eighteenth Street entrance, and recorded the live and preview tile run totals in the [road audit](ui/sf-road-route-audit.md#driving-each-packaged-span) (#1262).

- Repeated the 20 emoji courses against the 160-tile preview and recorded the driving distance, terrain measurements and two unfinished courses in the [road audit](ui/sf-road-route-audit.md#repeating-the-emoji-courses-on-the-preview) (#1263).

- Verified the Ellsworth street turn and added pinned courses through the San Bruno exit and Golden Gate Park. The [preview road audit](ui/sf-road-route-audit.md#ellsworth-san-bruno-and-the-park-lane-corrections) records the measured tree corrections and the remaining trees the park course steers around (#1264).

- Drove six terrain-supported SF crossings on the 160-tile preview and confirmed three grounded reverse lines at Alemany Viaduct around a survey-supported tree obstruction. [Road route audit](ui/sf-road-route-audit.md#terrain-supported-crossings-on-the-160-tile-park-preview) (#1265).

- Baked the reviewed city road contacts into 25 updated SF tiles and checked the Alexander Avenue ramps, Golden Gate joins and Market Street drives while preserving pickup progress. [City road bake audit](ui/sf-road-route-audit.md#staging-the-city-road-bake-for-publication) (#1266).

- Cleared two unsupported scenery contacts at the eastbound Yerba Buena tunnel exit and Southgate feeder, and added a fixed-offset keyboard regression. [Yerba Buena lane clearance](ui/sf-road-route-audit.md#yerba-buena-eastbound-exit-lane-clearance) (#1267).

- Cleared an inferred building face from the westbound Fourth Street merge and preserved its lower collision volume. Verified the offset lane and the adjoining I-80 through and exit drives in Chrome. [Fourth Street merge clearance](ui/sf-road-route-audit.md#fourth-street-westbound-merge-clearance) (#1268).

- Opened Howard Street beneath the two Moscone crossings in the SF game, with surveyed overhead scenery retained in the tile. Checked three westbound lanes in Chrome and recorded the Skyline and city clearance inventory drives. [Howard Street clearance audit](ui/sf-road-route-audit.md#howard-street-at-the-moscone-crossings) (#1269).

- Opened the southbound I-280 separation tunnel in the baked SF game and removed four inferred trunks from the surveyed pavement. Chrome drove all three lane positions through the bore and onto open ground without airtime, a scrape or a crash. The [road audit](ui/sf-road-route-audit.md#daly-city-separation-tunnel-and-the-map-edge) records the measured portal support and remaining map edge gaps (#1270).

- Baked both John Daly Boulevard carriageways above the southbound I-280 separation tunnel. Six upper drives and one lower drive in Chrome stayed on their respective roads and finished grounded. The [road audit](ui/sf-road-route-audit.md#john-daly-boulevard-above-the-separation) records the surveyed deck, drive results and pending ramp movements (#1271).

- Extended the Golden Gate and Alexander Avenue routes through both Robin Williams bores, Baker–Barry and the Bunker Road underpass. The [Marin route audit](ui/sf-road-route-audit.md#marin-tunnel-corridors-north-of-alexander-avenue) records the survey assumptions, grounded Chrome drives, and offline upgrade that preserved progress (#1272).

- Connected the southbound I-280 exit and entrance at John Daly Boulevard, with a separate path through the tunnel underneath. The [route audit](ui/sf-road-route-audit.md#john-daly-boulevard-exit-and-return-to-southbound-i-280) records the cross-tile contacts, keyboard drives, and offline upgrade (#1273).

## November 24, 2026 - Engineering updates

- Connected northbound I-280 at Alemany to US 101 and both branches at Bayshore. [Drive audit](ui/sf-road-route-audit.md#alemany-to-us-101-northbound) (#1156).

- Connected northbound US 101 through Potrero to eastbound I-80 and kept the Potrero exit independent. [Drive audit](ui/sf-road-route-audit.md#northbound-us-101-through-potrero-to-eastbound-i-80) (#1157).

- Connected northbound US 101 to Octavia Boulevard and the Ninth Street and Bryant exit. [Drive audit](ui/sf-road-route-audit.md#northbound-us-101-to-ninth-street-and-octavia) (#1158).

- Added four SoMa highway ramps at Bryant, Fourth, Fifth and Harrison. [Drive audit](ui/sf-road-route-audit.md#soma-ramps-at-bryant-fourth-fifth-and-harrison) (#1159).

- Connected both Seventh Street exits, the Harrison entrance, and westbound I-80 to southbound US 101 through to Cesar Chavez and Potrero Avenue. [Drive audit](ui/sf-road-route-audit.md#seventh-street-harrison-and-southbound-us-101) (#1161).

- Reviewed the week's roadside LiDAR and safety literature in the [November 23 research briefing](lidar/operations/brief/research-briefing-2026-11-23.md): no definition, threshold or metric changed; GateTrace's camera study of missed line crossings under occlusion raised an open question on stating counting-line recall per lane in the demand card plan, and a Waymo brake-onset method showed that the behaviour plan's threshold `braking_onset` lags the deceleration knee by the threshold over the jerk, raising a second question for Sections 8.2 and 8.12 (#1130).

- Connected southbound US 101 to I-280 and added the Alemany and Ellsworth exit and entrance. [Drive audit](ui/sf-road-route-audit.md#southbound-us-101-to-i-280-at-alemany) (#1163).

- Connected Central Freeway and Tenth Street to southbound US 101 and verified the existing eastbound I-80 fork. [Drive audit](ui/sf-road-route-audit.md#central-freeway-and-tenth-street-to-southbound-us-101) (#1164).

- Investigated [SF offline map upgrades](ui/sf-offline-map-upgrade.md) in disposable Chromium across two pinned map releases and added a browser reproduction with an optional continuity guard (#1162).

- Connected both Presidio Parkway mainline approaches, preserved the SR 1 exit, and removed a surveyed false trunk from the northbound lane. [Drive audit](ui/sf-road-route-audit.md#presidio-parkway-mainline-and-sr-1) (#1167).

- Connected Monterey Boulevard and Ocean Avenue to I-280 and separated the two Monterey ramp mouths so the game can select the correct contact surface. [Drive audit](ui/sf-road-route-audit.md#i-280-monterey-boulevard-and-ocean-avenue) (#1168).

- Connected Marina Boulevard to the northbound Presidio Parkway and verified both branches after Battery in Chrome. [Drive audit](ui/sf-road-route-audit.md#marina-boulevard-to-northbound-presidio-parkway) (#1169).

- Baked the measured northbound I‑280 exit to Mariposa Street, verified the grounded handoff in Chrome and repeated all 20 [emoji route checks](ui/sf-road-route-audit.md#northbound-i-280-exit-to-mariposa-street) (#1170).

- Baked southbound US 101 from Silver Avenue to San Bruno Avenue and verified the Industrial and Silliman ramp entrances, city exits and continuing freeway branches in the [road route audit](ui/sf-road-route-audit.md#southbound-us-101-from-silver-avenue-to-san-bruno-avenue) (#1171).

- Baked the northbound SR 1 fork at Ruckman Avenue and drove both branches, including the Battery and Main Post bores, in the [road route audit](ui/sf-road-route-audit.md#northbound-sr-1-at-the-ruckman-fork) (#1172).

- Added an optional [authored downhill following exercise](ui/sf-driving-view.md#authored-downhill-following-slice) with one scripted lead using shared vehicle physics, explicit signal and crossing geometry, following and braking metrics, and a recorded first-event replay available only at rest. Kept city and solo practice available; distinguished limit-line overrun from crosswalk entry, ended contact attempts without inventing successful stops, and claimed no physical validation or safety score (#1165).

- Fixed downhill-practice throttle and brake keys remaining held when keyboard focus moved to a button or link before release; added regressions for all three driving keys while preserving focused controls' own keyboard actions (#1165).

- Baked the westbound I‑80 loop to Harrison and Fremont below both Bay Bridge approaches and drove both branches in the [road route audit](ui/sf-road-route-audit.md#westbound-i-80-loop-to-harrison-and-fremont) (#1173).

- Standardised the public-site Make commands on `public-html`, documented the compatibility aliases, and distinguished the public site, embedded repository docs, and web app in `make help`. Added a CI check that builds and verifies the Pi image variant after the hosted build (#1174).
- Renamed the static binary Make commands to use `velocity`, moved the build, QEMU VM, and golden PCAP CI steps to those commands, and recorded the remaining release, local build, and alias work in the [backlog](BACKLOG.md#parked-outside-the-slot-cap) (#1174).

- Baked the Potrero Avenue and Cesar Chavez Street entrances onto southbound US 101, with a shared elevated merge recorded in the [road route audit](ui/sf-road-route-audit.md#potrero-avenue-and-cesar-chavez-street-entrances-to-us-101) (#1175).

- Added a [W3 membership diagnostic](lidar/operations/w3-membership-diagnostic.md) to the existing return-fate scorer, separating main and secondary retained membership from L3 loss, L4 rejection and unresolved identities; synthetic fixture and command tests distinguish joining from dropping a fragment, without claiming a new corpus result or changing production defaults (#1166).

- Baked the southbound US 101 mainline and Hester Avenue collector into three game tiles, including the Bayshore exit and the collector's return to the freeway. The [road route audit](ui/sf-road-route-audit.md#southbound-us-101-at-hester-avenue) records keyboard drives through both branches and the clearance beneath higher pavement (#1176).

- Baked the southbound US 101 exit to northbound Bayshore Boulevard. The default chase view lowers through the covered section, keeping the car and road visible. The [route audit](ui/sf-road-route-audit.md#southbound-us-101-exit-to-northbound-bayshore-boulevard) records Chrome drives on both the exit and the freeway above it (#1177).

- Baked the second southbound US 101 exit branch to southbound Bayshore Boulevard. The [route audit](ui/sf-road-route-audit.md#southbound-us-101-exit-to-southbound-bayshore-boulevard) records the lower-road fit, a terrain refinement through the freeway shadow, and the city pavement handoff (#1178).

- Baked the westbound I-80 exit to Fifth and Harrison Streets and cleared an inferred solid from the through lane above it. The [road route audit](ui/sf-road-route-audit.md#westbound-i-80-exit-to-fifth-and-harrison) records Chrome drives on both levels (#1179).

- Baked the Alemany connector from northbound I-280 to southbound US 101 and removed one inferred trunk from the lower ramp. The [road route audit](ui/sf-road-route-audit.md#alemany-from-northbound-i-280-to-southbound-us-101) records the road survey and drive checks (#1181).

- Baked the Marin Street and Cesar Chavez Street entrances to northbound US 101. The [road route audit](ui/sf-road-route-audit.md#marin-street-and-cesar-chavez-street-to-northbound-us-101) records the survey clearance checks and both grounded Chrome drives (#1182).

- Fixed supported bridge and ramp joins stopping cars in outer lanes, clipped trees to street and elevated road footprints with closed cut faces, and included falling-trunk momentum and friction in crash trajectories. Added chassis torque and lateral acceleration replay charts with a vehicle-load warning and an occupant-test reference (#1183).
- Grouped SF scenarios into self driving, free drive and driving school, reserved room for street and cross-street readouts, nested airtimes by duration, and added survey bearings and distances. Survey replays drew translucent player-sized cars and interpolated matching observations through turns (#1183).

- Baked the lower Mariposa Street crossing and the southbound I-280 entrance. The [road route audit](ui/sf-road-route-audit.md#mariposa-street-beneath-i-280-and-the-southbound-entrance) records the surveyed levels and the browser drives (#1184).

- Lowered the chase camera under elevated pavement on city streets and smoothed the east side of the Mariposa crossing, keeping the car visible and grounded in the browser replay (#1185).

- Baked the northbound US 101 approach from the southern city boundary and the Alemany Boulevard entrance. Preserved the upper road at Hester while opening the inferred lower clearance, then drove both routes in Chrome (#1186).

- Baked the northbound Silliman exit and drove from US 101 to Bayshore Boulevard, across Silver Avenue, and back onto US 101 at Alemany (#1187).

- Baked the northbound US 101 connection to southbound I-280 at Alemany and kept the chase camera below the upper deck on stacked ramps (#1188).

- Baked the upper Bayshore Boulevard approach at Hester and its entrance to northbound US 101 (#1189).

- Baked the Third Street and Salinas entrances below US 101 at Hester and verified both collector outlets (#1190).

- Baked the northbound US 101 exits to Third Street and Bayshore Boulevard. The [route audit](ui/sf-road-route-audit.md#northbound-us-101-exits-at-hester) records both exits, the mainline drive through the fork and the return to southbound US 101 (#1191).

- Baked the west Yerba Buena ramps between Treasure Island Road and both Bay Bridge decks and recorded the drives in the [route audit](ui/sf-road-route-audit.md#west-yerba-buena-ramps-at-treasure-island-road) (#1192).

- Baked the east Yerba Buena westbound entrance and corrected a survey-confirmed false dip on Evans Avenue. Added a [20-course emoji audit](ui/sf-road-route-audit.md#cross-city-emoji-routes-and-the-east-yerba-buena-entrance) with keyboard and fixed-step measurements (#1194).

- Baked [23rd Street over US 101 in Potrero](ui/sf-road-route-audit.md#23rd-street-over-us-101-in-potrero) as its own road level and verified two street crossings and both freeway directions in Chrome. Added manifest checks and locations for the steepest grades and dips in the browser audit (#1195).

- Baked the [lower eastbound Yerba Buena exit](ui/sf-road-route-audit.md#lower-eastbound-yerba-buena-exit), verified the Hillcrest handoff and the lower through deck in Chrome, and kept the same tunnel geometry for the First Street and Essex starts (#1196).

- Recorded the [20 cross-city browser drives](ui/sf-road-route-audit.md#twenty-cross-city-drives-in-chrome), including emoji pickups, driven grades, stops and the checks on the Evans Avenue correction (#1197).

- Baked the [Hillcrest eastbound entrance](ui/sf-road-route-audit.md#hillcrest-eastbound-entrance) into the lower Bay Bridge approach and checked the drive from city pavement and from the through deck (#1198).

- Cleared the [Broadway portal lanes](ui/sf-road-route-audit.md#broadway-lane-scenery) of five unsupported inferred trunk contacts and verified the corrected westbound bore in Chrome (#1199).

- Baked the [westbound East Span exit to Macalla Road](ui/sf-road-route-audit.md#westbound-east-span-exit-to-macalla-road), extended the existing 50 mph start and cleared the measured travel lane beneath the retained overhead geometry (#1200).

- Reopened the game’s Minna Street passage beneath the Chronicle building bridge and kept the SoMa delivery route working across the bake. [SF route audit](ui/sf-road-route-audit.md#minna-street-beneath-the-chronicle-building-bridge) (#1201).

- Baked the signed Macalla Road loop onto westbound I‑80 and verified the upper-deck merge and tunnel in Chrome. [SF road audit](ui/sf-road-route-audit.md#macalla-road-loop-onto-westbound-i-80) (#1202).

- Baked both Golden Gate carriageways and three Marin approach cells into the SF game. The [road route audit](ui/sf-road-route-audit.md#golden-gate-bridge-between-the-presidio-and-marin) records the manual crossings, grade checks, scenery corrections and retained emoji progress (#1203).

- Cleared the inferred bridge volume from the Main Street lanes. Both street-level directions passed in Chrome beneath the two Bay Bridge decks. The [route audit](ui/sf-road-route-audit.md#main-street-beneath-the-bay-bridge) records the crossing and the next stop on the longer itinerary (#1204).

- Kept Harrison Street traffic on the street as it crosses the Fourth Street entrance. The [route audit](ui/sf-road-route-audit.md#harrison-street-past-the-fourth-street-entrance) records the original stop and the replay with the corrected ramp selection (#1205).

- Reduced repeat CI work by cancelling superseded static, macOS and web PR runs, shortening intermediate artifact retention, and running nightly replay shards and independent checks separately so failures identify which suite needs attention (#1180).

- Baked the Richland and Highland Avenue bridges over the Bernal Cut. The [route audit](ui/sf-road-route-audit.md#richland-and-highland-over-the-bernal-cut) records the four Chrome crossings and both directions on San Jose Avenue below (#1206).

- Baked the Ocean Avenue bridge and northbound I-280 entrance into the static game tiles, joined the freeway past Monterey, and recorded the measured contact and the full Broadway-to-Marina emoji drive in the [SF road route audit](ui/sf-road-route-audit.md) (#1207).

- Cleared survey-checked inferred trunks from eight traffic-lane locations, kept Pennsylvania Avenue through traffic off the two I-280 exit contacts, and recorded the remaining cross-city emoji drives in the [SF road route audit](ui/sf-road-route-audit.md) (#1208).

- Moved terrain, building and static tree mesh construction off the SF driving thread and grouped nearby trees for rendering. A 30-second Embarcadero trace and a moving SoMa drive each recorded five frame gaps of at least two seconds before the fix. The updated mobile-sized Chromium runs peaked at 1.07 seconds on the Embarcadero and 1.05 seconds in SoMa, down from 2.72 and 3.12 seconds respectively. See the [streaming description](ui/sf-driving-view.md#tiles) (#1209).

- Baked both I-280 through carriageways and the four Geneva ramps, checked lower-road contact under the crossings, and drove the southbound exit across Geneva Avenue onto northbound I-280 in Chrome. Recorded all twenty emoji itineraries and the remaining grade and survey limits in the [SF road route audit](ui/sf-road-route-audit.md) (#1210).

- Baked Blanken Avenue beneath US 101 with measured approaches and an inferred interior profile. Drove both directions in Chrome and recorded the survey and grade limits in the [SF road route audit](ui/sf-road-route-audit.md) (#1211).

- Baked both I-280 carriageways and three ramps south of Geneva, replacing ground contact that cut through the freeway level. Drove both directions and documented the surveyed joins, grades and scenery checks in the [SF road route audit](ui/sf-road-route-audit.md) (#1212).

- Baked both Bay Bridge East Span carriageways to the eastern edge of the game map, with surveyed joins to the existing Hillcrest and Macalla approaches. Recorded road grades and browser checks in the [SF road route audit](ui/sf-road-route-audit.md#east-span-from-yerba-buena-to-the-map-edge) (#1213).

- Baked the San Jose Avenue contact above the Bosworth ramps to remove the drop onto the lower terrain. Drove both directions and recorded the pavement handoffs, grades and clearance checks in the [SF road route audit](ui/sf-road-route-audit.md#san-jose-avenue-above-the-bosworth-ramps) (#1215).

- Baked the Bosworth Street and San Jose Avenue entrances below the upper street and joined both to southbound I-280. Recorded browser drives, clearance checks and the survey grades in the [SF road route audit](ui/sf-road-route-audit.md#bosworth-and-san-jose-avenue-onto-southbound-i-280) (#1216).

- Baked Monterey Boulevard and the Branch East tunnel exit into the shared San Jose Avenue deck. Recorded the two lower crossings, both street directions and the tunnel exit in the [SF road route audit](ui/sf-road-route-audit.md#monterey-boulevard-and-branch-east-to-san-jose-avenue) (#1218).

- Baked the Potrero Avenue connector and joined both arriving ramps to the shared lower Bayshore pavement. Recorded the freeway separation, survey fit and route checks in the [SF road route audit](ui/sf-road-route-audit.md#potrero-avenue-and-the-lower-bayshore-route) (#1219).

- Matched the Bayshore Boulevard departure terrain to measured pavement after Chrome traced two hops beyond the underpass. Recorded the grade changes and the repeated drives in the [SF road route audit](ui/sf-road-route-audit.md#bayshore-street-departure) (#1220).

- Fitted both SR 1 carriageways south of MacArthur Tunnel and cleared the inferred volume and trunk from the surveyed lanes. Recorded the road levels and browser checks in the [SF road route audit](ui/sf-road-route-audit.md#sr-1-south-of-macarthur-tunnel) (#1221).

- Checked grounded contact through the MacArthur Tunnel handoff when the approach and tunnel contacts appear in adjacent browser frames. Recorded the check in the [SF road route audit](ui/sf-road-route-audit.md#sr-1-south-of-macarthur-tunnel) (#1222).

- Added the measured upper left exit from southbound I-280 to southbound US 101 at Alemany and covered both directions through the interchange in the [SF road-route audit](ui/sf-road-route-audit.md#southbound-i-280-left-exit-to-southbound-us-101) (#1223).

- Corrected a tied fork at Alemany, the inferred Dogpatch roof overlap and the Geary tunnel-mouth grade after the [city route audit](ui/sf-road-route-audit.md#follow-up-routes-through-alemany-dogpatch-and-geary) (#1224).

- Joined both Doyle exits to southbound SR 1 and connected northbound SR 1 to the Golden Gate approach in two baked Presidio tiles. Recorded three grounded Chrome drives and the 23-course emoji audit in the [SF road route audit](ui/sf-road-route-audit.md) (#1225).

- Baked separate road contact over and under Crossover Drive and onto three waterfront bridges. Verified the lower JFK handoff and recorded the original terrain drops, survey limits and keyboard drives in the [SF road route audit](ui/sf-road-route-audit.md) (#1226).

- Baked separate lower road contact beneath both I-280 carriageways at Lyell Street. Verified both keyboard drives through the crossing and recorded the survey shadow in the [SF road route audit](ui/sf-road-route-audit.md#lyell-street-beneath-i-280) (#1227).

- Baked lower Beale Street beneath the Harrison deck and removed the draped road overlap. Drove both levels in both directions in Chrome and recorded the results in the [SF road route audit](ui/sf-road-route-audit.md#beale-street-beneath-harrison-street) (#1228).

- Connected the southbound I-280 exit to both directions of the 18th Street viaduct and added a check that every declared ground portal meets the baked terrain. Recorded the survey and drives in the [SF road route audit](ui/sf-road-route-audit.md#southbound-i-280-exit-onto-the-18th-street-viaduct) (#1229).

## November 23, 2026 - Engineering updates

- Raised the crash threshold for glancing contacts, bumps and landings in the [SF driving game](ui/sf-driving-view.md). Tree impacts now crack or fell trunks according to inferred diameter and impact energy, with the damage visible in saved replays. Meat mode now starts at 0.001¢ per simulation second, doubles at each 5 mph game-limit band and adds a one-off charge based on peak crash jerk (#1121).

- Rebaked the reviewed Dogpatch pavement at 1 m resolution and used matching triangles for game contact, terrain and paint. Retained the Louisiana Street jog, trimmed the 21st Street embankment crossing and stopped 23rd Street contact at the I-280 aerial shadow. Rendered the supported lower deck separately and added a citywide grade audit and regression tests (#1122).

- Rebaked all 157 game tiles against the reviewed Dogpatch terrain and repinned 15,491 road profiles to the matching compatibility base. Existing same-level joins and supported elevated runs passed verification. Marked four named tunnel alignments unresolved and removed their false pavement drapes from the aerial ground (#1123).

- Drove 20 emoji courses against the published San Francisco rebake and recorded [road grades, impacts and unsupported contacts](ui/sf-road-route-audit.md), including the wrong level at the 5th Street I-280 ramp and the remaining tunnel gaps (#1124).

- Baked a playable 5th Street southbound I-280 ramp and mainline join into the SF tiles, keeping the street beneath on its original level. The [layered roads plan](plans/ui-sf-layered-roads-plan.md#baked-i-280-contact-trial) records the contact and browser checks (#1125).

- Added Stockton Street Tunnel to the bundled SF game tiles and verified both directions in Chrome, including the return to exterior pavement and the separate street above. The [layered roads plan](plans/ui-sf-layered-roads-plan.md#stockton-tunnel-contact) records the portal evidence and game approximation (#1126).

- Drove 20 new emoji courses on the Stockton and I-280 bake. The [layered route follow-up](ui/sf-road-route-audit.md#follow-up-on-the-stockton-and-i-280-bake) records grounded grades, dip checks, surface changes and remaining tunnel and highway gaps (#1127).

- Continued the baked southbound I-280 drive from Fifth Street to the Pennsylvania Avenue and 18th Street exits. Both [fork and pavement handoffs](plans/ui-sf-layered-roads-plan.md#southbound-i-280-at-18th-street) passed the game’s fixed-step driving check (#1128).

- Added both Broadway Tunnel directions to the San Francisco game. The [contact bake](plans/ui-sf-layered-roads-plan.md#broadway-tunnel-contact) checks the overhead building edits against the original tile and preserves the streets above the tunnel (#1129).

- Baked both Presidio Parkway directions through Battery and Main Post and added the lower Toll Plaza road, with [four Chrome corridor checks](plans/ui-sf-layered-roads-plan.md#presidio-parkway-and-toll-plaza-contact) for correct contact through each bore, and recorded the [20-course city regression](ui/sf-road-route-audit.md#follow-up-on-the-presidio-and-toll-plaza-bake) (#1131).

- Baked the [Harrison and Silver Avenue street decks](ui/sf-road-route-audit.md#harrison-and-silver-avenue-crossing-trials) above their existing lower crossings, and verified two completed emoji courses and six Chrome drives over and under them (#1132).

- Baked the [23rd Street lower deck in Dogpatch](ui/sf-road-route-audit.md#dogpatch-23rd-street-lower-deck), retained the gap in the aerial terrain and verified ground handoffs in both directions (#1133).

- Rounded the [western Toll Plaza entrance](ui/sf-road-route-audit.md#rounded-toll-plaza-approach) onto the lower deck and verified the full Presidio emoji route and both Chrome directions (#1134).

- Baked the [southbound I-280 through lane](ui/sf-road-route-audit.md#southbound-i-280-through-the-18th-street-split) beneath the crossing ramp and verified both branches to 18th Street and Pennsylvania Avenue in Chrome (#1135).

- Baked the [Dogpatch I-280 ramps and through lanes](ui/sf-road-route-audit.md#dogpatch-i-280-exits-entrances-and-through-lanes) across five tile owners, including both Pennsylvania Avenue exits and entrances (#1136).

- Baked the [Alemany Boulevard overpass](ui/sf-road-route-audit.md#alemany-boulevard-over-i-280) above northbound I-280, with separate browser checks on both levels (#1137).

- Baked a 50 mph westbound Yerba Buena start through the upper tunnel and onto the Bay Bridge drive. The [route audit](ui/sf-road-route-audit.md#yerba-buena-westbound-to-fremont-and-fourth-street) records the portal anchors, the tunnel grade, and the run off at Fremont and back onto I-80 at Fourth (#1138).

- Baked the Geary Boulevard tunnel under Masonic into both tile owners and fixed wide portal contact so cars can enter from an outer lane. The [route audit](ui/sf-road-route-audit.md#geary-boulevard-beneath-masonic) records the Chrome drives in both directions and the surface crossing above (#1139).

- Baked the Branch East northbound I-280 exit, the mainline above its bore and the viaduct to San Jose Avenue. The [route audit](ui/sf-road-route-audit.md#branch-east-off-ramp-to-san-jose-avenue) records separate upper and lower contact and the continuous Chrome exit (#1140).

- Recorded lane guides that completed all 20 emoji courses over 52.45 km on the Branch East bake. The [route audit](ui/sf-road-route-audit.md#twenty-course-replay-on-the-branch-east-bake) records the tree contacts, steering offsets, dips and tile seam measurements (#1141).

- Added checksum-verified replacements for ground paint over covered road spans, allowing the static tile bake to retain the approaches and remove the false pavement above a tunnel (#1142).

- Baked both approaches and a continuous bidirectional contact strip for the MacArthur Tunnel, removed the highway paint over the bore and verified both directions in Chrome. [Drive audit](ui/sf-road-route-audit.md#macarthur-tunnel-on-sr-1) (#1143).

- Baked both SR 1 decks above Kobbe Avenue and drove the connected MacArthur tunnel and viaduct in both directions. [Drive audit](ui/sf-road-route-audit.md#sr-1-over-kobbe-avenue) (#1144).

- Baked both Ruckman Avenue viaduct decks and verified continuous drives through Ruckman, Kobbe and MacArthur in both directions. [Drive audit](ui/sf-road-route-audit.md#sr-1-over-ruckman-avenue) (#1145).

- Added an eastbound Bay Bridge start from First Street through the inferred lower Yerba Buena bore, with the westbound Fremont and Fourth Street replay checked alongside it. [Drive audit](ui/sf-road-route-audit.md#eastbound-bay-bridge-and-lower-yerba-buena-bore) (#1146).

- Baked both Sixth Street I-280 carriageways and the 18th Street viaduct. Verified the connections to the street, the separated lower roads and all twenty guided emoji courses. [Drive audit](ui/sf-road-route-audit.md#sixth-street-i-280-and-the-18th-street-viaduct) (#1147).

- Baked the Essex and First Street ramps, lower West Span and Yerba Buena bore into the city tiles. Moved the First Street handoff beyond Harrison and verified the separation in the twenty-course audit. [Drive audit](ui/sf-road-route-audit.md#essex-street-and-the-tiled-lower-bay-bridge) (#1148).

- Baked the Central Freeway's Fourth Street, Octavia, 13th Street and South Van Ness movements, including the I-80 connectors and the westbound city exit near Fifth. [Drive audit](ui/sf-road-route-audit.md#central-freeway-and-the-i-80-interchange) (#1149).

- Connected eastbound I-80 from the Central Freeway interchange to the lower Bay Bridge, so drivers can reach the Yerba Buena tunnel from South Van Ness in the normal city map. [Drive audit](ui/sf-road-route-audit.md#central-freeway-to-the-lower-bay-bridge) (#1150).

- Baked the upper West Span and Fremont exit into city tiles and joined the through lanes to westbound I-80. The Fremont right guard scrubs speed while the open left edge allows a drop to terrain. [Drive audit](ui/sf-road-route-audit.md#upper-bay-bridge-into-the-city) (#1151).

- Connected the Dogpatch northbound I-280 entrance to Sixth Street and baked 20th Street's observed viaduct above the terrain that caused the previous dip. [Drive audit](ui/sf-road-route-audit.md#dogpatch-northbound-i-280-and-20th-street) (#1152).

- Baked the northbound I-280 city exit near Fifth Street and verified both branches of the Mariposa fork. [Drive audit](ui/sf-road-route-audit.md#i-280-northbound-city-exit-near-fifth-street) (#1153).

- Connected the Alemany northbound I-280 entrance to Dogpatch and both city exits while preserving the separate upper deck. [Drive audit](ui/sf-road-route-audit.md#alemany-to-dogpatch-on-northbound-i-280) (#1154).

- Baked the northbound I-280 exit toward Cesar Chavez and preserved the through branch on the lower viaduct. [Drive audit](ui/sf-road-route-audit.md#northbound-i-280-exit-toward-cesar-chavez) (#1155).

## November 22, 2026 - Engineering updates

- Shortened the SF game's main and mirror view distances, and batched buildings in smaller groups so distant blocks can be culled. Added an advance survey cue and moved the compact speed histogram to the lower left above the steering controls. See the [driving view](ui/sf-driving-view.md#survey-traffic-replay) (#1104).

- Added a [road surface explorer](plans/ui-sf-layered-roads-plan.md#bay-bridge-preview-from-gerardus) that reads the Bay Bridge approach revision from Gerardus, checks its game manifest and tile hashes, and draws the deck and street over the SF game's terrain (#1105).
- Added two playable Bay Bridge approach starts using live Gerardus contact meshes. The car retained its selected level across the crossing and returned to the same level on reset (#1105).
- Restricted the car reveal to occluders behind the car, rendered exposed walls between adjacent roof tiers, and added a road-profile airtime panel for city and practice driving (#1105).
- Added tile and Gerardus addresses to the game's Map sources menu and kept the controls available while a map source is unavailable (#1105).
- Kept the macOS run browser’s Following button inert while its recording or review action is unavailable, avoiding the AppKit enabled-state update caught by the native regression test (#1105).

- Planned a shared lane-polyline product for web scenes and game exports that keeps every included survey trail and complete saved lane geometry; added a tested inventory tool and used it to [count all 25 available scene parts](lidar/operations/survey-trail-inventory-2026-11.md) without a range cutoff, while full-resolution source evidence and the game contract remain open in the [plan](plans/lidar-survey-lane-exports-plan.md) (#1106).
- Identified three groups of identical exported lane features at Ashbury at Downey, accounting for six redundant copies across 11 features, and documented the [native review and corpus preflight](plans/lidar-survey-lane-exports-plan.md#ashbury-pilot-and-corpus-review-in-velocityvisualiser) (#1106).
- Put a fresh Ashbury replay and review deliverable first in the [overnight plan](plans/lidar-survey-lane-exports-plan.md#tonights-first-deliverable-and-the-overnight-run), with three headless and app-driven comparisons and a fresh replay for every pinned survey window (#1106).

- Loaded the citywide Gerardus road layers directly from Arrow and added a [playable Bay Bridge west-span route](plans/ui-sf-layered-roads-plan.md#citywide-bake-and-bay-bridge-game-route) through the Fremont exit and Fourth Street entrance, with authored connections identified separately from the provisional road profiles (#1107).
- Smoothed the authored bridge and ramp joins, eased keyboard steering inputs, and loaded the waterfront skyline at the start of the westbound crossing (#1107).
- Opened the left side of the Fremont exit, made airtime cards stack for two seconds after touchdown, and checked the graph across [50 scripted flights](plans/ui-sf-layered-roads-plan.md#airtime-replay-checks) (#1107).
- Put the Bay Bridge approach, Fremont exit and intersections in one start picker. The bridge approach opens at 50 mph when the Arrow route is available (#1107).
- Made both Fourth Street entrance rails deflect the car and scrub speed without triggering crash recovery (#1107).

- Added a Hydra review mode that drives the ten published Gerardus regions from arrow-worker, waits for the owners of confirmed joins and stops at unsupported contact. Recorded the controls and the [remaining regional acceptance work](plans/ui-sf-layered-roads-plan.md#regional-review-in-the-game) (#1107).
- Added an authored Bay Bridge side rail that slows, deflects or crashes the car according to the speed into the rail. Open sides release the car into free fall while gaps and unsupported joins still stop it (#1107).

- Rounded the Fremont Street exit and Fourth Street entrance joins in the Bay Bridge game route, sampling the base pavement and blending ramp grades to it. The bearing changes at the two joins fell to 3.74° and 2.57° respectively, and each joined at a shared elevation. Published the rebaked route as an immutable Arrow revision pinned to the same game tile manifest (#1108).

- Put the camera slider first and Map sources last in the SF driving menu, and gave the nearest emoji a tappable through-building cue that centres the camera until the driver resumes control (#1110).

- Added a default self-driving SoMa delivery route through three survey intersections, with visible survey beacons throughout the mapped city (#1109).
- Added confirmed manual takeover, an in-game insurance meter, crash infractions and timed survey credits. Self-driving preserves the accumulated spend (#1109).
- Baked bridge and overpass runs into game tiles with shared run IDs across tile edges. The game serves its assets from its own origin (#1109).
- Cached downloaded tiles for offline play and saved emoji trial progress and the three best airtimes on the device. The emoji focus control follows the world marker when it is in view (#1109).

- Started the default survey deliveries on the Bay Bridge, routed all three ordered street-level visits and rejoined I-80 through the bundled ramps. Preserved vehicle motion and cleared held inputs at Meat mode takeover, displayed insurance in cents, restored read-only Map Sources and made the nearest emoji visible through buildings (#1111).

- Let manual drivers use the street beside the survey route guide and cross verified ramp seams in reverse. Made self-driving rejoin from a stop or resume from a route checkpoint when blocked, with delivery and insurance progress preserved (#1112).

- Added a Download all tiles button beneath the SF map with offline cache progress and retry support for a partially downloaded city (#1113).

- Replaced the SF driving game's canned crash spin with a passive 3-D chassis. Contact position and angle determined rebound and rotation, glancing scrapes retained tangential motion, and ground contact could roll the car on a one-sided landing. Added mirrored-impact, grip and recovery regressions for the [driving engine](ui/sf-driving-view.md) (#1114).

- Kept the SF offline tile download running when a response body failed after HTTP headers arrived. The downloader retained completed tiles for retry and reserved the browser storage message for quota errors (#1115).

- Added an automatic, skippable SF crash replay with up to two seconds before impact and a two-second hold after the chassis settled. Saved the eight latest crashes and eight longest landed flights as compact keyframes for replay across browser sessions (#1116).

- Slowed SF replays around impact, added vehicle speed, deceleration and jerk graphs, and located replay events by their nearest emoji. Moved the manual insurance meter to the bottom centre, added a purple self-driving indicator, and outlined offline tiles in light blue (#1117).

- Saved SF airtime replays and scores when flights ended on a hard impact. The finished flight stayed in the airtime list with an impact label alongside its separate crash replay (#1118).

- Added take-off lead-in, slow-motion touchdown and chart markers to SF airtime replays. Crash favourites survive the recent-record limit, and deleting a replay asks for confirmation (#1119).
- Added a damped crush response to hard SF contacts and set level-pavement braking to a 1.25 g straight-line target (#1119).

- Assigned San Francisco driving trial emoji by place, moved seven pickups to named intersections and added a read-only citywide checkpoint inspector. Haight and Ashbury uses the peace sign, Castro and Market uses the rainbow flag, Chain of Lakes Drive and Martin Luther King Jr Drive uses a bison and West Portal Avenue and Ulloa uses a transit emoji. Pickup coordinates now scope saved trial progress and times. See [the driving view](ui/sf-driving-view.md) (#1120).

## November 21, 2026 - Engineering updates

- Established World, Physics, Traffic, Goals, UI, and Data as the shared SF game design and review anchors, with feedback-loop language, references, and contracts for future individual traffic actors. Added a canonical game-design skill, Codex/Copilot entry points, and scoped review instructions so discussions and updates use consistent terms. See [the framing](../.github/knowledge/game-design.md) (#1093).

- Fixed `/sf/` mobile controls with pointer capture, independent multi-touch holds and control-local gesture/selection suppression; enlarged the compass and added explicit turn cues. Added a district-trial frontend consumer for authoritative boundary/quest metadata, including filtered objectives, overlays and separate records, while preserving the current city run. District data remains pending the [separate Gerardus implementation](plans/ui-sf-district-trials-plan.md) (#1094).

- Reduced the [SF driving HUD](ui/sf-driving-view.md) to a slim status strip and a gold emoji seeker, split steering to the left thumb and brake/accelerator to the right, and moved the map, trial setup and records into a menu. Added default Zoomed out, Overhead and In car cameras, with a mirror available only in car view; opening the menu released held input while the trial clock continued. All 384 game/site tests passed, and Chromium touch-emulation measurements across eight viewport sizes stayed below 25% UI area, including the mirror (largest 24.26% at 667×375); physical iOS validation remained outstanding (#1095).

- Made the [SF driving view](ui/sf-driving-view.md) clearer with a portrait compass, a 26 px speed numeral and an in-car mirror confined to the right edge; eight Chromium touch-emulated viewport sizes kept the central half free of HUD panels below the status strip and stayed below 25% UI area (largest 22.93%). Replaced texture-painted centre dashes with unlit vector paint clipped to the existing terrain planes, gaps and tile ownership boundaries, preserving dash phase across bends without a tile bake or larger mobile texture. All 389 tests and the site build passed; documented [existing-tile limits and the Gerardus layered-road handoff](plans/ui-sf-layered-roads-plan.md) for tunnels, ramps, overpasses and bridges, with backend implementation left separate and physical-device validation outstanding (#1096).
- Removed synchronous full-neighbourhood repaint/clipping during streaming: affected terrain updates coalesced to one texture repaint and one marking upload per frame, a worker cached target/source geometry and rejected stale results, and worker failure retained bounded raster painting. The [nine-tile CPU benchmark](../tools/sf-drive/benchmark-road-paint.mjs) preserved 340,212 vertices while reducing median full clipping/conversion from 251.01 ms to 10.93 ms for cached assembly, with zero warm-cache clips; Chromium verified zero main-thread clipping and only two affected targets repainted on a corner-tile drop. All 398 tests and the site build passed; headless timings did not establish physical-device frame rates (#1096).

- Added scoped experimental DRAC exposure and episode-peak bands to the [following corpus reduction](lidar/operations/following-corpus-analysis.md), with explicit record gaps and coverage exclusions (#1097).

- Reduced experimental DRAC across the three prepared development captures and added [capture-bound survey summaries](lidar/operations/survey-experimental-drac.md) with scoped exposure and episode-peak bands (#1098).

- Reconciled the `/sf/` city tiles' 30,169,632 bytes with the 9.5 MB quoted for level S6: the [size reconciliation](ui/sf-city-map-size-reconciliation.md) shows 9.5 MB was an estimate for fewer layers in a compact Brotli encoding, measures the shipped data under each serialisation, compression and packaging with [tools/sf-size-audit](../tools/sf-size-audit/README.md), confirms the download readout, and lists what a format near 10 MB would need. The city map record and driving-view note no longer call the estimate a measurement (#1092).

- Documented the proposed [SF safer driving milestones](plans/ui-sf-safer-driving-plan.md), separating solo terrain and scoring checks from a repeatable following and downhill stopping scenario; no gameplay changed (#1100).

- Added an optional [solo practice course](ui/sf-solo-practice.md) with authored crest geometry, grounded/airborne motion, simulation-time excess and coverage accounting, and separate excursion/kerb traces without weighted scoring or a time reward; preserved city pickups and time-trial records. Reproduced the subsequently located Harrison/Beale baked height dip in both directions; road-level attribution remained unresolved, so map assets stayed unchanged (#1101).

- Added proximity-triggered survey traffic replay to the [San Francisco driving game](ui/sf-driving-view.md#survey-traffic-replay). It places 24 recordings using their accepted sensor poses, loops their classified tracks and links each published speed histogram to the matching recording (#1103).
- Shared the public road-user palette and muted street geometry across the game, homepage hero and survey viewer, and extended the [game-design skill](../.claude/skills/game-design/SKILL.md#public-scene-design) (#1103).

## November 20, 2026 - Engineering updates

- Batched canonical following-evidence reads through a bounded source buffer while retaining complete byte-hash, syntax and geometry-limit validation. The regression fixture reduces 139 source reads to two with an identical digest; this is an I/O contract check, not a physical-drive benchmark. See the [headless corpus workflow](lidar/operations/following-corpus-analysis.md) (#1081).

- Recorded the [three-site lifecycle and following review](lidar/operations/lifecycle-following-three-sites-2026-11.md), including full-capture provenance, exact baseline agreement, proposed lane publication, scoped histograms and browser checks; separated reproducibility from unresolved physical accuracy and database-integrity checks (#1082).

- Fixed VV offline facet pose requests timing out before source validation completes on attached storage. Single-anchor and joint proposals now share the evidence request’s bounded five-minute timeout, with request-schema regression coverage. The endpoint remains read-only and does not retry automatically (#1083).

- Added a read-only shell comparison to the existing annotation-reference workflow, retaining the fixed following cohort and unavailable endpoints while sharing the reference gap and bound calculation; proposed geometry remained separate from reviewed truth (#1083).

- Reviewed two saved body-relative corners and three vehicles’ following endpoints in VV, and [recorded the shell comparison](lidar/operations/facet-shell-gap-review-2026-11.md): 56 of 118 pair/frame gaps were available, only five of eleven frozen reference gaps were paired, and their uncertainty intervals widened. Retained proposals separately from truth; no physical accuracy gain was established (#1084).

- Added a San Francisco driving view at `/sf/` that streams one tile per S2 level-13 cell around a chase-camera car with a rear-view mirror, street-name readout and intersection signposts; buildings use Gerardus's lidar-fitted roof planes on DataSF outlines, trees reconcile the DataSF Street Tree List with lidar canopy, and roads draw asphalt between DataSF kerbs. See [the design note](ui/sf-driving-view.md). The [city map record](ui/sf-city-map.md) covers how the map was built: each level of detail measured, the roof, lidar, tree, road and signpost decisions, validation and next steps, with the round-1 [size study](ui/sf-city-map-size-study.md) and the [review brief](ui/sf-city-map-review-brief.md) (#1085).

- Improved `/sf/` driving with gradual steering, tyre-grip limits, hill gravity, off-road resistance and building/trunk collision recovery to clear intersections. Painted roads onto a single terrain surface to remove road/ground overlap, added a tile and asset-size minimap, and added 137 distinct intersection emoji targets with timed runs and saved personal bests. The 157 source tiles are unchanged; 20 without signposted intersections remain visible outside the quest. See [the driving game](ui/sf-driving-view.md) (#1087).

- Checked visible bumper returns in VelocityVisualiser and [recorded the follow-up probe](lidar/operations/following-visible-end-probe-2026-11.md). It recovered all six previously missing reference comparisons as bounded proposals, with wider intervals and shared fit evidence (#1088).

- Agents now write every document as Markdown in the repository rather than in agent-native storage such as Claude artifacts or docs, ChatGPT canvases or shared chats: a new [AGENTS.md rule](../AGENTS.md#keep-documents-in-the-repository), a [repo-docs skill](../.claude/skills/repo-docs/SKILL.md) for writing and moving documents, and `make check-agent-doc-links`, run in the Document contracts CI job, which rejects committed links to those stores (#1086).

- Changed the `/sf/` asset-size display from mixed on-disk sizes to encoded network response-body sizes, using measured gzip/Brotli payloads where available and marked gzip estimates otherwise. Preserved cached asset sizes, avoided double-counting retries, and left the city tiles unchanged. See [the driving game size readout](ui/sf-driving-view.md) (#1089).
- Added a two-second crash spin before intersection recovery, rear and centre brake lamps, and an emoji compass seeker that prioritises the current tile's pickup and then guides the player to the next target. Kept the clock running and disabled pickups during the crash animation. See [driving feedback and navigation](ui/sf-driving-view.md) (#1089).

- Kept lifecycle body fits importable when the persistent shell extends past the current returns, using the existing observed-bumper check to mark an unsupported endpoint inferred or unknown (#1090).

- Placed and reviewed six independent bumper and heading labels in VelocityVisualiser and [compared the ordinary and lifecycle body fits](lidar/operations/following-fresh-bumper-review-2026-11.md) on three fresh Kirk0 passages, preserving the case where the follower front could not be measured (#1091).

## November 19, 2026 - Engineering updates

- Extended the existing reviewed-point fit with non-causal lifecycle body proposals, per-frame abstentions and information horizons. Added shared-player projected follower/leader measurements, experimental DRAC timelines, minimum-gap colours and recording-wide histograms, three-site packaging, proposed lane context, and headless recording reuse in the lane-field CLI; original online estimates and review gates remain intact. The [review record](lidar/operations/lifecycle-following-three-sites-2026-11.md) distinguishes the implemented workflow from capture findings and physical qualification (#1075).

- Pointed route SLAM phase 1 items 3–7 at their first Gerardus pass in banshee-data/gerardus#90, and rewrote the [first-pair spec](../data/experiments/try/route-drive-bridge-first-pair.md)'s Gerardus steps as the commands that now exist: `slam import`, `slam anchors` by site position and record, `slam run` with hand-picked roof-parked intervals, and the ego track on `odometry.json` without anchors. The solved poses are in the start site's ENU frame, not EPSG:7131, and the held-out end is read from Gerardus's `bridge.json` (#1077).
- Added phase 2 item 10a, a facade probe that registers 50 m submaps rebuilt from raw points against the 3DEP bundle of each cell along the route and feeds nothing back, beside items 10–12's first pass, all built ahead of gate 1 at the owner's request with synthetic tests only ([phase 2](plans/lidar-route-slam-phase2-priors-rate-plan.md)) (#1077).
- Recorded two findings that change phase 2's design. Submaps are anchored at their middle keyframe, because a factor on the first carried half the submap's drift (0.23 m on a 1% over-read). Phase 1's drift calibration reads about a third of synthetic drift of known size, so item 12's leave-one-out scale, not phase 1's, is the number to believe (#1077).

- Added native per-frame projected-gap diagnostics to the Following inspector and review window, with capture-timestamp seeks, raw unsupported points, same-leader continuity breaks, and an optional display-only time-window mean. The chart reuses existing source-bound evidence and 3D endpoints; it does not change analysis or establish physical accuracy (#1076).

- Cleared Physical mode's fit diagnostics and support-frame links when undo, redo, geometry edits, reload or revision restoration changed the shell they described; saving a proposal retained the links for inspection. Added regression checks for draft and gesture changes, and corrected the point-review guide's outdated description of the existing physical editor (#1078).

- Recorded the [native lifecycle review findings](lidar/operations/lifecycle-following-three-sites-2026-11.md#native-proposal-inspection): a saved unreviewed shell, weak heading in the widest supporting view, unchanged original gap evidence, recovery after a lost save reply, and the tested Undo fix. Kept full-capture site metrics and lane publication explicitly pending (#1079).

- Added catalogue-bound stationary review periods to the existing headless following reducer and shared scene viewer, preserving complete recordings and raw accounting while excluding intervals and path support that cross unreviewable gaps from minima, gap measures and DRAC. Added explicit timeline shading, context suppression and catalogue-identity checks; recorded the [three-site full-capture findings](lidar/operations/lifecycle-following-three-sites-2026-11.md) and retained physical qualification as a separate gate (#1080).

## November 18, 2026 - Engineering updates

- Gave following review its own window with a saved-period list, pause-before-seek case navigation, visible leader/gap/speed checks and a single period-label action. New drafts retain the selected case's end without copying previous physical labels or viewing context; unknowns remain explicit. See the [review workflow](ui/visualiser/following-audit-workflow.md) (#1067).
- Replaced the shared paused-seek delivery flag with reader-marked VRLOG updates and isolated per-viewer playback decoration, so one subscriber cannot consume another viewer's seek update. Added a two-viewer regression and selected [four further Broderick review periods](lidar/operations/broderick-vv-walkthrough-2026-11.md#additional-manual-review-nominations); these remain nominations rather than physical labels (#1067).

- Recorded [Lombard–Broderick software-development/QA exposure](lidar/operations/lombard-broderick-corpus-exposure.md) in the cohort rationale and claim limits, preserving every site and capture assignment; distinguished the saved uncertain software audit and UI/provenance fixes from estimator tuning or physical validation, and left numerical independence subject to an isolation/impact assessment (#1066).
- Reconciled the exposure record with merged #1065 and its completed native projected-gap walkthrough and new uncertain software-test audit; retained unknown physical observations and unresolved numerical independence rather than promoting software association to physical qualification (#1066).
- Recorded #1067's four additional Broderick nominations and reported replay-screening exposure without treating its pending native walkthrough as completed manual review or changing the validation assignment (#1066).
- Reconciled #1067's final merged-PR summary with the completed four-case native walkthrough and backend reread of 12 audit records, preserving unknown physical observations and attributing completion separately from the committed nomination table (#1066).

- Documented the [existing motion-capture operations sequence](lidar/operations/motion-capture-following-operations.md), separating archive inventory, opportunity screening, reproducible DRAC processing, native review, and physical qualification; retained cohort restrictions and explicit unknown coverage (#1063).

- Added [headless and web following analysis](lidar/operations/following-corpus-analysis.md), reducing verified paired recordings to one provisional minimum net time gap per follower track, with explicit exclusions and five fixed bins; no physical qualification or new tracking parameters were claimed (#1068).
- Added exact-sample following distances and time gaps to optional scene exports, binding calibration and evidence provenance while retaining per-export actor identifiers and refusing to interpolate missing relationships (#1068).
- Required complete following provenance with the original online trail, and cleared stale relationship labels when subsequent frames became excluded, stopped or changed class (#1068).

- Strengthened physical body-fit proposals with intervals enclosing every contributing view's stated bound and distinct `fit:mask_v2` provenance; added a regression for disagreeing spans and retained partial height and unseen surfaces as unknown (#1069).
- Added visual front/rear/left/right support counts and direct frame inspection to VV's physical-fit review, counting only resolved, usable frames rather than presenting inferred shell area as observed coverage (#1069).

- Recorded the [four-site following reduction and body-proposal checks](lidar/operations/following-corpus-four-sites-2026-11.md): repeat-identical headless distributions, web results and 44,758 verified scene frames, with missing estimates, class disagreements, uncertain body bounds and physical qualification limits preserved (#1071).

- Scoped [multi-anchor body refinement](plans/lidar-facet-registration-experiment-plan.md#31-multi-anchor-refinement-extend-the-existing-vv-workflow) as extensions to existing VV facet selection, body registration, pose proposals and comparison: versioned schema adaptation, observable-direction fallbacks, calibrated confidence and backward refinement retain the existing evidence and adoption gates without duplicate tools or stores (#1072).

- Extended the existing offline facet pose-proposal path and VV panels with confirmed multi-anchor requests, shared overlay rendering and component-support diagnostics, retaining legacy requests, source pins, partial tangential fallback and read-only assisted provenance; automatic matching, planar surface registration, backward lifecycle refinement and calibrated confidence remain separate gates in the [existing scope](plans/lidar-facet-registration-experiment-plan.md#31-multi-anchor-refinement-extend-the-existing-vv-workflow) (#1073).

## November 17, 2026 - Engineering updates

- Completed five source-matched, settled-first foreground recordings and following-review bundles, verified their exact site and track registration, and checked geometry, accepted scans, labels and manual audit controls on merged main. Recorded offline checks, the fixed retained-point policy, real mesh failures and physical qualification limits in the [readiness report](ui/visualiser/mesh-and-following-readiness-2026-11.md) (#1054).

- Added [recording-bound following review](lidar/operations/following-managed-review.md): verified paired minute evidence and canonical fitted-path geometry now load by registered run, while bounded operator observations append durably and idempotently in SQLite without replacing canonical analysis or inferring physical validation (#1057).

- Added a recording-bound following review in VelocityVisualiser: automatic evidence windows and durable backend annotations, a visual follower/leader and candidate map, separate gaps for multi-vehicle chains, source-guarded viewport overlays and shared timeline navigation. Failed saves retain their exact record for retry; provenance and legacy file import remain behind disclosure controls. The [operator workflow](ui/visualiser/following-audit-workflow.md) preserves experimental and physical-validation limits (#1058).

- Recorded the first real exports in route SLAM phase 1: on three September drives (28,050 rotations), the owner's fix to unwrap the azimuth clock in firing order cut the median clock residual from 9–18 ms to 176–188 µs and left every rotation's fit accepted, after the first pass had timed 0.7% of points one to three rotations early where a packet straddled the 0/360° seam; neither oracle run had caught it: [phase 1](plans/lidar-route-slam-phase1-bridge-ego-plan.md#current-state) (#1056).

- Planned the route SLAM minimum around the archive's drives between registered static sites, which are bridges between two known poses rather than loops, and wrote an oracle brief of 32 questions for an independent review of the Gerardus implementation, including how SLAM and the ego track should run at 10 and 20 Hz: [plan](plans/lidar-route-slam-minimum-plan.md), [brief](research/lidar-route-slam-oracle-brief.md), [hydra evaluation](../data/experiments/try/route-drive-bridge-first-pair.md) (#1056).
- Added `lidar-motion-export`, which writes a motion segment as sensor-frame LAS 1.4 with ring, azimuth and rotation extra bytes and a manifest, running L1 decode and L2 rotations only; its per-rotation azimuth clock replaces packet arrival time, and on the 20 Hz perf capture recorded block times scattered 252 µs RMS about the rotor line, which is the jitter and missing block offset the clock removes (#1056).
- Added `lidar-ego-track`, which derives platform speed, acceleration, jerk, yaw rate, stops and a vibration spectrum from a trajectory with stated 1σ from local weighted cubic fits; synthetic tests check the stated σ against empirical scatter, and found that the residual over-reads a 2 Hz vibration by about a quarter through the fit's negative response, so the spectrum now carries the fit's gain and a gain-corrected amplitude (#1056).

- Ran the route SLAM oracle brief once, on the Euler persona, and recorded its answers to all 32 questions with a gates table, a rate table and a two-phase work order; it put the ego track before priors registration, because a position error that varies slowly along a route barely changes speed and does not change acceleration, jerk or vibration: [response](research/lidar-route-slam-oracle-response-fable.md), [brief](research/lidar-route-slam-oracle-brief.md) (#1056).
- Wrote the two phase plans from that work order and added their velocity.report items to the v0.6.0 and v0.6.1 backlog slots; the gates are one oracle's proposals with no cross-check, and none is adopted until the owner pins it: [phase 1](plans/lidar-route-slam-phase1-bridge-ego-plan.md), [phase 2](plans/lidar-route-slam-phase2-priors-rate-plan.md) (#1056).
- Recorded the review's findings against the first-pass tools as phase 1 work, not as fixes: stops are chosen by the trajectory they check, stated uncertainty assumes independent pose noise, nothing checks that the mount held between a static capture and its drive, and a rotation whose clock fit is refused is still exported with packet times (#1056).
- Corrected two statements the review caught: the site index has 21 same-day drives, not 20, and a clear LAS time-type bit reads as GPS week time, so the export's manifest is the only authority for its session-seconds time (#1056).

- Ran the route SLAM oracle brief a second time, independently of the first run and with the owner's answer that the sensor rode between sites on its tripod, ratchet-strapped to a car roof, and compared the two runs question by question: they agree on 23 of 32 questions and differ on the handover from a site to its drive, the phase boundary, the car's rotation rate and the frame builder: [run B](research/lidar-route-slam-oracle-response-opus.md), [comparison](research/lidar-route-slam-oracle-comparison.md) (#1056).
- Settled the handover by the owner's fact: the tripod moves from ground to roof at each site, so the bridge now ends at the stationary roof interval, anchored by registering it to the site's accepted scan and checked by a triangle closure against a direct 3DEP registration. Kept the first run's phase boundary by its derivation and made the 20 Hz capture conditional on the second run's turn-submap test (#1056).
- Checked the disputed facts against the site index: by file name 14 of the 21 same-day drives stay in one capture series, so the first run's second development drive and its test chain are not continuous, and the phase plans now use the second run's drive set (#1056).

- Stopped automatic retry loops after failed following-review window loads, retaining explicit reload and independent navigation to other windows. Added regression coverage for failed loads and missing evidence windows; the [operator workflow](ui/visualiser/following-audit-workflow.md) retains the distinction between review availability and physical DRAC qualification (#1061).

- Capped the motion export's azimuth-clock span at 370° and raised its rejected-block cap from 10% to 25%. The span cap refuses a block unwrapped a turn off, which neither of the other gates catches. At 10%, the cap had refused 118 of 28,050 rotations on three S2 drives whose kept blocks still fit within 330 µs RMS. Only two rotations with 10–18 ms kept residuals are now refused, recorded in the [phase 1 plan](plans/lidar-route-slam-phase1-bridge-ego-plan.md) (#1062).
- Decimated motion-export blocks in firing order, as the frame builder appends them. Sorting by recorded time shuffled a packet's blocks whenever channels dropped out, which left the kept azimuth columns unevenly spaced (#1062).

- Wrote the report of the first route exports on hydra: on three archive drives, a seam defect in the azimuth clock timed 0.7% of points one to three rotations early, and unwrapping in firing order brought the median clock residual from 9.4–18 ms to 176–188 µs with every rotation's fit accepted. One rotation of the test drive stays 5.9% off the median period, so the spec's first criterion fails strictly, and the drives need re-exporting under the tightened clock gate before it is read: [report](lidar/operations/route-slam-first-exports-2026-11.md) (#1060).

- Pinned the route SLAM gates and owner decisions at the reconciled defaults of the two oracle runs, at the owner's instruction: the ego track is gated in phase 1 and priors in phase 2, lombard-laguna → columbus-north-point stays untuned with the day-2 chain as the second test, manually placed ends serve only as alias detectors, and velocity leaves the trajectory contract so only velocity.report differentiates: [phase 1](plans/lidar-route-slam-phase1-bridge-ego-plan.md#owner-decisions), [comparison](research/lidar-route-slam-oracle-comparison.md#open-questions) (#1060).

- Clarified the selected follower, leader and projected gap in VV's relationship map, kept competing labels optional, corrected the follower search prompt, and retained exact-frame playback provenance for managed audits after the [Broderick software walkthrough](lidar/operations/broderick-vv-walkthrough-2026-11.md); recorded attached-drive build findings and explicitly uncertain review evidence without claiming physical validation (#1064).

- Bound VV's 3D following overlays to the replay reader's actual recording path and header digest, preserved trail provenance through the recording codec, and retained the frame identity in audits; kept conflicting sources, stale frames and unmatched geometry excluded under the [managed review contract](lidar/operations/following-managed-review.md) (#1065).

## November 16, 2026 - Engineering updates

- Added explicit track-review entry from the street painter, non-restarting run identification for existing replays, and stale-selection clearing between recordings; corrected unknown mesh-coverage wording while retaining real geometry failures (#1050).
- Added fixed-purpose annotation-review preparation with paired foreground recordings, source-bound following evidence and hashed one-minute native review files; retained validation-cohort restrictions and documented the [five-site readiness findings](ui/visualiser/mesh-and-following-readiness-2026-11.md), including unqualified mesh intersections and remaining physical-review gates (#1050).
- Avoided a complete startup decode for foreground recordings whose headers declare no background snapshots; fixed cleanup of failed startup seeks and isolated the live-toggle regression from the operator's running service (#1050).
- Reported the recording's clock and transport state in VRLOG playback status instead of stale PCAP counters (#1050).
- Bounded the offline evidence writer's page cache and enlarged its checkpoint batches to reduce random I/O when capture and evidence share an attached rotating volume (#1050).

- Pinned the requested full Ashbury, Columbus, Bryant and Lombard capture bytes to their existing site cohorts, preserving earlier identities and Lombard's validation role; documented the [source reconciliation and Kirkham review findings](ui/visualiser/mesh-and-following-readiness-2026-11.md) (#1051).
- Recorded tuning-file digests and producer builds in the review preparer's use ledger, with a regression checking the persisted provenance (#1051).

- Deferred offline evidence checkpoints until replay finishes, bounded the SQLite page cache, and refused export when final WAL consolidation fails; preserved frame transactions and documented the unpublished recovery window in the [readiness report](ui/visualiser/mesh-and-following-readiness-2026-11.md) (#1052).
- Tested blocked checkpoints, query failures and failure propagation, alongside the real Kirkham observation-on/off replay equivalence check (#1052).

- Fixed VRLOG loading leaving a site's PCAP producer running: source replacement now waits for replay completion and pending live callbacks, keeps UDP closed during loading, and prevents stale parked watchers or overlapping stop requests from changing the replacement. Added lifecycle and race regressions and recorded the [offline launch and five-site review progress](ui/visualiser/mesh-and-following-readiness-2026-11.md#offline-launch-and-source-handover), preserving genuine mesh and physical-validation limitations (#1053).
- Fixed Runs retaining the previous site’s geometry and hint when opening another site’s recording. A successful load now replaces the site context from its recorded clip binding; unresolved bindings clear the previous reference, and failed loads preserve it (#1053).

- Reviewed the week's roadside LiDAR and safety literature in the [November 16 research briefing](lidar/operations/brief/research-briefing-2026-11-16.md): no definition, threshold or metric changed; a camera conflict-extraction preprint's records already match the behaviour plan's suppression and explainability rules, and its closest-approach TTC, zero by construction at the instant it is evaluated, raised one open question for Section 8.4 (#1055).

## November 15, 2026 - Engineering updates

- Recorded a source-backed first pass on tenet tensions and questions for sequencing refactors, linked to existing decisions and plans, without proposing code changes (#1043).

- Notified the visualiser stream after a clip replay starts successfully, matching file replay so live inspection receives replay metadata; covered exactly-once notification and refusals or failed starts without notification (#1042).
- Recorded source-bound regeneration, matching-recording identity checks, missing lane geometry and slow-client limitations in the [Lombard–Broderick and Columbus–Broadway review](ui/visualiser/following-review-2026-11.md) (#1042).

- Kept an absent exported coast age visibly unavailable in the following inspector instead of displaying a fabricated zero-duration value (#1042).

- Made the local server build destination overridable through `VELOCITY_LOCAL_BIN`, preserving the default path and Makefile version stamps so a review server can be built on an external volume when internal disk space is exhausted (#1042).

- Made directly attached lidar storage the home of required evidence and large working files, revised cleanup guidance and scan recommendations to retain local copies independently of NAS archives, and added regression tests for retention recommendations (#1042).

- Added full-frame, settle-first, and replay-speed controls to the existing clip replay endpoint so regenerated review recordings keep their stored source window and clip/site association in Runs; added pcap-tagged tests for option propagation, publisher refusal, and incompatible multi-capture pacing (#1042).

- Remembered an explicitly selected current accepted alignment scan per site and clip across review runs and app restarts; missing or rejected saved heads require a new selection. Regression tests cover replay run IDs, append-order rejection, persistence and clip isolation (#1042).

- Added exact recording search, visible recording provenance, and a read-only inspector for the existing offline following export, preserving candidate identities, suppression reasons, endpoint uncertainty, and experimental DRAC without new lane calculations; recorded the [two-site readiness review](ui/visualiser/following-review-2026-11.md), including missing lane snapshots and recording/version binding gates (#1042).

- Added a visible Game camera toggle with throttle, steering, brake and exit controls; prevented Gerardus fixture geometry from being loaded as a survey site's roads and explained how to select the real alignment service. See the [visualiser controls](../tools/visualiser-macos/README.md#game-controls-and-test-servers) (#1042).

- Corrected the road preview's placement beside aligned buildings: shifted corridor origins into the prepared reference frame and applied the same inverse sensor pose to drawing, picking, framing and driving, with regression cases for near-half-turn headings, neighbouring origins, load order and nudges; standalone corridors retained their own frame (#1042).

- Added site-specific Generate roads and Regenerate controls, with explicit inferred widths, streamed progress, automatic opening, older-server guidance and stale-result protection; vendored Gerardus's road-generation RPC and capability. See the [visualiser controls](../tools/visualiser-macos/README.md#game-controls-and-test-servers) (#1042).

- Made the visualiser load analysis runs beyond the first page and display the recorded site's label when a run names a located clip; older unassociated runs still need their provenance recovered (#1042).

- Replaced native site menus with searchable popovers that dismiss when the app loses focus, preserved Alignment selections absent from the clip list, and discarded stale preparation responses after site or server changes. Added preparation/generation wire-contract tests and selection/error recovery regressions; see the [endpoint regression checks](ui/visualiser/gerardus-alignment.md#endpoint-and-selection-regression-checks) (#1042).

- Made the inspector's scrolling track list create visible rows lazily, reducing eager layout work as replay accumulates track identities; selection, sorting and measurement calculations are unchanged (#1042).

- Refreshed cached inspector rows immediately when a replay index rewinds, preventing a new site or backward seek from waiting to reach the previous index at low frame rates; tested source resets, large indices and forward-throttle boundaries (#1042).

- Recorded a [VelocityVisualiser workspace audit](ui/visualiser/workspace-ux-audit.md) with the UI flow index, live building and roof checks, panel-space observations, road coverage inconsistencies and challengeable design preferences; kept raw screenshots and local storage snapshots outside Git and separated viewer behaviour from physical geometry validation (#1042).

- Recovered 1,439 historical run-to-clip links and verified four complete settled-first foreground recordings in the main catalogue; reconciled their recorded-pass counters and retained recovery receipts on the local LiDAR volume. The [inventory](ui/visualiser/weekend-focus-recording-inventory.md) distinguishes accepted Gerardus poses from missing alignment dependencies and Kirkham's unresolved scan selection (#1042).

- Restored the four weekend sites' matching Gerardus geometry, scan blobs and source subsets on lidar, retained integrity-checked local databases and backup receipts, and verified all 56 reference-layer streams against their NAS-backed baseline; followed with native geometry, accepted-scan and foreground VRLOG loads for those sites and Ashbury with NAS shares unmounted, recording Ashbury's preview limit, a client restart and Kirkham's persisted scan choice in the [local recovery record](ui/visualiser/gerardus-local-focus-recovery.md) (#1048).

- Fixed point-cloud ownership during streaming fan-out, preventing an early client or rejected queue from releasing pooled coordinates before another client received them; added a failing-before-fix queued-client regression, race checks and malformed-array renderer coverage (#1049).
- Added [source-bound following and experimental DRAC audit records](ui/visualiser/following-audit-workflow.md) with explicit uncertainty, negative-case observations, exact period boundaries and immutable evidence fingerprints; audit import rejects conflicting sources or versions, and review notes remain local rather than qualifying physical measurements (#1049).

## November 14, 2026 - Engineering updates

- Scoped the [unattended harness follow-up](plans/platform-experiment-harness-next-steps.md): bounded campaign selection, candidate executor and evidence gaps, deployment, recovery and publication checks; linked the handoff from the backlog and operations guide. The plan records pending NAS qualification and does not claim a worker deployment or experiment run (#1021).

- Fixed the experiment harness after its first install on arrow-worker: the runner now reads the build version from the Makefile when no `VERSION` file exists, and executors receive the eligibility configuration, so a replay on an assigned capture ran (kirk0, 30 s, 300 frames, 35 confirmed tracks, identical on local disk and on the NAS evidence share); the runbook records the NFS limits, the new `build_root` and `stage_attempts` host settings, and that development replays stay refused until the cohort manifest assigns the capture (#1025).

- Updated the harness deployment files from the first arrow-worker install: the unit now sets the Go toolchain `PATH`, `HOME` and the eligibility variables and writes only under `/var/lib/velocity-harness` and the NAS results directory, the tmpfiles and example host profile use local staging with `stage_attempts` and a local `build_root`, and the checklist records the small `/var`, the missing `/etc/sysusers.d`, the expected NAS `fchmod` failure, the ledger setup and the unassigned S2 cohorts (#1026).

- Drafted revision 2 of the cohort manifest for the owner's review: the 23 first-segment S2 screening sites are assigned (every fourth in capture order, five sites, validation; eighteen development) and the held-out Embarcadero–Folsom site is qualification, each capture pinned by SHA-256; until it merges the eligibility guard keeps refusing S2 development replays, and one zero-byte held-out file was left out of the pins (#1029).

- Corrected the published scene player's mirrored box yaw and added diagonal corner-transform, heading-fallback, and published Embarcadero/Lombard regression cases; documented the [coordinate derivation and validation limits](lidar/operations/scene-player-yaw.md). The change preserves stored box headings and does not establish physical vehicle orientation or correct upstream tracker estimates (#1024).

- Audited [Pandar40P 20 Hz readiness](research/lidar-20hz-readiness.md): distinguished effective observations and scene decimation from live throttling, traced the existing 98 ms budget and incomplete timing coverage, and specified time-window, density, throughput and physical-quality qualification before a proposed 48 ms target. No code, sensor setting or performance capability changed (#1030).

- Specified the [6.35-second SRAC horizon contract](research/srac-steering-demand-maths.md#a-635-second-horizon-on-a-20-hz-evaluation-grid) for predicted and recorded futures separately: 127 future intervals, continuous-time witness upper bounds, coverage and counterfactual assumptions, and offline qualification before real-time scheduling. The findings are mathematical and source-based; no physical or performance capability was claimed (#1023).

- Defined a proposed baseline-relative steering-demand measure, derived crossing and settled-response bounds, and documented uncertainty, terminal support, and solver evidence in the [SRAC maths review](research/srac-steering-demand-maths.md); recorded a [staged validation plan](plans/lidar-srac-research-plan.md), with no implementation or physical validation (#1023).
- Corrected the SRAC witness-cost bound, distinguished body-component acceleration rate from inertial jerk, and restricted analytical clearance certificates to their declared motion model; added corresponding future validation cases (#1023).

- Corrected the public scene player's mirrored box heading, with geometric corner and axis tests covering oblique angles, zero and legacy fallback, and both published turn sequences. The [investigation](lidar/operations/published-scene-yaw-investigation.md) records the deployed bytes, Lombard–Broderick and Embarcadero–Broadway playback times, and focused physical-pose checks for when the capture volume returns; no capture replay or physical validation was performed (#1027).

- Refreshed the indexed web scenes from the checked-in defaults and reviewed their playback with the corrected box transform. The [refresh report](lidar/operations/scene-export-refresh-2026-11.md) records source selection, per-site coverage, registration checks, and the limits of rendered and numerical evidence; raw recordings and review output remained local (#1031).

- Added review-only DRAC arithmetic from supported gap and projected speeds, with explicit applicability outcomes, optional deterministic bounds and regression checks for low speeds, non-closing pairs, ambiguous gaps and numerical extremes. [The registry notes](platform/architecture/metrics-registry.md#experimental-drac-arithmetic) record its assumptions and physical-qualification limits; no production metric was promoted (#1033).

- Added per-corpus capture directories so the experiment harness can resolve Kirk and S2 captures on different host mount layouts; added a portable kirk0 manifest and regression coverage for Linux and macOS paths, legacy bindings and path traversal. Label references and manual experiment prerequisites remain explicit gates (#1032).

- Added the [offline following evidence export](lidar/operations/following-evidence-export.md), retaining complete readable follower timelines, exact projected party speeds, endpoint/path evidence, experimental DRAC and reconciled follower-time accounting under explicit source/site/version context; read-only source snapshots, eligibility decisions and write-once output checks preserve provenance without claiming physical qualification (#1034).

- Preregistered the [current-baseline following evidence campaign](lidar/operations/following-baseline-reproducibility-2026-11.md), with an unchanged checked-in parameter set, same-DB versus raw-replay reproducibility rules, exact exclusion accounting and bounded development-only source selection; execution and physical qualification were pending at this commit (#1037).
- Completed the [Kirk baseline evidence pilot](lidar/operations/following-baseline-reproducibility-2026-11.md): two byte-identical exports reconciled 452.926531 readable follower-seconds and retained explicit exclusions, while raw-repeat summary equality, retained warm-up scope and physical qualification remained distinct (#1037).

- Preregistered the [fixed-prefix development-site following campaign](lidar/operations/following-development-prefixes-2026-11.md) on Columbus at Broadway and Embarcadero at Bryant with unchanged tuning, separate retained/scoring populations and exact regeneration/accounting checks; replay and physical qualification were pending at this commit (#1038).
- Completed both fixed development prefixes: same-DB exports match byte for byte and all follower time reconciles. The report retains per-case suppressions, provenance, raw-repeat scope and the resource-instrumentation limitation; no tracker parameters or physical accuracy claims were adopted (#1038).

- Added scoring-input preflight to harness selection so a missing reference binding or unavailable pack, split, or estimate database skips the experiment before tool builds and replay attempts; shared arm override resolution with the executor and tested dry-run and normal-tick refusal, while leaving frozen-reference validation to the evaluator (#1035).

- Added a Linux worker hygiene tool with a read-only inventory, explicit NAS copies, SHA-256 verification receipts, and a separate guarded removal command; protected active paths and bind aliases, refused repositories and nested filesystems in archives, and planned old worktree retirement only when clean and merged, with local safety tests and an arrow-worker planning check (#1036).

- Replaced the corpus source manifest’s global calibration placeholder with each case’s replay calibration and refused declaration/writer drift; preserved frozen schema-1 evidence without reinterpretation (#1039).

- Bound new replay evidence to canonical start, warm-up and duration with versioned source identities; carried the same window through corpus declarations, recording validation and following exports while preserving legacy identities and capture-level cohort protection (#1040).

- Updated the [weekend evidence plan](plans/lidar-weekend-following-drac-plan.md#november-14-progress-and-remaining-work) and v0.5.2 backlog against merged arithmetic/export, three-source baseline reports, calibration and replay-window identity fixes, scene refresh, worker preflight and cleanup tooling. Distinguished the active fresh-main rerun from completed checks, recorded the scene owner's verified 24-recording archive and running preview, retained manual review and labelled harness acceptance, and kept historical evidence, cohort boundaries and physical-validation limits explicit (#1022).

- Reconciled the [existing weekend plan](plans/lidar-weekend-following-drac-plan.md#november-13-reconciliation-and-task-coverage) against the day's accessible project chats and PRs, recording harness installation and remaining campaign acceptance, validation-cohort restrictions on both review sites, the merged yaw correction and active export/preview work, 20 Hz readiness, SRAC horizon follow-up, real-road review and research-validation deferrals. Preserved the logger's budget and independent work, restored the cohort gate before diagnostic screening, and retained source-specific owners, blockers and completion evidence without launching new runs (#1022).

- Prepared the [facet/headway/DRAC oracle questions](research/lidar-weekend-facets-headway-drac-oracle-brief.md), [answers](research/lidar-weekend-facets-headway-drac-oracle-response.md), and [bounded weekend plan](plans/lidar-weekend-following-drac-plan.md), then scheduled four outcome-based items in v0.5.2: evidence preflight, reproducible site logs, intensive multi-vehicle review, and conditional face/extent attribution. Recorded Lombard at Broderick's incomparable historical opportunity and qualified-time populations, unverified lane/capture access, the shared review-tool/geometry allowance, and physical-validation limits; no logger implementation or experiment was executed (#1022).

- Extended the [existing weekend plan](plans/lidar-weekend-following-drac-plan.md#matched-published-scene-screen) with comparable manual windows at Lombard at Broderick and Embarcadero at Broadway for throughput, visible sides, occlusion, continuity and reviewable gaps. Kept the screen inside the existing review budget, documented approximate export evidence and unavailable raw PCAP access, and recorded skewed boxes as an unresolved independent investigation while leaving SRAC as separately prepared future research (#1022).

- Replaced the weekend oracle brief's app-only chat link with its title and identifier plus a repository plan link, preserving discussion provenance while fixing the dead-link CI check (#1022).

- Verified the [three-source identity rerun](lidar/operations/following-identity-rerun-2026-11.md) on fresh main: per-case calibration and window-bound sources agree, 137,567 observation IDs recompute without provenance mismatches, same-DB exports repeat exactly and interval accounting reconciles; retained companion-calibration requirements and physical-validation limits (#1041).

- Assigned the [concurrent-interaction and nominal offline SRAC workflow](plans/lidar-srac-research-plan.md#v054-scope) to v0.5.4, with joint-scene witness checking, lane-transition evidence, review outputs, and synthetic acceptance; retained independent physical-qualification and production gates (#1044).

## November 13, 2026 - Engineering updates

- Consolidated the October–November braking, TTC, crash-surrogate and behaviour-state evidence into a [research and distribution-logging brief](research/2026-11-12-driving-behaviour-distributions.md), distinguishing physical, behavioural and causal safety validity (#1017).
- Proposed versioned per-passage, episode and encounter distributions with explicit weighting, exposure, censoring and uncertainty; retained canonical report percentiles and the existing following distribution without changing thresholds, implementation or release priorities (#1017).

- Vendored Gerardus's road surface preview contract (layer 17, `RoadSurfaceChunk`, `road_surface_version`) at Gerardus main, regenerated the Go and Swift stubs, and copied the two-site fixture streams and manifest into the visualiser's test resources; the Go build and the gerardus client tests are unchanged (#1018).

- Added a mesh audit to the visualiser's Road pane (inverted, degenerate and overlapping triangles, and height steps at seams against the 5 mm contract limit; clean on the fixture), a corridor list that opens a corridor through exactly the sites Gerardus names (from the unmerged `ListRoadCorridors` call, falling back to probing site bundles), and display-linked redraw with an App Nap guard for the traverse: p95 frame interval went from 23.65 ms to 16.85 ms on the fixture, and the earlier 411 ms maximum was the idle gap before the first frame being counted (#1019).

- Bounded the visualiser's road driving view to a working set: patches draw within 75 m of the eye, the server is asked for the 150 m around it on a worker as the eye moves, and meshes beyond 200 m are dropped to skeletons that keep the route's heights; a route stopped for lack of geometry continues when it arrives, overlays are built off the main actor, and a timed Traverse records frame interval, encode and GPU time, draw calls, resident patches and footprint with the Mac, build, settings and input hashes; a headless ten-minute run at 60 Hz of virtual time on the two-site fixture kept the app's per-frame work near a millisecond and the footprint flat, and a scripted VV_ROAD_AUTOPILOT review takes the screenshots (#1019).

- Added a road-following driving camera to the visualiser's Road pane: routes chain the patches' centreline profiles and bridge junction patches along their mesh, the eye sits at an adjustable height over the mesh height, and the camera pauses, scrubs, takes a chosen arm at a junction, returns to an overhead view, and stops with its reason at missing height, unloaded geometry or an unresolved stacked-deck choice; on Gerardus's fixture it crosses the bend and junction with no step over 0.35 m and no point off the road, and never carries a height over a missing station (#1019).

- Road review now refuses malformed coordinates, detects incomplete streams, discards cancelled and superseded loading windows, and keeps named-corridor filtering through Overhead. Closing or replacing a corridor releases the driving camera; road drawing and picking use the review frame independently of capture alignment. The mesh audit detects crossing triangles and reuses unchanged geometry; duplicate chunks no longer rebuild the driving height index. Regression tests cover these paths (#1019).

- Added a Road pane to the visualiser that lists the prepared sites on the Gerardus connection, opens one corridor through its bundle and the neighbouring bundles with no sensor or recording, draws the road surface in plain or support shading with boundary rings coloured by source (inferred widths dashed), wireframe, centreline, City kerbs and class-2 points, selects a patch by click, and shows its support, residuals and provenance beside the corridor's inventory, gaps and an explicit corridor-not-park note; the bundle-edge crossing is tested in both load orders on Gerardus's two-site fixture, and Gerardus has no corridor-listing call, so corridors are found through site bundles (#1019).

- Added the visualiser's model for Gerardus's road surface preview (layer 17): patches keep support classes, boundary provenance, assessments, stats and the profile, with NaN heights as missing and no triangle on them; a loader asks only when `road_surface_version` is 1, merges neighbouring site bundles into one frame, dedupes by `patch_id`, and handles an absent layer, a truncated stream, cancellation and late responses, tested against Gerardus's committed two-site fixture (#1019).

## November 11, 2026 - Engineering updates

- Replaced shared devlog edits with per-PR fragments and a twice-weekly consolidation PR, preserving reviewed journal wording, report links, and UTC merge attribution while avoiding feature-branch conflicts (#1013).

## November 10, 2026 - Experiment review: the body and the motion model after the November fixes

- Planned [one-hour labelling](plans/lidar-one-hour-labelling-plan.md) for label0001, at the owner's direction (no external model; the person drives and validates): fixed zones said once for every frame, a ground surface and road-user space from the pinned Gerardus record for embarcadero-folsom, road users as bodies carried between keyframes with membership by box, a precedence resolver, review by exception with an audit sample, an optional local scorer on the classifier plan's transparent tiers, and a timed kirk0 trial before the held-out window. The [model-assisted review exploration](plans/lidar-model-assisted-review-exploration.md) stays parked and points to it (#1008).
- {claude/offline-docs-asset-plan} Proposed shipping the offline docs as one versioned zip beside the binary instead of embedding the site in each architecture's binary ([plan](plans/deploy-offline-docs-asset-plan.md)): measured the site at 170 MB (about 130 MB of it a sidebar repeated on every page), 45 MB with the tree rendered once and 22 MB zipped, against a 266 MB dev binary; the server would serve straight from the zip, and upgrade, image and `release.json` would carry it. No code changed
- {claude/docs-commit-time-stamp} Stamped the offline docs footer with HEAD's committer date (`COMMIT_TIME`, shown as `committed …`) instead of the wall-clock `BUILD_TIME`, so two builds of one commit embed identical docs: two `make build-docs-offline` runs 65 s apart produced the same 1,010 files byte for byte, where before the footer's time made every page, and so the binary, differ between CI runs
- {claude/docs-tree-client-side} Rendered the offline docs sidebar tree once, to `assets/docs-tree.html`, instead of into every page: `assets/docs-tree.js` loads it into each page's empty `<nav data-doc-tree-src>`, marks the current page, opens its folders and keeps the reader's saved open state (folders opened only because the reader was on a page inside them are no longer saved); the embedded site fell from 180 MB to 46 MB, the Eleventy build from 26 s to 9 s and `make build-docs-offline` from 53 s to 16 s on warm builds, and the local binary from about 266 MB to 129 MB. The offline link check, the embedded-server verifier and the 404 spider follow the placeholder to the tree file and check its links, and `verify-docs-offline-build.sh` fails if a page carries the tree inline again. Without JavaScript the breadcrumbs and folder index pages still navigate
- {claude/docs-ci-split-static-build} Stopped docs-only PRs running Static build CI (~10 min: two cold cgo cross-compiles, an emulated ARM64 VM boot, the golden pcap test): `docs/`, `data/`, `*.md`, `docs_html/` and docs-only scripts left its `pull_request` paths, `assets.go` and the embedded default configs joined them, and `main` pushes stay unfiltered. Offline docs CI now covers the two docs checks it carried: `make test-docs-offline-routes` (a pure-Go test in `internal/docsite`, gated on `VELOCITY_DOCS_SITE_DIR`, that serves all 757 generated pages through the embedded `/docs/` handler and checks 769 internal links under `verify-embedded-docs-server.py`'s rules, ~20 s cold) and `make check-docs-embed-context` (a new `embed-check` stage of `image/Dockerfile.static-build` that runs the manifest check against the Docker context with a bind mount, compiling nothing)
- {offline-experiment-harness} Built the v0.5.2 mechanical experiment harness with checked-in input pins, stamped tools, synced attempt state, capped retries and restart recovery; added compatible-spec skips, manual closures, bounded notes and their CI guard, optional Git sync and App publication, and arrow-worker deployment files ([runbook](platform/operations/experiment-harness.md)); NAS installation and the week-long soak remain pending

- {claude/serene-bardeen-16jxue} Built `velocity_prior_init_7p5_gated_shadow` (`TrackerConfig.VelocityPriorShadowRefusal`: the gated birth prior, but a birth in a confirmed track's shadow takes the shipped velocity variance) and screened it on kirk0 and l5est0009's six lot-drawn segments under l5est0009's rule and l5est0010's falsifier unchanged ([report](lidar/operations/velocity-prior-shadow-2026-11.md)): the refusal touched 37 % to 71 % of births, so the first second's along z RMS falls only from 2.24 to 1.53 (V1 passes by 1.7 points, V2 passes) and kirk0 passes V4 (HOTA p5 −0.0008, switches p95 0); columbus-broadway's fast track and 1st-mission's p98 rise go, but franklin-mcallister still writes 33 rows over 15 m/s and fulton-divisadero's p98 rises by 0.70 (V3 fails on two), and duplicate pairs still rise on all six (V5 fails); the falsifier does not hold. Not named; nothing adopted
- {claude/serene-bardeen-16jxue} Built `velocity_prior_init_7p5_gated` (`TrackerConfig.VelocityPriorGated`: the (7.5 m/s)² birth velocity variance in the Kalman update, a tentative track gated and costed with the covariance it would hold under the shipped prior) and screened it on kirk0 and l5est0009's six lot-drawn segments under l5est0009's rule unchanged ([report](lidar/operations/velocity-prior-gated-2026-11.md)): the first second's along z RMS falls from 2.24 to 0.79 (V1, V2 pass) and brief tracks, clutter and kirk0's extra switches go, but duplicate pairs still rise on all six segments, p98 or rows over 15 m/s still fail V3 on four, and kirk0's bootstrap fails all three V4 bars (HOTA p5 −0.0085, IDF1 −0.0237, switches p95 +24); the falsifier holds, so the cost is in the update, not the gate. Not named; nothing adopted
- {claude/serene-bardeen-16jxue} Built `velocity_prior_init_7p5` (`TrackerConfig.VelocityPriorInit`: birth velocity zero with variance (7.5 m/s)² per axis instead of 1 m²/s²) and screened it on kirk0 and the first segments of six sites drawn by lot under l5est0009's predeclared rule ([report](lidar/operations/velocity-prior-init-2026-11.md)): the first second's one-step along z RMS falls from 2.24 to 0.80 and nothing after it worsens (V1, V2 pass), but the widened newborn gate lets fragments and sparse clusters confirm, so rows over 15 m/s appear or p98 rises over 0.5 m/s on four segments (V3), kirk0's switches rise 90 to 117 with HOTA and IDF1 5th percentiles −0.017 and −0.038 (V4), and duplicate pairs rise on all six segments (V5). Not named; nothing adopted
- {claude/serene-bardeen-16jxue} Read track-conditioned joining (`fragment_join_track_membership` on the motion join's set) on kirk0 and l5id0024's lot-drawn segments of columbus-north-point and lombard-broderick under l4clus0012's predeclared rule ([report](lidar/operations/fragment-join-membership-lot-2026-11.md)), after adding `lidar_merge_read.py`, an inferred-merge read with `a0` against itself as the floor: kirk0's identity holds (M1, HOTA 5th percentile −0.0002, IDF1 +0.0004, l5id0019's 0.4323 / 0.4769 / 90 / 42); noise costs only at lombard-broderick's second segment, by duplicate share (M2 holds); lombard-broderick's first segment's credited peak count rises 6.6 %, 15 vehicles carried in a second track against 15 credited (M3 fails); inferred merges run 17, 18, 26 and 12 against a floor of 17, 15, 18 and 9 (M4 fails), most of the excess one-frame contacts or queue pairs held by more tracks, one a 3.6 m box over two vehicles. Not named for label0003's window; nothing adopted
- {claude/serene-bardeen-16jxue} Built and read `solid_body_extent_profile_anchored`, geom0019's occupancy profile with its grid held to the body (the centre's move that goes with the extent state taken back) and its axis the published box's heading filter, against [geom0020](../data/experiments/geom/geom0020.md)'s rule on kirk0 and the first segments of ashbury-downey and haight-divisadero ([report](lidar/operations/extent-profile-anchored-2026-11.md)): the existing arms reproduced geom0019's rows and no arm changed a track; on the box's heading the profile was admitted on all 22 reviewed poses and on 54 % of kirk0's frames (P0 holds), and it held truck 2 at 9.9 m across the extent state's jump at 77.4 s where geom0019's read 12.3 m; P1 fails because truck 2's first four poses see one end (rear censored, median error 5.33 m) and truck 1 reads 0.47 m long, P2 fails on car 8's length (0.54 m), P3 fails as cars at speed grow at the front (10 of 18 and 10 of 19 tracks shorten after lock-on), and P4 holds more withheld returns than the solid body's own extent but at 1.25 and 1.48 times its area. Nothing adopted
- {claude/serene-bardeen-16jxue} Read `likelihood-birth` (`likelihood_cost` with `robust_birth_gate`) on kirk0 and on the first two five-minute segments of columbus-north-point and lombard-broderick, drawn by lot, under l5id0024's predeclared rule ([report](lidar/operations/likelihood-birth-gate-lot-2026-11.md)), after adding `--moving peak` and a footprint join table to `lidar_figure_sensitivity.py`: kirk0 keeps l5id0023's identity gain (L1, HOTA 5th percentile +0.0032, IDF1 +0.0055); brief tracks rise on all four segments (+4, +5, +25, +37) and one lasting mover is lost at lombard-broderick (L2 fails); the credited peak count rises 8.1 % at lombard-broderick's second segment, where the candidate splits or doubles 15 vehicles the defaults keep whole (L3 fails). Duplicate pair-frames fall 60 %. Not named for label0003's spans; nothing adopted
- {claude/serene-bardeen-16jxue} Built and read `solid_body_extent_profile`, a default-off shadow of the solid body with two one-dimensional log-odds occupancy grids along and across its believed axis (Schäfer et al. 2026, D-28), against [geom0019](../data/experiments/geom/geom0019.md)'s rule on kirk0 and the first segments of ashbury-downey and haight-divisadero ([report](lidar/operations/extent-occupancy-profile-2026-11.md)): the three existing arms reproduced geom0018's rows and no arm changed a track; the profile was admitted on none of truck 1's or car 8's reviewed poses and on one of truck 2's (9.50 m against 9.63 m, every end observed), shortened after lock-on on 7 of 15 ashbury-downey tracks and held 95 to 97 % of withheld returns against the box's 100 %, so P1 to P4 all fail; its origin, the solid body's centre, moves with the extent state and the grid reads that as length. Nothing adopted
- {claude/serene-bardeen-16jxue} Let `robust_birth_gate` qualify `likelihood_cost` as well as the robust cost, and screened the gate under both costs and with tentative priority on kirk0 and the first two five-minute segments of ashbury-downey and haight-divisadero under l5id0023's predeclared rule ([report](lidar/operations/likelihood-birth-gate-placements-2026-11.md)): every arm keeps kirk0's identity gain (K1; plain and robust give the same bootstrap, HOTA 5th percentile +0.0032, 6 switches), the robust form costs clutter on three segments (K2), and every form moves a segment's moving count by more than 5 % (K3), at haight-divisadero's second through a slow walker carried in one track whose median speed falls under the moving test, so no arm is named and label0003's spans are not read.
- {claude/serene-bardeen-16jxue} Held out the relative settling criterion `settling_relative_0075` on the 22 second segments of `d2-second-segment` under l3bg0030's fixed rule ([report](lidar/operations/settling-relative-heldout-2026-11.md)): 17 of 22 converge before the 30 s ceiling (18 needed), two at the first measured check (none allowed), so it fails and no default changed; kirk0 scores as the ceiling (HOTA 0.3921) because its ratio never reaches 0.075, kirk1 was not read, and 6 of 22 sites run 1.5 × or more spurious clusters a frame after the settle under either arm; added `BackgroundManager.SettledAfter` and `lidar-state-estimation-baseline -spurious-clusters`
- {claude/serene-bardeen-16jxue} Reviewed the fifteen experiments answered November 5 to 9 for the body and the motion model ([review](lidar/operations/experiment-review-2026-11-10.md)): the likelihood association cost with the fragment birth gate replaces the overlap end as the identity candidate (kirk0 switches 90 to 6, in sample), the extent state is the weakest link (solid-body centre a median 1.03 m from kirk0's reviewed poses against the published box's 0.19 m), and of ten options tried at one or two settings three are worth another value. Proposed three specs with their rules: [l5id0023](../data/experiments/l5id/l5id0023.md) (the likelihood cost off kirk0, then label0003's spans), [l5est0007](../data/experiments/l5est/l5est0007.md) (G-EST-1 restated and read label-free on the corpus, with the velocity process noise at three values) and [geom0019](../data/experiments/geom/geom0019.md) (a body-frame occupancy profile as the extent estimator, after Schäfer et al. 2026 and D-28). No measurement was run and no default changed
- {claude/serene-bardeen-16jxue} Restated G-EST-1's criterion 2 (along-track over-dispersion first, then the partial correlation of `z_along²` with acceleration, with strata, Punzo jerk checks and a turning share) and read it label-free on the 23 first segments with the velocity process noise at 0.2, 0.4 and 0.8 ([report](lidar/operations/gest1-corpus-read-2026-11.md)): 4,117 confirmed moving tracks with residuals against M0's 5,000, so the read decides nothing and the second segments are named for it. The medoid's one-step along z RMS is 1.073 (7.0 % beyond 1.96) and across 0.39, but half the along tail is in the first second of each track (RMS 2.52) and the rest reads 0.85; neither looser process noise passes M3, and offline CA and the IMM miss criterion 4. kirk0's tracked figures reproduce; its face figures moved with a change on main after l5est0005. No default changed
- {claude/serene-bardeen-16jxue} Read l5est0007's first-second split as a rule on the 22 held-out second segments of `d2-second-segment`, after adding a track-age split at 1 s with a whole-track bootstrap per half to the G-EST-1 read ([report](lidar/operations/gest1-second-segments-2026-11.md)): the 45 segments pooled hold 8,426 confirmed moving tracks with residuals (N0 met); on the second segments the medoid's one-step along z RMS is 2.42 at track age 1 s or less (5th to 95th 2.39 to 2.45) and 0.85 after it (0.84 to 0.86), so N1 holds and the along-track excess is a track-start effect, a signed lag (young z mean +1.89); after 1 s the faces' acceleration correlation is under N2's bar (5th percentile 0.07). CA and the IMM stay offline and initialisation is the next increment. No default changed
- {ci/static-build-go-cache} Persisted the static build's Go build cache between CI runs: each job's fresh buildx builder compiled both arches cold, because the layer cache does not carry BuildKit cache mounts. The build stage's cache mount now starts from a `go-build-seed` stage, empty by default so local `make build-radar-static` behaves as before, and seeded in CI from a cache restored by actions/cache (`GO_BUILD_CACHE_FROM`, exported through `GO_BUILD_CACHE_TO`); only main pushes and manual runs save, at most once a day per key. On two manual runs of one commit, the Go compile fell from 184 s to 38 s, the build step from 229 s to 76 s and the job from 9.4 to 5.9 minutes, for a 261 MB compressed entry (1.3 GB unpacked); the rebuild check passed on both. Their binaries differ only in the embedded docs' wall-clock `built` stamp (the Makefile's `BUILD_TIME`), which already varied between runs
- {ci/static-build-native-arm64} Split Static build CI by arch so each builds natively in parallel, amd64 on `ubuntu-latest` and arm64 on `ubuntu-24.04-arm`, with no qemu-user. The ARM64 full-system gate (systemd capabilities, live capture as the `velocity` user, API and database persistence, offline upgrade and rollback) runs on pull requests on the arm64 runner's own kernel through `test-static-arm64-vm.sh --host`, in 8 s against ~100 s for the TCG-emulated Debian VM; the VM gate still runs, as its own job, on `main` pushes, manual runs and release builds, since the runner's Ubuntu 24.04 userland and preinstalled tools are not the stock Debian 12 a Pi runs. The runners have no `/dev/kvm`, so the VM could not have been accelerated there. Over three manual runs a warm pull request fell from ~5.9 to ~4.0 minutes (amd64 3.9, arm64 3.3) and a `main` push stayed ~6.2 with the VM gate. The builds now use setup-buildx's container builder, which the arm64 runner's Docker 28 needs to export a layer cache; caches are keyed by runner and built arch (layers ~450 MB, Go ~130 MB per arch), and pull requests restore the layer cache without saving one, as they already did for the Go cache

## November 9, 2026 - Weekly research briefing, the November fixes benchmarked and the ranked fixes built

- Added default-off `box_extent_measured_length`, a qualifier on `box_extent_solid_body` ([report](lidar/operations/box-extent-measured-length-kirk0-2026-11.md)): the published box takes a dimension from the solid body's extent state only once both opposed faces have updated it, or a span bound has moved the length, so the width a single sensor sees from one side stays the box's own; under geom0017 on kirk0 car 8's centre error returned from 0.29 to `a0`'s 0.04 m and the median vehicle width fell from 2.53 to 2.01 m with identity held, but the 22-pose median was 0.195 m against `a0`'s 0.190 m, so G1 failed by 0.005 m and both stay off (#998)
- Added default-off `solid_body_extent_accrual` ([report](lidar/operations/extent-bound-accrual-kirk0-2026-11.md)): probe replays showed kirk0 truck 2's 6.24 m before #989 was an overshoot from bounds taken below 2 m/s along a face axis 40 to 50° off the course, not evidence, and that no bound is admitted on its six reviewed poses; the option keeps the largest bound three admitted frames reached and widens each bound's window of axes with the axis's uncertainty, which corrected both trucks' widths and cut the solid-body median centre error from 1.03 to 0.77 m but failed geom0018 on truck 2's length (4.83 m), floor rows and the published box; nothing adopted (#1002)
- Located `near_edge_track`'s identity loss on kirk0 under l5id0022 ([report](lidar/operations/near-edge-identity-kirk0-2026-11.md)): no control recovered it, and the plausibility check before the face gate compared a long body's medoid with its centre against 3 m, so the body's own cluster seeded a second track (35 of 183 births); default-off `near_edge_track_common_gate` bounds the medoid's distance outside the predicted body instead, taking vehicle tracks from 66 to 44 and duplicate pairs from 23 to 16, but fails the rule, and a diagnostic rescore put the loss in association accuracy, not detection (#1000)
- Added default-off `artefact_birth_gate` and `artefact_absorb` under l6cls0005 ([report](lidar/operations/artefact-birth-gate-kirk0-2026-11.md)), with false-negative percentiles and per-object scores in the per-frame bootstrap: the gate held a distant pedestrian that looks like an artefact at birth and failed four clauses, and absorb kept every reviewed object and stationary road user and cut fragments of movers from 3 to 1 but left 8 artefacts against a target of 3, since most of kirk0's are neither young nor static; nothing adopted (#999)
- Guarded default-off `two_point_velocity_init` ([report](lidar/operations/two-point-init-guards-2026-11.md)): the speeds it invented were reflections, thin clusters on a car's bearing at 1.6 to 3 times its range moving at that multiple of its speed, which the shipped tracker never confirms and the pair initialised exactly; a shadow guard declines a pair whose second measurement lies behind a confirmed track and a slack guard widens the velocity covariance by the change in visible extent, so under l5est0006 the p98 change is −0.001 m/s at kirk0 and +0.405 m/s at ashbury-downey, switches are unchanged and the 20 m/s synthetic vehicle stays one track; kept off (#997)
- Added default-off `robust_birth_gate` for the robust likelihood cost ([report](lidar/operations/robust-birth-gate-kirk0-2026-11.md)): a fragment the fragment guard refuses a confirmed track, inside that track's grown box, seeds no track; under l5id0021 on kirk0 the robust cost keeps its identity gain over `a0` (HOTA and IDF1 5th percentiles +0.0032 and +0.0055, switches 90 to 6) with brief tracks and clutter back to 14 and 16 against `a0`'s 12 and 15; in-sample, nothing adopted (#1001)
- Fixed `solid_body_shared_orientation`'s duplicates ([report](lidar/operations/shared-orientation-duplicates-2026-11.md)): with `box_extent_solid_body` the box's test of the body's axis read the shared heading, which is the box's own, so it refused nothing and the changed boxes reached later clusters through the L3 track guard; the test now reads the body's own axis (old behaviour under `box_extent_shared_axis`), kirk0's duplicate pair-frames return from 527 to 445, and the heading NIS read at other axis scales showed the scale is not the main miscalibration (#996)
- Read default-off `fragment_join_track_membership` on six placements' first segments under l4clus0011 ([report](lidar/operations/w3-join-membership-corpus-merge-reference-2026-11.md)), with a new label-free merge reference (`lidar-box-eval -join-records`, `scripts/lidar_join_merge_reference.py`): spurious clusters a frame fell at all six sites, 7.3 % pooled against the join alone's 3.6 %, but duplicate pairs per hundred rose at two sites and two-track joins rose from 4 to 14, five of them joining a second classed track; oversize joins were all long bodies within their own boxes; it does not pass, and the option stays default-off (#1003)
- Benchmarked the seven default-off options landed November 6 to 8 under l5id0019's predeclared rule, on kirk0's reconstructed labels and on the first two five-minute segments of ashbury-downey and haight-divisadero ([report](lidar/operations/tracking-geometry-fixes-benchmark-2026-11.md)): the robust likelihood cost took kirk0's switches from 90 to 6 with every identity interval keeping its sign and halved duplicates over five cases, but raised clutter at four; track-conditioned joining lowered spurious clusters at every case (−6.2 % pooled); two-point initialisation raised the scored rows' p98 by 5 to 18 m/s; the near-edge tracked filter lost identity and raised duplicates everywhere; covariance hygiene and the face-state shadow were no-ops; a bisect put a 1.6 m loss in truck 2's solid-body length on #989; and `pcap-split` was found to write the whole capture when given a window. Nothing adopted (#994)
- Ran the weekly research briefing for November 2 to 9: a structured review of surrogate safety measures from roadside sensing (Salah, Li and Wang, arXiv 2611.04988), read in full, agrees with the behaviour plan's interaction-type rule and PET gates and is adopted as a reference, its 6 s PET and 1.15 s TTC values held out of Section 5.1 as secondary with two open questions; two UrbanTwin roadside LiDAR challenge reports confirm the L1 zero-distance skip and the state plan's visible-surface bias; no definition, threshold or metric changed ([briefing](lidar/operations/brief/research-briefing-2026-11-09.md)) (#995)

## November 8, 2026 - Maths review of face state estimation and CV/CA tracking, lane review across the city, LiDAR workflow audit

- Split the replayeval race tests into a third CI shard, `replay-c` (observation frames and tap, likelihood costs, fragment-join membership), after replay-b hit its 25-minute `-timeout` on #986 at 26.8 minutes; `scripts/go-test-shard.sh --check` now proves the test partition under both builds, and the three shards ran 9.8 to 16.4 minutes (#985, #986)
- Fixed main after #989 and #984 combined: two of the box digest test's through-truck passes apply span bounds under the extent state and moved with #989's projection, shown by identical digests on both trees with bounds off and with #989's floor at zero (#991)
- Fixed two extent-state defects ([state plan §9.2.4](plans/lidar-state-estimation-plan.md)): a span bound is now an inequality projection rather than a moment-matched truncation, which had ratcheted the half-length to 2.457 m against a true 2.25 m on a synthetic pass (now 2.262 m, departure error 0.190 to 0.006 m), and a 0.10 m floor keeps each half-extent positive, removing kirk0's three zero-length rows (#989)
- Ran G-EST-1 on face-referenced residuals as kirk0 screen l5est0005 ([report](lidar/operations/gest1-face-state-kirk0-2026-11.md)): a face-innovation record, a whole-chain RTS acceleration and `lidar-state-estimation-baseline -gest1-report`; NIS correlated with acceleration on both measurements (partial r 0.216 medoid, 0.172 faces) but neither filter was over-dispersed (mean NIS per degree of freedom 0.43 and 0.24 to 0.33), so there is no evidence for CA; the review's prediction that the correlation was centroid sliding was not supported, and the faces showed a 4.06 m along-track p99 tail to find before a corpus read (#987)
- Scored motion-supported fragment joining on kirk0's labels under l4clus0010 ([report](lidar/operations/w3-truck-membership-extent-kirk0-2026-11.md)): the join left truck fragmentation at 19.4 % against 21.2 % and length error unchanged, so the rule named track-conditioned membership; the new default-off `fragment_join_track_membership` widens each join footprint by two standard deviations of the body's position and took fragmented truck instants to 15.5 % and truck length error from 0.82 to 0.50 m with identity held, short of the 0.5 m length bar (#986)
- Added default-off `solid_body_shared_orientation`: the solid body's heading and variance come from the box model's heading filter, with a per-update heading NIS; on kirk0 body-centre frames over 10° from the box fell from 3,922 to 834, and the heading NIS (median 0.098 against a calibrated 0.455) showed the variance too wide (#985)
- Added default-off `box_extent_solid_body`: the published box takes its length and width from the solid body's extent state, keeping the frame's span as a floor and its own containment placement; a synthetic 10 m truck seen 3 m at a time reached 8.98 m against the shipped 3.80 m, and on kirk0 the option changes tracking through the L3 track guard, so it needs identity scoring (#984)
- Added a shared Gaussian and Student-t likelihood package used by the offline IMM and default-off `robust_likelihood_cost`, which ranks gated pairs by the Student-t negative log-likelihood with the d² gate unchanged; one 10σ outlier no longer swaps two identities, and with `near_edge_track` the body-centre and medoid likelihoods are over different measurements, so that pairing stays unproven (#983)
- Carried the solid body's extent state on the tracked path and published the joint 6×6 covariance, stored under state model `cv_cartesian_extent_v1` with no schema change, with a correlated bumper bound (0.138 m joint against 0.628 m independent after its own face); on kirk0 the face-stable p99 rose from 0.072 to 0.150 m, so the arm is not yet better (#982)
- Declared how a facet pose proposal's worst-case bounds become measurements (σ = b/√3 by default, no sigma for an unresolved direction), added the placement residual (normal residual plus half the extent shortfall) to the near-face evaluator, and proposed geom0016 to restate the F0 attribution gate on it, its held-out read waiting on label0001's masks (#981)
- Fixed the LiDAR Sweeps page falling to the 500 page with Svelte's `each_key_duplicate` on a sweep over more than two parameters: the heatmaps draw the first two numeric parameters, so every combination sharing that pair made its own cell under the same key (sweep `58fad710`, 155 combinations over 5 parameters, gave 9 pairs with up to 18 runs each). `buildHeatmap` now merges entries that share a pair into one cell holding the mean of their values, a missing metric left out of the mean, and the cell's tooltip says how many runs it averages (#979)
- Grouped the macOS run browser by clip (gaps G15 and G16): a header per clip with its name and, when the clip has a location, its site cell from the located clips list, "No clip" last, the Clip column dropped, and consecutive runs on the same capture with the same `params_hash`, `config_hash` (the build), status and recording folded under "+ N more, identical parameters", a fold holding the open run kept open (on the latest 50 development runs, none with a clip, 50 rows become 46); the Annotation window is titled "Annotation: <clip> · <pack>", the run ID standing in when the run has no clip. No "Awaiting review" filter and no "window i of n": the app reads neither the derived pack status nor a clip job's windows, so neither is shown rather than guessed (#978)
- Registered the `velocityreport://` URL scheme in the macOS visualiser (gaps G29 and the macOS half of G28): `velocityreport://run/<run_id>?frame=<n>` loads the run as the run browser's Open does, asking the server for a run older than the latest 50, and pauses on VRLOG frame index n (the frame on screen; the playback status's `current_frame` is one past it while paused); a missing frame opens at the start, a frame past the end shows the last and says so, and a malformed link, an unknown run or the reserved `pack` form shows a message instead of changing anything. Checked end to end with `open` against a scratch server on a database clone; the web Tracks button is #977 (#976)
- Made Captures make clips from selected periods (audit gaps G18 and G20): a session's static period chips toggle, motion chips no longer select anything, and a composer says how many clips it will make ("Make 2 clips from 3 periods"), one per selected static period or per run of adjacent static periods, never spanning motion; each clip starts at the later of its period's start and its first capture and ends at its period's end, so it cannot replay the motion after it, and a capture that overlaps the period without a probe refuses the clip; its description is prefilled from the site (the session's name, else its capture folder), its capture-clock times and duration, naming no period label, since a fresh motion pass renumbers them; a planned clip whose window overlaps an existing clip, whatever period it was cut from, says so with a link; and the made clips are linked. Open in form loads one planned clip into the capture form for a location, publishing or a trim of its own. The Clips page's New Clip form, a typed capture path, is replaced by a link to Captures; Scan PCAP Folder stays. Previously a period chip loaded that one period into the capture form, and the form already made one clip with its link (#975)
- Made Tracks name the run's clip and open the run in the macOS visualiser (audit gaps G12 and G28, run form): a run replayed from a clip shows the clip as a link with Change, the run picker offers only that clip's runs (date, tracks and digest), and "None (Historical)" is offered only before a run is chosen or for a run no clip covers, whose picker now shows the runs no clip covers instead of being hidden; Open in visualiser opens `velocityreport://run/<run_id>?frame=<n>` with the URL shown beside it, where n is the run's VRLOG record index of the frame on screen, background snapshots included, as the visualiser counts. `GET /api/lidar/runs/{run_id}/vrlog-frame?at_ns=` names it from the recording's index: the latest record at or before the instant, within the recording's own time span, stepping past background snapshots (which a replay stamps with the wall clock or with a rotation's time) and reading a record only when its place in the order is ambiguous. The page asks once the clock has rested for 600 ms, keeps only the latest answer, and says whether a run has no recording or the lookup failed; a run without a frame links without one and opens at its start. The scheme, `velocityreport://`, chosen by the owner on November 7, is recorded as decided in both LiDAR UI workflow plans. The macOS half, registering the scheme, is a separate PR (#977)
- Grouped the Runs page by clip (audit gaps G7 and G8): one block per clip headed by its name, site, recommended digest, run count and a link to the clip, with runs no clip covers last; a sweep's runs fold under one sweep row linking to the Sweeps page, which now opens a sweep from `?id=`, fetching one older than its list; consecutive runs of the same capture, frame mode, digest, status, build, config, frame span and track count fold into one row with "+ N more, identical"; and each digest, at eight hex digits, reads "= recommended" or names the recommended keys the run differs on, compared after flattening both sets to canonical keys, since a run's digest hashes its effective set and the clip's its requested one and so never match; the run panel lists every differing key with both values. With `sweeps=1` the runs list and one run carry a derived `sweep_id` and `sweep_mode`, read from the run IDs a stored sweep's results, checkpoint results and HINT round reference runs name; the clips list carries a located clip's `site_id` and `site_label`; recording the sweep on the run would replace the scan (#974)
- Fixed HINT's reference run, which had swept the live sensor since the D-31 rename: `hintRunCreator` sent data source `"pcap"`, the runner replays only `"capture"`, so no analysis run started and every HINT round failed with "reference run completed without run ID". It now sends `"capture"`, and the clip flows from the HINT request through `ReferenceRunCreator.CreateSweepRun` (now taking a `sweep.ReferenceRun`) and the sweep request to the replay, so the run that becomes the clip's `reference_run_id` names the clip in `lidar_runs.clip_id`; the error now says why when the runner recorded one. The same stale value in `config/sweep-overnight-10h.json` and `config/sweep-velocity-jitter-10h.json` is corrected. The clip plumbing is #972's, and the reference run now passes #972's clip check, so HINT refuses a clip that spans several capture files as a plain sweep does (#980).
- Made a server restart suspend a checkpointed auto-tune instead of failing it (G11, restart half, of the [LiDAR workflow audit](plans/lidar-ui-workflow-audit-plan.md)): the auto-tuner now records a checkpoint (next round, narrowed bounds, results so far, request) at each round boundary while the sweep stays running, and `RecoverOrphanedSweeps` suspends a running sweep that has one, so the existing Resume replays only the round in progress; a sweep without a checkpoint (manual sweeps, or an auto-tune still in its first round) fails with "incomplete: server restarted" as before. The checkpoint also keeps the finished rounds' summaries, so a resumed tune recommends the best of every round rather than only those it ran; a resume whose first round cannot run stays suspended instead of failing; and runs left `running` by a restart are failed at startup, though the interrupted round's finished runs are written again on resume. Until now only Suspend wrote a checkpoint, and it marked the sweep suspended in the same update, so no running sweep ever had one (#973)
- Made sweep runs record their clip (G6 of the [LiDAR workflow audit](plans/lidar-ui-workflow-audit-plan.md)): a sweep request takes `clip_id`, the runner passes it through `PCAPReplayConfig` to the in-process replay, and auto-tune rounds pass on their request's clip, so every run a sweep starts names its clip in `lidar_runs.clip_id` exactly as a clip replay's run does; a sweep with no clip still leaves it null. A capture sweep that names a clip is refused at start unless the clip exists, has one capture file and the sweep replays that file over the clip's window, so an unknown clip no longer completes a sweep with no results and a multi-file clip's runs no longer claim a clip they replayed only part of. Sweeps run over HTTP (`ClientBackend`) still send no clip, and HINT's reference run does not record one (#972)
- Drew label0001's and label0003's held-out window: the random draw may now choose a held-out window at 180 s as well as 10 s (`HeldOutRandomWindowSeconds`, the `random_180s` selector, every other parameter at its default, `annotation-clip` reading the same rule), and on the whole embarcadero-folsom capture it chose 575 to 755 s; the pack is labelled blind, and the draw report and clip are outside the checkout ([draw](../data/experiments/label/label0003.md#the-draw-select-step-november-8-2026)) (#971)
- Audited both apps against the October LiDAR workflow design from twelve screens captured on November 8 and planned the design's four later changes ([plan](plans/lidar-ui-workflow-audit-plan.md)): of the twelve original changes one is done, five partial and six not started, and every gap now names the backlog item or decision that covers it; the handoff's writable `packs` table, `PATCH` from macOS, four-digit hash, radar `site_id`, Windows page, sweep scheduler and web review page are not adopted, restating the UI workflow plan and the owner's rule that macOS is the one annotation and grading instrument; new items are a view record both apps open, Tracks as one viewer, a derived task feed on the City view and a visible, sealed held-out role; the first six implementation PRs are ranked (sweep runs record their clip, suspend on restart, runs grouped by clip, clips from periods, the URL scheme, the macOS run browser). Draft, unscheduled; nothing built (#967)
- Renamed the Segments page to Windows (T1 of the November LiDAR workflow handoff): `/app/lidar/windows`, with `/lidar/segments` redirecting and keeping its query, a `?run=` link that opens the page on one run, and the LiDAR nav reordered to Status, Captures, Clips, Runs, Windows, Tracks, Labelling, Sweeps with Site viewer, Regions and Debug in a new Sensor group. The UI workflow plan's earlier decision to fold the page into Clips is reversed (#965)
- Built the Windows half of held-out packs (T16): the Held-out role offers only the random selector and shows its draw and seed, a held-out table gives each window's state (§3.2 colours) and progress from the labelling workspace, lists held-out windows already chosen on the run by other selectors, binds a labelling plan to a window and links each window to the Labelling page for review and freezing. The server still accepts following and moving-traffic held-out windows; a Review page with proposal crops and a per-window freeze is not built (#965)
- Added five default-off solid-body options from the review: extents carried in the state so a face measures the centre plus the half-extent, a censored extent posterior that does not narrow with frame count, the current span as a lower bound, heading variance in each face's noise and anisotropic re-reference bias, each with a replay name and `solid_body_face_state` for all five; on a synthetic pass seeded 1.4 m short the departure centre error fell from 0.71 to 0.05 m and the half-length converged to 2.21 m of 2.25; not yet scored on labels (#970)
- Added default-off L5 options `two_point_velocity_init`, `consistent_covariance_cap` and `consistent_speed_clamp`: velocity from the first two measurements, a covariance cap that scales rows and columns, and the speed limit as a one-sided Gaussian truncation; in a noise-free scene the shipped tracker split a 20 m/s vehicle into 10 tracks over 3 s and two-point initialisation kept one, and a long coast drove a correlation to 4.4 under the shipped cap against 0.51; options off stay bit-identical (#969)
- Built offline CA and CV/CA IMM estimators in `l5tracks/motion` (one six-state space, Singer decay and a no-reversal constraint while unobserved, one Gaussian or Student-t likelihood, a capture-time transition matrix) and G-EST-1's criterion 2, 3 and 5 analyses in `l8analytics`; simulated CA without the coast rule reversed a braking car at 3.0 m/s through a 2.5 s gap and with it stopped at zero; nothing reaches the live tracker (#968)
- Made facet pose proposals report the yaw a segment correspondence measures, bounded by the two normal bounds rather than the prior's, and tested segment straightness in plan view so a flat side whose ring curves in elevation is admitted; proposal schema 2, Swift not compiled on this host (#966)
- Reviewed the maths between the tracker and face-based solid-body estimation with CV and CA motion models ([review](../data/maths/proposals/20261108-face-state-and-cv-ca-maths-review.md)): found that the face update treats a believed half-extent as exact while the belief is short (F0) and its sigma shrinks with frame count, that the current span floors the box but not the belief, that heading error is missing from the face noise, that a track's velocity starts at zero with a 1 m/s sigma and takes 1 s to converge, and that the facet pose proposal discards the yaw a segment measures and tests straightness in 3D; computed the shipped CV filter's 0.71 m/s lag per 1 m/s² and showed a CA filter reversing a braking car through a 2.5 s gap; ranked extents in the state, a censored extent posterior and two-point initialisation ahead of CA, and listed what an IMM must specify first; no code changed (#964)
- Planned the lane review across the city ([plan](plans/lidar-lane-review-citywide-plan.md)) after reviewing Ashbury at Downey's proposals in the painter: a lane arrived in pieces at each node and bend and belonged to one site, an approval took Approve, Save and Send across two systems, and the grade's `tracks` is basin evidence, not a count. The plan keys proposals and authored lanes by city street segment (CNN) and direction inside S2, has Gerardus author the lane on Approve and velocity.report pull the snapshot on a schedule, colours segments by review state on the city tiles, shows each grade's arithmetic and the gap to the next, proposes stop lines from where the field's mean speed falls to a stop, and derives direction names from the street; OpenStreetMap stays a backdrop and an export mapping. Draft, unscheduled; nothing built (#963)

## November 6, 2026 - City view set up from the sandbox and served by Gerardus; uncertainty gate execution

- Made the lane field's `tracks` channel count every cell a track's centre crosses between two consecutive observed instants at most 0.5 s apart, not only the cells it was sampled in: at about 0.9 m between instants a 0.25 m line across a lane saw about a quarter of the tracks over it, so Ashbury at Downey's SW-bound lane (about 35 tracks) read as about 9 and failed Gerardus's medium grade on evidence share (35% of stations at 10 tracks, 60% needed). Fields from earlier builds are stale by `pipeline_build` and a re-run replaces them, since Gerardus keeps the newest field per capture and part. Re-run on Ashbury at Downey with the same 136 tracks: 2 high NE-bound (were medium) and 1 medium SW-bound between Clifford and Downey (was none); SW-bound south of Downey is still dropped, by Gerardus's chain breaking where the lane drifts against the street centreline in the bend, not by evidence (#961)
- Added a Join lanes tool to the visualiser's street painter, the reverse of Split at sign: click a travel lane and then the lane that continues it, and they become one lane with every vertex kept, so Gerardus still adopts each proposal by geometry; the first real run (Ashbury at Downey) gave two NE-bound proposals split at the Downey node because Gerardus derives per street segment. Lanes more than 5 m apart, turning more than 45°, opposed, or with different limits or lane types are refused with the reason (#961)
- Built lane proposals across the corpus ([plan](plans/lidar-lane-field-batch-plan.md), Items 1–4 and 6): Go stubs and a client for Gerardus's align API, a `lane_proposals` capture job per clip (headless replay, the three lane fields from the recording, uploads against the clip's accepted record, one derivation request that counts grades) with migration 071, the clips view's Registered and Lanes columns with progress, Run lanes and Re-run lane proposals, the scene publisher's call after each replay and `make lane-fields`, and a Lanes to review list in the visualiser's city mode; read-only against the shared Gerardus 23 of 40 clips were registered and 5 ambiguous (Kirkham holds seven accepted records, Embarcadero at Folsom two), so a site with several records is refused unless the operator names one; lane0002's drawing is still the owner's (#961)
- Planned lane proposals across the corpus ([plan](plans/lidar-lane-field-batch-plan.md)): assessed on November 6 that both halves of lanes from tracks are built (the k = 5 field here, Gerardus's W10a–d proposals at `e9dc3e0`, the painter's review) and that only the step from one run to the corpus is missing; kept ADR-0016's locus (Gerardus derives, velocity.report orchestrates) over proposing in Go, and scoped a `lane_proposals` capture job per clip behind a Go gRPC client to Gerardus, Registered and Lanes columns in the clips view with progress and a re-run across every registered clip, the scene publisher calling the run form, a Lanes to review list in city mode, and lane0002 before the corpus (#961)
- {codex/ground-window-steadiness} Added confirmed-update steadiness counters that exclude warm-up and retain ended tracks, publishing heading/speed jitter, course percentiles, sample counts and null empty measures through schema-3 baselines and corpus case summaries; verified real-PCAP repeat equality while leaving the cross-site ground screen open: [contract](lidar/operations/ground-window-steadiness.md).
- {codex/uncertainty-label-scorers} Implemented reviewed manoeuvre false-gating scores bound to the existing reference digest and frozen split, with explicit coverage/ambiguity and no overall promotion verdict; added the predeclared synthetic recovery command loading content-addressed frozen coefficients: [workflow](lidar/operations/uncertainty-labelled-scoring.md).
- Pinned every experiment arm to its tuning fingerprint ([queue plan section 12](plans/platform-experiment-queue-plan.md#12-keeping-a-spec-true-to-what-ran)): arms carry `fingerprint`, `experiments pin <slug>` (or `-open`) records it, the validator refuses an open spec whose file changed under it and an answered spec whose report lacks its fingerprints, and `mark ... start` refuses a drifted arm unless forced; all 33 open specs are pinned and 7 answered arms whose reports already carried their file's fingerprint were backfilled, with `approved` kept as the unattended gate (#952)
- Built physical fit F3: the physical-reference service now locates each refusal by record and field (`invalid_at` on validate and save, `at` on each link problem) with every message unchanged, and the macOS pane shows each refusal beneath the control that causes it, holding a closed group open while it has one; not yet exercised by hand in the window (#952)
- Built the scorer half of l8fol0004: `perframe -physical-reference -following-criteria FILE` cites a following-criteria record (`config/criteria/`, an all-null unpinned draft) by path and SHA-256, admits a held-out split only under a pinned record, scores each arm's leader choice against the reviewed following records, counts bodies and body pairs by reviewed object id, and gives each stratum a seeded, Bonferroni-corrected bootstrap with pass, fail or insufficient; no limit is chosen (#952)
- Wrote geom0015's rule for the current-solver evidence refresh (kirk0 against the frozen split `kirk0-reference-tuning-r1`: mean, medoid and OBB centre, repeatability apart from track-linked accuracy, the bias baseline by range and aspect over 22 reviewed poses) and added the evaluator's `-a-measurements` and `centre_by_view`; the replays wait on the owner's cohort manifest, which #944's eligibility guard requires (#952)
- Ran geom0015, the current-solver evidence refresh on kirk0's frozen split ([report](lidar/operations/d2-frozen-split-bias-baseline-2026-11.md)): each arm's two replays wrote identical rows; the medoid lost HOTA and IDF1 to the mean with both intervals below zero and the OBB centre tied HOTA but lost IDF1 with 125 more identity switches, so the mean stays production; the published box sat within 0.19 m of the 22 reviewed body centres at the median under every arm, while the cluster positions left 7 to 8 truck poses beyond 3 m; `a0` and `obb-centre` wrote different observations from frame 133, likely through the L3 track guard's L5 feedback; and `centre_by_view` stopped counting unreviewed poses as unmatched (#962)
- Recorded the owner's answers to nine of the external-reference protocol's eleven questions as [D-40](DECISIONS.md#d-40--external-reference-campaign-answers) (Kirkham at 9th in the development cohort, one probe with half-external gaps reported apart, post-processed corrections, the quarter ceilings with a tenth as a reported goal, an evaluation-only speed component, a sealed NAS custody folder) and committed the first cohort manifest, `config/cohorts/cohort-manifest.json`, assigning kirk0, kirk1 and kirk2 to development; the receiver and the control-target survey stay open (#952)
- Predeclared the RTK probe-vehicle external-reference campaign ([protocol](plans/lidar-external-reference-campaign-protocol.md)): control-point survey, RTK fixed solutions only, a street feasible when the Wilson 95 % lower bound of its fully fixed drive-through share is at least 0.5 over 20, GNSS-locked native capture time within 0.05 m / v_max, envelope ceilings (centre 0.22 m, gap 0.29 m, speed 0.2 m/s), and populations drawn by lot to fit the cohort plan; no field work done, and speed scoring needs an owner decision because the P2 scorer has no speed component (#952)
- Made the visualiser's city view possible to set up from inside its sandbox: Settings ▸ Servers ▸ City view has a Choose… button for the tiles and for the site index, kept as read-only security-scoped bookmarks beside the path shown and held open while in use, so the tileset, every tile the cache loads, the index and each scene's parts can be read; a typed `~` is the user's home rather than the app's container, a typed path the sandbox refuses says to use Choose…, and http(s) URLs still work; the toolbar's City button shows before setup and opens those settings; and the city's buildings near a site are drawn in full until the site's own buildings or background arrive, so a cold site is not empty while its Gerardus layers stream (#949).
- Made the visualiser's city view need no setup: the tiles now come from the connected Gerardus server's advertised `city_tiles_path` (new `GetServerInfo` fields 10 and 11, empty on an older server) over HTTP, kept in a disk cache, and the site index is `public_html/src/city/sites.json` bundled at build time, with both settings left as overrides (#950).
- Made the city tiles the buildings in the visualiser's city mode: there the site's own Gerardus buildings, roofs, footprints and boxes, placed through its own pose and 1 to 1.5 m off the tiles, are no longer drawn over them, and the tiles' buildings are no longer faded round the sensor (they had been faded once the background settled, so the site was empty until Align); in the site's own view the city's buildings fade near the sensor only once the site's measured buildings or roofs have arrived, not for its background (#954).
- Fixed three faults in the visualiser's city view: a drag now pans the ground under the pointer at any distance (the frustum's height at the target over the view's height) and the arrow keys step a twentieth of the distance, where a fixed 0.05 m per point had barely moved the overview kilometres up, and the operator's drag, zoom or key now ends a flight that had pulled the camera back every frame; a site marker is a tap target rather than a Button, which cancelled the press whenever the marker moved under the pointer, a site chosen during a switch is switched to after it instead of dropped, a site not yet placed is flown to at its marker, and the switch in progress or the reason it failed shows over the view rather than only in the menu's tooltip; and the toolbar's site menu no longer observes AppState or the per-frame overlay (now `CityLiveOverlay`), whose changes rebuilt the open menu continuously so that it hung over other windows (#958).
- Made a site switch in the visualiser replace the running replay instead of failing on it: it posts `/api/lidar/replay/stop`, polls `/api/lidar/data_source` until neither `pcap_in_progress` nor `replay_active` is set (10 s at most, then says the replay did not stop), and only then starts the site's captures; a start the server still refuses with 409 goes round again, three times in all (#959)

## November 5, 2026 - City view in the visualiser, tracker continuity, the labelling workspace and the PCL round reviewed

- Preserved historical published-box anchors, state timestamps and support through L5, protobuf and Swift; drew independent native edges with distinct predicted/unknown styles and added a pure geometry contract to macOS CI, keeping final-estimate selection and physical/visual acceptance open: [report](lidar/operations/native-trail-support-cloud-2026-11.md) (#947).
- Added the labelling workspace (`/app/lidar/labelling`) and a development eligibility guard ([guide](lidar/operations/labelling-workspace.md)): label sets counted once however many runs view them, each layer's progress (spans, object review, masks, mask review, occlusion, physical per pack, following, freeze and evaluation readiness) with its own denominator and unknown totals left unknown, workflow assignments, blockers and TBD reasons kept in the database apart from review status, object review and freezes against the revision on screen, and blind qualification items shown as counts only. The page opens on the expected labelling work: each `data/experiments/label` plan bound to the window it runs on, every step's status read from that window's stores, the next step and where it is done, and the pack folder to open in VelocityVisualiser. The guard identifies captures by SHA-256, reads the cohort manifest and every frozen split whether or not a run names one, refuses unknown, conflicting and hash-mismatched inputs, and records each decision per measure family in `lidar_data_uses`. **Migration:** migration 70 adds `lidar_data_uses`, `lidar_workflow_items`, `lidar_workflow_events`, `lidar_plan_bindings` and `lidar_plan_binding_events`; version 0.5.1-pre51; sweeps, auto-tune, HINT, replays with a `tuning_config` under `experiments/`, `lidar-state-estimation-baseline` and `lidar-refinement-eval` are refused until a cohort manifest is configured (`--lidar-cohort-manifest`; the tools' `-cohort-manifest`, `-annotation-root` and `-eligibility-db`). Assignments, qualification access controls and ten evaluators remain outstanding (#944).
- Reviewed Wayve's three-part learned-safety series (November 4, 2026) for how it uses metrics: the posts state one number, a threefold tighter 95 % upper confidence bound on an event rate from fleet evidence pooled through a power prior, and otherwise argue for behaviour-first validation, one learned critic and evidence transfer. Mapped each practice to the repository (the `figure` area already is the behaviour-first test; the learned critic, the safety vocabulary and pooling a prior period into a published figure are refused), proposed [figure0003](../data/experiments/figure/figure0003.md) (the interval on p85 and p98 at a segment's track count, and whether the same site's second segment falls inside it) and a backlog item for intervals on pooled band rates: [research note](research/2026-11-05-wayve-learned-safety-series.md) (#948).
- Let the visualiser play the sites around the one it shows from their published scenes (city view Item 8): a Swift reader for the scene export's manifest, timeline and gzipped frames keeps boxes and headings; in city mode up to eight placed sites within 1.5 km of the camera play, each from its own scene on its own looping clock with its own time of day on its marker, inside its own coverage ring, class-coloured, its box ids namespaced by site; a site with a live server kept for it is streamed from its Pi instead, each Pi in its own `SiteContext`; the committed fixture is a trimmed copy of columbus-broadway's published clip (#945).
- Added the visualiser's city mode (city view Item 7): the toolbar's City switch draws the city tiles with a marker per site (its own date, and for the site playing its own clock; "not yet placed" without an accepted pose) and the tiles' street names, thinned and turned along their streets; choosing a site switches to it and flies the camera there, rising across the city; the stream is drawn by its sensor-to-city inside a 120 m coverage ring, boxes coloured by class and fading at the edge, the city's buildings fading within 90 m of the sensor, and the view says that each intersection is recorded on its own and vehicles are not followed between them (#943).
- Let the visualiser draw Gerardus's city tiles and a 12 km view as steadily as a 5 m one (city view Item 6): placed drawables keep their offsets in Double and are drawn camera-relative through a local origin that follows the camera in city mode; depth is reversed with clip planes set from the eye's distance, and the 500 m far plane and zoom clamp are gone (zoom now reaches 60 km); Swift readers for `tileset.json` and the tiles' `.glb` (positions and indices only, buildings shaded flat from each triangle's normal) select tiles by screen-space error, draw a loading tile's parent in its place and keep tiles in a 256 MB LRU cache; new setting `cityTiles.location` takes an epoch directory, since the `current` link does not resolve over SMB; until city mode the tiles are drawn around a placed site's sensor (#942).
- Let the visualiser switch between the sites of `city/sites.json` (city view Item 5): a `SiteContext` now owns each site's tracks, and a switch makes a new one while the renderer (stream, background cache, reference, residuals, street marks), the alignment session (placement, reference, scans, records) and, through it, the street painter drop the old site's state; the toolbar's site picker and Previous/Next replay the site's captures through `GET /api/lidar/clip-locations` and `POST /api/lidar/pcap/start`, or attach to a live server kept for that site on the Mac; the alignment pane resolves the open capture from the index before file names and takes the heading from it; new setting `citySites.location`; shared fixtures in `testdata/city-view/`, and tests switch away and back and find no track, background, reference or street mark carried over (#940).
- Placed every published scene in the city frame of Gerardus's city tiles (city view Item 1): each scene's `assets/placement.json` carries the accepted pose in full (rotation and translation, which the vectors file leaves out) with its record and check, and site-to-city and sensor-to-city matrices computed in double precision by `tools/s2-archive/city_frame.py` from the site's L16 centre and the tiles' origin at 37.76, −122.44; `make render-scene-data` copies them into `/city/sites.json`, which CI regenerates and compares. 24 scenes are `placed` (sensor 1 to 30 m from the eye-read mark) and soma1, unlocated, is `not_placed`; the arithmetic matches Gerardus's tile origins and one site's GeoJSON to the millimetre, and both files are tested to hold placement and provenance only. Gerardus's first city-tiles epoch, `20261105T200804Z` (8,428 tiles, 277 MB gzip), was baked on arrow the same day (Item 2) ([format](ui/city-view.md#placement-files)) (#939).
- Added a default-off safeguard restoring claim refusals that reduce maximum assignment cardinality, passed the counterexample and 8,380 graph cases, and repeat-verified five kirk0 arms on reconstructed reviewed labels; guarded claim reduced births from 158 to 148 and switches from 129 to 78, but both guarded arms still failed the control's duplicate/HOTA rule and stayed off: [report](lidar/operations/containment-cardinality-guard-cloud-2026-11.md) (#938).
- Preserved exact sensor rotation and acquisition times in the HTTP observation contract, retained tracker support and filter anchors, and reconstructed published-centre web trails as separate styled edges across gaps, sources and estimate revisions; kept legacy support unknown and native gRPC/Swift acceptance open: [report](lidar/operations/trail-support-cloud-2026-11.md) (#937).
- Ran a ten-hour cloud run on kirk0 ([report](lidar/operations/cloud-run-kirk0-labelled-2026-11.md)): `lidar-pack-rebuild` rebuilt the reviewed kirk0 pack's packets and returns from the capture to the published digests, and the defaults scored HOTA 0.4284 with 90 switches and 46 fragmentations on it, as published; `perframe -bootstrap` gave kirk0's HOTA a 0.063 half-width, so only the overlap end's switch gain keeps its sign (l5id0015); the L4 cap hides a tracker sensitivity that tentative priority removes, and the radius graph is retired beyond 50 m though an identity-only arm moves that band as much (l4clus0009); the new birth gate ended one track on kirk0 (l5id0014); the new relative settling criterion does not settle kirk0 (l3bg0030); #930's join fails its labelled target and #929's tentative arm passes its tuning clauses; and l5id0016's, l6cls0004's and figure0001's scorers were built for the corpus reads (#935).
- Found by figure0002, the first check of a LiDAR speed against kirk0's reviewed physical references, that every `lidar_track_observations` row's `speed_mps` held the track's running mean since birth (0.38 to 0.72 of the reference speeds over three vehicles' spans), which the lane field, the live web view and the noise screen read as the speed at the frame; the row now records the filter's instant speed, under which the car is within its bound and the two trucks read about 12 % low; the published survey percentiles read the per-track maximum and are unaffected ([report](lidar/operations/cloud-run-kirk0-labelled-2026-11.md#figure0002-track-speed-against-the-physical-references)) (#935).
- Found by l5est0003 that a looser velocity process noise does not end the filter's lag on kirk0's trucks but halves its identity switches (90 to 43 at twice the default, HOTA and IDF1 gains that keep their sign over the bootstrap), and proposed [l5est0004](../data/experiments/l5est/l5est0004.md) to read it on the corpus and the held-out window ([report](lidar/operations/cloud-run-kirk0-labelled-2026-11.md#l5est0003-the-filters-velocity-on-kirk0s-trucks)) (#935).
- Made the street painter say how to get from a recording to lanes: a **From traffic to lanes** section lists the steps (accept a pose, open a run, its field, send, proposals, save, send lanes) as done, next or waiting with what the next needs, names the run a VRLOG replay belongs to when none is open and opens it, and, when Gerardus proposes nothing, says what the busiest vehicle cell holds against the 10- and 30-track grades. The run's and the site's fields are now read when the painter opens and whenever the run or site changes (they had been read only on ↻, so Send lane field said no run was open), Send's reason shows under it, and a send reads the proposals again. Paint mode draws lane markings and signs under the marks; other marks snap to the paint, a lane's vertex goes midway between two near-parallel lines a lane's width apart, and Split at sign cuts at a sign within 5 m of the click (#932).
- Added checked-in overlap/tentative identity parameter sets with replay alias parity and a labelled acceptance component that wrote each clause and refused tuning, unfrozen or unreviewed evidence; kept promotion pending the independent reviewed window: [report](lidar/operations/reacquisition-cloud-acceptance-2026-11.md) (#929).
- Advanced L5 on empty and unavailable frames, preserved unknown support for missing processing, published predicted/expired state and retained capture-time expiry; recorded synthetic and kirk0 replay checks in the [validation report](lidar/operations/empty-frame-lifecycle-cloud-validation.md) (#928).
- Added a default-off W3 candidate joining current components only inside one recent, well-constrained moving-vehicle footprint, preserving complete processed membership, noise and original components on ambiguity or failed shape checks; wired startup/replay and recorded synthetic, lineage and cloud evidence separately from qualification: [report](lidar/operations/w3-motion-fragment-joining-cloud-2026-11.md) (#930).
- Registered reproducible S3 likelihood/containment arms with startup/replay parity, kept containment claims bounded to competing bidders with full membership, and measured a repeatable kirk0 trade-off: likelihood reduced the duplicate rate by 18 %, both claim arms increased it by over 72 %, and a counterexample disproved the global no-birth guarantee; kept all candidates off and full acceptance open: [report](lidar/operations/l5-likelihood-containment-2026-10.md) (#934).
- Reviewed the November experiment round, which changed no default, against tracking stability, noise and confidence in the published figures ([review](lidar/operations/experiment-review-2026-11-05.md)): sorted each failure into the candidate's, the measure's or the bar's (l5id0012's 2 m point match counts the surviving half of a duplicate as a lost vehicle; the radius graph's five-point bar was set when the baseline read 35 %, not 6.5 %; the 0.001 settling threshold is met by no scene), found the label-free held-out budget for identity, noise and counts spent on every corpus segment, and proposed eight experiments that mostly rescore archived rows: l5id0016 (a body-aware rescoring and the brief tracks classified), l5id0014 (a birth gate on the live body), l5id0015 (a bootstrap over kirk0's 21 reviewed objects), l6cls0004 (what clutter is), figure0001 (how far counts, p85 and p98 move between arms, a new area), l4clus0009 (why more returns make more switches), label0003 (span labels first on label0001's window) and l3bg0030's rule fixed at a ratio of 0.075; nothing approved, no replay run (#933).
- Wired a default-off surface-relative ground block through startup, runtime and replay, preserved zero bounds, and invalidated/refitted cached surfaces against capture-time background revisions: [validation](lidar/operations/ground-surface-live-cloud-2026-11.md) (#936).
- Assessed Wu and Flannagan's causal framework for validating crash surrogates (hard braking against rear-end crashes in SHRP2) for velocity.report: separated physical measurement validity, predictive association and causal surrogacy, registered `Wu2026` in the bibliography, and parked causal-surrogate validation in the backlog until independent evidence exists; no threshold, metric or pipeline changed ([research note](research/2026-11-05-causal-surrogate-validation.md)) (#941).

## November 4, 2026 - The lane field, lanes with limits built, and a city view planned

- Made Stop replay on the LiDAR Status page always clickable: it was enabled only while `pcap_in_progress` was true, which a VRLOG replay never sets, so a running VRLOG replay could not be stopped from the page and Start answered "a VRLOG replay is already running"; Start is disabled while a replay holds the slot, read from the `replay_active` field `/api/lidar/status` now returns, so a parked finished VRLOG replay (still `data_source` "vrlog") does not block it (#931).
- Made a refused VRLOG load say why: every LiDAR API error now goes to the debug log with its message, a VRLOG load refusal logs the run, the stored and requested paths and the VRLOG directory, and its status names the cause (503 when the VRLOG directory cannot be read, as when its volume is not mounted; 404 for a recording that is not there; 400 for a path outside the directory or a file rather than a recording directory), and the run lane-field route answers with the same statuses. The server warns at startup when `--lidar-vrlog-dir` cannot be read, and the visualiser shows the server's reason rather than only the status. Every load had answered a bare 400 because `/Volumes/lidar`, which holds the VRLOG directory, was not mounted (#927).
- Wrote experiment [lane0002](../data/experiments/lane/lane0002.md) with its rule before the drawing (a `high` proposal within 0.30 m RMSE of its drawn lane, the right lane count per direction, 80 % of drawn lanes found, no false `high`), `velocity lidar lanes score`, which reads the proposals and the lanes saved under the author `lane0002` from Gerardus and prints each pair and clause, and the [report skeleton](lidar/operations/lane-proposals-against-drawn-lanes-2026-11.md); the run waits on the owner's drawing (#925).
- Added directions to the scene export (speed by direction Item 4): `timeline.json`'s vehicle summary gains `directions[]`, each direction's car tracks with their percentiles and histogram, attributed through the site's lane snapshot (with the limit in force) when `velocity scene export` is given one, else split by the two opposed modes of car headings and named by compass from the pose's bearing; under five tracks a direction is folded into the headline, p98 and max are null under fifty, and no track id or per-track speed is written. `scene-vectors.py` adds the site's travel lanes with their limits to the vectors file (#924).
- Reported speeds by direction for the radar (speed by direction Items 1, 2, 3 and 5): confirmed on a copy of the real database that the OPS243's sign survives ingest and that positive is approaching; transits now keep a `direction` (`inbound`, `outbound`, `mixed`, `unknown`), config periods name the two directions with their limits as signed and effective dates, and a transit report gains a By direction section with each direction against its own limit, split at an effective date inside the period, masked under five and fifty, and one mirrored histogram (`RenderMirrored`, also `mirror=` and `direction=` on the histogram route); the headline numbers are unchanged. The web reports page previews it and lists each direction's limit; the stale `site.speed_limit` is gone. The `radar_data` source counts approaching readings only (#923).
- Added the lane snapshot and attribution (snapshot plan Item 1, painter Item 4): migration 68 keeps append-only snapshots of a site's street use with the accepted pose that places them, written by the painter's new Send lanes to velocity.report after each save and by `velocity lidar lanes pull`; `GET /api/lidar/sites/{l16}/lanes` serves the latest, the lanes in force `at` a time and every version with `history=true`; the neutral `lanegeom` package projects positions onto directed lanes with hysteresis, and `lanes.History` gives a position, heading and time the lane, direction and limit in force by its effective date, and a car track the lane of 60 % of its moving instants and its maximum per lane, or a reason. A limit raised between two snapshots, or entered late, is attributed by measurement time (#922).
- Added lane proposals and limits to the street painter (lane painter Items 2 and 3): Gerardus's proposed travel lanes drawn high solid and medium dotted with their lateral profiles, adopted faint and rejected struck through, listed by bound; Approve and Approve all high add travel lanes tagged `proposal` and `confidence` as undoable changes; Reject and Reopen send `ReviewLaneProposal` with the listed row id and a request id kept until the outcome is known; Split at sign makes two lanes sharing a vertex with the second's limit opened; each lane takes one limit with its unit, source, jurisdiction and effective dates, prefilled with California's statutory 25 mph as `statutory` from the capture date, and a direction name per street and bound; checks before Save mirror Gerardus's limit refusals (#921).
- Added the street painter's traffic layer (lane painter Item 1): the site's summed lane field from Gerardus's `GetLaneField`, the open run's from velocity.report's route placed by the pose drawn now, or a live count from the stream labelled "live, this replay only" under the same floor of five tracks, drawn under the marks as Centres or Extents with a hue per 45° heading sector, class toggles, a floor and an opacity; Send lane field uploads the run's three fields with `UploadLaneField` against the accepted record. `align.proto` re-vendored from Gerardus `e9dc3e0`; the field's controls are hidden on a server without `supports_lane_fields` (#920).
- Built the lane field (lanes from tracks Phases A and B): `BuildLaneField` in L8 sums a run's observed instants into a 0.25 m raster per class group of distinct tracks, box-swept extents, eight heading bins and a speed sum, no cell under five tracks, as the whole run and its halves; `GET /api/lidar/runs/{run_id}/lane-field` and `velocity lidar lane-field` write the same bytes, which Gerardus main's `upload-lane-field` reader and `UploadLaneField` accept. Analysis replays store no track observations, so a run's field is read from its recording when the store has none. On the first 600 s of columbus-broadway, placed by the accepted pose, the vehicle ridges sit right of travel in all four directions of Columbus Ave and Broadway and the halves agree to the 0.5 m bin ([report](lidar/operations/lane-field-columbus-broadway-2026-11.md)); from a recording the route takes 3.2 s, not the plan's second (#919).
- Planned a city view for the visualiser and the web scenes ([plan](plans/lidar-city-view-plan.md)): Gerardus's static city tiles, a placement sidecar per published scene and a city site index, with no new endpoints; on the owner's answers several sites may play at once, each on its own clock and date inside a coverage ring with site-namespaced track ids, so the view does not suggest vehicles are followed between intersections, and every published scene is placed from its accepted pose (#926).

## November 3, 2026 - Four experiments answered, none adopted; lanes from tracks, lanes with limits and directional speeds planned

- Planned lanes from tracks ([plan](plans/lidar-lane-proposals-from-tracks-plan.md)), as the owner asked: L8 sums a run's stored track observations into a lane field (distinct tracks, box-swept extents, eight heading bins and a speed sum per 0.25 m cell and class group, observed instants only, no cell under five distinct tracks, the whole run and its two halves), one route and `velocity lidar lane-field` serve it, and the visualiser's paint mode draws it under the marks as cumulative tracks and box extents, uploads it to Gerardus against the accepted record, and draws Gerardus's proposed travel lanes with their lateral profiles, high solid and medium dashed, so an operator approves one into an ordinary travel-lane mark, edits it, splits it at a sign, rejects it, and sets its `maxspeed` with its unit, source and jurisdiction. Tracks never leave the device. Gerardus's half is its LANE-PROPOSALS plan; nothing built (#917).
- Planned directional speed reporting ([plan](plans/platform-directional-speed-reporting-plan.md)): approved lanes with their limits copied from Gerardus into `site_lanes` against its ids and placed by the accepted pose; a neutral `lanegeom` package and `AttributeLanes` giving each car track a lane and a direction, a track crossing a limit change counted in each lane's population; directions as named groups of lanes by street and bearing, with a fallback from the two opposed modes of car headings so every site has two directions before it has lanes; `directions[]` in `data.json`, the PDF's By-direction page, `direction=` on the chart routes, the radar's approaching and receding mapped through the deployment heading, and `vehicle_speed.directions[]` in the scene export; the survey site shows the two directions side by side on one speed axis and one share ceiling, each with its own limit line, in the card, the listing, compare mode and the finding sentence. Revised the posted speed limits plan to put limit segments on Gerardus's travel lanes, and added the v0.7.19 slot. No code written (#917).
- Planned lanes with limits as four companion plans and reconciled them with the lanes-from-tracks plans above to the design the owner chose (Gerardus ADR-0016, accepted): velocity.report sums a run's tracks into the k = 5 lane field and uploads it, Gerardus derives and grades the proposals, the painter draws the run's and the site's fields, reviews the proposals and gives each lane one signed limit with the date it took effect ([lane painter](plans/lidar-visualiser-lane-painter-plan.md)), an append-only lane snapshot keeps every lane version for attribution by measurement time, so a City change between surveys is a new version of the same lane ([lane snapshot and attribution](plans/lidar-lane-snapshot-and-attribution-plan.md)), reports and the radar group speeds by direction with one mirrored two-direction chart and a heading fallback before lanes exist ([speed by direction](plans/platform-speed-by-direction-reporting-plan.md)), and the survey pages show each direction against its own limit, mirrored on wide screens and stacked on narrow ([survey histograms](plans/public-survey-direction-histograms-plan.md)). The directional reporting plan is superseded by the last two; the backlog's lanes rows are consolidated into the twelve of v0.7.19; D-39 records that street data (lane fields, lanes, exports and rendered plots) lives in Gerardus, the device and the Hugging Face dataset, never in git, and the lane-stitching map and lane0001's drawing follow it (#918).
- Logged every settling convergence check of 23 corpus sites up to 120 s under the honest first check ([l3bg0022](../data/experiments/l3bg/l3bg0022.md)): `settling_max_spread_delta` 0.001 is never met, 0.005 converges 3 sites and 0.01 15 before the 30 s ceiling (18 needed, and many at the first moment allowed), because the spread delta holds each site's traffic level rather than falling; on kirk 0.01 costs nothing. No default changed; the delta relative to the mean spread separates sites better and is proposed as [l3bg0030](../data/experiments/l3bg/l3bg0030.md). Added `-settling-trajectory` to `lidar-state-estimation-baseline` and the mean spread to the settling metrics ([report](lidar/operations/settling-convergence-corpus-2026-11.md)) (#913).
- Measured what making the overlap end with tentative priority the default would cost across the corpus ([l5id0012](../data/experiments/l5id/l5id0012.md)), on the first segment of 23 sites and, held out, the third capture of 22: duplicates fall at every site and kirk0 identity switches go from 90 to 5, but it fails its rule on lost tracks (10 %), shortened tracks, spurious tracks (brief tracks about ninefold) and the tail of speed changes, on both sets; most "lost" tracks are a duplicate's other half more than 2 m from its survivor. No default changed ([report](lidar/operations/overlap-end-default-cost-2026-11.md)) (#916).
- Registered 60, 90, 180 and 300 s backgrounds of all 24 archive captures with Gerardus's defaults for [pose0003](../data/experiments/pose/pose0003.md): 17 sites agree across windows to 0.10 m and 0.5° and 6 are registered by agreement, the six pose0001 CANDIDATEs at their pose0001 poses, but none of the five wrong-peak sites is, so the procedure is not adopted; the consensus sits within 0.12 m and 0.2° of the owner's accepted pose at 14 of the 17, and nothing was accepted ([report](lidar/operations/gerardus-window-consensus-2026-10.md)) (#915).
- Ran [ground0006](../data/experiments/ground/ground0006.md) with a new PCL oracle (`tools/pcl-review/ground-oracle`, Debian PCL 1.15.0) and `bgasc -format pcd` on the 23 first-segment backgrounds: perpendicular-plane MSAC on each region's lowest returns raised the held-back road p95 in the kerb regions at Marina (0.582 to 1.169 m) and Columbus (0.403 to 0.638 m) and in 413 of 566 regions by more than 1 cm, so both clauses failed and nothing changed; the difference of normals flagged 26 to 41 % of each background and its kerb lines met the DataSF kerbs barely more often than any background point did ([report](lidar/operations/ground-constrained-plane-2026-10.md)) (#912).
- Brought the devlog up to date since October 19 and conformed every entry to its one-heading-per-day, one-line-per-bullet format (#911).
- Merged the Dependabot application group: fonttools 4.68.0, pytest 9.2.0 and ruff 0.17.3 (#914).

## November 2, 2026 - All survey scenes on the refined defaults, and survey pages on the Wayback Machine

- Ran the weekly research briefing for October 26 to November 2: one source bears on the analytics, Jang's preprint comparing crash-type mix in the federal automated-driving incident files with police-reported crashes, read in full with its figures reproduced; adopted as a method row in the crash-data plan with one open question on crash-type counts in the site crash-context record, and no definition, benchmark or metric changed ([briefing](lidar/operations/brief/research-briefing-2026-11-02.md)) (#908).
- Added `/surveys/<id>/archive/`, a `noindex` page per survey with playback that fetches every published scene file past the browser cache, six at a time, and marks any it could not fetch, because a save records what a page fetches while it is open; the survey page's per-file list became one link, and saving a survey now means saving both pages. Whether Save Page Now records 30 to 45 fetches from one page is not yet known, since its limit is undocumented and the page must be deployed to try it (#910).
- Made playback skip a frames file it cannot fetch and go back to the start when nothing is left ahead, with a warning sign above the pipeline version, instead of stopping on `chunk_0002.ndjson.gz returned 404` after 248 failed requests; each missing chunk is now requested once, a capture stays strict, and a chunk that arrives broken is still an error. Checked on local copies with 13, 2 and 0 chunks of a recording, not on the Wayback Machine (#909).
- Linked every scene file from the survey page for Save Page Now's outlink capture, which added no load but did not keep the recording: one save of embarcadero-broadway followed exactly 20 of the page's links, so 13 of its 21 chunks were archived and playback still stopped at chunk 2 (#906).
- Made archived survey pages load on the Wayback Machine: modules import the vendored three.js by relative path, since Wayback does not rewrite an import map, and are published under `/modules/<content hash>/` so a new capture cannot run beside modules kept from an earlier one. Pages archived before these changes need capturing again (#904, #905).
- Ran the PCL-derived candidates against noise, near-static tracks and splits on the refined defaults: border classes, radius-graph clustering and held returns to L4 all fail their rules, and track gates fail on stopped cars; the existing overlap end with tentative priority takes kirk0 identity switches from 87 to 5 and cuts duplicates at every site, stays off pending label0001, and leaves more brief tracks ([report](lidar/operations/pcl-noise-and-splits-2026-11.md)) (#907).
- Rebuilt the other 23 survey scenes from main at `57e9e9f1` in analysis mode with the settling pass, so all 24 now draw the refined defaults: moving-track time across the 23 rose from 141,625 s to 277,587 s, tracks under 3 s halved from 110,801 to 55,607, and the sites' median position second difference fell from 0.095 to 0.041 m. Vehicle tracks rose from 7,955 to 13,003, mainly because moving tracks once left as `dynamic` now reach `car`, and p85 of peak speed per track rose by a median 0.45 mph as tracks lengthened; limit shares rose more than 5 points at nine sites and the sentence on marina-webster-beach changed. These are observed measurements of what the pipeline drew, not validation against labelled vehicles (#903).

## November 1, 2026 - Foreground refinement and all 24 survey scenes

- Recorded what the new defaults change for the release notes: the `l3.ema_baseline_v1.foreground_refine` block is on, `freeze_duration` is 0 s, edge follow is off, DBSCAN uses eps 1.0 and 8 minimum points, the cluster size limits are 20 m and an aspect ratio of 60, and confirmed tracks survive 25 misses. Replays cost 5 to 20 % more on a Mac and a Pi has not been timed; a reader that lists reference points must accept `cluster_mean`; published scenes need a new run; saved tuning files without the new blocks keep their earlier behaviour; and `--config config/experiments/foreground-refine-off.json` runs the earlier defaults (#901).
- Re-ran October's kirk0 scene-variant renders on main as [geom0014](../data/experiments/geom/geom0014.md), under the defaults and the four solid-body parameter sets at the published replay settings: the shadow drew the defaults' tracks in all 151 frames, the defaults replayed last on the same server drew the same tracks as the defaults replayed first, and A2, alignment and convergence turned the box 0.23° to 0.34° a frame against 0.80° and halved its length spread (0.49 to 0.52 m against 0.97 m). Label-free, so this measures steadiness, not accuracy; see the [report](lidar/operations/scene-variants-kirk0-2026-11.md) (#898).
- Rebuilt embarcadero-folsom from main at `fdcadb05` in analysis mode with the settling pass, the first scene on the refined defaults: moving-track time doubled (6,690 s to 13,711 s), median moving track life rose from 7.0 s to 9.8 s, vehicle tracks above 5 mph rose from 373 to 667, and the share at 30 mph or more fell from 17.2 % to 10.5 %, a change in what the tracker counts rather than in traffic. The vectors file is unchanged because Gerardus could not be reached; the other 23 scenes still draw the earlier defaults (#902).
- Traced the painted background and partial vehicles of full-frame run `95f63441` to three paint sources (a revealed surface behind a vehicle that stood through settling, frozen cells, edge follow) and traffic widening cells' spread; added the optional [foreground refinement](lidar/operations/l3-foreground-refinement-2026-10.md) block, whose held-out read gave recall +0.29, moving-track time ×1.97, structure paint ×0.12 and medoid jitter p90 ×0.81, passing every quality clause and failing the replay cost clause, so the defaults stay as they are (#901).
- Fixed `max_cluster_diameter`, `min_cluster_diameter` and `max_cluster_aspect_ratio` never reaching L4 from a tuning file, which had discarded whole buses under a limit no parameter set could change; added `lidar-fg-diag`, an L3 decision trace and an L3-free oracle of each capture's persistent surfaces (#901).
- Measured the [mean of a cluster's returns](lidar/operations/l4-cluster-mean-centre-2026-11.md) in place of the medoid: position jitter −36 % held out and kirk0 ID switches 117 to 87 on refined foreground, and 440 to 174 on the defaults alone, where it passed its whole rule on three held-out placements; on refined foreground broken links rose 11.6 % against a 10 % bound, so that arm stays its own parameter set (#901).
- Made [refinement and the mean](lidar/operations/l3-foreground-refinement-2026-10.md#adoption) the defaults by decision, accepting the motion evidence and putting quality ahead of a replay cost that still fails its rule. On kirk0 the defaults match the candidate byte for byte in the tracking baseline; `foreground-refine-off.json` keeps the earlier defaults; positions from the mean are recorded as `cluster_mean_v1`. Pi timing is still owed (#901).
- Rebuilt all 24 survey scenes from main at `3b49a1ac` (0.5.1-pre50) in analysis mode with the settling pass, each with buildings and a registered ground mesh placed by its accepted Gerardus pose, after rebuilding 23 site bundles on Gerardus `0c2bf37` (`aerial_outlines 3`) with every pose unchanged; every scene passes the exporter's placement check, and on walls within 30 m and 0.5 to 4 m high seven score below the pose moved (pierce-haight, columbus-north-point, embarcadero-broadway, franklin-mcallister, hyde-ofarrell, 3rd-folsom, and embarcadero-folsom on only 12 samples) and two have no such samples (embarcadero-bay, embarcadero-bryant). The vectors files total 45 MB. broadway-franklin and franklin-mcallister come from the corrected corpus, the latter now from all five captures, 1,213 s (#899).
- Ran the fortnightly LiDAR market review: removed four offers last observed on 2026-09-19 at the 28-day limit from the Latest assessment and recorded the changes in the market watch (#897).
- Updated the Eleventy, KaTeX, and Mermaid dependencies of the documentation site (#900).

## October 30, 2026 - Survey scenes and Broadway–Franklin location correction

- Removed OSM geometry requests, rendering and street-painter fallback from the visualiser, and the web locator's OSM-outline fit/snap path; retained city kerbs, markings, manual placement and browser maps. Synchronized reserved protocol identities with Gerardus and added legacy-response and snap-target checks; see the [implementation plan](plans/lidar-osm-removal-plan.md) (#896).
- Replaced local mesh-following flight heights with one fitted plane and elliptical circuit, represented by one uphill axis and inclination; aligned tree trunks and crowns with registered true vertical. Extended registered ground to 180 m, added sensor-centred 150–170 m range fade, kept only the pipeline badge, moved both versions into Data & methods, preserved full desktop provenance hashes, removed the speed-card playback shortcut, and drew five-minute maximum speeds as a stepped timeline; bumped to `0.5.1-pre50`. Refreshed all eleven registered geometry exports with the original context features, accepted registrations, and recording headers preserved; each expanded mesh retained every previous ground vertex. All eleven placement and full-orbit browser checks passed, as did 262 public-site tests, the local builds and lint, and the remaining language suites (the unchanged macOS journal-count test passed on a full-suite rerun). These validate presentation and export consistency, not physical registration accuracy (#894).
- Added accepted-registration true vertical to scene context and levelled the orbit camera to it, with a periodic, continuously differentiable ground-height profile and eased flight resumption for hills; extended building context to 180 m without changing the 90 m placement-check evidence range. Separated the Makefile-owned viewer version from the recording version in the badge and added version-only site deployment triggers; bumped to `0.5.1-pre49`. Refreshed all eleven previously registered survey exports with schema v3, keeping recording headers and the 90 m ground mesh unchanged; four-bearing captures and full-orbit numerical checks passed. The steepest captured orbit changed true height by 24.4 m, with numerical zero roll relative to the accepted vertical; this verifies the renderer, not physical registration accuracy (#893).
- Corrected archive visit s06 to Broadway at Franklin at `(37.7955, -122.4249)`, moving its L16 site cell to `808580c27`; replaced the incorrect name throughout the corpus, scene export and reports, with one redirect for the old survey URL. Preserved measured results and recorded the missing aerial-source gate for corrected registration: [correction record](lidar/operations/broadway-franklin-location-correction.md) (#891).
- Replaced the public player's flat grid with Gerardus's registered ground mesh, preserving slopes and missing cells; excluded experimental markings, poles, signs, and trees while retaining street centrelines and kerbs; retained footprints as mask data to hide boxes inside buildings and break crossing trails, with courtyards left open and survey statistics unchanged. Background LiDAR points started hidden. Refreshed the geometry exports for Fulton–Divisadero and Columbus–Broadway from the accepted registrations on arrow's Gerardus, preserving the full recordings; both placement checks passed. The [scene export guide](../tools/s2-archive/README.md#street-geometry-from-gerardus) records the presentation filter's coverage limits. Validation passed 246 public-site tests, 185 archive-tool tests, and 53 capture-tool tests, the public-site build, and two-angle Chromium checks for both scenes; these checks do not establish physical accuracy (#892).
- Removed registered façade patches from public playback and exports while retaining the inferred building walls and using the patches for the placement check; restored trees with dark green crown fills and outlines, keeping their exported crown dimensions. Refreshed both survey geometry exports from Gerardus after the presentation change; 248 public-site tests, 186 archive-tool tests, the public-site build, and two-angle Chromium checks passed (#892).
- Fixed the macOS alignment request handover found by full validation: a waiter could repeatedly await a completed task without yielding the main thread to the owner that cleared its slot. Waiters now clear only the completed task they observed, preserving a newer request's slot; added coverage for several snaps waiting together (#892).
- Bumped the release to `0.5.1-pre48` and refreshed registered geometry for lombard-laguna, marina-webster-beach, marina-broderick, lombard-broderick, laguna-eddy, california-leon-baker, fulton-divisadero, pierce-haight, haight-divisadero, ashbury-downey, and columbus-broadway from arrow's Gerardus. All eleven passed the script's placement check and two-angle Chromium checks; their recording headers and survey statistics were unchanged. Marina–Broderick's placement margin rounded to a tie at the recorded precision (0.015 against 0.015), so a passing check is not independent evidence of physical accuracy. Full `make lint` and `make test` validation passed after the alignment handover fix, including 1,686 macOS tests (#892).
- Pinned the alignment pane's movement controls above its scrolling details so status changes stopped moving the nudge buttons under the pointer, added 10 m and 30° steps, and let a manually snapped placement be accepted without Register replacing it (#895).

## October 29, 2026 - PCL frame-tap, border, and partition contracts

- Rebuilt ashbury-downey, haight-divisadero, pierce-haight and fulton-divisadero, the next four sites with an accepted Gerardus pose, from main at `94a1fb9d` in analysis mode with the settling pass, with their street geometry and building walls and roof planes (Gerardus `f3c43e8`, `wall_surfaces`): 2,594, 3,037, 3,334 and 2,941 features; placement check 0.037, 0.025, 0.012 and 0.045 at the pose against 0.019, 0.020, 0.008 and 0.024 moved, and on walls within 30 m and 0.5 to 4 m high 0.264, 0.272, 0.126 and 0.253 against 0.137, 0.241, 0.136 and 0.162, so pierce-haight's pose passes the script's check but not that stricter one and haight-divisadero's margin is thin (#890).
- Kept one `EvaluatePose` call on the wire at a time in the alignment pane: a nudge or snap while a call was out cancelled it here but not on the server, so a run of snaps queued ten at once on arrow's Gerardus and the kernel killed it for memory five times on October 29. The next call now waits for the one out, a scored pose the operator has moved past or a score a snap supersedes is not sent, and another capture or site drops the call without waiting (banshee-data/gerardus#60 bounds the server side) (#889).
- Refreshed the PCL review and report continuation guidance after all thirteen questions and the final pass completed; recorded PR #882 as open for review, preserved historical source and validation evidence, and separated the remaining proposed implementation from completed review work (#882).
- Completed the [final branch pass](lidar/operations/pcl-astera-handover.md#final-branch-pass), integrated current main, and corrected an exporter azimuth-wrap panic and grid-checker false success after CSV output failure. Added regression checks, preserved byte-identical OQ-02 outputs, clarified completed-review and corpus scope, and passed full tests, lint, and the local build. Kept PR #882 draft and the campaign prerequisites explicit (#882).
- Closed OQ-13 with [eleven source findings and six counterexamples](lidar/operations/pcl-merged-detection-partition-disposition.md): dropped a standalone PCL splitter after tracing ESF, connectivity/normal regions, and MinCut's inactive background-seed calculation. Kept exclusive point repair with the observation-revision owner, preserved l4clus0005's six arms and numerical gates, and documented positive-merge and false-split evidence needed before reconsideration. All thirteen source-review rows were answered; no segmentation run, campaign, or runtime change occurred (#882).
- Closed OQ-12 with [ten source findings and six counterexamples](lidar/operations/pcl-return-fate-border-contract.md): reused the frame tap for diagnostics, kept lower-body fates separate from PCL border traits and coasting evidence, and placed proposed veil/coast interventions before their L4/lifecycle decisions. Corrected l3bg0028 without changing its numerical gates; preserved l3bg0024 measurements and l3bg0027's held/edge-follow work. Existing lower-body tests passed; no campaign ran. Saved OQ-13 as the next checkpoint (#882).
- Added the Approach Stability research proposal and brought the new notes and plans under the citation and header contracts, adding their paper mentions to the canonical bibliography (#888).

## October 28, 2026 - PCL contracts, experiment controls, and Gerardus geometry

- Closed OQ-11 using the owner-supplied shared discussion: [reconciliation](lidar/operations/pcl-original-discussion-reconciliation.md). Mapped the five questions and measurement programme to existing contracts, added OQ-13 for partitioning merged detections, and made the offline oracle cohort dependency explicit. Preserved current priorities and experiment scopes; no campaign ran. Saved OQ-12 as the next checkpoint (#882).
- Closed OQ-10 with [classification corpus requirements](lidar/operations/pcl-classification-corpus-requirements.md): inventoried 21 reviewed road-user records in local label revision 2233, preserved F0's older denominator, and specified 100 independent held-out objects per target class/contrast and 30 per claimed aspect/range cell as screening floors. Recorded PCL descriptor counterexamples, missing labels and site splits, and corrected stale SQLite-only and generated-corpus-in-Git instructions. Classification remains parked; no training or descriptor campaign ran. Saved OQ-11 as the next checkpoint (#882).
- Closed OQ-09 by dropping blanket MLS/SOR background cleanup: [source evidence and evaluation confounds](lidar/operations/pcl-background-cleanup-disposition.md). Preserved guard and window results, traced confidence and held-out membership through export/import, and recorded fixed original evaluation support as a condition for reconsideration; no cleanup campaign ran. Saved OQ-10 as the next checkpoint (#882).
- Closed OQ-08 against verified Gerardus main `a2c2ac10`: [novelty audit](lidar/operations/pcl-gerardus-registration-gap-review.md). Removed the redundant observability recommendation, retained a conditional descriptor/congruent-set proposal comparison against the existing raster search, and preserved pose0002's negative window result. No Gerardus code, gates, or accepted poses changed; the next checkpoint is OQ-09 (#882).
- Closed OQ-07 by dropping a standalone Greedy/Papazov duplicate-track arm: [source evidence and counterexamples](lidar/operations/pcl-hypothesis-verification-disposition.md). Static point-support competition supplies neither calibrated visibility nor temporal identity; existing survivor, containment-claim, and visibility experiments retain their scopes. Preserved historical replay results and saved OQ-08 as the next checkpoint (#882).
- Closed OQ-06 by retaining one bounded PCL comparator inside facet arm B, with W4 still owning censored extent inference. Corrected OQ-01's false z-translation claim after tracing cleared centroids and adding a passing executable regression for two public overloads: [disposition and evidence](lidar/operations/pcl-planar-registration-disposition.md) (#882).
- Closed OQ-05 by amending l4clus0005 before execution: [sampling and joining controls](lidar/operations/pcl-joining-cap-controls.md). Added matched high-cap DBSCAN and graph arms using the existing config, separated frozen-input connectivity from replay feedback, and retained the a0 gates with an additional matched-cap comparison for uncapped graphs; no new campaign ran (#882).
- Closed OQ-04 with a [PCL oracle tooling runbook](lidar/operations/pcl-oracle-tooling.md): verified published Homebrew/Debian versions and the local source build, checked stock CLI semantics, and named the custom harness contract for every experiment step. Kept diagnostic availability separate from the campaign tools still to be implemented (#882).
- Closed PCL OQ-03 with reviewed implementation evidence and executable synthetic fixtures: [segmentation contracts](lidar/operations/pcl-segmentation-contracts.md). RegionGrowing bridged a 99.9 m gap and admitted remote elevated members despite its residual threshold; SAC reselected refined inliers, and PMF performed both opening passes. Clarified ground0006's membership and held-back population contract without running its site experiment (#882).
- Drew the building outlines Gerardus finds in 3DEP where DataSF lists no building (`source=3dep` in the footprints layer) in violet, apart from DataSF's red footprints, and named them in the toggle, **Footprints (N DataSF, M from 3DEP)**: the pane had counted them as DataSF footprints, so a canopy the outline finder took for a roof read as a DataSF building at Ashbury and Downey (#887).
- Added Update reference data and Regenerate… beside the alignment pane's site picker, with the bundle's `prepared_at`, each source's version and retrieval date, and an out-of-date flag when the server lists footprints or city streets the bundle lacks (`GetSite`, `PrepareSiteRequest.refresh`); Regenerate sends `refresh = true` only after a confirmation sheet whose items were each checked against Gerardus's source, correcting two (the bundle id changes only if the data does, and the Street Names cache sits outside `l13`). Update cannot rebuild a stale bundle on Gerardus 0.2.0+a2c2ac10e649, whose `prepare_site` returns any stored bundle when `refresh` is false, so the fix is written as a Gerardus change (`Builder::current_site`) with its own test and is not deployed: [alignment pane](ui/visualiser/gerardus-alignment.md) (#886).
- Rebuilt the two scenes whose sites have an accepted Gerardus pose, columbus-broadway and embarcadero-folsom, from main at `94a1fb9d` in analysis mode with the settling pass, with their street geometry: 2,241 features at columbus-broadway (placement check 0.048 at the pose against 0.027 moved) and 222 at embarcadero-folsom (0.733 against 0.678); on the newer pipeline columbus-broadway counts 793 car tracks above 5 mph where the pre45 export counted 336 (p85 23.8 mph against 22.7), and embarcadero-folsom 373 where it counted 286 (p85 30.3 against 30.7) (#884).
- Drew Gerardus's street geometry in the web scenes where a site's pose is accepted: `tools/s2-archive/scene-vectors.py` places kerbs, facades, lane markings and crosswalks, measured walls, building walls and roof planes, poles, trees and DataSF street centrelines within 90 m of the sensor in the scene's sensor frame by the inverse of the accepted pose, refuses a pose that does not fit the new background better than the pose moved 2 m or turned 5 degrees, and writes `assets/vectors/vectors.geojson.gz` with each source's terms, the placement and per-feature evidence status; `publish-scenes.py` calls it per scene (`SCENE_VECTORS=auto`), and the scene page shows it under a "Street geometry" switch. Two of the 24 sites have an accepted pose (columbus-broadway, embarcadero-folsom); the other 22 get no file until one is accepted, never the eye-read position (#883).

## October 27, 2026 - Research briefing review, C-V2X receiver feasibility, geometry described as measured spatial data, what the Point Cloud Library offers, and where the ground is on 23 sites

- Ran the reviewed PCL normals and border extractors on one kirk0 frame: [OQ-02 compatibility report](lidar/operations/pcl-organised-grid-compatibility.md). Direct native-grid use fails projection consistency and rotation equivariance (18,756 normal-validity changes; 12.08° common-cell p95); spherical conversion resamples support. Added a stamped frame exporter, config, and offline C++ harness, with raw outputs kept local and no physical-accuracy or performance claim (#882).
- Completed the reviewed PCL OQ-01 source review: [25 claim records](lidar/operations/pcl-astera-handover.md#review-record), with corrections to grid geometry, plane and clustering contracts, hull endpoints, and registration diagnostics propagated into four experiment specs. Runtime compatibility and physical gains remain unmeasured (#882).
- Read the P11 surface beside the defaults' tracks on the first segments of 23 corpus sites (`ground0001`, `lidar-state-estimation-baseline -ground-report`, fitted and never applied, the tracks byte-equal): 19 sites tilt by 1 % or more, to 5.53 %, often across the traffic as a rolled mount would; the planar speed's error is at most 0.15 %; the cell planes depart from one plane by more than 0.2 m at p90 where the traffic goes on 22 sites and flatten the bodies more than the plane at 17; and the lowest return climbs with range by about 1.8 cm a metre on every surface (#874).
- Reviewed PCL 1.15.1 against the owner's five questions and recorded what it offers as an offline oracle and a specification for small Go ports, never a runtime dependency; proposed four experiments with their rules (l3bg0028 border classes on the L3 grid, l4clus0005 radius-graph joining, geom0013 the hull bound, ground0006 a constrained road plane and kerbs) and Parked P2 rows for them and for recommendations to Gerardus (#881).
- Read, ring by ring, what the returns that should have met a moving vehicle's lower body were on the first segments of 23 corpus sites and kirk0 (`l3bg0024`, `lidar-box-eval -lower-body`, through replayeval's new `FrameTap` with L3's own mask): beyond 20 m 66 % were absorbed by L3 at the body's range, 16 % occluded, 6 % dropout and 0.1 % clipped, absorption the largest share at 22 of 23 sites, and 58 % were returns the track guard already publishes as foreground inside the box that never reach L4; `closeness-2` lowers the lowest return by 0.41 m beyond 20 m at 1.44 × the spurious clusters and does not pass, and the shipped defaults behave as it does (#877).
- Documented a research-only, sub-$500 C-V2X roadside receiver feasibility plan: the srsRAN B210/GPSDO demonstration, corrected bladeRF model ranges, HackRF and AG15/AG18/SIM8100 procurement options, GNSS timebase dependency, complete ITS-to-J2735 decode stages, bounded raw-I/Q costs, privacy/legal constraints, six independent research assignments, and evidence gates before any hardware purchase or public-road capture: [plan](plans/platform-cv2x-roadside-receiver-feasibility-plan.md) (#878).
- Counted the frames over DBSCAN's 8,000-point input cap on the first segments of 23 corpus sites and replayed them under the shipped cap, the rescaled threshold (`density_cap`) and no cap (`l4clus0004`, campaign metrics' `dbscan_input.json`): 10 sites have 1 % or more of their frames over the cap (to 7.85 %, kept fractions to 0.26); no cap moves vehicle tracks beyond the band at five of them in both directions with a median change of 0 and costs 2.3 to 2.7 × the frame p99; the rescaling raises spurious clusters beyond 1.1 × at Van Ness at Sacramento and is not a candidate, so the defaults are unchanged and D6 stays open as a labelled question (#875).
- Updated the [October 26 briefing](lidar/operations/brief/research-briefing-2026-10-26.md) after primary-report verification, superseding its original press-release-only SFMTA status. Distinguished comparison-site declines from proven spillover, retained the preliminary SafeTREC qualification, separated detector, hardware, and app hypotheses, and replaced the post-installation comparison described as a reversal with controlled research designs. Added a qualified setup warning and recommended optional operator-provided enforcement context separate from metrics. Corrected the reference audit ordering. The original Anderson devlog wording was too strong: 5.19 km/h is the pooled model estimate, not the decline at every site (#868).
- Defined what geometry, scene and prior data is (a measurement-oriented representation of observable physical conditions, not plans, specifications or direction for constructing a structure), its wording rules and its publication checklist in `docs/geometry-priors-data-purpose.md`, and recorded it as D-38 with AGENTS.md, the docs index, the README and ARCHITECTURE pointing at it (#873).
- Specified the context published geometry carries in the geometry-prior file format and the vector scene map: CRS, units, vertical reference, versions, per-input terms, acquisition time, evidence status (`observed`, `inferred`, `source_data`, `prior_only`), positional uncertainty and coverage, with a property allow-list that CI rejects rather than strips and that admits no material, finish, interior or construction-method attribute; no code carries these members yet and no uncertainty estimator exists (Q3) (#873).
- Gave the Hugging Face dataset card a "What the geometry is" section and the public survey pages a Geometry row, a note under the 3D player and a frame, units and coverage paragraph, so each says what the grey surroundings are (measured from one parked position at the recording time, a gap meaning unobserved); the dataset licence is still undeclared (#873).
- Reworded structure and scene language across the specs, plans, operations docs, visualiser tooltips, the web Sites key and the Go background-export comments (model, reconstruction, extruded, world model became measured, derived, inferred extent, scene geometry), renaming no identifier and leaving the vendored Gerardus proto untouched (#873).
- Queued what the first pass could not close: the background export carries no snapshot timestamp, frame, units, uncertainty or coverage, Gerardus's contract wording needs an upstream change, a wording and checklist lint is unbuilt, and the prior format has no uncertainty estimator (#873).
- Made every scene export carry its measurement context: part headers state `units`, `evidence` (a clip's points observed, tracks inferred), `coordinate_rounding_m` and `build_git_sha`, and the background file its frame, sensor, capture `acquired_interval` (the VRLOG's rotation span, since a snapshot is stamped with the replay's clock), grid bin and build identity; the published assets predate the members until they are exported again (#873).
- Specified the geometry-prior positional-uncertainty estimator (Q3): linear worst-case half-widths per vertex with the assumptions each file records and censored heights; its worked example (0.31 m for a corner at 20 m, LOD 2) retired the scene map's promise of centimetre corners. The prior format gained an `uncertainty` member, `z_min_censored`/`z_max_censored`, a stated plane frame and a mapping from the ground-plane exports' names (#873).
- Added `make check-geometry-wording` (D-38) to `lint-docs` and its own CI workflow, then read every non-excluded line that mentions a structure (1,746) with four reviewers and fixed what it found: evidence status across unseen stretches, lower bounds sent upstream as heights, 3DEP called surveyed control, OSM outlines called the buildings, inferred box and roofline walls described as walls, the Locate page's height band called walls, and the homepage hero, now captioned as a generated street (#873).
- Raised the vendored Gerardus contract's wording as gerardus#48, renamed the radar FFT contract's `scene_model_revision` to `scene_geometry_revision`, merged main's D-36 and D-37 (this decision became D-38), and cleared the pre-existing spelling failure with a `<!-- spelling-ignore -->` marker for quoted titles (#873).
- Refocused v0.5.x on qualifying static physical measurements and narrowed L7 to the registered dynamic scene: L5 kept physical bodies and motion, Gerardus kept registered static street geometry, and the backlog was reprioritised to match (#871).
- Updated undici to 7.30.1 in the public and documentation sites for its TLS renegotiation denial-of-service fix, and layerchart, typescript-eslint, and vite in the web app (#876, #879, #880).

## October 26, 2026 - L7 scene, radar FFT evidence, Gerardus checks, and research briefing

- Recalibrated the plans after the vector scene week: Gerardus finishes its buildings and trees (about 1–1.5 weeks), then vehicle state estimation, filtering and tracking come next. Mobile mapping (SLAM) became the 06x series, v0.6.0–v0.6.4 (the SLAM spike, then the route-capture rows that were already 0.6.x), and the static deployment, reporting and publishing slots moved from v0.6.0–v0.6.10 to v0.7.0–v0.7.8, with the united frontend at v0.7.9; the v0.7.7 road layer and the v1.0 L7 row were re-scoped onto what Gerardus builds (#870).
- Recorded in the L7 scene plan what is built of it: static geometry, public priors, provenance and the static half of multi-sensor fusion exist as proposals in Gerardus, from settled backgrounds registered against 3DEP; canonical objects, cross-sensor track fusion and the scene graph are not built, and no L7 feature is stored in this repository yet (#867).
- Recorded the OPS243-A FFT exploration, proposed separate spectral evidence and scene-association records, and queued six parsing, replay, component, inspection, association and Pi-qualification items in v0.6.5; the public capture illustrates adjacent speed bins without validating vehicle counts: [report](radar/operations/fft-stream-exploration.md), [contract](../data/structures/RADAR_FFT_FORMAT.md), [plan](plans/radar-fft-parsing-plan.md) (#869).
- Made the visualiser's fake Gerardus apply Gerardus #33's write rules: a `request_id` of 1–128 printable ASCII applied at most once, with an exact retry given the saved answer; reviews refused without the scan's current `expected_record_id`; and street updates and removals refused without the feature's current `expected_row_id`. The fake also gains a write whose answer is lost after it applies. Added tests that a lost review or save is applied once, that a second decision names the first, and that another reviewer's or author's write since the read is a conflict; two refinement fixtures had relied on the old fake accepting reviews of unknown heads: [guide](ui/visualiser/gerardus-alignment.md) (#866).
- Reviewed the week's roadside LiDAR and safety literature: no definition, threshold or metric changed. Anderson (_Journal of Experimental Criminology_, open access), read in full, measured laser spot speeds at 33 Queensland sites and found speed relative to the limit fell 5.19 km/h at every site after a navigation-app enforcement alert appeared; the figures reproduce, but the design has no controls and the alert period always comes second. It now sits in the attitudes plan's sources beside the radar-detector question, with a new open question on whether a deployment can itself be reported as enforcement. San Francisco's 18-month speed camera report was read from the press release only, and a second open question asks whether a site records nearby automated enforcement as context ([briefing](lidar/operations/brief/research-briefing-2026-10-26.md)) (#868).
- Made each alignment record a button that draws the sensor at that decision's pose, ready to Accept as `MANUALLY_PLACED`, drew the newest posed record by default, and inlaid server status in the 3D view (#865).
- Made the alignment pane and street painter follow Gerardus #33's expected-head and idempotency contract: joint refinement used one atomic review batch, failed writes retained drafts and unchanged retry identities, and conflicts read current state separately and required explicit reconciliation. The web site viewer had no write path, and the [alignment guide](ui/visualiser/gerardus-alignment.md#safe-writes-and-conflicts-2026-10-25) recorded the details and validation limits (#864).
- Left drafts editable after validation refusals, retained pending IDs across later refusals when an outcome was unknown, and ordered review preconditions by append order even when the wall clock moved backwards, with regression coverage for both cases (#864).
- Drew buildings in the visualiser and the web site viewer from the walls Gerardus sends, extruding nothing (#863).

## October 25, 2026 - The background's length for registration, and Gerardus's W4 to W7 layers drawn

- Replayed the first 60, 90 and 180 s of the five wrong-peak archive sites and five passing ones, and registered each against 3DEP, by a rule committed before the replays (`pose0002`). No window beats 300 s: the wrong-peak sites alternate between peaks from window to window with point counts within 0.3 %, and ground p95 at a fixed pose moves up to 0.08 m between windows at two passing sites; proposed `pose0003`, registration by agreement across windows: [report](lidar/operations/gerardus-background-window-2026-10.md) (#861).
- Added Settings ▸ Servers, with the velocity.report and Gerardus addresses and a connection test for each, and made the top-left button status-only: the app connected on launch and retried (#862).
- Drew Gerardus's W4 to W7 layers (buildings with roofs, lane markings, street furniture, and trees) in the macOS alignment pane and the web site viewer (#859).

## October 24, 2026 - The 24 archive sites registered against 3DEP, the vector map reviewed, and street painting in the macOS app

- Registered all 24 archive sites' settled backgrounds against USGS 3DEP through Gerardus from their eye-read positions, unattended, under thirteen search-setting arms and with the L3 track guard on and off, by a rule written first (`pose0001`, a new `pose` experiment area); exported each background with the new `cmd/tools/bgasc` from a 300 s analysis replay: [report](lidar/operations/gerardus-static-registration-2026-10.md) (#860).
- Fixed track boxes sitting half their height too low: `l5tracks.PublishedBox` used `LatestZ`, the cluster's lowest return, as the vertical centre, which also misplaced the boxes the track guard and leak measure held (#858).
- Added a visualiser Camera pane with an oval orbit, editable radii, free flight, fly-to, and a choice of speed curves (#857).
- Added a web editor at `/lidar/streets` for marking driveways, parking spaces, and travel lanes over Gerardus's layers, then moved painting to a top-down street painter in the macOS app and made the web page a read-only site viewer (#853, #855, #856).
- {Gerardus claude/register-experiments} Reviewed the vector map W1–W9 as built, the trees layer against Canopy's census, static registration and the mobile SLAM spike, with a maths note on what a kerbside scan can observe against nadir aerial LiDAR and an eight-week sequencing: Gerardus `docs/reviews/2026-10-24-vector-map-and-slam-review.md`.

## October 23, 2026 - A classical range-image pipeline read against L3 and L4, and locating static periods on a map

- Measured the background's leak of tracked vehicles on kirk0 (`pcap-replay --background-leak`): with the guard off 42 % of the returns inside observed confirmed boxes were published as background, admitted by windows metres wide in region-override cells and learned at the re-acquisition rate, and 2,414 settled cells learned a vehicle under a moving box; shipped the L3 track guard on by default (moving tracks' boxes held, a 1 s cool-down, the published mask following tracked objects), which publishes none and leaves 498 learned cells, with the tracks it changes still to be scored: [report](lidar/operations/l3-track-guard-kirk-2026-10.md) (#854).
- Reviewed LiDAR-Processing-V2's segmentation source at `506aefb7` against the L3 grid, the L4 clustering and box fits, and the October experiment reports: its RECM ground envelope, near-field RANSAC, JCP boundary vote, curved-voxel clustering, hull-and-calipers outlines and vehicle gate, with the two units its README advertises that the node never runs. Found that the hull, the minimum-area box and PCA are already here, that RECM answers a moving sensor's problem, and that the one gap it fills is a two-dimensional, 3-D-weighted vote on the foreground edge that can flip a return in either direction; proposed it as the output-only replay experiment l3bg0026, scored on W3 retention against false foreground, with curved voxels as a later arm of the SpatialRust connectivity comparison. Recorded the GPL-3.0 licence file against the MIT file headers, so nothing is ported: [review](lidar/operations/lidar-processing-v2-segmentation-review.md), [spec](../data/experiments/l3bg/l3bg0026.md) (#852).
- Added a Locate page: draw a period's settled background over OpenStreetMap, find the place by address, drag and turn the sensor, Snap it to building outlines with ICP in the browser, and save the pose on the clip (#850).
- Added the Gerardus site model, refinement, and full-frames replays to the visualiser (#850).
- Cached layers and VM-gate debs in static build CI after seven runs on October 22 took 25 to 32 minutes against the usual 9, all of the extra time in the ARM64 gate's `apt-get install` (#851).
- Added six research assessments and an overview for the October 22 driving-behaviour briefing, flagging centroid gaps, fragmentation, and vehicle class as prerequisites for headway and DRAC studies (#845).

## October 22, 2026 - Maths decision review prepared and integrated, a survey checked against a traffic simulator, the ECharts retirement, and the D-31 renames

- Planned an unattended experiment harness for the NAS VM: a 30-minute tick that reads `main`, runs approved experiments' machine steps from pinned, stamped builds, keeps raw output on the results share, and merges a write-once run note for an agent to turn into a report. It reuses the spec units, job kinds and parameter sets rather than a second queue. It found that none of the six approved specs can run unattended yet: each waits on a manual implement step, a planned kind or a Pi. The owner took its seven decisions the same day: `approved` stays as the unattended gate, superseding its planned removal; jobs may run on the NAS before the hub; bounded run notes go in Git under an AGENTS.md amendment; the harness merges its own run-note PRs as a GitHub App; manual steps close in the spec; and `needs_runs` lets data-only chains continue. The harness is scheduled for v0.5.2, built and dry-run on the Mac first, with nothing deployed to the NAS before that slot's last item: [plan](plans/platform-experiment-harness-plan.md) (#848).
- Compared counting-line headways on the published columbus-broadway tracks with SUMO at the same junction under Krauss, IDM and EIDM with matched parameters: at the stop line the measured p15 is 2.4 s in both lanes, which IDM and EIDM reproduce and Krauss (1.9 s) does not, while no model on netconvert's guessed 90 s signal reproduces the measured gaps between platoons (inner lane p85 35 s against 51 to 85 s); flow matched at about 270/h and the lane split did not, and the site's north azimuth appears about 18° off. Added the comparison tools in `tools/sumo/` and a parked plan for a SUMO demand card beside each survey: [report](lidar/operations/sumo-columbus-broadway-headways-2026-10.md), [plan](plans/lidar-sumo-demand-card-plan.md) (#846).
- Let a sweep, auto-tune or HINT run that replays captures take the pipeline over from a finished analysis replay that kept its grid, as `POST /api/lidar/pcap/start` already did; the in-process sweep path had gated on the PCAP source instead of a running replay, so each combination waited about 150 s and was skipped and the sweep finished empty. A replay that is still running keeps the slot, and if it outlasts the retries the sweep now stops with an error naming `POST /api/lidar/replay/stop` instead of skipping every combination; the Run a Sweep page refuses only while a replay is running: [plan](plans/web-frontend-consolidation-plan.md) (#836).
- Retired ECharts (#252 Phases 1 to 6, D-11, D-12): deleted go-echarts with its six debug pages and the `/debug/lidar` dashboard, `status.html`, the sweep and regions dashboards, `echarts.min.js` and the rest of `l9endpoints/l10clients/`, with the dashboards' Jest tests. The Svelte LiDAR Status page (the replay and recording form with the Tuning Config dropdown, now AGENTS.md's arm-run path), LiDAR Debug, Background Regions and Run a Sweep pages replaced them on LayerChart 2.8.1, with a fixed default sweep chart set in place of the chart editor. The `/api/lidar/chart/*` JSON routes stayed, a recorded deviation from the deletion ledger, because the Debug page reads them: [plan](plans/web-frontend-consolidation-plan.md#v052-delivery) (#836).
- Served the L3 background grid as SVG at `GET /api/charts/grid`, coloured by fill rate, settle rate, unsettled ratio, frozen ratio or mean times seen, and deleted the Python `tools/grid-heatmap/` with its tests, its coverage path and the `stats-live` and `stats-pcap` targets (D-17); moved the regions JSON from `/debug/lidar/background/regions` to `GET /api/lidar/background/regions`, which now reports the grid's `rings` and `azimuth_bins` (#836).
- Retired the :8081 listener: every LiDAR route is on `--listen`, `--lidar-listen` is a refusing tombstone that names `--listen` (registered, removed in v0.5.9), and the scripts, Make targets, `velocity tune sweep --monitor` and the Vite proxy (overridable with `VELOCITY_API_URL`) name :8080. Testing found that a finished analysis replay that kept its grid holds the replay slot, so a sweep over captures waited about 150 s per combination and skipped each one; the Run a Sweep page now refuses such a sweep until the replay is stopped or live data resumed, and the server-side fix is a follow-up (#836).
- Brought Run a Sweep to parity with the old sweep dashboard (results CSV, setup files, a clip's stored parameters, the running parameters against the defaults, recommendation metrics, auto-tune round bounds, the score explanation) and added the ASC exports and run clearing to LiDAR Status; ran a manual sweep, two auto-tunes and a HINT sweep live from the pages. That run found the HINT tuner reporting `complete` where its contract and every client say `completed`, so no client saw a HINT session end; it now reports `completed`, and the page polls the auto-tuner for progress while HINT sweeps: [plan](plans/web-frontend-consolidation-plan.md#v052-delivery) (#836).
- Built l5id0011's implement step, the default-off `containment_claim` replay experiment: a confirmed track whose contained box, at its predicted pose, holds under 98 % of a cluster's returns gives that cluster up when another bidder's box holds it, so in S3's own scene a coasting track no longer takes a cluster lying on the fresh track's body. It forbids pairings and makes none cheaper, refuses nothing where every box fails, and needs `solid_body_full_members` so the determinism repeat judges the same returns; l5id0011's arms were amended to carry them before any replay (#847).
- Did the maths review's follow-up work: the physical scorer now computes G1's axis error by nearest rank, folded modulo 90° and less the reference's bound, with each vehicle's figures beside every other's so truck 2 can be set apart; l5id0011 specifies the likelihood cost with the box's containment as an input, now that W2 is scored; and the decision audit records the amended D-18 and D-28. l8fol0004's ceiling choice waits for a person to fit kirk0's followed vehicles: [packet](platform/operations/decision-review-maths-2026-10.md) (#841).
- Decided the review's four follow-ups with the owner: l8fol0004 chooses the following ceiling by a rule fixed before its pairs are read (4 s unless it drops more than 10 % of the leader records 6 s keeps), G1's p90 is nearest rank, G12 stays an update-level cost screen with its reason stated, and l4clus0004, perf0004 and perf0001 are approved: [packet](platform/operations/decision-review-maths-2026-10.md) (#834).
- Integrated the owner's seven maths decisions: one nearest-rank helper (`internal/stats.NearestRank`) for the radar rollup and the scene timeline, whose published p50/p85/p98 did not change, with D-18 amended and the radar SQL notes corrected from floor(n·p) − 1; valid following defined by two floors, a 10 mph band edge and a 4 or 6 s net ceiling chosen in l8fol0004, which is approved with ground0001 and l3bg0024; B10 deferred again with a trigger; a frame-level near-edge cost screen with a Pi spec (perf0004); the S3 sequence; and a D6 spec (l4clus0004) with a no-cap bound. Diagnostic angle quantiles keep their truncated rule, now documented as such where both helpers had called it nearest rank (E-08); an earlier card wrongly tied them to G-GEO-1's pinned level, and no code computing G1's p90 was found: [packet](platform/operations/decision-review-maths-2026-10.md) (#834).
- Prepared the maths decision-review packet: seven questions the repository leaves to its owner (following validity limits, the encounter-weighted view B10 that D-28 routed here, one aggregate percentile rule across four helpers, the near-edge cost screen's scope, the next S3 association arm, the built D6 subsampling remedy, and this week's experiment approvals), with the pipeline review's March questions, the OBB and sign-anchor open sections and the beam-wise evidence questions dispositioned in its inventory: [packet](platform/operations/decision-review-maths-2026-10.md) (#834).
- Published the D-31 one-word-per-concept vocabulary in `PLATFORM.md` and aligned the companion plans with it, ahead of the rename series (#837).
- Enforced the compatibility register before the D-31 cutovers: tests checked removal releases against the Makefile `VERSION` and required route aliases to declare matching canonical handlers and register rows (#838).
- Landed the three D-31 renames (clip, labels, and sites) across Go, SQL, TypeScript, and Swift: migration 064 renamed the clip, capture-association, evaluation, and run tables and preserved their rows (#844).
- Added clip extracts and dataset staging for the 16 unsited captures: pick a static period, keep the clip as a reference or cut it to a standalone PCAPNG, and stage it into the Hugging Face dataset clone (#849).
- Added automatic registration to the alignment pane on Gerardus #8: Register searched 30 m around the drawn pose at every heading, with hypotheses, pose scoring, and Snap (#833).
- Made the visualiser's main window open at every launch and added a Window menu item to bring it back after closing (#835).

## October 21, 2026 - Mid-range fragments, release dependencies, month closure, and the first Gerardus alignment client

- Reviewed SpatialRust's segmentation source at `6f563321` against current L3/L4 code, documented implemented CPU/GPU paths and source-level limitations, and prioritised l4clus0003's newly merged answer: keep 8 in Stage B and investigate fragment joining before cost-only, ground, or GPU work, with independent XY membership checks and merge gates: [review](lidar/operations/spatialrust-segmentation-review.md). No runtime behaviour changed or new replay was run (#824).
- Reviewed Dong et al. 2026 against the code for lane-constrained fragment stitching: the paper had a briefing and a reference audit but no reproduction; its Equation 10 adds a time to a distance and Equation 15 indexes one fragment as both ends, so a reproduction is called Dong-like until resolved. Planned an offline linker on drawn lane segments with merges (about 38 hours to shadow, the algorithm itself about 15) and queued five experiments, l5id0007–0010 and lane0001, with Flo's review in the plan. The owner set the floors to match or beat Dong's recall: 0.95 on kirk and 0.90 held-out over every true link in view, precision 0.98 and a held-out count error below the baseline's; the unpopulated data structures plan was parked to free the D-32 slot: [review](lidar/operations/dong2026-lane-stitching-review.md), [plan](plans/lidar-lane-stitching-plan.md) (#825).
- Made the Hugging Face clone's `labels/` the annotation directory, so packs and label sets are made where they are committed and pushed, not copied in from a folder beside it. `labels nest --into <clone>/labels --dataset <clone>` gathers a tree kept elsewhere, naming each capture folder for the dataset capture its set is bound to, and lets a set or pack the dataset already holds take the local history instead of being duplicated. Packs in `<capture>/packs/` are published, labelled or not, and `check-tree` holds them; facets, export staging, clip recordings and segment records are ignored. Rehearsed on copies of the local tree and the clone: five sets, five views and two packs moved, kirk0-reference took its 2,233-revision journal, four migrated sets needed `labels attach`, and the staged result held nothing the Hub would refuse ([working in the dataset](lidar/operations/label-sets.md#working-in-the-dataset)) (#827).
- Made the `internal/db` tests copy one current-schema template database built in `TestMain` instead of running `NewDB` for each test, and compiled schema detection's two normalisation patterns once and walked the versions with one migrator: the package's `-race` run took 387 s against 410 and 424 s for main on the same machine, and tests no longer leave `.db` files in the package directory (#828).
- Scored CMR's minimum cluster size of 8 against the default 5 on kirk0 (l4clus0003): at 5, fragmented instants at 20 to 35 m are 36 % against 35 %, unlabelled clusters a frame 1.43 against 0.52 and HOTA 0.515 against 0.533, so every clause of the rule fails and the minimum of 8 stays in Stage B; a smaller minimum finds more (object-frame recall 0.889 to 0.942) but as more pieces, not joined vehicles: [report](lidar/operations/l4-min-cluster-size-kirk-2026-10.md) (#823).
- Read the fate of every reviewed kirk0 return under CMR and its two Stage B options (l3bg0019), recorded with `pcap-replay --experiment`: neither touches the 20 to 35 m gaps between fragments, which under CMR are 72 % DBSCAN noise and 13 % L3 background, so the W3 fix there is an L4 rule (l4clus0003), not a Stage B arm. The dwell policy absorbs kirk0's reviewed parked car (its missed instants 11 to 505); the cell tercile cuts fragmented instants by dropping returns (cars 0.956 to 0.906 kept): [report](lidar/operations/w3-return-fate-stage-b-kirk0-2026-10.md) (#821).
- Recorded the answered October experiments in their specs, added the `l6cls` area, and refreshed the experiment dependency graph so follow-up work could trace each finding to its report (#810).
- Settled the open points of D-15's security review with the owner, so the time-partitioned tables design leaves Draft for Proposed: monthly partitions only, each attached per history query on its own connection because the pure-Go SQLite driver is compiled with ten attach slots, an `flock` rotation lock, no compression, local disks only (no NFS), a writable USB mount hardened with `nosuid,nodev,noexec` and read-only partition files, API authentication before any storage action (#9 moved from v∞ to v0.9.0), debug surfaces and backups that cover every partition or say they do not, and no automatic deletion (#820).
- Made history batches disjoint with main read once, and delayed month closure until all touching sessions and transit work finished. Kept crash recovery, reader admission, cross-month links, and sealed-month corrections open in D-15 (#820).
- Moved safety-reference consumers from v0.6.8 into v0.6.9 after their edition and strata, aligned the linked plans, and moved the scene-export option onto the replacement Svelte recording form (#820).
- Measured what the following gate's class rule holds back on the corpus (l6cls0001), by relabelling tracks on copies of l8fol0003's box evidence and running the field run again: every `dynamic` track as a car raises valid following time from 212 s to 623 s, but a car rule that keeps the size test and needs only motion releases 7 % of that, with 39 % of its relabelled tracks short of vehicle-sized; 70 % of vehicle-sized `dynamic` tracks fail the size test on their mean box. The class rule's features, not its thresholds, are the problem: [report](lidar/operations/following-class-release-corpus-2026-10.md) (#808).
- Recorded the geometry held-out replication on all 22 sites and the L3 retune on 23, finished after #742 merged: the heading held after four seconds, and the lateral margin held on matched windows (#826).
- Added the visualiser's first Gerardus alignment client: 3DEP aerial points and OSM ways over a capture, the sensor placed from its eye-read position and nudged locally, and the operator's decision logged (#829).
- Made the visualiser ask for Gerardus every 30 s while connected, so the Align button appeared without a reconnect (#830).
- Fixed the alignment pane's hint heading, which drew columbus-broadway's reference about 108° off, so that it sent `(180 − N) mod 360` for a typed `north_azimuth_deg`, a rule measured on the Gerardus side (#831).
- Added the Gerardus server address to Settings so the visualiser could reach it over Tailscale, replacing a UserDefaults key that took no IPv6 literal and needed a restart (#832).

## October 20, 2026 - Decisions carried through voice to integration, published scenes that settle first, and the architecture review decided

- Added a reference graph page to the public site at `/docs/reference-graph/`, not linked from its navigation and marked noindex: our 166 papers and the works they cite on a time axis, one lane per bibliography section, with each selected paper's references and citers drawn, links out to DOI, OpenAlex, Semantic Scholar and Google Scholar, and a read-next list scored by citing papers plus citing sections, leaving out camera-only, generic machine-learning and indoor works listed in a checked-in exclusion file. The page, its module and its 2 MB graph (hub threshold 3: 231 works cited by three or more of our papers get their own references) live under `public_html/src/docs/reference-graph/`, so neither the offline docs embedded in the binary nor the Pi image's copy of the public site carries them, and both build checks fail if they do. Added a citation rubric that keeps every named work in `references.bib` but gives each section a soft cap (235 places for 166 entries), with `make check-bibliography` reporting counts and the seven entries nothing cites by key or DOI (#822).
- Found why the ARM64 VM release gate hangs at UEFI on ubuntu-26.04 runners: edk2 2025.11 stops under QEMU's `-cpu max`, while `cortex-a72` and `neoverse-n1` boot it into the Debian kernel; 24.04's edk2 boots under QEMU 10.2, and the firmware layout, `-smp` and the NIC made no difference; switched the gate to `-cpu neoverse-n1` and took the static-build job back to `ubuntu-latest`, which also covers the release workflow's ARM64 job: [report](platform/operations/arm64-vm-gate-ubuntu-2604.md) (#814, #818).
- Rebuilt 23 published scenes from `4aae69cc` (0.5.1-pre45) in analysis mode with the settling pass, each on a fresh server and exported from its first rotation: every scene keeps the 40 s it used to cut (198 or 199 more frames at stride 2), and columbus-broadway's point-cloud clip follows its tracks to rotation 0. Over the window the previous recordings covered, 18 scenes hold within 7 % of their track rows and five hold 9–20 % fewer (1st-mission, haight-divisadero, columbus-broadway, pierce-haight, embarcadero-bryant); those were recorded before #787's L3 and #798, at 0.5x and unsettled, so this does not isolate the settling pass. franklin-mcallister was left, its corpus capture 699 s against the index's 1,213 s (#802).
- Added `/decision-review`, `/decision-review-voice`, and `/decision-review-integrate`: high-capability preparation of open project, schema, maths, and research questions, lightweight discussion that saves confirmed choices as ready for integration, and high-capability review that updates downstream dependencies or returns focused questions to voice. A versioned packet carries source provenance, options, superseding decisions, follow-ups, and PR checkpoints: [workflow](platform/operations/decision-review.md) (#800).
- Made the settling pass the scene default (`SCENE_SETTLE=1`): a published scene is for the web, so it keeps everything the capture holds. The first pass settles the background model unrecorded and the recorded pass starts settled, so the export now starts at the first rotation; without settling it still drops the first 400 rotations (40 s of every scene) as the model's transient. `scene-assets-status` doubles its estimate when settling, which doubles the replay. A carried-over point-cloud clip now starts where the tracks start, since the player overlays it from scene time 0 and hides it unless both exports share a `start_ns`; columbus-broadway's clip moves from rotations 400–700 to 0–300 (#799).
- Recorded Ruth's decisions on the architecture review as D-30 to D-35: one binary whose roles are asserted closures, renames as cutovers with tombstones for people and aliases only for the macOS app, planning limits of twelve active bodies of work and twelve rows a slot, hub docs that state what ships, the survey site leaving in two steps assets first, and TicTacTail withdrawn; restated seven entries and gave every audited one a `Kept by:` line, with the [decision audit](platform/operations/decision-audit.md) and the [compatibility register](platform/operations/compatibility-register.md) as hub docs (#797).
- Placed each option the review recommended in an existing plan instead of five new ones: the v0.5.1 cut and the role closures as Work units F and G of the [image consolidation plan](plans/deploy-single-binary-image-consolidation-plan.md), one queue as Section 12 of the [worker pool plan](plans/lidar-worker-pool-and-results-hub-plan.md), fingerprint pinning as Section 12 of the [experiment queue plan](plans/platform-experiment-queue-plan.md), and the three renames as Phase 1 of the [vocabulary plan](plans/platform-vocabulary-and-data-model-plan.md) (#797).
- Re-baselined the backlog under Flo's planning review: v0.5.1 became the cut itself with #503 moved to v0.6.0, v0.5.2 became twelve rows of following-distance evidence, every slot holds twelve or fewer with overflow in thirteen named queued slots, the design system parked whole, and four merges, three splits and six new rows took 522 rows to 527 without dropping one (#797).
- Applied the twelve-body limit to plan statuses: eleven plans parked with a reason and a revisit trigger, runtime pipeline correctness and the RPi imager fork marked Complete for graduation in the next PR, and the review corrected where Flo found it wrong (v0.5.1 rather than v0.5.2, the :8081 replay form as AGENTS.md's arm-run path, three of four "dead" tables still read or written, the help count, the stub count); the four host specs now pin the defaults' fingerprint, `15fe4df885c8` (#797).
- Recorded the owner's answers to the review's open questions: the Pi 4 is the device of record for every gate and experiment (the experiment registry's `pi5` worker class renamed `pi4`, and the five specs that named a Pi 5 changed before any run), #503 rebases and lands in v0.6.0 with its tailnet acceptance as that slot's gate, releases have no time bound, the coverage target stays beside new boundary-test rows, the visualiser design stubs stay with a header saying so (D-33 amended), VISION's phases B to E have four rows in v0.6.0 and v0.6.1, and the External rows stay until their repositories exist (#797).
- Re-ranked the backlog with the owner after Flo re-read the parking list: v0.5.2 now closes at exit A plus the gate ledger, with S2's near-edge decision, S3's empty-frame lifecycle and S6's distance layer in and promotion moved to v0.5.7; the evidence chain the v0.5.2 to v0.5.4 rows depend on moved out of the queued slots (fingerprint pinning, the second capture and physical fit F5 to v0.5.3, W1a to W5 and the slope-aware ground to v0.5.4, G-GEO-1 to v0.5.5, G-UNC-1 and G-SMO-1 to v0.5.6); the queued slots now put tracking, geometry and facets first; 80 plans are parked with a reason and a trigger, 8 superseded by a named successor, and twelve bodies of work are active, the D-32 limit (#797).
- Settled the review's remaining open questions with the owner: the three D-31 renames head v0.5.2, retitled "Following-distance MVP + vocabulary renames", with exit B's evidence moved to v0.5.3 and its overflow to v0.5.7; below 1.0 a patch release may carry a flagged breaking change (D-32); `grid-heatmap` retires once a Go-served grid view replaces it (D-17); posted limits, schedules and limit-relative shares join the safety reporting slot with the vector scene's road layer brought forward from v1.0; the NAS becomes the hub with the one-queue row; the persona bound is restated to about 400 lines, with a failing drift check in CI once the seven pairs are synced (D-25) (#797).
- Gave the debug SQL console at `/debug/tailsql/` its own read-only handle on the database file (`mode=ro`, `query_only`), so SQLite refuses a write whatever the console's statement filter allows; a test sends an insert, update, delete and drop through the console and finds the data unchanged, and a database with no file leaves the console unmounted (#819).
- Made the overlap end repeat: under l5id0004's one track per vehicle (`overlap_end_1`, `_body`, `_older`) 10 of 23 first segments failed the replay harness's repeat check because the tracker judged unmatched tracks in Go map order and, keeping the older track, the order decided which track survived; Step 4 now visits tracks in creation order, a test requires 64 runs to agree, fulton-divisadero and laguna-eddy repeat, and the defaults' baseline is byte-identical: [determinism report](lidar/operations/replay-determinism-2026-10.md#a-fourth-mechanism-the-overlap-ends-order-october-20) (#803).
- Measured the class the following gate reads on kirk0's reviewed road users (l8fol0002): under the best of four arms 5 of 17 reviewed vehicles end on a track classed rigid (29 %, the defaults 3 of 17), against the four in five the rule set as the point where the gate stops binding, and no pedestrian ends classed a vehicle; most vehicles' tracks end `dynamic`, because the car rule needs a large track to be fast (mean over 5 m/s) or tall (mean height over 1.2 m) and kirk0's slow traffic, seen from 2.3 m without its lower body, is neither. The class measure is a new `-class` section of `lidar-ground-truth-eval perframe`: [report](lidar/operations/following-class-evidence-kirk-2026-10.md) (#804).
- Measured B1, how often both parties of a following pair are observed (l8fol0001): on the first segment of 23 sites the tracker sees 2,111 pair-seconds of following in 100 minutes (1,249 with both tracks vehicle-sized, 4.9 per vehicle-track-minute), at every site but one; a track pair lasts a median 0.5 s and the closest gap is a median 18 m. One track per vehicle changes pair-seconds by under 1 % but halves pairs closer than 1 m and cuts leader changes from 18 to 11 a minute; the Embarcadero sites hold the most vehicle following: [report](lidar/operations/following-opportunity-corpus-2026-10.md) (#805).
- Read the published box as the following metric's endpoint source (l8fol0003): `TrajectoriesFromBoxes`, `velocity report headway --boxes`, the physical scorer's `-a-boxes`, and the replay harness now writes each estimate's track and box rows into its evidence. On kirk0 the box scores 10 of 11 reference gaps, all within the bound (mean error 0.18 m), against the near-edge arm's 4 and 2; on the first segment of 23 sites the field run fits paths for 67 % of vehicle-sized tracks at the median site (74 % with one track per vehicle) and finds the first valid following time, 212 s of 1,593 s accounted, half of the rest suppressed for class. The rule passes; the field run stays provisional: [report](lidar/operations/following-box-endpoints-2026-10.md) (#806).
- Split each scored pose's along-axis centre error into the length's half and the remainder (geom0011, W9): on kirk0's two reference trucks the length explains 99 % of the published box's centre error (remainder 3 cm), 81 % of the geometry candidate's and all of the near-edge arm's, above the two thirds the spec set, so the trucks' gap error is their length's and the next lever is upstream (one track per vehicle, merge spans, the W3 fix); the box draws truck 1 at 0.6 of its length and truck 2 at its 3.8 m floor while holding each seen end: [report](lidar/operations/geometry-centre-extent-decomposition-2026-10.md) (#807).
- Re-keyed `lidar_track_observations` by track and frame (migration 000063): two frames whose clusters share an acquisition time at a frame seam now keep a row each instead of the later replacing the earlier, on the live server as in replay evidence; a down migration restores the old key and sets aside, rather than drops, any row that no longer fits (#811).
- Gave `velocity lidar pcap-replay` an `--experiment` flag with the replay harness's names and combination rules, refusing experiments that need a coverage declaration or an evidence database and naming the experiments in the replay manifest, the observation container's provenance and the run summary, so experiments such as l3bg0019's dwell and cell-tercile arms can record an observation log (#812).
- Stopped the solid body claiming `established` on a slow track whose heading had become ambiguous (it now degrades to `temporarily_degraded` and recovers with its geometry; 252 of 337 established rows at haight-divisadero were such), and made the headway field run hold an invalid solid-body row as a counted gap instead of refusing the case, which unblocks the near-edge arm at the 11 corpus sites that refused (#813).
- Checked in the bibliography citation graph for offline exploration, with the generated graph explicitly allowed by the repository rules (#809).
- Updated the web and Python application dependencies, the certificate bundle, and Markdown rendering dependencies in the public and offline documentation sites (#801, #815, #816, #817).
- Settled the last open questions and audited the seven unaudited decisions with the owner: ECharts retires in a new v0.5.2 ahead of the MVP, now v0.5.3, with every later 05x slot moved up one so each release keeps a three-part tag, and the MVP also takes the compatibility register test as the clip rename's first PR; every queued slot is numbered (v0.5.13 to v0.5.23, v0.6.9, v0.6.10); D-06, D-10, D-11, D-12 and D-28 are restated and every audited entry has a `Kept by:` line, with B10 sent to `/decision-review` with Euler, reading rows for the NHTSA instrument spec and the rectangle paper, B11 and rpi-image-gen parked, CAN-bus speed deferred and the range-adaptive eps arm completed (#820).
- Acted on the security review of D-15's design: its four findings, which describe code not yet written, are relabelled as internal requirements (VR-SEC-002, 003, 005 and 006, no CVE assigned) in a new register in the security checklist, and the design stays Draft until six contradictions and an authentication precondition are resolved; a SECURITY.md points reports at GitHub's private vulnerability reporting; and the v0.5.1 cut now waits on the debug SQL console reading through its own read-only handle (#820).
- Reviewed the week's roadside LiDAR and safety literature: no definition, threshold or metric changed; Chu et al. (_Communications Engineering_) now cite the behaviour plan's caveat that traffic around an automated vehicle follows it differently, a roadside camera-radar extent paper was found to validate its own size templates, and one open question asks for a limitations sentence at sites automated fleets serve. Revised after the owner supplied the Chu et al. and Palermo full texts: no verdict changed, but Chu et al.'s Waymo difference is not significant and their headway is front to front, and the Palermo risks are averages dominated by a few fast sites that test no crash outcome. A second pass read five follow-up papers: Jiao et al. (2024) attribute much of the shorter headway behind automated leaders to observation bias and now sit beside Chu et al. in the Waymo row; seven read papers were added to `references.bib`; three new open questions cover constrained-following validity, the `time_headway` name and a travel-speed harm citation. A third pass read Punzo et al. (2011, trajectory accuracy checks) and Ammourah et al. (how TGSIM was collected), explored Q2's speed floor and time ceiling as options for l8fol0004 to decide, logged the headway names with the repository's other pending renames in a new [SCHEMA_CHANGES.md](SCHEMA_CHANGES.md) (Q3) and cited Kröyer in the crash-data plan (Q4) ([briefing](lidar/operations/brief/research-briefing-2026-10-19.md)) (#790).
- Planned the v0.6.0 recording-use guard: reserve unlabelled placement groups by capture digest, require one admission check across tuning/replay/job entry points, and retain policy and exposure history beside frozen reference splits; added the delivery item under v0.6.0: [plan](plans/lidar-recording-use-guard-plan.md) (#795).
- {patrickod/tailscale-acls} Added an opt-in hardened access profile, per-operation grants, host validation, and refusal of unmanaged Serve forwards. Documented activation and rollback; real tailscaled behaviour on a Pi remained the acceptance gate.

## October 19, 2026 - Replays that start from nothing, whether the defaults' L3 loses tracks, and followers behind automated leaders

- Made one capture export the same scene at every replay speed. Replayed on one fresh server at analysis, 1x and 0.5x, columbus-broadway recorded the same 20,330 rotations and 335,341 track rows, identical row for row, but the published exports started 100 ms apart and, at stride 2, shared no instant: `scene export --start-frame` counted VRLOG records, and the publisher's background snapshots, on a 30 s wall-clock timer, numbered 30, 69 and 136. `--start-frame` and `--frame-count` now count rotations, as `--stride` already did, and the three VRLOGs export identically (9,965 frames, 161,935 rows); the periodic background is every 300 rotations (`BackgroundEveryFrames`), and a snapshot counts as sent once recorded, so neither the speed nor how fast clients drain decides how many a recording holds. Analysis took 15 minutes against 0.5x's 68; perf0003 still decides the scene speed (#798).
- Confirmed the two L3 states that made a replay depend on the server's history (l3bg0020): each of four server histories landed on its predicted outcome by its settling log and its tracks at two sites, and one replay made while the host was swapping found a third, the frame builder's idle timer cutting a stalled reader's rotation: [report](lidar/operations/replay-determinism-2026-10.md) (#787).
- Made a replay start from nothing (l3bg0021): `ResetGrid` clears the settling check's state, a PCAP replay neither restores nor persists a region snapshot except its own settling pass, and a replay's frames end only on their azimuth wrap. On one server never restarted, on a database holding both captures' old snapshots, every replay of an interleaved sequence, a 0.5x one included, is identical row for row to a new process (#787).
- Kept the first settling check's semantics (l3bg0021): the honest check, which fails on an unmeasured spread delta, settles every replay at the 30 s ceiling and scores HOTA 0.363 on kirk0 against 0.376; it stays a Go option and the replay experiment `settling_honest` (#787).
- Found that the defaults' L3 loses about half the vehicle tracks the once-substituted replay L3 finds (l3bg0023): 1,270 against 2,399 on the first segment of 23 sites, 1,281 against 2,495 on 22 held-out second segments, and HOTA 0.376 against 0.542 on kirk0. The rule passes the substituted L3, which also makes five times the spurious clusters and three to ten times the long stationary tracks: [report](lidar/operations/replay-l3-consolidation-2026-10.md) (#787).
- Made the substituted replay L3 the defaults' (closeness 2.0, safety margin 0.30 m, neighbour confirmation 5), for live input and every replay: scored beside CMR on one build under a rule written first (l3bg0025), it is the only L3 within 0.02 of the best on kirk0's HOTA and IDF1, CMR having a third of its spurious clusters but nearly twice its identity switches. The previous L3 is `l3-pre-consolidation.json`; the parameter sets, profiles, two L3 characterisation tests, the gap analysis's HW1 note and the perf baselines follow, and Pi timing and the labelled held-out window remain owed (#787).
- Measured the new defaults' cost on a CI runner as well as the Mac: kirk0's full profile runs 1.23x wall clock and its p95 frame rises from 32 to 46 ms of the 98 ms budget, against the Mac's 1.22x; against the values paced replays used to substitute, the Mac reads a ratio of 0.999 and identical tracks (#787).
- Rewrote perf0001 to time the new defaults on a Pi 5 beside the L3 before them and CMR, under a rule written first: if the Pi cannot afford them, the L3 it can afford becomes the defaults everyone runs, not a Pi-only profile (#787).
- Recorded the CPU model in every benchmark document and on the perf workflows' run pages, warning when a baseline came from another CPU: the same kirk0 work read 10,250 ms on one hosted runner and 12,905 ms on another (#792).
- Captured the CI perf baselines again on `main` after #787, nine repeats on an AMD EPYC 7763 (full 16,244 ms, l3-only 10,964 ms), and tabled three hosted-runner bands for identical kirk0 work, 7.5 to 14.4 s on the earlier L3, so one `-ci` baseline fits none of them well (#793).
- Kept a perf baseline per runner CPU model beside the class one: `lidar-bench` compares against `baseline-kirk0-full-ci-amd-epyc-7763.json` on an EPYC 7763 and falls back to the class baseline when its CPU has none, and captures write both; seeded for the EPYC 7763 and 9V74 (#794).
- Architecture review of the backlog, the plans and the code: four read-only surveys found planning outrunning delivery (307 open items, 149 active plans, a version string five months behind the changelog), renames planned as multi-release alias programmes, one binary that links every role for every role (`velocity jobs` needs no internal package and ships libpcap, Typst, gRPC and tailsql), six unenforced layer-rule violations, three job systems, and two of most surfaces; it proposes deletions first, three one-release vocabulary cutovers, roles as CI-asserted import closures in the one binary, the survey site's extraction in two steps, five decision records for Ruth, a backlog re-baseline for Flo, and a `host` experiment area (host0001 to host0003) that puts numbers on the role question: [review](plans/platform-architecture-review-plan.md) (#797).
- Audited 22 of the 29 recorded decisions against the code (9 kept, 7 drifted in whole or part, 2 overtaken by delivered work, 3 unbuilt, 1 pending), defined when D-20 lets an old name survive (only while something a release does not replace depends on it: the macOS app, a device file the upgrade leaves alone, data at rest, a published URL) and registered the nineteen that survive, and traced all 231 Make targets to their callers: 68 have none, and deleting, folding and renaming leaves 148 against a budget of 150: [review](plans/platform-architecture-review-plan.md#p5-decisions-that-the-code-does-not-keep), [Make dispositions](plans/platform-simplification-and-deprecation-plan.md#1-make-target-candidates) (#797).
- Made the macOS build and test targets regenerate stale Swift protobuf stubs before compiling, so a changed protocol no longer depended on a separate manual regeneration step (#796).
- Added the default-off `box_ground` option to stand the published box on the estimated ground surface, carried its base into scene rendering, and proposed the ground and trail-noise experiments (#786, #788).
- Added optional whole-track smoothed trails at scene export, retained the filter record needed to reproduce them, and added paired-export statistics for the l5est0002 decision. The option stayed off pending its experiment (#789, #791).
- Read the published Columbus–Broadway scene to find why its tracks move in z: the exported `z` is the associated cluster's lowest return in each frame (`OBB.CenterZ` is the minimum z, carried as `LatestZ`), untracked, with a standard deviation of 0.3 to 0.8 m on the longest tracks, and `scene-player.js` draws a centred box at it so the box is sunk by half its height and the trail sits `h/2` below the data's base, moving with `h` (0.5 to 1.25 m); the macOS renderer's base-anchored box draws the same record right. Horizontally the trail follows the tracked state, the filtered medoid, while the box follows the box model's centre, a median 0.4 to 1.7 m apart on the same scene. Proposed geom0012, which of the three centres a frame gives is the body's and the steadiest, against kirk0's references and by aspect; and ground0005, the player fix first and then the trail's height under each ground model, scored from the exported frames: [backlog](BACKLOG.md#v066---web-scene-publishing-066) (#785).
- Proposed four experiments in a new `ground` area on the ground the planar tracker is silent about, designed from the roadside-LiDAR papers on the LiDAR volume (Schäfer, Petrovskaya, Kraemer, AB3DMOT, Simon, Patchwork): the state is already `[x, y, vx, vy]` in the sensor frame, so constraining motion to the ground is a question of which ground, not of state. ground0001 measures each first segment's surface against the sensor's plane (grade and its bearing, departure from one plane, the bodies' vertical motion); ground0002 screens the P11 surface clip, replay-only since September and never screened, against the fixed band with a floor-at-road control and a one-plane control for the cell model; ground0003 bounds what the surface's frame is worth to the planar state, where the geometry predicts 0.1 % at Marina's 4.35 % grade, so moot is the expected result and the rotation is kept for a pitched mount; ground0004 stands the published box on the surface with a held height. Every rule is written before any replay, and the two slope-aware ground surface backlog items point at the specs that carry them: [area](../data/experiments/ground/README.md) (#784).

## October 18, 2026 - The following-distance metric's next seven days: an experiment review and its skill

- Rebuilt 23 published scenes with the box model on (0.5.1-pre45, 0.5x, settling off), so the site draws the box the visualiser draws: every row carries its centre, and ashbury-downey's median vehicle is 4.02 m long, not 2.53 m. Found that a 0.5x replay is not reproducible: laguna-eddy re-run on the same build, server, capture and settings matched 71.7 % of its rows from the first frame, with the ids not one-to-one. Six sites match their September recording row for row apart from the box and fifteen do not, which this explains. Published as the box model's scenes until the determinism fix lands; franklin-mcallister was left, its corpus capture 699 s against the index's 1,213 s (#783).
- Gave the perf gate the CI half it never had and a way to measure a change that recaptures its own baseline. No `-ci` baseline had ever been committed, so the nightly fell back to the frame-budget check and could not see a slowdown; the first pair is captured on `main` at `0504248c`, nine repeats, 1.2 % spread (full 10,250 ms, l3-only 7,471 ms). A tuning change moves the fingerprint, the comparator refuses the old baseline and the same PR recaptures it, so #765's box model was never compared with the code before it; the new ⚡ Perf A/B workflow (`scripts/perf-ab.sh`, `make test-perf-ab`) builds a PR's base and head and replays kirk0 through both on one runner, five ABBA rounds per gated profile, each with its own tuning, and fails above 1.10 of base wall clock by the median per-round ratio. Proposed perf0002, which replay speed a published scene should use: the 0.5x choice rests on one capture and a wall-clock warm-up the L3 no longer has, and a scaled replay substitutes its own L3 (closeness 2, safety margin 0.30 m, neighbour confirmation 5) for the tuning file's, so analysis against 0.5x compared two L3 configurations, and every 0.5x scene records a tuning hash its L3 did not run (#779).
- Planned guidance for labelling runs in the macOS annotation window: the run's step and its gate's progress in the existing status strip with a Go to the next item, queue keys, open-work counts per mode and every unavailable control naming its precondition, with no tutorial or overlay; found that every label-set save and physical-reference revision is already timed, so active time can be measured from kirk0's journal now: [plan](plans/lidar-labelling-run-guidance-plan.md) (#780).
- Reviewed the October experiments for the following-distance metric: the machinery finds nothing on kirk0 (7 of 60 follower paths, 3 encounters, none valid) because the solid body is the only endpoint source and the class gate admits 3 of 60 tracks; the three upstream fixes (one track per vehicle, the box model, the L3 retune) all wait on the one labelled held-out window, label0001, so that window is the week's critical path, and one operator pass on it, extended with fitted bodies and following records, serves the identity, L3, W7 and following gates at once: [review](lidar/operations/experiment-review-2026-10-18.md) (#778).
- Proposed nine experiments with their rules written before any replay, in a new `l8fol` area and the existing ones: both parties observed on the corpus (l8fol0001, B1), the class evidence the gate has (l8fol0002), the published box as the endpoint source (l8fol0003), the following limits pinned on kirk0's pairs with the scorer reading leader truth (l8fol0004), the first held-out following score (l8fol0005), the held-out window's bodies and following records (label0002), the surviving track's box and tentative priority with the overlap end (l5id0006), the W9 centre-versus-extent decomposition (geom0011), and two zero-code reads of where the Stage B arms lose mid-range returns (l3bg0019, l4clus0003); the dependency graph is regenerated and ten backlog items point at the specs that now carry them (#778).
- Added the `/experiment-review` skill, the weekly queue review the experiment queue plan asked for: read the state, draw the goal's chain, rank the candidates, list the person's week, audit the backlog for supersession, list the engineering, bound the papers, and write proposed specs that the owner approves (#778).
- Ran perf0002 on three corpus captures at eight replay speeds and L3 settings: speed does not change what a replay records, but two L3 states survive a replay (the settling convergence state `ResetGrid` leaves in memory, and the region snapshot a settled replay persists by source path and the next replay of that capture restores at frame 10), so a replay of one capture has four outcomes by the server's history, up to 22 % apart in track rows, and a published scene depends on whether its server was fresh and what its database held. Proposed l3bg0020 to l3bg0022 and perf0003 to isolate and clear them. Analysis mode took 6 % of half speed's time; half speed stays by the rule, which mixed speed with the previous replay, until the question is asked on fresh servers. Settling first does not clear the carry-over. Removed the five L3 values a scaled or realtime replay had substituted for its tuning file's since January, a breaking change for reproducing earlier paced replays and published scenes: every replay now runs its file's L3, scene publishing names its file on every start, and l3bg0023 is proposed to decide which of the three keys the defaults should carry before the scenes are republished. Added `replay-speed-sweep.py`: [report](lidar/operations/replay-speed-and-analysis-mode-2026-10.md) (#782).
- Planned a quiet-host comparison of the published box model against the legacy path, separating tracker cost from frame and replay wall time: [cost plan](plans/lidar-box-model-perf-cost-plan.md) (#781).

## October 17, 2026 - A published box that holds its returns and turns like a vehicle

- Stopped a second LiDAR server on a host from losing every recording: a scene batch run against one started without a visualiser publisher, because a stale server held the gRPC port and that was fatal, and every replay ran its forty minutes and ended `completed` with no VRLOG. A replay that cannot start its recording now fails its run before any packets are replayed; the publisher and the `:8081` monitor fall back to a free port on the same host when theirs is held, and say which (`ListenFallback`, `Addr()`); and a live UDP port another server holds is a warning, since replays work without it (#777).
- Added the `/run-experiments` skill: an unattended run for a set time, 12 hours by default, that ranks the next experiments by the defect they measure and what they unblock, writes each rule before its replays, adopts what passes held out, and ships one PR per experiment, reading local PCAPs, the NAS on arrow-worker, or kirk0 and the Hugging Face dataset in the cloud (#775).
- Replicated l5id0004's overlap end on the body's returns, keeping the older track, on the third segment of 22 sites never read for identity (l5id0005): duplicate pairs per hundred vehicle tracks 18.5 to 1.4, observed vehicle frames 100.5 % of the defaults'. Still off until a labelled held-out window scores it: [report](lidar/operations/l5-duplicate-tracks-2026-10.md#l5id0005-the-third-segments) (#774).
- Tried letting a held extent yield to another object (`YieldFrames`, a Go option, geom0010) to keep geom0009's truck lengths without its cost: it trimmed the foreign returns (6.75 % to 6.35 %) but gave the length back on kirk0 (centre p50 2.17 m), because a truck's other fragments are other clusters inside its box; it stays off: [report](lidar/operations/published-box-refinement-2026-10.md#geom0010-held-extents-that-yield) (#772).
- Put the box and the identity work together, as diagnostics: with l5id0004's one track per vehicle the share of vehicle rows whose published box overlaps another track's falls from 17.6 % to 5.0 %, and with the merge spans admitted as well kirk0's reviewed centre error is 0.66 m and the trucks are drawn 9.1 to 9.3 m long; the merge spans still cost about a point of rows holding another cluster's returns: [report](lidar/operations/published-box-refinement-2026-10.md#the-box-with-one-track-per-vehicle) (#771).
- Found why kirk0's trucks are drawn short even without duplicate tracks: the tracker's merge flag is a growth test, so it fires on a truck growing from a fragment to its whole length, and the box model refused those spans. Admitting them (`AdmitMergeSpans`, a Go option, geom0009) took the reviewed centre error from 2.14 m to 1.20 m and the length ratio from 0.62 to 0.84, but failed its rule by a tenth of a point (6.75 % of vehicle rows holding another cluster's returns against 6.65 %); it stays off: [report](lidar/operations/published-box-refinement-2026-10.md#geom0009-the-merge-guard) (#770).
- Gave the overlap end an on-body test and a choice of survivor (`OverlapEndOnBody`, `OverlapEndKeepOlder`; replay qualifiers `overlap_end_body`, `overlap_end_older`): a coasting track ends only when its prediction lies within a live track's observed returns, and the younger of the two is the one ended. Under a rule written before its replays (l5id0004) it held out: duplicates 15.1 to 1.2 per hundred vehicle tracks on 22 second segments with observed vehicle frames 101.7 % of the defaults', and on kirk0 IDF1 0.350 to 0.435, HOTA 0.376 to 0.395, identity switches 124 to 24. Off by default until a labelled held-out window (label0001) scores it: [report](lidar/operations/l5-duplicate-tracks-2026-10.md#l5id0004-on-the-bodys-returns-keeping-the-older-track) (#768).
- Counted duplicate tracks for the first time: under the defaults 15.5 pairs of confirmed vehicle-sized tracks per hundred overlap by half the smaller box for five frames or more (26 % of vehicle tracks in a pair); on kirk0 two thirds of their overlapping frames are a track coasting on top of the live track that took its vehicle. The shipped identity options (reacquisition guard, contested rejoins, the likelihood cost, tentative priority; new replay names `contested_rejoin`, `tentative_priority`, `class_identity`) cut them by a seventh to a half, each at a cost (l5id0001). A new default-off tracker option, `OverlapEndFrames` (`overlap_end_1`, `overlap_end_3`), ends a coasting track whose drawn box lies on a live one: duplicates 15.5 to 0.4 per hundred, kirk0 identity switches 124 to 29 and IDF1 0.350 to 0.391, but held out it ends real cars in queues and draws 3 to 7 % fewer observed vehicle frames, so it stays off (l5id0002, l5id0003): [report](lidar/operations/l5-duplicate-tracks-2026-10.md) (#767).
- Tried stopping the published box's unseen part a margin short of the next cluster's returns and at its own nearest return on the sensor's side (`exclusive_margin_metres`, geom0008): foreign returns fell from 6.0 % to 3.2 % of vehicle rows and overlap from 17.6 % to 14.9 %, short of the rule's half and 3 points, and the box jumped as neighbours came and went (centre slip p90 0.33 to 0.43 m). It stays off; what remains of the overlap is two tracks on one cluster: [report](lidar/operations/published-box-refinement-2026-10.md#geom0008-an-exclusive-box) (#766).
- Made the published box model the default: the defaults and every parameter set carry geom0005's `box_model` block, `box-model.json` (equal to the defaults) is gone and `box-model-off.json` keeps the legacy box; `lidar-bench` keeps cluster members when the box model reads them, and the Mac perf baselines were recaptured for the moved fingerprint (on kirk0 the box model costs 1 to 3 % of wall time and 0.1 ms of mean frame time). The Pi timing is still owed: [report](lidar/operations/published-box-refinement-2026-10.md) (#765).
- Tried four refinements of the box model under rules written before their replays (geom0006): leading the course by its rate (median turn lag 3.8° to 3.5°, short of the 1° asked), weighing a turning course less (nothing), displacement labels (turning at rest 3.6 % to 2.1 % on the tuning set but only 2.6 % to 2.2 % on 20 unread fourth segments, and more slow vehicles drawn across themselves), and the minimum-area axis (half the cost, worse straight-road and reviewed-axis errors). None passed; all stay options, off (#765).
- Scored the box model under the L3 retune: every one of kirk0's 44 reviewed keyframes matched, the axis 1.3° from them at the median and 3.5° at p90 with none over 10° (2.1°, 8.4° and four under the defaults), and turning at rest 0.7 % of rest pairs against 3.6 % (#765).
- Found why kirk0's trucks are drawn short (geom0007): a longer extent memory and a 6 m floor for tall bodies changed none of the reviewed boxes, because truck 1's close pass is shared by two tracks and every frame of it is flagged a probable merge, whose spans the box model refuses. `lidar-box-eval` gains foreign-return, neighbour-overlap, overlong and shrink measures, and per-row merge flag and cluster height: the box model overlaps another confirmed track's box on 17.6 % of vehicle rows and holds another cluster's returns on 6.0 %, against 10.7 % and 1.3 % for the legacy box, a cost geom0005 did not measure (#765).
- Found why cars' drawn boxes turn off their returns: the macOS visualiser and the scene assets draw the tracked position (a medoid on the visible surface), a PCA heading smoothed at 8 % a frame behind three guards, and this frame's PCA extents measured along another axis, and on 15 held-out corpus sites 96 % of vehicle frames leave a return more than 10 cm outside the box drawn from them, with its axis 13° from the direction of travel at the median and 58° at p90. Centring that box on the cluster still leaves 63 %; the raw PCA box holds every return but turns faster than a vehicle can on 13.5 % of frame pairs: [report](lidar/operations/published-box-rotation-2026-10.md). (#764).
- Built the published box model (`l5tracks.BoxEstimator`, the optional `box_model` tuning block, geom0005): a heading and yaw-rate filter observed by the rectangle-fit axis and the course, labelled by the course and bounded to κ·v + ω₀ on a speed its own uncertainty cannot explain; extents from a windowed corroborated maximum along the fit's axes, width capped at 2.6 m and a 3.8 m floor for a labelled vehicle; a centre held inside the interval that contains every return. Held out it draws no vehicle frame with a return outside, its axis 1.6° from the direction of travel at the median (5.9° at p90), turns at rest on 2.3 % of pairs against 19.8 %, the second and third segments of 22 sites agree, and on kirk0's reviewed poses its axis is 2.1° off at the median and 8.4° at p90 against 8.4° and 79°; the tracks are byte-identical, and on the Mac it costs about 30 µs a track a frame. A smoother yaw acceleration (0.2 rad/s²) failed a rule written before its third-segment trial by 0.1° of lag. Off by default until it is timed on the Pi: parameter set `config/experiments/box-model.json`, in the defaults since geom0006. (#764).
- Carried the box's own centre to the viewers of the frame stream: `bbox_center_x`, `bbox_center_y` and `bbox_center_valid` on the protobuf track (fields 36 to 38), through the VRLOG and gRPC codecs and the scene export (`bx`, `by`); the scene player and the macOS visualiser draw the box there and at the track when absent, so older recordings draw as before. The scene player had drawn the box at the track on the stated assumption that the track position was the box centre. (#764).
- Added `lidar-box-eval`, which replays a capture with a tap after each tracker update (`replayeval.Config.TrackerTap`) and scores the drawn box and any number of box-model variants on the same tracks in one replay: containment against every member, turn rate against speed, turning at rest, one-frame jumps, the drawn rectangle's visible turn, sideslip, the minimum-area axis, wiggle and size; `-trace` writes moving vehicles' returns and boxes for plotting. (#764).
- Recorded the box run's evidence in two backlog items: W3's fragmentation fix also bounds how long trucks are drawn, and the following gate must handle one vehicle split into two observed tracks, which would read as a follower under a metre behind (#773).
- Recorded the published box on every track observation (migration 62: `box_x`, `box_y`, `box_heading_rad`, `box_length`, `box_width`, NULL without one), returned it from both observation endpoints in the display frame, and drew it in the web app's live view at its own centre and heading, so the web app shows the box the visualiser and the public scenes show. Fixed schema detection's early exit, which stopped three versions after its first 98 % match and so could not recognise the latest version of a run of column-adding migrations (#769).

## October 16, 2026 - Survey pages link each raw recording and carry the posted limit; follow-up experiments: unrecorded knocks to the sensor, where reviewed returns are lost, the dwell policy's clock, and CMR on both corpus segments

- Hid the survey pages' multi-recording interface while every site has one recording: the listing is a table only, without the Latest and Recordings columns, the year chips or any site and recording totals; a location page shows the recording's date without the time of day, drops the Exported row and the Dataset and Processed measurements links, and no longer says the speed definition matches the radar report. (#763).
- Linked every survey page to its capture's PCAPNG in the sf-street-speeds dataset on Hugging Face. The file name follows from the archive site by the rule the staging script already used, now in one module (`tools/s2-archive/capture-names.mjs`) that the staging script and the scene index share, so `scenes.json` carries `capture.raw_path` for the 24 archive sites and the data-and-methods section shows a Raw recording download and a Dataset link; SoMa 1, which is not in the archive, has neither. The 24 names could not be checked against the live listing from the build environment, which cannot reach huggingface.co (#757).
- Moved the posted speed limit out of page front matter, which `make render-scene-map` rewrites, onto each site's field mark (`speed_limit_mph` in `map-marks.json`, carried by `build-site-index.py` into `site-index.json` and by the scene generator into `scenes.json`; `scene-overrides.json` for a scene with no mark). All 25 sites are set to 25 mph, San Francisco's default, until each sign is checked; pages now draw the limit line, the over-limit share and the limit-based key observation (#757).
- Screened the shipped L3, CMR and CMR with the dwell policy on the first segment of all 23 corpus sites and the second segment of 22 (l3bg0012, l3bg0016): CMR's moving tracks rise from 1,331 to 2,081 and 1,339 to 2,187, up at 44 of 45 site-segments; at 20 s the policy keeps every moving track and clears every long stationary track on five-minute windows, but absorbed objects are re-tracked 15 to 21 points more often than at the same spots without it, at 40 s as at 20 s; Stage B now runs both clocks: [report](lidar/operations/l3-candidates-corpus-dwell-2026-10.md) (#758).
- Moved the dwell policy's drift rule onto L5's tracker configuration and added `dwell_policy_t40_drift2m` and `dwell_policy_t40_median` (l3bg0017): over Lombard–Laguna the running-median rule gives exactly the 1 m rule's 21 absorptions and 2 m adds one, while on kirk0 either absorbs the parked car at 40.1 s, so the 1 m first-estimate rule stays for Stage B: [report](lidar/operations/l3-dwell-policy-drift-2026-10.md) (#758).
- Tried the support filter on top of CMR with the cell tercile (l3bg0018): it removes 0.07 of the 1.55 unlabelled clusters a frame and a third of the pedestrian gain, so the cell tercile stays an option; on CMR alone it lifts kirk0's HOTA from 0.533 to 0.559 and IDF1 from 0.593 to 0.638 at six points of pedestrian recall: [report](lidar/operations/l3-region-levers-kirk-2026-10.md#follow-up-the-support-filter-on-top-l3bg0018) (#758).
- Added the replay options `dwell_policy_t40` and `dwell_policy_t60` and replayed the Lombard–Laguna placement with each under CMR (l3bg0015): at 40 s the policy keeps CMR's moving tracks (1,044 of 1,045, where 20 s kept 1,003), leaves one stationary track over 60 s, and absorbs 21 tracks against 86 with no re-track excess; 60 s lets five long stationary tracks through and spares one pedestrian-classed track. Stage B (l3bg0009) gains the 40 s arm: [report](lidar/operations/l3-dwell-policy-clock-2026-10.md) (#758).
- Swept the 23 corpus placements for unrecorded knocks with `lidar-pose-step` (l3bg0014): seven hold a persistent pose change of 0.03° to 0.27°, and six corpus cases are scored across one (first segment marina-webster-beach, embarcadero-bryant and van-ness-sacramento, where the sensor was knocked and adjusted for twelve minutes; second segment haight-divisadero, marina-webster-beach and van-ness-sacramento); the site index's static parts catch the large changes and miss the small, so the sweep belongs in corpus preparation: [report](lidar/operations/l3-corpus-pose-sweep-2026-10.md) (#758).
- Added the replay options `region_overrides_cell_tercile`, `volatile_window_cap_1m` and `volatile_window_cap_2m` and scored the region map's two levers on kirk (l3bg0010): bounding the volatile window lets half the overrides-off flood back (6.1 unlabelled clusters a frame against 0.31) because the flood varies by metres too; the cell's own tercile, which changes the override of 39% of kirk0's cells, recovers pedestrians and buses alone but trails CMR, and on top of CMR raises pedestrians from 0.76 to 0.88 while tripling the unlabelled clusters at level HOTA, so CMR stays the L3 candidate: [report](lidar/operations/l3-region-levers-kirk-2026-10.md) (#758).
- Raised the DBSCAN input cap under CMR on kirk (l4clus0002): at 16,000 W3 retention rises from 0.869 to 0.972 (trucks 0.810 to 0.979) but fragmentation stays at 17%, recall and HOTA move in the third decimal, and the kirk0 frame-time p99 rises from 48 to 129 ms on a busy Mac; with every return in, the gaps between near fragments are 93% returns L3 still absorbs, so the cap stays at 8,000 for detection: [report](lidar/operations/l4-dbscan-input-cap-2026-10.md) (#758).
- Added `lidar-ground-truth-eval fate`, which joins the replay's foreground-complete observation log to the reviewed masks by packet identity through the capture (every one of 1,678,623 returns matched or proven absent except the last frame's, which has no successor to check) and says which stage lost each return (geom0004): under the shipped L3 the background model takes 45% of kirk0's reviewed returns and the fragments are what it leaves (97% of the missing returns of fragmented instants); under CMR L3 keeps 98% and the losses are L4's, the input cap near the sensor (10.6%, 22% of truck 1), DBSCAN noise at 20 to 35 m and the height band beyond 35 m; the shipped defaults keep 54% of the foreground the pack was labelled on: [report](lidar/operations/w3-return-fate-kirk0-2026-10.md) (#758).
- Added `lidar-pose-step`, which fits a robust rigid transform between the static background of two raw-capture windows (median range per ring and 0.2° bin, point-to-plane under Huber and Tukey losses, sector jackknife and held-out sectors, abstention on one-plane or one-sector support), and answered the scene-change sprint's S2 with it (l3bg0013): the Lombard–Laguna event is a 0.262° yaw, 0.094° tilt and 6 mm step within 0.2 s at 34:00.1 into the placement, 30 to 130 times the largest of 18 quiet pairs and removed by the fit in every sector; a second change at +121 s removes the tilt and adds yaw, and the sensor is picked up from +285 s, 77 s of which the dwell report's last bin had read as the event's tail: [report](lidar/operations/l3-scene-change-pose-step-2026-10.md) (#758).
- Put the dwell policy on the two labelled kirk captures under the shipped L3 and CMR (l3bg0011): it absorbed no moving road user, and its one absorption under CMR on kirk0 was the parked car the reviewed pack labels in every frame, which accounts for the whole per-frame drop (false negatives 928 to 1,419, HOTA 0.533 to 0.494); the sweep's ground truth labels the same returns noise. Measured CMR's W3 for the first time: retention 0.869 against the shipped 0.494, fragmented instants 17% against 36%, pedestrians 0.83 against 0.17: [report](lidar/operations/l3-dwell-policy-labelled-cost-2026-10.md) (#758).
- Set the posted limits of nine survey sites: s02, s03, s04, s12, s14 and s18 to 20 mph, and s16, s20 and s22 to 30 mph, on the field marks the scene pages are generated from (#760, #761).
- Made the field marks the one source for the survey corpus: one pagination template replaced the 25 generated survey pages and `scene-sites.json`, `build-site-index.py --marks-only` refreshes the index without the archive, and `make check-scene-data` fails CI on any drift (#762).

## October 15, 2026 - Survey pages lead with the speed result, and VRLOG seek no longer races the replay loop

- Rebuilt the street survey pages on velocity.report from the Claude Design handoff, for the one measurement published today. The listing puts the map beside a list of every site with a sparkline of its speed distribution and its P85, with search, year filters and a sortable table; a site page opens on a one-sentence key observation and the vehicle speed card (histogram, P50/P85/P98/max, an expandable detail panel, chart PNG and share link), with the 3D player below it in an Evidence section and data and methods last. The speed figures are read from each recording's exported `timeline.json` at build time (`public_html/src/_data/surveys.js`), so they no longer wait for the player; one model and chart module (`survey-model.js`, `survey-charts.js`) runs in both the Eleventy build and the browser, with 28 tests across five files (#755).
- Added a blank `speedLimitMph` front-matter field to all 25 sites: until it is set a page draws no limit line and no over-limit share, and a limit that falls between 5 mph bucket edges gives no share rather than an estimate. Sites can hold several recordings (`src/scenes/<site>/recordings/<name>/`, a scene export or a `summary.json` for a radar survey); a site with two gets a recording menu, a picker for which to compare and which is the baseline, and a compare view with a percentile dot plot, a values table with deltas, distributions on one scale and comparability notes (weekend, pipeline build, radar vs LiDAR). Metric families are a registry holding vehicle speed alone; listing filters and per-family columns appear once there is more than one (#755).
- Fixed VRLOG seeks racing the replay loop, which read frames without the lock seeks take: a seek could report the frame after the one it landed on (`TestPublisher_VRLogReplay_Seek` failed in CI on #748 with "expected frame 3, got 4"), and a frame read before a seek could be published after the seek had drained the queue, so a client saw the old position after the new one. The loop now reads under the seek's lock, and a publish lock taken by both orders the loop's last check against the seek's drain (#754).
- Ran the fortnightly LiDAR market review for October 15 and moved the October 11 review into the 2026 archive. Every price came from a search snippet, so no offer was verified and the shortlist stayed empty (#753).

## October 14, 2026 - Label sets for a team of labellers

- Planned the tooling a team of labellers needs before a second person is given a view ([plan](plans/lidar-label-set-team-workflow-plan.md)): one annotation tree, merges Git finishes, the object proposer in Go, `labels diff`, a one-capture clone, editing without a server, reader levels and label checks in the window. Ran Propose objects on the two pedestrian and cyclist windows cut for the dataset: 688 moving proposals at Columbus and Broadway in 114 s, 1,016 at Embarcadero and Folsom in 82 s (#748).
- Gave the annotation tree one layout, locally and in the dataset: `<capture>/<set>/` for a label set, `<capture>/<set>/views/<view>/` for a pack linked to it, `<capture>/packs/<run>/` for a pack not in a set yet. Exports land in their capture's `packs/`, the first save creates the set in the capture folder, and the server lists and resolves packs anywhere in the tree, so one `--lidar-annotation-dir=<clone>/labels` serves every capture. `labels nest` moves the old local tree and a dataset's set-beside-view folders into it, refusing the whole run on any problem ([layout](lidar/operations/label-sets.md#where-things-live)) (#748).
- Added `min_reader` to `labels.json`, pack manifests and `physical-references.json`, in Go and the macOS client. A build refuses a file that needs a newer reader and says to update, rather than misreading it; files at level 1 do not carry it, so the build that merged #744 still reads them ([reader levels](lidar/operations/label-sets.md#reader-levels)) (#748).
- Pinned each review to the masks it rests on, not only to a membership revision, in `physical-references.json` (reader level 2). A copy with no history can now tell a changed mask from an unchanged one, so an edit elsewhere leaves a review holding with nothing re-pinned, and `physical-references.json` changes only when a reviewed object's masks do. `annotation-reference repin` brings older pins to their masks ([guide](lidar/operations/label-sets.md#editing-from-the-dataset)) (#749).
- Let Git finish a merge of label sets. `labels git-setup` installs a `labels.json` merge driver, which keeps this branch's head and records the merge, a record-by-record driver for `physical-references.json`, and hooks that run `labels finish-merge` before the merge commits: the merged files become the next revision and every view is checked. A set left mid-merge, by a rebase or a clone without the hooks, opens for nothing else, in Go and the macOS client. In a two-clone fixture, edits to one chunk file in windows 0 and 1 merged into one revision with nothing left for Git to report (#749).
- Added `labels diff`, which says what a change did to objects and masks between two folders or two Git revisions, as text, JSON or Markdown for a pull request, and `labels check-tree`, which checks every set and view of a dataset's `labels/` at once. On the clone, `check-tree` finds kirk0's view still beside its set, for `nest` to move (#749).
- Added `tools/s2-archive/clone-labels.sh`, which clones one capture's labels for labelling: no LFS/Xet content at checkout, a sparse checkout of `labels/<capture stem>/` and the dataset's top-level files, then that folder's LFS/Xet content alone, and `labels git-setup`. Measured from the Hub for kirk0: 111 MB in 18 seconds, against 74 GB for the dataset. The Hub accepts a partial clone (`--filter=blob:none`) and then fails to serve the blobs it left out ("expected 'packfile'"), so the script takes every plain-Git blob, a 2 MB pack ([guide](lidar/operations/label-sets.md#editing-from-the-dataset)) (#750).
- Moved the hooks `labels git-setup` installs into the clone's own `.git/hooks`: they name the machine's `velocity` binary, so a tracked `.githooks/` would show as modified in every other clone (#749).
- Added label checks, as warnings in a Checks panel of the macOS annotation window and as `velocity lidar labels check`: an object seen in one frame, a gap of more than 10 frames, a centre moving faster than its class can, a return two objects share, a mask of one or two returns, and two objects within 0.5 m for three frames. Go and Swift run the same rules on a shared fixture, message for message. On kirk0's reviewed reference (4,102 masks) they find 152 tiny masks and 4 gaps and nothing else, in 7.5 s from the CLI ([checks](lidar/operations/point-annotation-tool.md#checks)) (#751).
- Updated the web app's SvelteKit to 3.0.1, Svelte to 5.57.2, Vite to 8.3.4, Prettier to 3.9.10, and patch releases of eslint-plugin-svelte and `@types/node` (#747).

## October 13, 2026 - kirk0's labels published with an editable view, an experiment queue with progress, and its first overnight run: W3, the region map, a dwell policy and a range-adaptive eps

- Made Go write `labels.json` exactly as the macOS client does, keys sorted and indented, with parity fixtures on both sides. Both rewrite it on every save, and Go's struct order meant the first window save after a Go write reordered the whole file (#744).
- Added `labels publish --replace`, which refreshes a published label set that is behind its source and refuses a copy someone has edited, one that is ahead, and one that went another way (#744).
- Added `annotation-reference repin`. A review pins the membership revision it was made against, and a published copy cannot rebuild an older revision, so every review would read as no longer retained after a published edit. The editor, who still has the history, moves every review whose frames the edit did not touch to the new head (#744).
- Added `labels publish-view` and `labels check-view`. A view is the pack the labels were drawn on, published beside its label set with its data and physical references. `check-view` tests a view as a fresh copy of the tracked files would hold, which is the check to run before committing an edit ([guide](lidar/operations/label-sets.md#editing-from-the-dataset)) (#744).
- Taught `stage-label-sets.py` to stage views, to keep a set already published at the same head, and to ignore the editors' working state (locks, revision archives, regenerated proposal layers). Its tests now run in `make test-python` (#744).
- Staged kirk0-reference as the dataset's first label set: kirk0 became capture `20251205T1417_8085875c_kirkham-9th` (Kirkham at 9th). Attaching the labelling run's pack made revision 2,233 with no samples skipped, and all 25 reviews re-pinned to it. `check-view` passes on the published copy. In a scratch clone, a one-mask edit committed three lines of `labels.json`, one line of `masks.ndjson` and 56 lines of `physical-references.json` (the re-pin). Published to the Hub on 2026-10-13, in the corpus's first push. The Clarendon report PDF had to be moved into Xet from its first commit: the Hub refuses a push in which any commit holds a binary file in plain Git (#744).
- Made the macOS window grant, and name, the folder that holds a pack's label set. A dataset view keeps its set beside it, not in `labels/` (#744).
- Moved label set heads to a storage layout for plain Git, in Go and the macOS client. Records are one per line, and masks and foreground returns are split by 100-window range into `masks/` and `domain-returns/`, so a mask edit rewrites one small file and every text file stays under Hugging Face's 10 MiB limit. The digest stays defined over the canonical encoding, so no state, journal or pin moved; `labels relayout` converted the five local sets and the published copy with their digests unchanged ([format](../internal/lidar/annotation/labelset/README.md#storage-layout)) (#744).
- Took the label set's text out of LFS: the Hub now shows a mask edit as one changed line of a chunk file, and staging refuses any plain-Git file over 10 MiB, since the Hub rejects a whole push for one (#744).
- Added `labels rehead`, which finishes a Git merge by making the merged files the next revision after validating them. Two clones of kirk0's view each removed one return from a different mask in one chunk. Git merged the chunk itself and conflicted only on `labels.json` and the re-pinned `physical-references.json`; keeping each clone's own copy, `rehead` then `repin` made revision 2,235 with both edits and a clean `check-view` (#744).
- Stopped opening a label set from rolling another branch's edits onto it. A journal is local and outlives a checkout, and a journal one revision ahead looked exactly like an interrupted save. Commits now mark the revision they make in `.pending`; only a marked journal is recovered, and any other foreign journal is refused (#744).
- Designed an experiment queue in the [experiment queue plan](plans/platform-experiment-queue-plan.md): one checked-in spec per experiment under `data/experiments/<area>/<slug>.md` (a 4-to-6-character area and a 4-digit number, e.g. `l3bg0006`), naming the questions it answers, its dependencies, its arms (parameter sets only), its case set and steps that are job kinds, planned kinds or manual steps (implement, capture, label, annotate, review, freeze, decide, write) closed by a checked artefact; expanded into the existing job contract; claimed from the planned NAS hub by pulling workers with capabilities, renewed leases, a disk gate and an orphan-reclaim policy per experiment; HINT's waiting, guarded continue and notification lifted into a persisted manual step; and a weekly cadence from briefing questions to proposed specs, a queue review, reports and decisions (#746).
- Built its first phase: `internal/experiments` (spec parsing with unknown keys refused, validation of slugs, areas, questions, dependencies and cycles, arms, case sets, capabilities, step kinds read from the job registry, estimates in hours only; per-experiment estimates along the longest step chain; readiness; the longest open chain), `cmd/tools/experiments` (`validate`, `graph`, `check-graph`, `next`, `show`, `new`), `make check-experiments` in `make lint`, and a generated [dependency graph](../data/experiments/DEPENDENCIES.md) that a test holds to the specs. Wrote fifteen specs in five areas: the seven October L3 and geometry experiments as answered, with their actual times beside the estimates, and eight proposed follow-ups (the region map, the dwell policy, Stage B, a held-out labelled window, Pi timing, the low-speed label, W3 and the range-adaptive eps of D-28) (#746).
- Ran the queue's first overnight batch of four experiments, each unit marked by the lane that ran it, so a restarted lane skipped what was done and every rerun is recorded with its reason: the four implementation steps were done by agents in 15 to 35 minutes each against 4 to 16 hours estimated for a person, and the machine steps' actual wall times ran from a fiftieth of their estimates to nearly seven times them (the label-free screens, estimated at 2 minutes, took up to 13), which the unit records now hold for recalibration (#756).
- Added the replay option `dwell_policy`: L5 keeps a stationary clock per track (0.5 m/s, 1 m drift), and a confirmed track stationary for 20 s has its returns absorbed into the L3 background and is ended with the new expiry reason `absorbed`; over the 39-minute Lombard–Laguna placement under the overrides-on retune it removed every stationary track over 60 s (14 to 0) and cut stationary track-seconds from 3,818 to 625 while keeping 1,003 of 1,045 moving tracks, and showed the retune's foreground growing with uptime where the shipped L3's does not; it also absorbed 16 standing pedestrians: [report](lidar/operations/l3-dwell-policy-arrival-2026-10.md) (#756).
- Recorded the L3 region map in replay evidence (the background and region snapshots at identification and at the end, with each region's and cell's variance tercile) and added `lidar-region-map`, which dumps it one row per cell; placing kirk0's reviewed road users and the overrides-off arm's flood on it confirmed that the volatile tercile holds the flood (96% on kirk0, 91% on kirk1) but not that traffic during settling puts lanes there: kirk0's settling window held almost no moving traffic, and lanes are volatile for the surfaces behind them and for region merging, so the attribution report's mechanism is corrected: [report](lidar/operations/l3-region-tercile-mechanism-2026-10.md) (#756).
- Added the replay option `range_adaptive_eps`, Fontalvo et al.'s range law for the DBSCAN neighbourhood (λ 1.9, the Pandar40P's 0.337° vertical spacing, never below the shipped eps), and scored it by W3 on kirk0 for D-28: fragmentation at 20 to 50 m stays at 54% and 46% and nothing merges, because the horizontal gap between returns at those ranges is well inside eps: [report](lidar/operations/l4-range-adaptive-eps-2026-10.md) (#756).
- Measured W3 on kirk0 with a new `lidar-ground-truth-eval retention` subcommand, which matches each cluster's retained points to reviewed masks by exact float32 identity: half the labelled returns (0.494) reach a cluster, 36% of the instants that do are split, peaking at 20 to 50 m (54% and 46%) and on trucks (59%), no cluster merged two reviewed objects, and one parked car is 550 of the 917 missed instants inside 20 m; the first experiment run end to end through the queue (geom0003): [report](lidar/operations/w3-retention-fragmentation-kirk0-2026-10.md) (#756).
- Built the progress half of the experiment queue's Phase 1: a step fans out into units, one per arm and case, each a JSON file in a state directory outside the checkout, marked started, done or failed by the lane that runs it, or closed by a person with its artefact (a commit, a `D-NN`, the report); a unit waits only for the units of earlier steps it reads; only approved experiments run, and a unit another worker holds is taken over only when it is stale, the experiment's `reclaim` allows it and the worker reclaims orphans; `experiments status` reports units done and time left, rescaled by how the done units ran against their estimates, and `experiments units` gives a lane its units with each arm's tuning file and replay options read from the spec ([Progress](../data/experiments/EXPERIMENTS.md#progress)) (#756).
- Made `lidar-state-estimation-baseline` write each case's summary, `case-summary.json` with the manifest, parameter and binary digests it was made under, before `-discard-evidence` deletes that case's database, so a failed corpus run keeps what it finished (#745).
- Added `-resume` to `lidar-state-estimation-baseline`: it reruns an interrupted run's `-out`, reuses each case summary whose identity matches, and refuses to write over any output an unfinished case left behind (#745).

## October 12, 2026 - Capture-bound annotation label sets, two-pass podcast transcription, the attitudes report read in full, the weekly research briefing, L3 region overrides attributed, and the geometry candidate held out

- Planned capture-bound annotations ([plan](plans/lidar-capture-bound-annotation-format-plan.md)) after finding that labels bound to one run's export: two runs of kirk0 with byte-identical points got different pack digests, and every save stored the whole document (2,231 revisions, 42 GB, for a 26 MB head). Decided with the operator: the packet key is a digest of the packet's bytes, annotation stays downstream of foreground separation, only the current state is published, and the version 1 pack writer goes (#744).
- Built label sets (`internal/lidar/annotation/labelset`): labels cite returns by (packet key, block, channel), history is a journal of deltas under a canonical head and state digest, and a set binds any capture file holding its packets; the parser keys every packet, the VRLOG records each frame's return identity, export writes only version 2 packs (with `packets.bin` and `returns.bin`) and keeps only foreground-classed points under `foreground_only`, the macOS window saves label sets and opens version 1 packs read-only, and splits, physical references, features, evaluators and the server read a linked pack's membership through its label set ([guide](lidar/operations/label-sets.md)) (#744).
- Migrated the five version 1 packs that held labels by an exact mapping onto decoded returns: every one of 6,897,651 pack points matched one return, 2,756 revisions became journal lines (kirk0's 44.7 GB of history a 23.5 MB journal), the kirk0 reference head projects back identically, its tuning split re-froze with every pin holding, reviewed-mask scores on the sweep's ground truth reproduce exactly, and the columbus-broadway labels migrated from a source roll bind to the published PCAPNG; a census of 238 captures (212,082,914 packets) found no packet key twice within a file ([report](lidar/operations/annotation-label-set-migration.md)) (#744).
- Showed where labels live and which captures they match: the gRPC stream now carries each frame's packet keys, so the macOS annotation window says whether the main view replays this label set's capture (by content, whichever verified file plays); the window lists a label set's verified capture files and its migration source, and a read-only version 1 pack names and opens its migrated version 2 copy; the Segments page lists every annotation pack with its label set, verified captures, and where a migrated version 1 pack's labels moved ([guide](lidar/operations/label-sets.md#where-it-shows)) (#744).
- Cut over to version 2 with no dual path: the nine version 1 packs, their split and the migration reports moved to `work/annotation-v1/` on the LiDAR volume (51 GB, nothing deleted), and the version 1 reader, the `annotations.json` store and its revision archive, `labels migrate`, `lidar-annotation-prune`, the server's `migrated_to` and the macOS read-only and successor paths were removed; a pack's membership is now read and written only through its label set, the first save creating one beside the pack, and a version 1 pack is refused with a pointer to the git tag `annotation-v1-reader` ([guide](lidar/operations/label-sets.md#version-1-packs)) (#744).
- Added [podcast-transcribe](../tools/podcast-transcribe/README.md) and the `/podcast-transcript` skill: an Apple Podcasts, Castro or Spotify episode transcribed by Whisper and by Parakeet, aligned word by word, reconciled for sense by an agent and checked against both passes for invented or dropped words; the full text is archived outside the repository and documents cite it by path and SHA-256 (#741).
- Read the AAA Foundation's _Attitudes Toward Speeding_ in full (196 pages) for the [attitudes plan](plans/platform-speeding-attitudes-and-aggressive-driving-plan.md): the five mindsets from Table 13 and Appendix D, the Discussion and Figure 16, five places the report disagrees with itself, the radar-detector and leader-following strategies, California's state-level estimates and every figure the plan takes from it checked against the text; the title corrected from "Towards" (#741).
- Summarised the lead author's interview on Streetsblog's _The Brake_ beside the report, listing where her spoken account and the report's tables differ, with the transcript archived outside the repository (#741).
- Reviewed the week's roadside LiDAR and safety literature in a [briefing](lidar/operations/brief/research-briefing-2026-10-12.md): no definition changed; the FHWA SSAM user manual, read for the first time, confirms the 5 s PET default the behaviour plan carried as secondary (B8 answered), Waymo's ESV26-294 comparison of naturalistic and police-reported VRU rates entered the crash-data plan's sources, and an RTK-referenced probe vehicle and a point-count covariate for weather comparisons were logged as open questions; the owner adopted the probe vehicle as a proposed external reference with an `M` backlog item and deferred the point-count covariate until the corpus gains a wet or snowy capture ([D-29](DECISIONS.md#d-29--research-briefing-decisions-october-12-2026)); a retry of the unreachable sources read the SSAM screenshots (PET 5.00 and TTC 1.50 on a new case file) and the Patna PET paper in full, and two abstracts and one occlusion-tracking paper in part, none changing a definition (#743).
- Added the replay experiments `region_overrides_volatile_only` and `region_overrides_quiet_only` (`l3grid.BackgroundParams.RegionOverrideScope`, default off, fingerprint-neutral) and `lidar-bench -experiment`, which applies the background experiments through the replay harness's own function, records them in the benchmark JSON and refuses to compare such a run with a baseline without them; tracker experiments are refused there because the benchmark would run them as the baseline (#742).
- Attributed the B8 region overrides' recall cost on kirk0 and kirk1: keeping only the volatile tercile's ×8 window recalls 0.613 of kirk0's road-user object-frames against the shipped 0.587, while keeping only the quiet terciles' windows is the overrides-off arm to the third decimal (0.930, 9.9 unlabelled clusters a frame), so it is the volatile window, not the quiet ones, that absorbs road users: [report](lidar/operations/l3-region-override-attribution-kirk-2026-10.md) (#742).
- Swept kirk0 with every config in four override modes (518 configs, 2,083 runs): switching the overrides off never raised recall without raising the spurious clusters, and at every budget the best overrides-on config matched or beat the best overrides-off one; then ran four overrides-on retunes from the September frontier through the harness, where `closeness_multiplier` 2.0, `post_settle_update_fraction` 0.005 and `foreground_min_cluster_points` 8 took kirk0 recall from 0.587 to 0.888 (pedestrians 0.28 to 0.76) at the shipped false positives, HOTA 0.376 to 0.545 and IDF1 0.350 to 0.607, and covered all 49 labelled kirk1 road users against 38; on the 23 corpus sites, label-free, it confirmed 56 % more moving tracks and 59 % more stationary tracks over 20 s: [report](lidar/operations/l3-region-override-attribution-kirk-2026-10.md) (#742).
- Measured the height band floor at road height (`height_band_floor` −2.0 for the 2.3 m mount): it removes every road-surface cluster in every regime tried and 18 to 32 % of kirk0's unlabelled clusters, for at most 0.2 points of recall; found that `lidar-bench` clusters bare foreground with none of the product's L4 filters, so the annotation-scored sweeps' spurious and fragmentation figures are for a different L4 (#742).
- Replayed the geometry convergence candidate, the alignment candidate, A2 and the candidate at σ × 1 on the second five-minute segment of all 22 corpus sites, which no geometry screen had read: the heading holds after four seconds (G3 0.032 and 0.022, 12 sites at the level against 10, median axis error 1.6 to 1.7° at 21 and 22 sites) but not between 2 and 4 s, containment and extents hold, and the lateral margin over the alignment candidate holds at two thirds on matched windows (p99 0.164 against 0.172 m) but not per site: [report](lidar/operations/geometry-convergence-heldout-2026-10.md) (#742).
- Fixed `lidar-state-estimation-baseline` writing the solid-body summary only when the `solid_body` experiment was named: an arm run from a parameter set recorded its solid bodies but its summary had no section; the replay result now says whether the solid body ran, from the tuning block or the experiment, with a test (#742).

## October 11, 2026 - LiDAR experiments, the :8081 replay, tooling, market reviews, and corrected references

- Split the [LiDAR market watch](platform/hardware/lidar-market-watch.md) into one current assessment and annual review archives, preserving both published entries and their old anchors; separated model facts from offers, made availability and snippet evidence explicit, and updated the fortnightly review skill to expire offers after 28 elapsed UTC days without refreshing blocked observations (#740).
- Moved the solid-body options into the tuning config as one optional block, `l5.cv_kf_v1.solid_body`, absent from the defaults so their fingerprint stands; the replay experiment names became aliases that set the same keys, and the strict loader checks an optional block's keys only when it is present (#720).
- Let the :8081 PCAP replay start from any tuning config under the config directory: `GET /api/lidar/configs` lists every `.json` file with its fingerprint and whether it can be applied, the replay form gained a Tuning Config dropdown filled from it, and `tuning_config` on `POST /api/lidar/pcap/start` applies the whole file before the replay and echoes its fingerprint; the live pipeline now hands over full members while the block asks for them (#720).
- Refused a config file the runtime path could apply only in part: one that differs from the running server in an engine selector, the `pipeline` block or an L4 key outside DBSCAN's three is listed as not applicable and refuses the replay start, where before such keys were skipped without a word; a later `/api/lidar/params` edit also stops the file being reported as active (#720).
- Checked in the reported arms as parameter sets in [config/experiments/](../config/experiments/README.md) (the shadow, A2, the alignment candidate and the geometry convergence candidate) with a test that fails when a set changes a key its README row does not name, and wrote the steps agents follow to build a set for each new arm in [CONFIG.md](../config/CONFIG.md#experiment-parameter-sets) and AGENTS.md (#720).
- Ran kirk0 through a scratch server from the candidate set: the running parameters read back equal to the file except the source, and against the defaults on the same settled grid the run confirmed 86 tracks to 76 with a mean box of 1.90 × 0.80 m to 1.79 × 0.73 m; the replay form's own fields started the settle-and-record run with the set applied (#720).
- Added `make scene-variants`: one window of a site replayed once for each tuning config of a set, through `publish-scenes.py`'s own replay with `tuning_config` on the start, and exported each time as a web scene in a published scene's `assets/` layout, with a `set.json` naming each variant's file, both fingerprints, run, VRLOG, `tuning_hash` and build. It refuses a set whose files the server cannot apply before any replay, and fails one whose variants exported the same `tuning_hash`. The first set puts the four experiment configs against the defaults on the W7 end-on truck windows. The tool ran end to end against a dev server on kirk0, the four configs exporting 153 frames each with distinct `tuning_hash` values; the set itself has not been run, since its captures are only on the operator's volume ([runbook](../tools/s2-archive/README.md#scene-variant-exports), [first run](plans/lidar-scene-variant-exports-plan.md#first-run-against-a-server)) (#730).
- Made `publish-scenes.py` take only a run created since its own replay start, where it had taken the newest run of the file, which is ambiguous once one capture is replayed more than once; the binary and server half of the scene-assets preflight became `scene-build-preflight`, shared by both batches (#730).
- Planned the scene variant exports ([plan](plans/lidar-scene-variant-exports-plan.md)) and explored what a vision model and a fixed-scale renderer would add to annotation review ([exploration](plans/lidar-model-assisted-review-exploration.md)): proposals graded by a person, borderline cases queued by disagreement, margin and carry stops, and HINT extended with graded subjects rather than replaced. (#727).
- Made the scene-capture CLI exit when the headless browser cannot start: the local file server it starts first is now closed on that path, and when closing the browser fails, so a missing or mismatched Chromium build prints one line naming `make install-scene-capture-browser` and exits 1, where it used to print a stack and never exit (#738).
- Read Baumann et al.'s released background-subtraction code and paper against the L3 grid and wrote a [comparison](../data/maths/proposals/20261011-beamwise-background-subtraction-comparison.md) for adversarial review: their window is learned per beam while ours is imposed by range (2× to 33× wider at the median cell, 6× to 129× under region overrides), on road-backed beams that absorbs a fixed band of about 15 cm above the road as configured and 35 to 46 cm with region overrides, their precision comes from a spatial filter L3 lacks, and seven evolution steps are priced with an experiment and twelve falsifiable claims; corrected the window briefing's expansion of CFTA (#737).
- Reviewed that comparison adversarially: re-derived the absorbed-height band, decomposed the paper's gains into model and filter per sensor, falsified the spread-collapse claim by fixed-point arithmetic, resolved the return-mode question for kirk0 (single return) from its packets, and simulated the shipped L3 to find that a revealed surface flanked by road clears in 56 frames while a car that parks after settle is absorbed only after a wait equal to the background's age (hours in deployment, never with region overrides off); priced the steps again (new config keys move the perf fingerprint; replay experiments do not) and wrote a two-stage decision rule: [review](../data/maths/proposals/20261011-beamwise-background-subtraction-review.md) (#737).
- Ran the review's five zero-code L3 arms on kirk0 and kirk1 through the campaign harness and scored them with the Stage A metrics: holding the B8 region overrides off takes kirk0 road-user object-frame recall from 59% to 94% (pedestrians 28% to 91%) and covers 49 of 49 labelled kirk1 road users against 38, at 39× the unlabelled clusters (mid-range speckle and flicker, not road leakage), 12× the per-frame false positives, and 5 to 36 new stationary tracks; a flat base window adds no recall and quadruples the speckle; no arm passes the rule, and the next arms need a range-adaptive support filter and the dwell policy as replay experiments: [report](lidar/operations/l3-zero-code-arms-kirk-2026-10.md) (#737).
- Implemented that support filter (E4) as `l3grid.SupportFilterParams` and the replay experiment `support_filter`, output-only and fingerprint-neutral, with tests, and reran A1 with it on kirk0 and kirk1: it removes about a fifth of the unlabelled clusters (the single-cell speckle) at under a point of recall, cuts identity switches from 430 to 338 and lifts HOTA from 0.309 to 0.336, but the rest of the flood is coherent flicker at 10 to 40 m that an index-space support test cannot separate from small objects; it does not replace neighbour confirmation and costs pedestrian recall on the shipped grid, so the next arm keeps the volatile tercile's widening with E4 on: [report, Section 8](lidar/operations/l3-zero-code-arms-kirk-2026-10.md#8-follow-up-e4-as-a-replay-experiment) (#737).
- Built W1a, the per-frame rectangle orientation fit (`l4perception.FitRectangle`): the closeness criterion of Zhang et al. (2017) searched over the quadrant, the axis as the circular mean of the near-best orientations with their spread as its plateau, a sigma from the edges under a 3° shape floor, and abstention on a wide sigma or plateau or weak edges, recorded on every solid-body row as a diagnostic under `solid_body_rectangle_fit`. On kirk0 it reads the body axis within 2.6° of the reviewed yaw at the median and 4.7° at p90 on all 21 poses, including truck 2's end-on strips where the tracked heading is 38 to 94° off, and label-free it sits 4 to 6° off the course at the median at every track age against the believed heading's 14 to 35°. A stride subsample had kept one face and dropped the other, and a count of near-best orientations had read two separate peaks as a narrow plateau; both are fixed (#720).
- Built W1b's first version, `solid_body_rectangle_heading`: the W1a rectangle fit becomes the solid body's heading observation, the axis a scalar Kalman filter modulo 90° with a 3σ gate and a restart after three refusals, labelled by the course at 2 m/s or more and by continuity below it, with the faces found and the spans admitted along it ([report](lidar/operations/solid-body-rectangle-heading-2026-10.md)). On kirk0 the share of rows more than 30° off the course after two seconds falls from 0.56 and 0.41 to 0.04, truck 2's heading from 75.8° to 1.1° off, and truck 1 grows from 5.9 to 8.6 m without growth admission; with containment, growth, centring and the vehicle floor in the course heading's place the mean box IoU reaches 0.549 and the body-centre lateral p99 0.099 m against A2's 0.413 and 0.291. On the 23-site corpus it beats A2 at every site on the share of rows over 30° off after two seconds, 0.23 and 0.26 to about 0.06, but raises the body-centre lateral p99 by 0.029 m against A2 with containment at 17 sites, and on the windows both arms score: the fit's frame-to-frame noise reaching the centre through the faces, the risk the plan named (#720).
- Added `solid_body_rectangle_course_fusion` after the first corpus sites showed the rectangle heading's lateral tail: at speed the course is a second observation of the axis, with a 3° sideslip allowance and the same gate, and a resolved body keeps its label while a turn's lagging course sits between two candidates. On the corpus it takes the heading share to 0.04 at both ages and cuts the lateral tail to 0.008 m; the full arm with it is level with the alignment candidate on lateral (the same matched-window p99, 0.171 m), ahead on held share at 21 sites, and on kirk0 ahead on heading (1.2° against 5.4° at p90) and box. A course rule for slow bodies was tried for car 8's one remaining wrong label and dropped: on a 0.3 s-old track the velocity is too uncertain to name a quadrant (#720).
- Settled the fit's σ scale on the full candidate (the rectangle heading with fusion, containment, growth, centring and the vehicle floor) with a second setting, `solid_body_rectangle_sigma_mid` at 1.5: on the 23-site corpus its matched-window lateral p99 is 0.162 m against the alignment candidate's 0.175, better per site at 15 of 23 on the body-centre and all-window p99 and at 21 on held share, with the fused heading share over 30° at 0.026 and 0.029; on kirk0 the axis stays within 1.0° of the bound at p90 and the switches sit just outside the band at 124. σ × 2 is level on the matched windows with narrower per-site margins (#720).
- Tried the report's first recommendation in the same run: `solid_body_rectangle_sigma_wide` weighs each fit at twice its own σ in the axis filter, and on the corpus it takes the matched-window p99 rise against A2 with containment from 0.023 to 0.005 m and G3 to 0.025 and 0.031, at the price of more lag on kirk0 (G1 p90 5.0° against 2.7°, inside its level) (#720).
- Fixed the solid-body summary's rectangle columns, which compared the fit's axis with the course modulo 180° where the fit is defined modulo 90°: on the corpus they read the fit as more than 30° off on 55 to 60 % of rows after two seconds, where the axis filtered from the same fits was within 30° on 94 %; kirk0's two traffic directions fold alike, which hid it from W1a. Re-read from the same evidence, the fit's own axis is over 30° off on 6 to 9 % of rows (#720).
- Made the rectangle fit's closeness loop five times faster, 587 to 110 µs per 256-point fit, by comparing in place of `math.Min` and `math.Max`; a test holds it to the old form at every quarter degree and kirk0's solid-body rows are identical to the bit (#720).
- Screened W2 on the 23-site corpus, alone and with the alignment candidate, and timed it ([report](lidar/operations/solid-body-containment-corpus-2026-10.md)): lapses halve at every site and the lateral p99 over every scored window falls 0.07 m at the corpus median, while the predeclared body-centre p99 rises at most sites only because the frames the hold keeps as body centre, which used to lapse, join its population; on the windows both arms score the paired difference is zero. The held share reaches 0.60 to 0.66, not the 0.95 the criteria record assumed the floor would give by construction, because the floor is the window-minimum trimmed span; and `Tracker.Update` p99 rose 71 % on A2 and 102 % on the shadow, outside G12. The held share and the G10 population are recorded as proposed amendments; the extent-accumulation backlog item closed on this score, as it said it would (#720).
- Found the containment cost in a CPU profile, the floor's window-minimum span search (21 angles, two order statistics each, over a near body's thousand-return membership every frame), and capped it: the angle is searched on a reproducible 256-point subset and the span read on every point at the angle found, so the floor is never below the whole cloud's window minimum. On kirk0 A2's `Tracker.Update` p99 goes from +71 % to −3 % and the shadow's from +102 % to +15 %, with the medians about 2.5× and the geometry identical to the row (#720).
- Built W2, `solid_body_containment`: the reported box is floored at the frame's window-minimum spans (the beliefs never read the floor), on the directions a fix left open the position is held to the interval the points allow by truncating its marginal to it with the belief's upper tail as the box, applied through the state's regression on that direction so the covariance stays positive semi-definite (adjusting the position block alone had left the next update's velocity gain unbounded, which doubled the lateral p95), and a body-centre claim no longer lapses while the points can hold it. On kirk0 alone it cuts A2's lateral p99 from 0.291 to 0.156 m, removes every excursion, halves the lapses and lifts the share of body-centre rows holding their points from 0.18 to 0.41, with identity inside the predeclared band; on the alignment candidate it keeps the lateral figure and takes the lapses from 62 to 27 (#720).
- Predeclared the geometry convergence levels (W0) in a [criteria record](lidar/operations/geometry-convergence-criteria.md): twelve levels with their operational tests, the identity band above the one measured no-op (the vehicle floor alone moved 19 switches with no scored pose changed), and the values today. Every solid-body row now carries the share of its cluster's points inside the box it reports and the cluster's spans along and across its orientation (migration 000059), and the solid-body summary and the track scorecard report containment, extent shortfall and the axis against the course by track age; on kirk0 the Go figures reproduce the hand analysis (A2 body-centre rows holding their points 18 %, length short in 45 %, axis 28° off at the median in the first second and 23° after four) and A2's other figures are unchanged (#720).
- Counted end-on truck windows for the convergence plan's second capture (W7): the corpus's 77 scored minutes hold 33 clean windows of a second or more within 40 m, 3 of them with the end face alone as kirk0's truck 2 was, all on the eleven straight-road sites; the archive is 514 minutes at the same sites, so the capture becomes a selection rule, two named tuning windows at 1st-mission and 3rd-folsom and a lot-drawn held-out segment with embarcadero-folsom first ([spike](lidar/operations/end-on-truck-window-spike-2026-10.md)) (#720).
- Made the benchmark’s tracker and classifier use the supplied tuning config instead of silently reading defaults, so its measured work matches the fingerprint it reports; default-profile work counters stayed equal to the committed Mac baselines (#728).
- Pinned L3’s mask-path stationary-object behaviour in deterministic tests: an unflanked departure ghost lasts through dwell, road neighbours erode a flanked ghost, arrival remains foreground without region overrides, and sky cells learn passing vehicles; tuning defaults and runtime behaviour did not change (#729).
- Made the server and offline replay, benchmark, split and settling tools refuse engine selectors with no implementation, rather than run the baseline algorithm under another name; reduced profiles still accept disabled layer suffixes (#731).
- Split Go CI into eight parallel test shards with a catch-all for newly added packages and a merged coverage upload; restored 31 previously omitted test packages, retained the existing race-test scope, and added `make test-go-shard` for local reproduction (#732).
- Moved the fortnightly LiDAR market-review method into a repository skill and replaced the shortlist with a maintained table of listed new and used prices, preserving the October 5 review the routine had not pushed (#733).
- Updated LiquidJS from 10.27.1 to 10.30.0 in both documentation sites (#734, #735).
- Traced the six corrected bibliography sources through their code and documentation contexts in the [reference audit](lidar/operations/brief/reference-audit.md#corrected-source-context); corrected author/year labels, removed the cooperative-observation paper's track-fusion claim and the Velodyne protocol-origin claim, and distinguished S3DB relative heights from absolute altitude. Retained all citation keys and historical reading statuses; L7 fusion and building-prior ingestion remain planned (#739).
- Renamed Bao’s 2022 HD-map survey citation to `Bao2022HDMap` in the bibliography and every citing document, updated the key-retention notes, and integrated current main while preserving the devlog’s recorded findings (#739).
- Audited citation names across all 156 bibliography entries and replaced misleading author/year, method and driver names with `Parker1997Cooperative`, `Li2005IMMSurvey`, `Chiu2021ProbabilisticMOT` and `HesaiLidarROS20`; corrected Chiu’s Kalman-filter description, resolved the Mahler note and abbreviated inventory keys, and removed obsolete citation-alias notes (#739).

## October 10, 2026 - A weekly research briefing skill, its routine, and citation coverage; FMCSA headway and speeding-attitude research

- Audited the paper and research-report references in the LiDAR briefings and `data/`, added 62 missing BibTeX entries, corrected the L-shape and Patchwork titles and the full AB3DMOT paper's key, and linked a [reference audit](lidar/operations/brief/reference-audit.md) that maps the additions and records two unidentified PET-study mentions. Bibliographic identity was checked against primary metadata; this did not validate the papers' numerical claims or change the briefings' Confirm statuses (#725).
- Added the first weekly research briefing, October 3 to 10: no definition changed, the Monfort and Mueller 2025 pedestrian curve added to the crash-data plan, a CAN-bus speed reference parked in the motion-capture plan, and a proposal to score L3 against point-wise static and dynamic labels, every figure marked Confirm because the primaries were unreachable (#722).
- Added the `/research-briefing` skill, the weekly review method that found and judged this week's sources: organisation and journal watchlists plus topic queries for discovery, then a repository-first evaluation that separates what the registry, the plans and the wording guard already hold from what is new, with Confirm marks for unread primaries and a "To fetch" list for the owner. A Monday routine invokes it in a fresh session and stops if the skill is absent from `main` (#721).
- Reviewed the roadside LiDAR and safety literature published from January 2025 to October 2026 against the repository in a [window briefing](lidar/operations/brief/research-briefing-2025-01-to-2026-10.md): no definition, benchmark kind or threshold changed. Adopted as references and open questions: the IIHS construction of the human crash rate for the Waymo areas, Monfort and Mueller's modern pedestrian harm curve, Ambros and Kieć's finding that the exponential speed-crash model overpredicts at low speed, Campolettano et al.'s observed limit-relative shares, the 2025 Traffic Safety Culture Index, Schäfer et al.'s sensor node whose error budget matches the convergence plan's, and the R-LiViT and HetroD datasets. Proposed and not applied: a grid-map extent comparison, a range-adaptive clustering arm for the sweep, and an L3 benchmark on released point labels (#723).
- Moved every research briefing into [docs/lidar/operations/brief/](lidar/operations/brief/) and made the `/research-briefing` skill write there, named by the UTC review date or by the window for a `--since` run, on a branch of its own when the Monday routine already holds the dated name (#723).
- Decided the thirteen questions the three briefings had left open and recorded them as [D-28](DECISIONS.md): B10 deferred until B1 is measured, the handheld instrument open until its specification is read, a heavy-vehicle band deferred with its trigger, the following surfaces renamed through the vocabulary plan; L3 scored on released point labels, two convergence-plan measurement items and a range-adaptive eps sweep arm as `S` items; both pedestrian harm curves pinned with their fleet years, the before-and-after model printed as a trend with its low-speed caveat, the 30 km/h effect deferred to reading, the Traffic Safety Culture Index as the attitudes series source, observed shares in the guide only, and one clause on what p85 is (#723).
- Reviewed FMCSA's Mississippi handheld LiDAR headway-enforcement evaluation and a supplied research briefing on it against the following metrics: the briefing's definition, its separation of clearance time gap from passage headway, and its duration-weighted exposure are what the registry and the behaviour plan already hold under `following_net_time_gap_s`; its rename would be churn; its one-vote-per-encounter site percentile is a real open question, logged as B10 beside the time-weighted histogram's reason for deriving none; and the programme is an intervention evaluation over officer-chosen observations, so it can validate enforcement outcomes and never a roadside sensor's accuracy. The registry now records the synonyms and reserves passage headway for a detector quantity ([briefing](lidar/operations/brief/fixed-sensor-research-briefing-2026-10-09.md)). (#719).
- Reviewed the AAA Foundation's _Attitudes Towards Speeding_ (2026) and _Aggressive Driving and Road Rage_ (2025) summaries and technical reports against the report and the behaviour plan, and planned how they enter the product: a pace-of-traffic line and limit-relative shares at 5, 10 and 15 mph over, the edges the attitudes report itself uses, with the share of respondents who call each band speeding cited by road type from a `surveys` group in the safety-reference edition; one wording guard with `speeder` and a word-bounded `rage`, which both studies' titles already fail; a mapping of the studies' behaviour themes to what a roadside sensor can and cannot observe; and a terminology contract that keeps "survey" as a deployment and the studies' mindsets, themes and prevalence figures off every page ([plan](plans/platform-speeding-attitudes-and-aggressive-driving-plan.md)). (#718).

## October 9, 2026 - The annotation window follows the chosen object, the solid body is aligned to the pilot's poses, and FMCSA's handheld headway programme against the following metrics

- Traced why the solid body tracked kirk0's car 8 within 0.25 m and neither truck: an end face's PCA axis seeded the heading across the truck and nothing corrected it (truck 2 76° to 126° off), one face's depth replaced the 4.5 m prior (0.625 m), and the merge test, comparing each box with the mean of every earlier one, refused truck 2's length for the 22 frames its side came into view; truck 1's cab was two fragment tracks and truck 2's cab never reached the tracker ([report](lidar/operations/solid-body-physical-alignment-kirk0-2026-10.md)) (#717).
- Added seven default-off solid-body experiments and scored them against the frozen kirk0 split: a course heading blended in as the axis and the course disagree took truck 2 from 76° to 1° off, growth admission took truck 1 from 5.9 to 8.9 m long and its centre error from 2.2 to 0.9 m with car 8 unchanged, a prior floor halved near-edge fixes, and face-plane spans changed nothing. Identity moved by up to 39 switches with no physical change, which is A2's sensitivity rather than an effect (#717).
- Found on the 23-site corpus that heading and growth together made the lateral tail worse at 17 to 19 sites: end-face-only fixes start sooner, say nothing across the body, and under the course heading the course never corrects itself, so a passing car drifted 3.1 m across the lane before its side was seen. Centring the body on the end face's own returns, refusing a narrow face only against a measured width, made the four together better than A2 at p99 at 17 sites and worse at 6 by at most 0.018 m, with 1.4 % more fixes and 4 % more lapses (#717).
- Measured the two gaps the alignment experiments had patched and planned what replaces them: the tracker's heading does not converge (a quarter of the corpus's moving rows are over 30° off their course after two seconds, because faces are found along the believed axis and nothing observes orientation), and half of A2's body-centre rows on kirk0 hold under nine tenths of their own retained points. A rectangle fitted to each frame's points gives the axis within 2.6° of the reviewed yaw. The [geometry convergence plan](plans/lidar-tracker-geometry-convergence-plan.md) proposes that observation and a containment constraint, sets heading, containment, centre, extent and identity levels for predeclaration, maps the planned heading, facet, extent and association work onto them, and schedules nine items from Sprint 0.5.2.0 to v0.5.7, reviewed for the maths of the two models and for sequencing before it was filed (#717).
- Timed the four on kirk0 in a balanced order: `Tracker.Update` rose 19 % at the median and fell at p99 on A2, rose 12 % at p99 on the shadow, and a frame's p99 moved 1 to 3 %; on the synthetic end-on truck growth admission costs 2.2 times (#717).
- Ran the physical-reference pilot on kirk0 and froze its first split: three vehicles in the slow lane fitted, reviewed and joined by two following references (car 8 behind truck 1, truck 2 behind car 8), then F0's control and near-edge arms scored against 22 poses and 11 gaps. Car 8 is within 0.25 m in both; neither arm builds either truck's length, so the near-edge arm holds truck 1 at 5.9 m of 10.6 with its rear right and centre 2.2 m back, both hold truck 2 end on as a 0.6 m box turned across it, and every truck 2 gap is 1.6 to 2.2 m long ([report](lidar/operations/physical-reference-pilot-kirk0-2026-10.md)) (#716).
- Made clicking an object in the annotation window frame it in all six views and follow it as the frames step: an untouched view keeps it centred and only grows, a view the operator moved keeps their offset, a frame it is not labelled in is placed between the labelled frames either side, and the 3D view glides to look at it along the sensor's line of sight from at least 10 m, a distance that only grows while it follows, since a camera fitted to an oncoming car's front sat so close the car drove past it. The 3D view and the elevations now draw each physical reference's whole box, stood on the object's lowest return, in the overlay's unsaved, proposed and reviewed colours (#716).
- Fixed four things an operator hit on kirk0's truck 1. Option-clicking a stray return left it in the mask, because the brush took its depth from the road beneath it; a subtracting brush now rides the object's own returns, and option-click with the lasso removes the one under the cursor. Turning a fitted pose swung it about its front face and stuttered as the pivot moved with each update; it now turns about the centre held at the start of the drag. The arrow keys now step frames wherever the focus is, not pan the 3D camera. The mode menu is pinned at the top of the right column, and the frame buttons no longer jump as the background line changes length. The window opens with the 3D view at a quarter of the height and the Top view at 38% of the width beside the elevations, kept as fractions: AppKit's split views shared the space by minimum sizes in points and gave the 3D view nearly the whole height. Every frame is now named by its sample, as tools and records name it, with the recording's frame number second: sample 500 had been "Frame 501 of 832" in one place and "Frame 504" in another (#716).
- Put fitting into the macOS annotation window: **Fit object** and **Fit pose here** fill the draft from `POST /api/annotations/physical/fit` as one undo step, showing the fitted size, notes and each face's bound terms, and the evidence pickers are gone: a dimension is Full, At least or Unknown, each end is one real-end checkbox, the manual controls sit under Adjust by hand, and bounds set by hand state their own assumptions (#716).
- Planned [fitting physical references to reviewed points](plans/lidar-physical-fit-to-points-plan.md) after the first operator attempt on kirk0's truck 1 stalled twice on silent required fields among about thirty controls: the fit measures the body from the reviewed returns, states every bound's terms, and leaves the operator one judgement per end, real or cut off (#716).
- Added `velocity lidar annotation-reference fit`, which writes an import file of independent proposals fitted to an object's reviewed returns: length and width as the 90th percentile of the spans of frames that see them end to end, since one frame's span is a lower bound, height as a lower bound, and a pose at each frame that measured them. On kirk0 the two slow trucks fit at 10.70 ± 0.24 m and 9.63 ± 0.35 m long, and the fit found frames where a truck's mask holds returns 9.5 m ahead of it (#716).

## October 8, 2026 - Motion passes report progress, replays read each capture once, facet F0 on kirk0, and human crash baselines in the crash-data plan, the LiDAR workflow, and PDF angle correction

- Analysed the Waymo sober-driving baseline preprint, its fatal-rate base paper and Valgo's Human Crash Baselines API against the crash-data integration plan: re-derived the exposure-reconstruction equations, showed by Poisson arithmetic that a single site cannot test an area rate, and set out benchmark-aligned day/night and weekday/weekend strata, an area-rate table for the safety-reference edition, and what a speed survey gives back to the benchmarks ([report](platform/operations/human-crash-baselines-analysis-2026-10.md)). (#715).
- Folded the analysis's five edits into the crash-data integration plan: benchmark-aligned temporal strata, an area-rate table in the safety-reference edition, site-to-area resolution with an area benchmark context block, a hosted-baselines exploration, and a multi-site research note, with the new rights rows, four risks, and two open questions answered; the backlog mirrors them at v0.5.10 and v0.6.8 ([plan](plans/platform-crash-data-integration-plan.md)). (#715).
- Recorded the LiDAR mount height, about 2.3 m above the road at kirk0 and every site, in the [hardware module](../.github/knowledge/hardware.md#mounting); kirk0's settled background puts the road at −2.2 to −2.3 m, so the height band's −2.8 m floor, chosen for a 3 m mount, sits about 0.5 m below the road. (#714).
- Reran F0's return budget at the recorded mount: near cars return 0.65 of the synthetic prediction rather than 1.7, and the fall to 20–50 m is a factor of 2.3 rather than 5.5, still outside the protocol's 1.5. The facet maths review's budget now puts 11 rings on a body at 10 to 20 m, not 6 or 7, and is unchanged from 30 to 80 m. (#714).
- Added `velocity lidar annotation-reference draft-following`, which writes the import file for a follower's leader, `no_leader` or `ambiguous` decision over an interval, derives each gap from both parties' reviewed, independent keyframes, lists every keyframe sample left without a gap and why, and writes nothing the import would refuse ([guide](lidar/operations/point-annotation-tool.md#drafting-a-following-reference)). (#714).
- Made a session's motion pass name the capture it is reading and stop when cancelled. It had reported "0 of 27" until it finished, and a cancelled pass read on regardless. (#711).
- Joined a session's captures from the extents the index probed instead of counting every capture first, which had read each one twice. Progress is written to the job row from its own goroutine, keeping only the newest update, so a slow write never stalls the read. (#711).
- Took replay's capture extents from the index too, for multi-file clips and single captures alike, so a replay no longer reads each file once to count it before reading it again. Case authoring now matches index rows by the exact file rather than the file name, which two folders of copies share. (#711).
- Ran the facet F0 attribution protocol on kirk0's reviewed pack, tuning only, in the [F0 report](lidar/operations/facet-f0-attribution-kirk0-report.md): the control's end face sat a median 0.85 m short of 3,151 labelled masks' returns, and two slow trucks gave half the face scores. (#712).
- Found the believed length shorter than the labelled span in 83 % of car and 97 % of truck instants; removing that forced shortfall moved the end-face median to −0.02 m, so the predeclared gate reading that kept arm D's case open rested on an extent error, and the gate needs restating. (#712).
- Confirmed on labels that A2 lowered the end-face residual by 0.13 m at an AssA cost of 0.16, A1 doubled ID switches from 100 to 199, T5 moved no face toward the sensor, and the sparse tail began in the 50 to 80 m bin. (#712).
- Corrected the F0 protocol's kirk0 capture digest to the git-lfs object ID both copies hash to. (#712).
- Ordered the LiDAR pages in one navigation group as the work runs, linked each record to the next, moved Scene Map out of the navigation and called the replay case a clip in web copy only (#707).
- Opened Captures on a configured volume instead of a dropped one showing a month-old "context canceled", and kept a session's motion periods when a rescan reproduces it: 24 of 31 development clips named a period an earlier scan had deleted (#707).
- Kept copies of a capture in different folders as separate sessions in their own Coverage lanes, put every day on one clock axis, showed probe progress, queued every missing motion pass at once and wrote dates as yyyy-mm-dd (#707).
- Made Tracks read-only and played a selected run from its own VRLOG, exported on first request and cached: the observation table it had played has no run column, so a kirk0 run showed 3,681 track IDs where it had 87 (#707).
- Ranked a Segments run once, with its score strip in the same response, and kept pack listings and recording series until their files change: each load had re-read about 60 MB of review sidecars and the whole recording from the USB volume (#707).
- Matched a clip's volume-relative capture path to a run's absolute one, which had never matched, so 474 of the latest 500 development runs named their clip instead of none; Runs also showed each run's parameter digest and labelling share (#707).
- Named each sweep's clip or capture and its objective on the Sweeps cards, a plain sweep reading "none, compared by hand", and headed the macOS run browser's Case column Source, since it holds a file name (#707).
- Reconciled the October workflow design with the vocabulary plan in the [LiDAR workflow UI plan](plans/lidar-ui-workflow-plan.md): candidates on Clips rather than a Windows page, a derived pack status rather than a writable one, and sites through deployments, with eleven backlog items from v0.5.9 to v0.6.6 (#707).
- Planned cited, offline safety references and site crash context for PDF reports, replacing the uncited harm paragraph; impact-speed injury curves, speed-change models and jurisdiction records remain separate source families, with unread primary claims marked for confirmation (#708).
- Added a capture-volume planner and transactional capture-index re-key to move replay inputs under one `pcaps/` root while carrying file probes, sessions, motion periods and replay-case links; the development-volume move preserved all 44 motion periods and scanned 232 files without drift (#709).
- Reviewed facet observability and sparse-tail error sources, separated the mid-pass and sparse-tail experiment decisions, and wrote the frozen F0 attribution protocol and compute profiles; remote placement and heavier estimators remain proposals rather than measured deployment results (#710).
- Applied site-period angle correction to transit-sourced PDF statistics and comparison periods, and made the cosine rows and explanatory note follow the same predicate as the query; reports without a site now state that no sensor-angle correction was applied (#713).

## October 6, 2026 - PCAP read in place, run statistics, scene clipping and held-out v2, runtime correctness closed, and a speed-limit design

- Read PCAP packets in place on the caller's goroutine instead of through gopacket's channel: replay CPU fell about 10 % and the scheduler's share from 57-59 % to 34 %, with byte-identical outputs (#679).
- Measured that replaying from the NAS doubled wall time against the internal SSD at the same CPU, so the PCAP analysis guide recommended copying a case's captures to local disk first (#679).
- Recaptured the mac perf baselines, which the comparator had refused since #613 moved the tuning fingerprint, and recorded that a capture from a worktree stamps the wrong commit (#680).
- Clipped scene headway encounters that cross the scene window to it and recomputed their accounting, windows and measurements, so an encounter crossing an edge was no longer silently dropped (R4) (#686).
- Moved held-out scoring to v2: the plan pinned the reference set's content digest, unmatched and unscorable shares failed a report past their bounds, and each stratum needed distinct encounters (#688).
- Folded a statistical review into v2: an unevaluated instant counted as a suppression in its stratum, non-finite and duplicate estimates were refused, and R6 recorded the point-estimate gaps that remained (#688).
- Timed whole replay frames under `-campaign-metrics`: A2 moved the frame 2 to 7 % at p99 where its tracker update alone was 9 to 21 times B0's, leaving the cost screen's scope to decide (#689).
- Stored run statistics when an analysis run completes, served them at `GET /api/lidar/runs/{id}/statistics`, and wrote the `lidar_tracks` quality columns from the tracker's lifetime counters (#690).
- Counted stored occlusions only over gaps a track was seen again after, because a confirmed track's coast before deletion had given nearly every finished track about 14 (#690).
- Measured track length across a gap from the last observed point, so an occluded car no longer read 19.3 m over a true 23.2 m passage (#701).
- Added distinct confirmed tracks to the perf gate's workload identity, compared once a baseline carried them: 77 on kirk0 against a peak of 25 at once (#692).
- Closed the runtime correctness plan's Phases 3 and 4: magnitude-only radar rows became diagnostics rather than transit inputs, and `/api/capabilities` reported LiDAR ready or error from its startup (#691).
- Fixed a transit rebuild stripping other model versions' links in its window by scoping the link refresh to its own model version's transits (#691).
- Withdrew the per-period speed limit columns and [planned posted limits on the vector scene](plans/posted-speed-limits-plan.md): signed value and unit, road segments split at signs, and radar suppressed across a sign (#685).
- Read an overflowing Tailscale long-poll version as 0 rather than MaxUint64, which had held the request for its whole wait (#682).
- Cleared every Dependabot alert with overrides in the docs sites, web, Python tooling and `public_html`, and merged the bumps for `source-map-js`, `postcss-selector-parser`, KaTeX and Mermaid (#683, #697, #698, #699, #702, #703).
- Moved to Go 1.27.1 for `tailscale.com` 1.105.0-pre, dropped the removed netmap bit from the IPN bus watch, and held SvelteKit 3 back (#693).
- Fixed the public_html timeline strip tests, which failed outside a browser, and ran that suite in `make test` and CI (#695).
- Widened the lidarbench heap-stability bound to 20 % for shared CI runners, and added the tests Codecov found missing in #686 and #688 (#687, #700).
- {patrickod/tailscale-acls} Rebuilt #503's Tailscale capability-grant authorisation on current main: routes outside the gate also refused outsiders, and an unresolved peer got a 503 after a 10-minute grace.

## October 5, 2026 - Near-edge findings and follow-ups, span selection, raw outputs stay local, a scene-change recovery plan, and the devlog register

- Planned recovery from the Lombard-Laguna survey's scene change: 45 track IDs appear within 0.2 s around 33:21, existing IDs survive, and near-static tracks persist afterwards. The [sprint plan](plans/lidar-scene-change-recovery-sprint-plan.md) does not assume the sensor was nudged (#675).
- Scoped a ten-engineer-day sprint: full-prefix reproduction, bounded L3 diagnostics, cause selection, a default-off recovery candidate, a lifecycle and quality export, and reserved-case evaluation. Seven backlog items spread the work from v0.5.4 to v0.6.7 (#675).
- Wrote an experiment protocol for pose change, model or decoding faults, and occlusion, with stopped-road-user, coverage, identity, speed, and Raspberry Pi gates. A public survey refresh and any default-on recovery wait on that evidence, and no capture experiment has run yet (#675).
- Consolidated repository-wide agent guidance in `AGENTS.md`. `CLAUDE.md` imports it, and the coding standards link to the experiment policy. The migration preserves the project guide and keeps tool entry points from carrying independent copies of the new rules (#672).
- Added default-off `-campaign-metrics` exports to the offline baseline tool for confirmed intervals and Tracker.Update wall time, with interval, censoring, miss-only expiry and baseline-equivalence tests. The [completed campaign report](lidar/operations/near-edge-campaign-2026-10.md) preserves methods, all 29 case gates, durations, diagnostic comparisons, balanced timing, robustness, and tail interpretation. Raw evidence remains local (#672).
- Retain B0: A2 breaches observed update cost at all 29 cases and geometry at nine. Complete mean duration decreases at 22 of 23 core sites and by 43% at Claren. No diagnostic correction is selected; physical references, raw-geometry intervals, and Pi validation remain unresolved (#672).
- Added repository-wide agent instructions and a Git ignore for result directories. A pre-commit check and CI reject tracked `results` paths, including force-added output. The publication branch was rebuilt without raw campaign output commits; reusable instrumentation and the detailed written report remain reviewable. Agent rules explicitly require reports in `docs/` and preserve them when cleaning up output (#672).
- Finished S2.4 of the near-edge plan: the fixed-lag smoother ended a chain where a track's reference point changed, `fixed_lag_rts` combined with `near_edge_track`, and each refined estimate got a refined solid body in the same transaction (#676).
- Covered `lidar_track_solid_bodies` in the evidence oracle, listed only when a run wrote solid bodies, so a run without them kept a byte-identical oracle (#676).
- Profiled B0, the shadow and A2 at the October campaign's timing sites with a new `-cpuprofile-dir`: the update-cost breach was the solid body's extent admission, a full sort on 21 axes per face, which the shadow paid too (#676).
- Re-ran D2 on kirk0 under the current solver: OBB-centre identity switches fell from 146 to 128 against the medoid's 92, so the medoid stayed production on a smaller margin, and two errors in the per-frame guide were corrected (#676).
- Surveyed sensor geometry for the 23 tuning and screen cases, all full circle; the held-out case waits on a governed split, and transient evidence moved to the internal disk after SQLite on the USB volume proved seek-bound (#676).
- Replaced the sort in the solid body's span measurement with a selection of its two percentiles; every span stayed bit-identical, and kirk0 shadow and A2 replays wrote identical baselines and solid-body rows (#678).
- Timed B0, the shadow and A2 on main and the selection build with the campaign's balanced protocol: the solid body's p99 fell to 30 % to 40 % of main's, but A2 stayed 12 to 20 times B0's, so the cost screen still failed (#678).
- Re-ran the label-free D2 comparison on the 23 tuning and screen sites: six of seven measures held, and the OBB centre's contested terminations fell so that it went from worse at 15 sites to better at 16, matching kirk0's identity result (#678).
- Profiled A2 after span selection: the span search was under half of its update, and the near-edge measurement in association sorted every projection to read one percentile (#678).
- Selected that near-edge percentile instead of sorting: outputs stayed byte-identical, the shadow's p99 fell 10 % and A2's 8 % to 28 %, and A2 stayed 8 to 19 times B0's (#678).
- Rewrote the devlog to one line per bullet, one heading per UTC date and a PR number on every landed bullet, and gap-filled September 25 to October 5 (#677).
- Recorded what sprints 0.5.2.0 and 0.5.2.1 delivered in the backlog and plans, and made the devlog-update skill insert new days after the devlog's introduction (#677).

## October 4, 2026 - Physical references and facet authoring, publishing preflight, and two more screen sites

- Landed physical-reference authoring in the macOS Annotation window: body and per-frame pose editing, review state, a Compare mode over comparison reports, and raw intensity inspection, saved through one Go editing service and HTTP API (#656).
- Pinned exact physical-reference revisions in version 3 annotation splits, so scoring refuses stale or mismatched evidence, and added reproducible verification bundles checked by `lidar-ground-truth-eval verify-bundle`. The September 30 entry records the same PR's feature-proposal foundation (#656).
- Compared the shared Swift fixtures' floats in Go within 1e-9 relative (`testutil.JSONWithin`) instead of byte for byte. Go fuses multiply-adds on arm64 but not on amd64, so fixtures written on a Mac differed from Linux CI in the last digit (#656).
- Landed facet authoring: an operator marks one to four persistent vehicle parts as exact point subsets of an object, pins them to a body, and registers them across frames without moving the body origin (#673).
- Registered straight facets with a line constraint (`FeatureLineConstraint`) instead of an invented tangent anchor, kept tracker assistance visible through review, and let a split freeze optional facet proposals with their exact retained revisions (#673).
- Added offline body-pose proposals from confirmed facet correspondences (`POST /api/annotations/features/pose-proposal`), inspectable in the macOS window. A pose prior stays an explicit experiment input, never a target reference (#673).
- Fixed 14 of the 15 findings from a review of #673, one commit each with tests. The fifteenth, a body registration made against a different physical revision, became a divergence that the split's facet pin records rather than a refusal (#673).
- Kept references and facets out of the live tracker. No operator pilot or real-capture measurement has run, so nothing yet shows better boxes, trails, heading, or following metrics (#656, #673).
- Made the `scene-assets` preflight refuse a `./velocity` whose git sha differs from `HEAD`, because a published asset's provenance cannot be corrected afterwards (#666).
- Made `publish-scenes.py` follow `DB_PATH` and check the run records are readable before the first replay. A server and publisher reading different databases had looked like a clean batch until every export failed (#666).
- Added a publishing-run checklist to the agent guide: pull and build, check the version stamp, use one database, keep machine paths in `local.mk`, and pass `make scene-assets-status` first. A failed export reuses the completed VRLOG rather than replaying (#666).
- Cleared `go vet`'s two "json tag on unexported field" findings in tests and made `make lint-go` run `go vet ./...`, so CI's Lint job now fails on vet findings. The server test gained its missing check that `"skip"` does not resolve (#674).
- Landed the capture-schema guardrails in migration 000058 and the terminology-first programme plans recorded on October 1, after addressing the schema review comments (#631).
- Carried two rules from the retired schema v2 freeze plan into the vocabulary programme: a new or rebuilt foreign key declares its `ON DELETE` action and has a delete-path test. Deleting a clip cascaded to its reviewed labels, which no recording can rebuild (#671).
- Recovered the VRLOG recording contract review and async tracking plan revision written on September 22, left uncommitted in a Codex worktree. The review settles one processed-observation recording, catalogue-held results and annotations, and web scenes as derived exports (#670).
- F6s's 1st-mission and embarcadero-bryant runs are in. The tracked arm is lower than the control on all 19 screen sites run so far (a median of 76 mm lower steady p99), and its confirmed tracks and births per confirmation stay within gate 3's 5 % on every one. F7b's last screen site, howard-6th, completes T5's screen. Against the tracked arm on the 19 sites both have run, T5 is lower on 12, higher on 5 and identical on 2, a median of 7 mm lower, so it stays off. The September 30 count of 7 higher of 17 had included the two identical sites. 3rd-folsom, howard-6th and the coverage survey remain for F6s (#668).
- Took `results/s2-a1/`, `results/s2-f6s/` and `results/s2-f7b/` out of main. #652 to #654 had merged them, against the rule that raw experiment results live on their own pushed branch and main keeps the accounting. The plan names the three results branches, which hold every file that was here (#669).

## October 2, 2026 - Street scenes become street surveys

- Rebuilt the point-cloud assets for all 23 S2 corpus scenes from one build of main (`c962e323`), replayed at 0.5x through the live pipeline, so every published asset is stamped with, and reproducible from, that build (#664).
- Recovered from two failed batches: the first failed every scene with `unable to open database file`, and the second ran out of disk after 18. Reran the last five after freeing space (#664).
- Moved the published pages from `/scenes/` to `/surveys/` as "Street surveys", with a redirect at every old URL. The source directory kept its internal name, so the exporter still writes where it did (#665).
- Regenerated the 25 survey pages, the site index, and the map against the rebuilt assets, and updated the `tools/s2-hilbert` generators, reader, player, and speed-stats wording for `/surveys/<id>/` URLs (#665).

## October 1, 2026 - Terminology first, the F1 findings recovered, near-face scoring, and annotation history pruning

- Split the platform vocabulary programme into four terminology/compatibility work packages and seven feature/data-model work packages, with linked delivery outlines and a Phase 1 exit that preserves behaviour, values and relationships. The original item ledgers and decisions remain; their release allocations need re-baselining after the terminology scope is sized. Capture digests, clock metrics, shared jobs, radar identity/logging, recording conversion and site/survey consolidation follow in Phase 2 (#631).
- Rebased the #631 schema-review foundation onto main. Migration 000057 already holds track-estimate reference/support fields, so the capture-job and motion-period checks move to 000058 with their own tests and updated references. D-27 and those guardrails do not claim completion of the terminology rollout; the four Phase 1 work packages remain to be implemented (#631).
- Recovered the unpublished F1 write-up from #641: consider-on-entry (T2) reduced body-centre p99 by 4 % to 13 % alone, did not improve face-stable p99, and took 31 % more replay time. The record keeps the original build and results branch, and explains why later arms did not carry T2. Main already records F5 and the decision to stop T4; this recovery adds no tracking option. Corrected the face-leaving comment in the transition summary and used `\ast` in the geometry formula so the pinned Markdown formatter preserves it (#663).
- A reviewed kirk0 pack (20 road-user objects, 3,391 scored masks) gives part of what a physical reference would: where the sensor sees a face is where the face is, whatever the far side of the body does. `lidar-near-face-eval` puts a mask's returns in an arm's believed body axes and reports the normal residual of the end and side faces the sensor can see (positive: the believed face is out toward the sensor beyond the returns) and, where the end face's span covers 0.7 to 1.5 of the believed width, the tangent offset of the centre, the error a rank-one fix leaves unconstrained. A class-prior extent is kept in its own stratum, and every unscored instant is counted by reason (#659).
- `lidar-annotation-split-draft` drafts the version 1 split manifest for the window: every reviewed road user that would survive freezing, the rest listed with the reason. `-from-evidence` starts the window where a replay's solid-body rows start, which with `-warmup 20` is 6.2 s into kirk0, not 20 s, so about 3,100 of the 3,400 masks and 19 of the 20 objects fall inside it (#659).
- Plumbing was checked on real replays of kirk0, control and tracked: a pack built from the control arm's own faces scores the control arm at zero. That is not a result. The first run on the reviewed pack is open, and kirk0 is the capture the shadow work was developed on, so it is a tuning split and cannot be held out (#659).
- A labelled kirk0 pack (23 objects, 3,683 reviewed masks, 83 s) had grown a revision history of 1,968 snapshots and 37.9 GB in a day and a half. Both stores write the whole document pretty-printed, one point index to a line, about 25 MB at the end, and archive the exact previous bytes on every save, so history is saves times document size and the window never reads it back. `lidar-annotation-prune` plans a thinning (newest N, the oldest, one per interval, and any revision a frozen split pins), backs the removed revisions up into a verified compressed tar, and only then removes them under the writer lock, so the Annotation window can stay open (#658).
- Planned faster Annotation window saves, which froze the app for seconds per frame: write-behind batching, a writer actor off the main thread, a private recovery journal for durability, cheaper saves in the unchanged format, and thinning at archive time (#660).
- Bumped devalue to 5.9.4 in `web` and the documentation group: three, markdown-it-anchor 10, and postcss for the public site, and KaTeX, markdown-it-anchor 10, and Mermaid 12 for the docs site (#662, #661).

## September 30, 2026 - The tracked arm is steadier, and feature proposals keep their own evidence

- Added a local Swift Feature Candidates mode over saved whole-object membership. A sphere seeds an overlapping feature subset, retained under a persistent ID with fresh support at each frame. The local Go service validates and revisions the shared recording-domain protobuf; feature saves leave membership and physical references alone. Accepted proposals are not independent truth (#656).
- Added one-frame translation previews with explicit accept/edit/reject/cancel decisions. The existing object matcher needed a feature-sized rival threshold: its one-metre default would otherwise hide competing small fragments. Rotation registration, body/part anchors and semantic recognition remain follow-ons, and the operator pilot on the three sites is still outstanding (#656).
- Separated measured intensity zero from the adjustable 1–255 gradient and the unavailable style. Updated the Swift, recording-domain and facet plans to distinguish the bounded authoring work from the 35–60 engineer-day conditional research programme. Desktop tests are not field evidence (#656).
- Planned the facet registration experiment: matched evaluation arms, reference requirements, stop/go criteria, and effort ranges, to test whether persistent local vehicle surfaces improve tracking and following enough to justify integration. Kept headway delivery independent of it (#657).
- Ran F6, the tracked arm (S2a) and the T1 with T3 control on the tuning partition on the Mac. The tracked arm lowers body-centre p99 by 26 mm on marina-webster-beach (0.158 to 0.132 m) and 20 mm on columbus-broadway (0.280 to 0.260 m), and the gap stays at 2.3 and 2.0. The five-point residual favours any filter, and on columbus the tracked series is still 1.15 times the per-frame point estimate's p99. Translation buys nothing. Removing the steady-run windows in which a lateral face enters lowers the tracked p99 more than the control's (0.120 to 0.071 m on marina, 0.260 to 0.153 m on columbus), which is what rank-one drift predicts: the filter carries the unconstrained direction on its prediction, and the side face corrects it in one step. T5, the medoid across that direction at every rank-one fix, is next (F7), and F6s screens the tracked arm on the 21 screen sites (#648).
- Built T5, the rank-one medoid, default-off (`solid_body_rank_one_medoid` and a tight setting): a fix by a front or rear face alone also takes the medoid across the body, with R plus the believed half-width squared, so the direction no face measures is held by evidence rather than the prediction. It stays off beside any found side face, where the medoid is most biased, and at side-face fixes, where the medoid's slide along the body would reach the speed. On a synthetic vehicle seen from behind changing lane by 2 m, the worst tracked lateral error falls from 0.534 to 0.247 m. F7 runs it on the tuning partition (#649).
- Built S2.3's ablation arm, A1 (`near_edge_track_a1`): the tracked arm with its body-centre tracks gated on the medoid, as a medoid-referenced track is, instead of A2's face residual. It is the do-nothing option that shows what A2 buys in identity, and it runs once on the tuning partition (#650).
- The Mac runs are in. The tracked arm is lower than the control on all 17 screen sites run so far (a median of 87 mm lower steady p99), and its confirmed tracks and births per confirmation stay within gate 3's 5 % on every one. A2 has 56 % and 46 % fewer lapses than A1, which gates on the medoid, on the tuning pair. T5 lowers the tuning pair's steady p99 by 11 and 14 mm but is better on 10 and worse on 7 of 17 screen sites, so it stays off: the rank-one drift is a small part of the lateral-entry tail. Next is the held-out score of the tracked arm without T5 (#655).
- Merged the A1, F6s, and F7b result sets into `results/` on main. #669 took them out again on October 4, because raw results do not belong on main (#652, #653, #654).
- Bumped undici to 7.30.0 (#642, #645), markdown-it to 15.0.2 (#643, #644), and brace-expansion to 1.1.21 (#646, #647) in the docs and public sites, and dompurify to 3.4.16 in the docs site (#651).

## September 29, 2026 - The near-edge update reaches the tracked filter, physical references, a frozen split, and one vocabulary

- Replaced the LiDAR data-model simplification plan with the [platform vocabulary and data model plan](plans/platform-vocabulary-and-data-model-plan.md), widened to both sensors. "Scene" had meant five things, "capture" and "source" seven each, and "site" thirteen identities (#630).
- Settled decisions V1 to V36 one noun at a time, among them track and tracker for both sensors (retiring transit), evidence to estimate to track, survey for the published scene, clip for the evaluation window, and one sites table (#630).
- Ledgered every surface against its target name and release, from 44 tables down to 39 through routes, protos, web, macOS, CLI, and on-disk formats. Eighteen items split into a forward-compatible v0.5.8 to v0.5.11 group and a data-moving v0.6.x group (#630).
- Added the [survey capture export plan](plans/platform-survey-capture-export-plan.md): parted pcapng on a 300 s capture-time grid for Hugging Face, with route parts published only by opt-in and both ends trimmed to a 500 m privacy radius (#630).
- Tidied the v0.5.2 backlog, added missing PR numbers to completed items, and repaired related links in three operations docs that had broken the docs build (#632).
- Added the geometry-coherent tracking proposal to `.prettierignore`. Prettier 3.9.9 read the asterisks in its inline maths as emphasis, corrupted the formula, and made the `format-docs` hook refuse every commit that staged Markdown (#639).
- Added `make check-docs-format`, run by `lint-docs` and a new blocking `md-format` CI job with the pinned prettier, so unformatted Markdown, or a prettier bump that rewrites a file, now fails CI rather than only the local hook (#639).
- Bumped the application dependency group, among them fonttools, ruff, three, and prettier 3.9.9, the release that broke the docs hook (#638).
- Ran T4, a per-face half-extent state on the solid body, on the tuning partition on the Mac (F5). It lowers the body-centre lateral p99 by 5 to 6 mm (0.158 to 0.152 m on marina-webster-beach, 0.280 to 0.275 m on columbus-broadway) and leaves the gap at 2.3 and 2.0 against S2.1's 1.25, so it is not kept. The steady-run anatomy, which moves to main, names lateral face entries as the tail: without them the steady p99 falls to 0.101 and 0.180 m. They mostly arrive while another face is fixed, which points at rank-one drift rather than a re-reference. F6 runs `near_edge_track` on the tuning partition next (#640).
- Froze the reviewed split: `velocity lidar annotation-split freeze` certifies membership review, pins each pack, its manifest, selection record and annotation revision by digest, and binds every corpus case to its captures by SHA-256, so a pack cut from a held-out capture cannot be tuned on under another name. A revision carries the whole history of what was tuned on, by capture span as well as by pack, so no later revision can hold out a car that an earlier one tuned on, whether the pack was dropped and re-added or re-cut wider. The evaluators given `-split-manifest` hold each case to its role, check the replayed capture against the case, and record the split; the digest is unkeyed, so it catches accidental edits, not deliberate ones (#636).
- Measured sensor coverage instead of declaring it by hand: `-survey-coverage` replays a case's default configuration and declares its range and azimuth sector from the online estimates. On kirk0 it reproduces the hand-declared 92 m range and finds no estimate in the 155° behind the sensor, which the hand declaration had assumed was covered (#636).
- Gave a pack an independent physical reference beside its annotation sidecar: per-object body dimensions and keyframes with explicit anchors, position and yaw bounds, an axis that may be front-rear ambiguous, bumper evidence and following gaps, each component with its evidence status and its own review, and an origin ledger that stops a tracker-assisted record from ever becoming independent. An `observed` claim is held to the mask's returns and keyframes, and a later membership edit marks the records it invalidates as stale. `velocity lidar annotation-reference import|validate` imports, or dry-runs an import, through the same checks (#635).
- Scored estimate versions against those references beside the mask-position comparison: body centre, yaw, extents, bumpers, unsigned ends, box overlap and following gap, each only where a reviewed independent reference has it and with its bound beside the error. A medoid or visible-box point is never promoted to a body centre, an ambiguous axis never gives a signed bumper error, and every expected instant is either scored or counted by reason. `lidar-ground-truth-eval perframe -physical-reference` adds the section and refuses a held-out split until error limits are pinned on tuning data (#637).
- Built S2.2 of the near-edge plan behind `near_edge_track`, default off. The solid body's state machine is one function over a state, covariance, reference and support value, which the shadow runs on its own filter and the new mode runs on the tracked one: a fix replaces the medoid update with the face updates, a faceless frame leaves the prediction alone, a lapse returns to the medoid, and a body-centre track is associated on the pair's face residual (A2), keeping the gate at two degrees of freedom. A re-reference is a translation before it is an update, so velocity is not kicked by half a body. On kirk0 the default replay and the shadow arms are byte-identical to main, the new arm runs identically twice, and its body-centre lateral p99 is 0.130 m against the default point estimates' 0.309 m, label-free and on one capture (#633).
- Added `reference_point` and `support_instant` to `lidar_track_estimates` in migration 000057, so every persisted estimate states its reference and support and no reader infers them from `measurement_source` (#634).
- Backfilled old rows with the adapter's existing mapping and added a trigger that refuses a new row leaving either column empty. Under the near-edge tracked state a medoid can feed a body-centre filter, so the old inference would fail (#634).

## September 28, 2026 - Segment finder and selectors land, the solid body follows its course, and physical reference tooling is scheduled

- Took the solid body's face axis from its own course instead of the lagging tracked heading while it moves. On columbus-broadway the turning tail goes: at 15 degrees per second or more the body's face-stable p99 falls from 0.369 to 0.143 m, below the point estimate's 0.193 m. Fixes rise 17 % to 26 % because spans along the course let widths converge. With hysteresis as well, the body's all-frame p99 falls 26 % to 33 % on both tuning sites, but stays 2.1 to 2.4 times the face-stable p99, so the transition tail is the half-extent error a new face brings (#624).
- Built the segment finder that the review queue script planned: Go finders for following, leader changes, lateral jumps, split flags, exposure and capture-random windows, `velocity lidar segments` and `velocity lidar annotation-clip`, a clip job on the capture queue, proposal layers and dismissals that survive a restart in the macOS tool, and a Segments page. A held-out window may only be chosen by traffic or at random, and a capture's random window comes first (#622).
- Found by replaying kirk0 through a scratch server that the run finders ranked nothing for any current run. They read `lidar_track_observations`, which an analysis replay does not write; in the development database all 67 runs completed since August store none. A run with no stored observations is now read from its VRLOG recording, which holds the same tracker state: 83 s of capture reads in 0.13 s and ranks 6 following windows (#622).
- Fixed what the review of #622 found: a case made without naming a finder stored `finder = ''` and could never be clipped; a window's peak time depended on map order; a failed or cancelled clip left its recording on disk; the Segments page did not redraw a row after making its case; and the SQL formatter had renamed the shipped column `lag` to `LAG` (#622).
- Reviewed the SQLite model behind the segment finder and answered the six findings that concern its own tables with migration 000055. A selection's role, finder, capture and window are now generated from its window document, so a column cannot say one thing and the document another; the finder catalogue and the held-out rule are `CHECK` constraints, with a Go test that fails when they and `segments.Allowed` disagree; and the run is a foreign key that is cleared, not cascaded, when the run is deleted (#626).
- Made a clip job and its link to a segment one write, so a worker can no longer claim a job that does not yet say what it cuts, and gave the pack a relative path and a digest. A retried job adopts a pack that an earlier attempt finished. Ran the migration on a schema-54 database made by replaying kirk0: the selection carried over, nothing was set aside, and the server re-linked the pack when it started (#626).
- Measured the deferred findings in the development database before deciding on them. No replay case disagrees with its first ordered file and no probed capture has contradictory bounds, but 24 of 31 replay cases name a source period that no longer exists, so session keys wait on a decision about capture identity. `MATRIX.md` now lists all 44 tables and 601 fields, read from SQLite itself and not from a regular expression over `schema.sql` (#626).
- Moved the choice of annotation windows into a versioned config file, `config/segment-selectors.defaults.json`: each selector names a finder, its parameters, one measure to rank by and the bounds a window must meet, with a label and a category for the Segments page. The six finders become standard selectors that return exactly what they did, pinned by a golden test over every window, order and score; `close_following` is the first new criterion. Held-out windows are still chosen only by the standard following, exposure and random selectors, now at their own parameters: a `min_gap` of 0 would have turned following into a split detector (#627).
- Migration 000056 records the selector that chose each window, as it ran, held to the window's finder and the held-out rule by a `CHECK`, and the clip job writes it into the pack's `segment.json`. An attempt that holds a person's annotations is no longer removed as unfinished when its segment record cannot be read (#627).
- Extended the TrueNAS storage runbook: moved the worker VM's `/home` onto its near-empty `/srv` partition without downtime, and fixed a `claude` CPU spin by switching the VM from a model-less custom CPU mode, which strips SSE4.2 and POPCNT, to host passthrough (#620).
- Recovered from an `e1000e` TX ring hang on the host's `eno1` that also orphaned the VM's macvtap NIC, then disabled EEE and TSO and added a systemd watchdog that recovers in seconds. Bridging `eno1` failed, probably on switch-side BPDU Guard (#620).
- Added the physical reference authoring/scoring dependency to Sprint 0.5.2.0. The Annotation window reviews point membership, class, and identity; optional pose storage does not provide a box editor, and the current reference builder uses visible-mask positions. Planned independent keyframe pose/extent references, component bounds and unknown geometry, separate review, and evaluator/inspector comparisons before the operator geometry and following-pair pass (#625).
- Aligned the annotation guide, dataset plan, state-estimation priorities, and MVP sprint plan with that boundary. Mask review can begin now and provisional integration can continue; completing the mask queue does not close the physical gates. This update changes documentation only and retains the existing acceptance thresholds (#625).
- Scored the solid body's best remedy, hysteresis with course-aligned faces, once on the held-out case, embarcadero-folsom. It does not reach gate 2: over body-centre frames its lateral p99 is 0.229 m against the point estimate's 0.204 m, where the gate wants half. Within runs on the same faces it is 0.118 m against 0.181 m, and it beats the point estimate in every heading-rate bin, so the turning fix holds on data it was not tuned on. Even that face-stable p99 is above gate 2's 0.102 m. Chose a per-face bias state (T4) as the next remedy, ahead of feeding the tracker (#629).
- Drafted a tuning-config surface for the solid body: one `l5.cv_kf_v1.solid_body` block, nil by default so the fingerprint stands, with experiments as aliases and live parity or refusal. The branch also recorded F1 and F3 in the near-edge plan (#720).

## September 27, 2026 - Solid bodies, adaptive noise, identity options and the provisional headway field run

- Consolidated the four 0.5.2.x slices left unfinished when the parallel agents stopped into one branch on main, bumped the version to 0.5.1-pre38, and re-ran the Go suite, the kirk0 pcap replays and the race build over the result (#614).
- Wired the Section 5.4 solid body: a default-off near-edge shadow estimator that never feeds back into association, course-aligned extent admission, a faceless body-centre lapse to the medoid, and one `lidar_track_solid_bodies` row per point estimate (migration 000052). On kirk0 its body-centre lateral residual is lower than the point estimate's at p95 and higher at p99 and max; with eight moving tracks and no held-out geometry that is wiring evidence, not G-GEO-1 (#614).
- Landed the Phase 3 adaptive-uncertainty harness behind `-experiment adaptive_uncertainty`, with a per-stratum calibration fit and G-UNC-1 predeclared. On kirk0 the fit lowers R towards a smaller scalar rather than separating the axes and row 2 fails for every arm, which points at the medoid's error shape, the thing Phase 2 changes (#614).
- Added the default-off S2 and K4 identity options (`TentativePriority`, `ClassIdentity`, `ContestedRejoin`) with their missing tests, including a scripted K4 scene where a car emerging beside a kerbside pedestrian no longer steals the pedestrian's track (IDF1 0.590 to 0.966) (#614).
- Ran the headway report over persisted estimates for the first time (`velocity report headway --db`, contract `headway_report_v2`). It finds following pairs on kirk0 and publishes nothing, because a persisted point estimate has no class, heading or extent; the solid-body rows now carry all three and are the next input to read (#614).
- Repaired the kirk0 occlusion-continuity smoke run, which #611's coverage refusal broke outside CI's race-only pcap job: it now replays only the coverage-free options and asserts the others are refused (#614).
- Added a review queue for choosing what to annotate: `scripts/lidar-following-windows.py` ranks windows by vehicle following and leader changes and places each in its capture file. On kirk0 almost all the following, and a lead car split into three tracks, sit in one nine-second window. Planned the segment finder, one-step clip and persisted proposals around it, with held-out windows chosen by traffic rather than tracker failure (#615).
- Gave the continuity replay a way to satisfy #611's coverage refusal: a declared, content-addressed sensor coverage that must name its source and bound its range. The kirk0 run now exercises the qualified arms under a measured 92 m envelope, splitting 1266 coasted instants into 567 occluded, 615 missed and 84 out of view (#617).
- Added a static-occluder scene, in which the tracker must admit it does not know why a car behind a wall vanished, and fixed the VRLOG shed test, whose 20 ms drain assumption failed under slow storage sync rather than CPU load (#617).
- Stopped calling a tracked position the body centre. The medoid and the centre of the visible box now say what they are, `cluster_medoid` and `visible_obb_centre`, at every stage, so a final-stage OBB row can no longer project a bumper; support tokens and acquisition times survive the adapter, and migration 000053 keeps the support token on each solid-body row (#618).
- Taught the headway field run to read the persisted solid bodies (`--solid-bodies`). On kirk0 point estimates now fit no follower path at all, and the solid bodies fit 7 of 60 and find 3 encounters, none valid yet: only 3 tracks end classed as rigid vehicles. The first real run also found that the shadow filter's covariance is asymmetric by float32 round-off, as the tracked filter's is (#618).
- Planned S2, the near-edge measurement as the tracker's own, and gave corpus runs a per-case solid-body summary so the plan can be tested site by site. On kirk0 the summary locates the shadow's p99 tail: within runs on the same faces the body's lateral p99 is 0.083 m against the point estimate's 0.178 m, while over all body-centre frames it is 0.364 m against 0.309 m, so face transitions come before feeding the tracker (#619).
- Tried two remedies for the solid body's face-transition tail, and measured faces from full cluster members. Admission hysteresis (a face must be usable on two consecutive frames) cuts the all-frame p99 by 11 % to 41 %, but leaves it about 2.5 times the face-stable p99 on kirk0, marina-webster-beach and columbus-broadway, against a target of 1.25; a consider term on a face's entry changes nothing. Columbus's remaining tail is turning: at 15 degrees per second or more the body's p99 is 0.369 m against the point estimate's 0.152 m, because the tracked heading that picks and orients a face lags the turn. Full members give exactly the fixes of the 256-point sample, and the solid body now refuses a near-edge fix without a declared sensor origin (#621).
- Ran S2's first corpus test on the Mac: the shadow at 256 and 1,024 sample points on marina-webster-beach, columbus-broadway and embarcadero-folsom. The larger sample changes no fix, fallback or run count, which the face-support rule predicts: a 256-point sample always puts 14 returns on the face, so only small clusters fail. Face changes carry the tail on every site. Over all body-centre frames the body's p99 is 19 % to 53 % above the point estimate's; within runs on the same faces it is lower on marina and embarcadero, but not on columbus-broadway, which has a second tail to explain (#619).
- Brought the Phase 0/1 corpus back in line with #613, which re-split franklin-mcallister into five captures while the corpus still declared three, so the corpus tool refused the case (#619).
- Added the 0.5.2 tailgating MVP sprint plan, fixing scope, acceptance criteria and delivery order around physical trajectory and following-distance measurement, and aligned the behaviour analytics, clock abstraction and state-estimation plans with it (#612).
- Hardened two wall-clock-sensitive VRLOG 1.1 tests that failed under a loaded machine: the writer behaved correctly, but the tests assumed a drain time and commit-stall bound that slow storage does not guarantee (#616).

## September 26, 2026 - LiDAR clock and sequence-wrap fixes, and the state-estimation MVP review

- Reviewed merged #596–609 and #611 against their descriptions and current call sites, keeping implementation, local evidence and physical acceptance separate: [review](lidar/operations/0.5.2-sprint-review.md). This pass changes documentation only (#612).
- Recorded the body adapter's medoid-as-centre defect, loss of detailed support, incomplete final body persistence, coverage-dependent replay/test mismatch, omitted scene-boundary encounters, and the distinction between pair totals and unique follower opportunity. Added missing reference-completeness checks to the promotion plan (#612).
- Replayed the existing kirk0 capture on #611 with the opt-in RTS comparison. Every horizon still fails the revision bound: per-frame maximum revision p99 is 0.629 m against <0.3 m; final Cartesian rows exist, but the physical body and field gates remain open (#612).
- Recorded passing focused estimator, metric, storage, parser, report and pipeline checks alongside the real failures: the continuity PCAP test now hits #611's coverage refusal, and the VRLOG shed test failed all ten isolated repetitions. Socket sandbox restrictions and the unhydrated 20 Hz capture are separate validation limits (#612).
- Planned the remaining 0.5.2 sprint around a provisional recorded-scene MVP and a separate qualified field exit. The new Following distance layer sits beside velocity vectors and exposes endpoints, uncertainty, speed, support, candidate decisions and suppression from the same version as the report; general trail embellishments remain later work (#612).
- Corrected stale E1.2/E1.4 status, scene-containment semantics and sensor-clock/continuity instructions without rewriting the dated experiment or earlier DEVLOG records. Pi/power-loss and independent live-worker work remain tracked, with an offline Mac integration path first (#612).
- Fixed `internal/lidar/l1packets/parse` so `TimestampModePTP`, `TimestampModeGPS`, and `TimestampModeInternal` now use the sensor's combined UTC timestamp instead of a boot-time offset. Packet time no longer steps backwards at each second boundary, and the PTP fallback returns to sensor time once timestamps advance again (#611).
- Fixed `l2frames.calculateFrameCompleteness` to rebuild the shortest circular interval across wrapped UDP sequence numbers, so a frame spanning `math.MaxUint32` no longer scans almost the whole sequence space or loops forever. Added wrap-specific tests for both the no-gap and missing-packet cases (#611).
- Closed the medium follow-ups from the PR-batch review: scene headway now requires full capture-window containment, replay-eval refuses absence-explaining occlusion-continuity experiments until explicit sensor coverage exists, `internal/db` applies connection-scoped SQLite PRAGMAs through the DSN on every pooled connection, and live observation capture drains queued frame callbacks before replay or tuning boundaries close the container (#611).

## September 25, 2026 - Plan hygiene and the worker's storage path

- Cleared thirteen plan-hygiene gate violations and graduated two Complete plans, `lidar-pipeline-state-model-plan.md` and `lidar-visualiser-stream-robustness-plan.md`, to symlinks onto their canonical hub (#594).
- Diagnosed why the job runner's worker VM (`bansheeworker`, introduced in #586) could not reach the TrueNAS pool over a local path: its macvtap NIC isolates it from its own host, and every bridge fix stripped the host's own address because that interface had no row in TrueNAS's network database (#595).
- Registered the host interface on its own first, then created the isolated bridge with zero outage, attached the VM's second NIC, and repointed its NFS mounts off a dead Tailscale address onto the new local path. Verified end to end, including across a guest reboot, at 603 MB/s (#595).
- Landed the headway contract stack: `internal/lidar/l8behaviour/` now defines the vocabulary, path pairing, persistence, report contract, scene API, and dashboard SVG for following metrics. Real scenes still show no interactions until the pipeline writes the persisted headway rows (#596, #602, #606, #607, #608).
- Landed the capture-time and continuity stack: tracker prediction, coast age, expiry, smoothing, and assignment now use capture-time-safe rules, exact rectangular assignment, default-off occlusion continuity, and opt-in fixed-lag RTS persistence. The smoother failed G-SMO-1 on kirk0, so every new stage stayed provisional (#597, #600, #603, #605).
- Landed the held-out per-frame evaluation harness: reviewed references, split manifests, paired-arm comparison, IDF1, and the evaluator-side exact-assignment wrapper now pin how reassociation changes will be scored. The final acceptance run still depends on frozen reviewed splits from the annotation work (#598).
- Landed the foreground-complete observation log: lineage-preserving L4 frame records, the VRLOG 1.1 commit chain, recovery, and opt-in live capture through `--lidar-observation-dir`. The live writer remained experimental pending Pi and power-loss evidence (#599, #604, #609).
- Stopped `TestHesaiLiDAR_PCAPIntegration` holding every decoded frame in memory, cutting the race-run peak from about 13.6 GB to under 1 GB so the LiDAR CI job no longer died by hosted-runner OOM (#601).
- Landed state estimation: reproducible evidence, the measurement baseline, and the heading fixes that could be validated without it, with headway put first in the plans (#559).
- Regenerated the web VRLOG scenes with the current build and tuning hashes (#610).

## September 24, 2026 - State estimation: the OBB centre stays opt-in, and the branch against main

- A/B tested D2's OBB-centre measurement against the medoid on kirk0's annotated road users (30 objects, 771 frames). Recall was level, but the OBB centre switched identity 146 times against 92 and fragmented more, so the medoid stays the production measurement and `obb_centre_v1` becomes opt-in (21.1 D5) (#559).
- Fixed the label-free scorecard reading every cluster at its OBB centre whatever position the run tracked, which skewed how it classified track endings for medoid runs (#559).
- Replayed Columbus Broadway through the live server at 0.25x, once with the branch and once with main: heading acceptance rose from 0.605 to 0.789, median course alignment fell from 51.9° to 24.0°, and tracks, lifetimes and speed percentiles stayed where main has them: [record](lidar/operations/state-estimation-columbus-0p25x-vs-main.md) (#559).
- Found that the branch's server panicked when started outside the repository tree, as on a Pi, because `MustLoadDefaultConfig` looked for the tuning file on disk. Main's #593 embedded fallback resolves it on merge (#559).
- Moved the 2026-09 campaign's drivers, state and results out of the repository to a backup branch and the LiDAR volume, and recorded pass 7, whose findings existed only in commit messages. Its ground-truth scores are marked unreliable: they matched first-sighting rows (#559).
- Realigned the branch's plans with the headway-first backlog, retired the schema v2 freeze plan, the branch audit and the D2 readiness review, and cleared the CI failures that had skipped the Go tests since September 17 (#559).

## September 23, 2026 - Route capture, the job runner, and a backlog of design plans land

- Landed a route-capture design for two new moving-sensor rigs, a cargo bike and a backpack pedestrian: four capture regimes, a road model of intersections and segments, distance-band speed aggregates, and a portable-timing appendix establishing that today's point timestamps are not validated acquisition times. Added the LiDAR hardware market-watch page with its selection rule, budget rule, shortlist, and first dated snapshot (#580).
- Landed the offline placement design for a stationary capture: five stages from a rounded GPS fix through OSM and S2 candidate discovery, coarse pose from street and façade geometry, point-to-plane ICP against USGS 3DEP surfaces, to an accept-or-fail decision that reports an unresolved hypothesis rather than guessing at it (#588).
- Landed the vehicle-encyclopedia ideation, five documents proposing a Canadian vehicle mass and dimension catalogue, a distance-coarsened classification taxonomy that leaves the shipped seven-class vocabulary untouched, and a maths proposal framing vehicle naming as retrieval rather than classification, predicting a resolution floor set by the catalogue rather than the sensor (#587).
- Landed the decoupled-observation design, separating immutable L4 observations from revisable L5-and-later track estimates, with bounded look-ahead, revisions, finality, and provenance defined as a proposal with no runtime change (#582).
- Landed the shared VRLOG storage design that unifies capture, annotation-pack, and evaluation-evidence data on one binary and JSON model, and rewrote the LiDAR market-watch page's dating convention: one evolving file rather than one per snapshot, with a "Last surveyed" pointer into its own log, since git history already keeps every earlier reading (#591).
- Landed the `velocity worker` and `velocity jobs` runner: captures are verified by a cached content hash before a job runs, attempt state lives as a directory tree that marks in-flight work lost on restart, and `state_estimation_baseline` and `track_scorecard` run from a `git worktree` staged at the job's own commit. Validated end to end against kirk0 on a live worker (#586).
- Fixed `lidar_run_tracks` writing a track's first-sighting snapshot instead of its final state: measurement columns now flush from the newest values on a ten-second interval, on completion, and on failure, while the update statement never touches label columns, so a label written mid-run survives. Flagged that ground-truth scores and per-track statistics computed from rows written before this change are suspect (#584).
- Landed two rounds of annotation-tool fixes from live labelling sessions: re-proposing no longer discards the in-progress list, objects can be merged back together, the four elevation views each show their own 180-degree half instead of a mirrored overlap, and the column lattice and views turn with the site's recorded grid azimuth (#589); a guard blocking "new object from selection" on unsaved membership was removed because the split already preserves that selection, the default brush is now the sphere rather than the lasso, and the default view frames the foreground extent rather than the whole scan (#592).
- Found two real bugs running #586 against actual hardware: a bare sha256 digest produced an unhelpful validation error, and the worker panicked when started from outside the repository tree because its config lookup only tried relative paths (#593).
- Fixed a third bug in the same follow-up, caught by Copilot's review: the panic fix's own fallback silently blamed the wrong cause when the embedded config failed to parse. Re-validated all three fixes against a second, unrelated capture and a mid-job kill-and-restart (#593).
- Designed portable LiDAR and IMU acquisition timing, with a timing-qualification procedure for the backpack motion experiment and the current limits of timestamp handling recorded (#590).

## September 22, 2026 - Annotation lands, scored against the full corpus

- Landed the point-annotation toolset tracked here since September 7: immutable point packs, revision-safe sidecars, and the macOS labelling tool. Scored against the whole of kirk0 (832 frames, 61 objects, 4,606 masks), the shipped tracker defaults find 56% of labelled road-user object-frames and 20% of pedestrians, the first score of tracker output against independent, human-labelled ground truth (#579).
- Landed four net-new LiDAR plans gathered from the branches that would implement them: background-region overlays, an S2-anchored 0.5 m occupancy column grid that three separate jobs each wanted, a single review workflow from proposal to graded reference truth, and static-scene local geometry fitting (#585).
- Fixed a leaked file handle in `runBenchmark`: `openClusterDump` had no matching close on any exit path (#583).
- Bumped the "application" dependency group across Go, Python, and web (#581).

## September 21, 2026 - Annotation: the unit of work becomes the object

- Measured the job on a real 200-frame pack before building more of the tool: about 43 moving clusters a frame, 8,600 object-frames in twenty seconds, and a median of six seconds to label one by hand. The 1,954 larger object-frames alone are three to six hours, so labelling frame by frame cannot reach minutes of ground truth (#579).
- Found that fifty minutes of labelling had produced nothing that counted. Reference truth is a reviewed mask of a reviewed object, "Mark reviewed" marked only the object, and no control could review a mask. Review now reaches the masks, per frame and per object, and a reviewed frame whose points change returns to proposed (#579).
- Fixed creating an object wiping the selection it was for: it reloaded the new object's empty saved mask over whatever was selected. Errors moved from the foot of a scrolling pane, off screen, to a status line that also says what to do next (#579).
- Added unattended propagation in `MaskPropagation.swift`: a voxelised footprint of the mask refitted frame by frame, saved once, stopping where the object is lost (scaled for range), doubles, has a rival fit, jumps, or meets another object's points. On a copy of the real pack a car labelled in 19 frames was carried to 167, its point count rising from 5 to 6,656 and falling to 54 (#579).
- The first attempt carried that car nowhere: a rival fit was any position a metre away scoring 80% as well, and a six-metre car moved a metre along itself still covers most of its own returns. A rival is now a separate peak with a valley before it (#579).
- Added `ObjectProposer.swift`. Foreground in the same half-metre voxel in four frames of five is fixed clutter, one proposal a patch; the rest is clustered on the column lattice and chained by the same footprint fit. Against the operator's own labels the car was one proposal in all 19 frames at a median overlap of 1.00, and 445 proposals covered 83% of the labelable foreground. Scoring every search offset at once took it from 137 s to 24 s in a debug build with identical output (#579).
- Chose to cluster the pack's points rather than read the run's clusters: a recording keeps cluster boxes and not their membership, and that run starts 218 tracks in the twenty seconds, which a reference should not inherit (#579).
- Packs now carry the settled background. The recording had 20 snapshots of about 67,000 returns, one every fifteen seconds, and the exporter skipped them as frames without points. They are ordered by record position: the first is stamped after every frame that follows it, which also ended any windowed export at frame 0, and the sequence number never moved (#579).
- Packs record the run's L4 height band, read from the composed config under the engine that ran, so "ground" in the tool is exactly what the clusterer never saw. The exporter refuses `full` coverage when every classed point is foreground: the newest pack claimed it with 1,076,843 points, all foreground (#579).
- Set the background-change threshold by measurement on a real pair of snapshots: a quarter of a metre flagged 6,507 of 67,015 returns, mostly range jitter; half a metre, 2,295; a metre, 271 (#579).
- Added a sixteen-sector completeness ring, a frame strip, object names over their points, and the main view's words (Run, Frame, Labelled by) after "Operator name" was read as the name of a track and saved as the author of 61 masks (#579).
- Wrote the operator's guide, [point-annotation-tool.md](lidar/operations/point-annotation-tool.md), and the delivery record in the annotation plan (#579).

## September 20, 2026 - Annotation: views an operator can work in

- Found why a region could not be selected: both orthographic views re-fitted to every sample and could not be panned or zoomed, so a car was a few pixels across in the same white as the wall behind it. The views now hold their framing, zoom about the cursor, and pan, through an AppKit input layer because SwiftUI has no scroll-wheel or second-button gesture (#579).
- Added a third, 3D view that reuses `MetalRenderer` on the pack sample, class toggles in the main view's colours, and frame sync with the main view by capture timestamp. A step made to follow the main view does not ask it to seek, or the two windows drag each other backwards during playback (#579).
- Added sphere and column brushes on a local 0.5 m lattice with eight half-metre voxels a column. The Playback menu's bare keys mean the Annotation window when it is in front; a bracket that arrives by both routes is applied once, by event timestamp (#579).
- Tested the viewport by mounting it in a window and delivering mouse and scroll events through its hit test, since a viewport that looks right and ignores the mouse passes every unit test (#579).
- Covered the annotation export's failure boundaries for Codecov (#579).

## September 19, 2026 - Annotation: review fixes, paths and the sandbox

- Split the annotation toolset out of the state-estimation branch into its own PR and addressed its review: `ResolvePathWithinDirectory` with a pinned canonical-path contract, the pack directory resolved through `resolveLidarDir`, and the packs directory created before anything is resolved inside it, which had made the first export on any machine a 500 (#579).
- Set the capture, recording, plots and annotation paths independently (`--lidar-vrlog-dir`, `--lidar-plots-dir`, `--lidar-annotation-dir`). Deriving the recording directory from the capture directory was why VRLOG replays returned 400 once captures moved to an external volume (#579).
- Let the sandboxed app open and save packs the server had just written: a remembered security-scoped bookmark for the packs folder, asked for once. Stopped the sheet pre-selecting "Full scene" coverage (#579).

## September 17, 2026 - Annotation: reachable from the app

- Wired the annotation toolset into the app: a window, a pack picker, `POST /api/lidar/runs/{run_id}/annotation-export`, and a sheet that generates a pack from a run without leaving the app. Leaving a pack is guarded against unsaved membership (#579).

## September 16, 2026 - Annotation: point-cloud editing toolset

- Added the point-cloud editing toolset for the physical reference pilot: pack reader, canonical-index lasso and slab selection, membership history, and the session rules for navigation and provenance. Made track and run IDs selectable and copyable (#579).
- Delivered the point-cloud annotation client in the macOS visualiser: orthographic lasso and rectangle selection over a depth slab against canonical pack indices, add/subtract, stroke undo/redo, a second view for the contamination check, operator provenance, and dirty-navigation protection. 94 Swift tests, with the pack reader tested against bytes the Go writer actually produced and pinned on both sides. Selection is through-slab rather than hidden-surface picking; a radius brush and reviewed propagation remain future work (#579).
- Rendered `/app/lidar/tracks` through the same three.js player as the published scenes, driven by a session built over live database observations, and ported track picking and missed-region marking into the 3D view. Deleted the 932-line flat canvas map and the dead background-grid fetch, per-track observation cache and overlay-offset controls it kept alive (#559).
- Implemented Kalman gaps K1 and K2 as opt-in options and left both defaults alone, because neither predicted failure mode reproduced. K1's coupled process noise is 2.7% of the normalised distance to a 2 m/s² manoeuvre against a gate 173x wider; K2's premise did not reproduce at all, the shipped naive covariance form losing exactly zero symmetry over 10,000 cycles. Both measurements are asserted rather than logged, so a tuning change that makes either bite fails the suite (#559).
- Found and fixed a real inversion behind gap P1: L5's Guard 2, which exists to refuse an ambiguous heading from a near-square cluster, guarded its division with `maxDim > 0` and so skipped the check entirely for a zero-extent box, accepting the _most_ ambiguous measurement while correctly refusing a 5 cm square. P2's negative-discriminant fallback is removed rather than corrected, by computing the discriminant as the non-cancelling `(c00-c11)² + 4c01²` (#559).
- Measured gap HW1 against 367 deployed background snapshots and 24,007,669 settled cells with a new `lidar-closeness-audit`: the sensor beats its own specification in situ (median spread 6 mm close in, 47 mm past 100 m), the modelled noise term supplies 86-98% of the acceptance window against the measured spread's 1.5-5%, and the median effective window reaches 1.11 m at 10-20 m and 8.99 m past 100 m. The detection cost remains unmeasured and is filed as a follow-on (#559).
- Attributed the resulting wide-spread tail by ring elevation and disconfirmed the feedback-loop hypothesis: the rings that report the most foreground (11.2-12.6%) carry the fewest high-spread cells (0.5-1.0%), inverting the prediction, and 38.7% of high-spread cells sit above the horizon where the beam never reaches the road (#559).
- Added the Section 5.4 solid-body estimate contract: a named physical reference point, the filter's own covariance block, a bimodal orientation belief carrying the 180-degree ambiguity explicitly, per-dimension beliefs with sigma and admissible-frame counts, motion class as a posterior, and the estimation lifecycle. Seeding states the medoid's known bias (half a body width, ~0.95 m for a vehicle) where the measurement noise would have claimed ~0.22 m about a position that may be a metre out (#559).
- Promoted the synthetic Pandar40P pass into `l4perception` as the seed of the evaluation corpus, so Section 3's evidence is reproducible in the repository. It records one correction to the plan: §3.1's stated ring band cannot see its own vehicle for most of the pass, so the generator fires the real hardware elevation table and reproduces the mechanism (the medoid pinned at exactly -0.900 m on 20 of 40 frames) rather than §3.2's per-frame figures (#559).
- Implemented the near-edge measurement model with Section 9.1's variable-rank measurement: one visible face constrains its own normal and leaves the perpendicular direction to the prediction, with a covariance tight along the constraint and effectively unbounded across it. Lateral error against the synthetic pass is 0.0000 m mean and max, against the OBB centre's 0.1391 m and 0.8038 m. Its bias is exactly the dimension-prior error one-for-one, which is what makes the solid body's sigma and provenance load-bearing (#559).
- Ran experiment E1 against the three-site corpus: 43,068 scored frames matching the committed baseline exactly, 195,389 observations, 160,011 estimates, every site repeat-verified byte-identical. E1.1 finds the medoid's lateral offset near zero end-on and rising monotonically to 0.35-0.41 of the body's half-width at broadside at all three placements, and the trend survives range stratification in every well-populated cell. **Section 3's hypothesis is confirmed: the medoid's error is deterministic in aspect angle, so no estimator can filter it out.** A sign bug in the first E1.3 implementation initially inverted its conclusion by letting vehicles passing on opposite sides cancel; E1.1's independent reference exposed it: [E1 record](lidar/operations/state-estimation-e1-lateral-error.md) (#559).
- Recaptured the `mac` perf baselines, which had recorded a workload the branch does not produce (1,611,256 foreground points against an actual 985,224) and so were being refused fail-closed. Diagnosed before recapturing: the branch's workload matches _main's_ baseline to within one cluster, so nothing had regressed and the stale file had captured a transient intermediate state (#559).
- Made the web build self-contained by resolving `three` from web's own dependency rather than from `public_html`, which CI has no reason to install: the build passed locally and failed in CI for that reason alone, taking the Go integration tests with it (#559).
- Replaced the sleep-based frame-timer tests with an injectable clock. `time.Sleep` guarantees a minimum and not a maximum, so asserting which stage was longest was at the mercy of the scheduler; exact durations also made the assertions stronger, catching a one-millisecond attribution error the previous bounds could not (#559).
- Rewrote the quarter-block lint in python comparing code points. Matching a literal bracket expression with grep was locale-dependent: outside a UTF-8 locale it matched byte-wise, and every character in U+2596-U+259F shares the em dash's lead byte, so `make lint` reported roughly eleven thousand findings locally while passing in CI. The check no longer needs to exclude itself, and excluding vendored code from black and ruff cleared `make lint-python`, whose only failures were Python 2 `print` statements in the libpcap submodule (#559).

## September 15, 2026 - Evidence oracle profiling & deterministic track identity

- Bumped the application dependency group with three updates (#578).
- Gave `FrameEvidenceStore` prepared statements and explicit cleanup, replacing per-write statement preparation on the batched persistence path (#559).
- Streamlined corpus replay preparation so a run reaches the evidence store without repeating manifest and source checks (#559).
- Persisted the tracker's deterministic `CreationSequence` alongside each estimate and keyed the evidence oracle on it. Two replays of the phase01 corpus had reported 99.2% of rows as different when every value was byte-identical: the random `track_id` was being hashed as content (#559).
- Added a plan proposing a v5 UUID seeded from `(site_id, sensor_id, frame_unix_nanos, cluster_id)`, reproducible across replays and collision-safe across restarts and sites: [design doc](plans/lidar-deterministic-track-identity-plan.md) (#559).
- Generalised the P11 ground-plane fit from one global plane to an independently-fitted plane per grid cell (`l3grid.RegionalGroundSurface`), falling back to the global fit where a cell has too few settled points. Measured against the three-site corpus: Marina 4.35% grade, Columbus 0.88%, Embarcadero 0.14% (#559).
- Stopped stamping every site with the same placeholder calibration identity. `siteCalibration` now builds a real per-site yaw rotation from `site-index.json`'s operator-measured `north_azimuth_deg`, so `calibration_id` genuinely varies by site. Mounting height and tilt stay reported as ground-fit evidence rather than folded into the identity, so it does not wobble with ordinary measurement noise (#559).

## September 14, 2026 - Batched frame evidence & source manifests

- Batched a frame's observations, estimates, and residuals into one SQLite transaction with prepared inserts, replacing frame-by-frame writes (#559).
- Added `lidar-evidence-oracle`, comparing batched writes against existing frame-by-frame evidence using table, ordered-row, payload, and linkage checks (#559).
- Added source-manifest verification, so a corpus run refuses to proceed when recorded source digests disagree with what is on disk (#559).
- Replaced `sql.Open` with `OpenReadOnly` on the analysis paths, with a unit test asserting the connection rejects writes (#559).
- Moved the Hugging Face dataset card out of the repository, and reformatted the backlog around independently deliverable outcomes (#559).

## September 13, 2026 - Deterministic scene capture & priors service review

- Landed deterministic scene capture milestones 1 and 2: frozen multi-angle stills and frozen-target bullet-time camera paths, with readiness and pixel-stability checks, a provenance manifest, and deterministic trail history across 26 files (#576).
- Fixed layer-visibility initial state so a capture starts from a declared scene rather than whatever the viewer last displayed (#576).
- Added the spatial priors service review alongside the SF bootstrap plan references, 1,920 lines across four documents (#577).
- Prepared the settled static captures for Hugging Face publication, and stabilised the state-estimation replay path (#559).
- Replayed immutable multi-file cases end to end, crossing the five-minute PCAP roll-over inside a single replay case (#559).

## September 12, 2026 - Capture-time benchmark replay & immutable observations

- Made the perf benchmark replay in capture time. It had called `ProcessFramePolarWithMask`, which stamps `time.Now()`, so L3 warm-up and freeze windows advanced with machine speed: two CI runners 27% apart in wall clock produced foreground counts 11% apart on the same capture (#568).
- Established that this was the original defect behind the degenerate June baseline. A 30-second warm-up measured in CPU time cannot elapse inside a five-second replay, so the grid never settled (#568).
- Confirmed the fix by measurement: two runs reported identical foreground counts of 985,224 and cluster counts within 0.07%, and `l3-only` and `full` agreed after previously disagreeing by 33% (#568).
- Added Columbus scene controls, background and grid layer toggles, VRLOG provenance display, and a build-version readout to the published scene viewer (#574).
- Added the deterministic screenshot capture plan (#575).
- Persisted versioned state estimates and residuals through a new pipeline sink and SQLite store (#559).
- Added the immutable observation replay foundation with a phase01 corpus fixture, and recorded OBB centre measurement provenance so an estimate states which interpretation produced it (#559).
- Imported multi-file archive replay cases into the web replay-cases page, and added the SQLite schema v2 freeze-and-cleanup plan (#559).

## September 11, 2026 - Multi-file PCAP joins & published scene bundles

- Added `internal/lidar/capseq` for multi-file replay cases. Field capture writes rolling five-minute PCAPs, so a static period routinely straddles a file boundary, and the previous workaround merged files into a unioned copy at 1.2 GB per five minutes (#569).
- Graded every join against field tolerances: seamless at 10 ms or less, acceptable to 1 second, broken beyond that. Grading is data rather than failure, so a broken run still builds and names the join that broke (#569).
- Dropped a revolution straddling a merely acceptable join. Fabricating one frame from two moments half a second apart is worse than a missing frame, because L3 records it as observed background (#569).
- Published the generated scene catalogue and bundles for 25 scenes: 509 compressed frame chunks holding 148,872 frames, with per-scene background, manifest, header, chunk index, timeline, and vantage data (#573).

## September 10, 2026 - Archive site inventory & scene catalogue

- Indexed 23 sites across the three recording days, each with the captures it spans. A day is one continuous recording, so a site is a static stretch inside it rather than a separate file (#571).
- Found 9/1 invisible because all 47 of its captures were unanalysed. Re-analysing them as continuous streams gave six static stretches of 18 to 22 minutes, done per recording block because the recorder restarted at 16:29 (#571).
- Read site positions by eye from a photograph of the field map, accurate to about 450 m where a published scene gave an independent check. Four sites carry no position rather than a guess (#571).
- Bumped the application dependency group with three updates (#570).
- Grouped the scene list by level 10 area, made the field mark the only name a scene has, drew the S2 cells on the map, and carried two measured angles into the viewer (#569).

## September 8, 2026 - Annotation: immutable point packs

- Added immutable point packs in `internal/lidar/annotation`: canonical little-endian arrays, digests over the stored bytes, a pack digest that binds them, and a check for revision space exhaustion in the sidecar store (#579).
- Added `max_sample_points` to the L4 configuration, validation, and every fixture, bounding retained cluster points rather than leaving retention unlimited (#559).
- Added the L4BObserve and L4Perception modules with evidence-handling and clustering tests, and threaded sample points through L9 diagnostic frame processing (#559).
- Added immutable point packs and reference annotations, with a revision-space exhaustion check in sidecar storage (#579).
- Added a Pi performance benchmark runbook for capturing and refreshing baselines, and recorded recovery checkpoints across the affected plans (#559).
- Added a Python extractor for LiDAR jump candidates, with unit tests (#559).

## September 7, 2026 - Revision-safe annotation sidecars, VRLOG web profile & censored extent belief

- Added sidecar annotations for LiDAR packs with revision-safe storage: a non-blocking lock, atomic replace, retained revisions and conflict detection, so that a human reference object is stored apart from predicted track identities (#579).
- Added the VRLOG web profile and the scene catalogue publishing plan, 10,180 lines across 70 files, including a Svelte scene route and a browser decoder generated from the same `.proto` under the existing drift gate (#567).
- Defined the web profile as a narrowing of the existing VRLOG format rather than a new one: same directory layout, same `FrameBundle`, rotated at 100 frames and gzipped per chunk. An absent `profile` means a recorded VRLOG, so existing readers were unaffected (#567).
- Chose gzip over brotli because `DecompressionStream` supports `br` on Chromium alone (#567).
- Replaced the extent mean with a censored lower-bound belief, since a visible face bounds a body's extent from below rather than estimating it (#559).
- Added a bounded shape term to association and measured the duplicates it resolves (D2.2), and made host class a dimension of the performance matrix (#559).
- Added sidecar storage with revision management and conflict resolution (#579).

## September 6, 2026 - Heading abstention telemetry

- Split the heading-lock outcome three ways and marked forced releases, so an abstention is distinguishable from a rejection (#559).
- Attributed heading abstentions to their cause, bounded the axis hold, and reported acceptance rates (#559).
- Added the D2 measurement harness with the axis path defaulting to off, then re-measured the A/B comparison and relocated the D2.1 blocker (#559).

## September 5, 2026 - Headless replay harness & heading telemetry

- Added a headless PCAP replay harness and measured the Day 1 gate against it, with frame back-pressure making the harness deterministic (#559).
- Added the course-alignment metric (D1.1) and heading lock telemetry (D1.2) for LiDAR tracks, and released the OBB heading lock after repeated rejections (D1.3) (#559).
- Added the fragment guard and decoupled the ghost fade (D1.5, D1.6) (#559).
- Seeded the DBSCAN subsample from the point set rather than the clock, and sorted the association track list, which corrected an overstated determinism claim (#559).
- Added the unified scene semantics research proposal, and recorded the background warm-up requirement for replay captures (#559).

## September 3, 2026 - Perf gate rebuilt: a baseline that states what it measured

- Established that the nightly perf gate had been comparing against a recording of a pipeline that detected nothing. Built `lidar-bench` at the baseline's own commit (`72b5e11925ad`, 23 June) and ran it against `kirk0.pcapng` beside current `main` on one machine: **0 foreground points of 57,376,456, and 0 clusters**, against 1,626,782 and 14,137 today. The committed `cluster_time_ms`, `tracking_time_ms` and `classify_time_ms` of zero were literal, not rounding (#566).
- Traced the cause to settling never completing. Warm-up required `warmup_min_frames` **and** 30s of `warmup_duration_nanos` measured against system time, and the benchmark replays 83s of capture in under 5s wall, so the duration gate could never elapse and every point stayed background. #555's convergence early-exit is what turned detection on; the four "regressions" the gate reported afterwards were the cost of the pipeline finally doing its job (#566).
- Confirmed #555 introduced neither hot path it was blamed for: it never touched `background_region.go` or `cluster.go`, which date from #417/#407/#370. The mask retention and DBSCAN expansion growth were latent and were fixed in #565 (#566).
- Replaced the `pipeline.profile` enum with `engine: "none"` after review. The enum was a second mechanism answering a question each layer's `engine` selector already answered, it put the depth in a Go lookup table rather than in the file, and it left an `l3-only` config carrying (and validation _requiring_) a fully populated `l4.dbscan_xy_v1` block whose nine parameters had no effect. The depth is now read off the selectors, so nothing can disagree with what runs (#566).
- Kept the closed set as a validation rule rather than an enumeration: disabled layers must form a suffix, so `l4.engine: "none"` beside a live L5 is rejected at load. Tracking cannot consume clusters that were never produced (#566).
- Made a benchmark state its workload. Documents now carry the profile, a SHA-256 fingerprint of the whole resolved tuning config, platform, and work counters: frames, foreground points, background points, clusters, tracks. The comparator refuses to compare runs whose identity differs and names the field that diverged, rather than emitting a delta between incomparable things (#566).
- Removed the zero-baseline skip. `if m.baseline == 0 { continue }` meant `cluster_time_ms` and `tracking_time_ms` (the two fields that would have exposed the June baseline) were the two never checked, for three months (#566).
- Fixed `heap_alloc_bytes`, which produced the "+6763%" headline. It was read without a preceding collection, so it reported whatever the heap happened to be mid-GC-cycle: five runs of identical code spanned 18.8–40.0 MB. With `runtime.GC()` before the read it is 17.0 MiB on every run of the full profile (#566).
- Dropped `frames_per_second` from the gated set as frames over the same wall clock already gated, which reported one runner slowdown as two independent regressions; `total_alloc_bytes` replaced it, being stable to under 1% (#566).
- Added an absolute frame budget of 98 ms, checked with or without a baseline. `capinfos` puts `kirk0` at 83.183383s over 832 frames (exactly 10.0 Hz), so the budget sits 2 ms inside the frame interval. Locally the full profile puts 0–1 of 832 frames over it, worst frame 115.0 ms, which is what the 1% allowance absorbs (#566).
- Made baselines the median of five runs rather than one sample, emitted whole so every field comes from the same execution. Five local repeats spanned 3.6–14.2% on wall clock, against a 30% gate threshold (#566).
- Retired `baseline-kirk0-ci.json` and `baseline-kirk0.json` rather than renaming them. They recorded a degenerate state, not a profile, and carrying the file forward under a new name would have enshrined it (#566).
- Found the capture workflow could not solve the problem it was written for: GitHub registers `workflow_dispatch` from the default branch alone, so a change needing a fresh baseline cannot dispatch one until after it lands, and needs the baseline to land. A path-filtered `pull_request` trigger closes the loop, firing exactly when a tuning change moves the fingerprint and invalidates the committed file (#566).
- Deleted `kirk0_benchmark.json`, a stray benchmark artefact committed by accident in #564, and ignored the pattern (#566).
- Bounded region identification memory to surviving regions. Every `Region` carried a `CellMask` sized to the whole grid, and a freshly settled 40x1800 grid fragments into roughly 12,700 components before merging down to 50: about 915 MB of masks to keep 3.6 MB (#565).
- Found none of it freed either, because `mergeSmallestRegions` dropped regions with `regions = regions[1:]` and the returned slice keeps the whole backing array reachable. Live heap over a kirk0 replay fell from 1.72 GiB to 22 MiB (#565).
- Threaded one scratch buffer through DBSCAN expansion and enqueued each point at most once, having appended every queried neighbourhood onto the seed list unfiltered. DBSCAN time fell from 8,523 ms to 4,225 ms, frame p95 from 74.7 ms to 37.9 ms, and total allocation from 62.2 GiB to 16.5 GiB (#565).
- Confirmed behaviour unchanged with a 500-trial differential run against the previous implementation, which produced identical labels on every point (#565).
- Bumped the application dependency group with three updates (#564).
- Recorded 49.22 GB of field LiDAR capture on `/Volumes/lidar/lidar/s2` from 10:00 to 17:04, 71 five-minute segments across sites `s2_sf_6`-`s2_sf_9`.

## September 2, 2026 - S2 artefact conformance

- Standardised the geographic plans on S2, and documented the cell hierarchy and positioning (#561).
- Threaded one canonical S2 tag pair through every artefact derived from a located static PCAP segment, so a detached capture stays coarse-addressable without opening a sidecar (#561).
- Ruled that tokens are copied from trusted split metadata and never recovered by parsing a source basename, and that storing only one of the pair is invalid (#561).
- Recorded S2 tags as execution provenance rather than part of parameter-set or run-config identity hashes (#561).
- Bumped the documentation dependency group with two updates (#563).
- Recorded 48.28 GB of field LiDAR capture on `/Volumes/lidar/lidar/s2` from 09:14 to 16:58, 71 five-minute segments across sites `s2_sf_2`-`s2_sf_6`.

## September 1, 2026 - S2 Hilbert SVG tool

- Added `tools/s2-hilbert`, a CLI generating SVG infographics and JSON data for S2 cell traversals along the Hilbert curve, with land and water masking (#562).
- Generated the orientation legend, the coarse level 12 examples, and the level 10 quad composite used in the geographic indexing documentation (#562).
- Wrote the hierarchy module to parse canonical and display S2 token forms and convert them to geographic geometry, keeping the core reusable from both Node and the browser (#562).
- Recorded 36.25 GB of field LiDAR capture on `/Volumes/lidar/lidar/s2` from 12:25 to 16:39: `s2-sf-0.pcapng` (12:25-12:46) plus 47 five-minute `s2-1` segments (12:48-16:39).

## August 31, 2026 - Stall closed, replay state repaired & clean VRLOGs

- Confirmed the visualiser stall fixed with an hour-long four-stream soak: 35,987 frames and 320.5MB per stream at a sustained 10 frames per second, with the visualiser attached throughout (#555).
- Recorded four gaps over a second across that hour, worst 2.144s, each seen by all four streams within 5ms. Independent connections do not stall in lockstep, so these are pauses in frame production rather than the transport; one coincides with a source change and three remain unattributed (#555).
- Wrote down what the result does not establish. Every observation is macOS with client and server on loopback, which never exercises a real round trip, so backlog items now call for the same soak against another host, the Linux build and a Raspberry Pi (#555).
- Fixed a replay start that failed after claiming the slot leaving the source on PCAP for good. Nothing corrected it afterwards because no replay had ended, so clients sat on `REPLAY (PCAP)` while live packets flowed underneath (#555).
- Made pausing a replay send one frame. Playback state reaches a client only on a frame and pausing stops frames, so the transition could never report itself: the server sat paused at frame 2518 of 6846 while the visualiser went on showing playback, pause looked dead and rate changes looked ignored (#555).
- Made a rate change while paused send a frame for the same reason (#555).
- Reported a silent live sensor as `IDLE` ahead of settling. A grid settles on arriving frames, so with the sensor quiet the count cannot advance and `SETTLING 00s` promised progress that could not happen (#555).
- Opened VRLOG recordings with a background frame, so replaying one shows a scene immediately. Recordings had inherited whatever order the capture happened to have, one carrying its background at frame 2 and another at frame 116 (#555).
- Ticked settle-before-recording and analysis mode by default on the `:8081` form, the pair being required together (#555).
- Added `cmd/tools/vrlog-check`, which reports encoding, frame count, first background index and a verdict using the recorder's own decoder. Six fresh recordings all carry their background at frame 0, against first-background indices of 111 to 616 across the older set (#555).
- Added `scripts/record-clean-vrlogs.sh` to re-record captures through the settle-before-recording flow, sending server-relative paths and asking the server what it can see rather than testing the local filesystem (#555).
- Added `make debug-grpc-soak` for long multi-client runs, each stream on its own connection so per-connection flow control stays visible (#555).
- Covered the source-switch regressions in Swift, including returning to live restarting the gRPC stream, which had no test at all and is how it shipped broken. The tests answer from a URLProtocol stub: an earlier draft posted to whatever server was listening (#555).
- Normalised the backlog: every completed entry now carries a bracketed PR number, the section is sorted by PR ascending, and all seventeen PR numbers above 450 were checked against GitHub (#555).

## August 30, 2026 - Replay handover & PR #555 close-out

- Removed three speculative compatibility layers after review: the duplicate proto `is_live` field and its Swift inference path, the settling fraction no view displayed, and the optional settling capability that had allowed production wiring to no-op while tests passed (#555).
- Kept settling state on live frames only and removed `AppState.isLive`, the third local spelling of the source. Replay frames now carry their recorded scene without inheriting the live grid's warm-up state (#555).
- Made a finished replay start the live listener while keeping the recording on screen, then hand the pipeline to live only after a new packet arrives. Packets from before parking do not count, and a later replay or operator action cancels the earlier watch (#555).
- Routed every gRPC subscription through the publisher's normal client-registration path, so a new client receives the current background even when the recording's next background frame is minutes away (#555).
- Cleared the cached replay background when returning to live, preventing a reconnecting client from drawing live foreground over the recording's scene after the grid reset (#555).
- Reported a live sensor with no packets for three seconds as `IDLE`; `SETTLING 04s` takes precedence, replay sources never inherit the silence flag, and rate controls appear only when a replay timeline exists (#555).
- Expanded close-out regression coverage across the actual Go playback-info composition path, proto-to-Swift decoding, live-silence boundaries, replay-stop background clearing, parked-replay handover, and the independent gRPC probe's gap accounting (#555).

## August 28, 2026 - Visualiser stall isolation & AttributeGraph cycles

- Added `make debug-grpc-probe`, a second client using Go's HTTP/2 stack, and streamed 2,000 frames / 14.6 MB without a server-side stall. That isolated the long pauses to the Swift client rather than the publisher (#555).
- Added timestamped, line-buffered app logging and a main-thread watchdog. The watchdog stayed responsive while the gRPC read loop paused, ruling out the working theory that a wedged main thread starved the transport (#555).
- Traced every captured AttributeGraph cycle to AppKit recomputing the key-view loop from a changing enabled state, then replaced dynamic `.disabled()` calls with `.inert(_:hint:)`; the measured cycle count fell from 24 to zero across a three-minute, 800-frame run (#555).
- Set the grpc-swift HTTP/2 window explicitly to 16 MB. The first measured build with it recorded zero stalls over 25 minutes and 11 connections, while the comparison builds recorded 7–30; longer field confirmation remains in the backlog rather than being claimed as proven (#555).

## August 27, 2026 - Adaptive settling & visualiser stream robustness

- Completed Phase 4 of the settling plan: the background grid now ends warm-up on measured convergence, so a quiet scene settled in 5.9 seconds against its 30 second ceiling: [design doc](lidar/operations/settling-time-optimisation.md) (#555).
- Found the settling decision implemented twice, in the background-update path and in foreground extraction. The copies had drifted, convergence went into the one the live pipeline does not run, and the feature was unreachable in production despite passing its tests (#555).
- Consolidated both paths onto `settlingCompleteLocked` and added a test asserting neither reimplements the decision. Lowered `warmup_min_frames` from 100 to 50, since that gate sets the floor under any settling time convergence can reach (#555).
- Made settling report itself: the plan it starts with, progress towards the frame minimum, and either the reason it completed or the unmet criterion holding it up (#555).
- Surfaced settling to operators through `GET /api/lidar/data_source` and proto `PlaybackInfo`, shown in the visualiser as a `SETTLING 5.9s` badge. An unsettled grid renders an empty scene, which is otherwise indistinguishable from a dead sensor (#555).
- Handed each newly subscribed gRPC client the current background, and sent a fresh snapshot as settling completes. A replay load published the background 42 ms before the client restarted its stream, so the grid never arrived (#555).
- Fixed a stream that ended signalling only "replay finished", which left the visualiser reporting itself connected after a server restart. One run showed five minutes of server uptime with zero client connections while the app claimed a live connection (#555).
- Replaced the Live control with a Live/Replay segmented picker, made returning to live restart the gRPC stream, and keyed inspector visibility on `showSidePanel` alone so the button can close it with a track selected (#555).
- Named the frame in the send-stall warning, which disproved the working hypothesis: the blocking frame was 39 points and 5.9 KB, in live mode, so frame size was never the cause. The client-side hang remains open: [design doc](plans/lidar-visualiser-stream-robustness-plan.md) (#555).

## August 26, 2026 - Frame loss accounting & replay parking

- Bumped the application dependency group with three updates and the documentation group with two, and downgraded TypeScript to 6.x with a native alias for compatibility (#558, #560).
- Separated publish-stage from client-stage frame loss, which had been summed into one ratio that pegged at 50% and hid the real drop rate (#555).
- Stopped counting a source change as thousands of dropped frames, and summarised dropped frames rather than logging each one (#555).
- Bounded stream sends so a client that stops reading cannot stall the publisher, and reported the stall instead of severing the stream (#555).
- Delivered buffered frames in capture order, and confined the frame-rate throttle to replays so live input is no longer decimated (#555).
- Let a finished replay stay the data source rather than silently reverting to live, and closed the window where a teardown looked like an idle replay (#555).
- Added a Live toggle to the visualiser and moved Clear to the View menu (#555).
- Added and then split the LiDAR state estimation and vehicle behaviour plans, revising both to cover road users, the evidence split, and elevation (#559).

## August 19, 2026 - Background retention across source changes

- Reset the grid when returning to live, so a live scene is no longer composited onto a replay's retained background (#555).
- Refreshed the background on snapshot restore and reconciled live state on packet arrival (#555).
- Released the pipeline after a recording run, and cleared the background when a PCAP replay starts (#555).
- Let live packet presence decide what a finished replay does, rather than assuming the operator wanted live input back (#555).
- Kept the macOS API clients off Foundation's on-disk URL cache, which was the source of the `disk I/O error` messages the app logged: nothing in the app reads that cache (#555).

## August 18, 2026 - Offline homepage & replay teardown

- Served the homepage offline in the Raspberry Pi image, and created the docs symlinks before the offline docs tests run (#553).
- Added a live docs 404 spider for checking published documentation links (#553).
- Released `0.5.1-pre31` across the canonical version surfaces (#555).
- Kept generated build stamps out of git, so `BuildInfo.swift` no longer produces spurious diffs after every macOS build (#555).
- Consolidated replay teardown into one path, and made replays that end return to live by themselves (#555).
- Always released the replay slot, and traced every pipeline transition so state changes are attributable (#555).
- Stopped the live grid overwriting a replay's own background, never discarded a background frame in transit, and guarded the publisher's background bookkeeping fields (#555).

## August 17, 2026 - LiDAR pipeline state model

- Added `PipelineState` as the single store for what drives the pipeline and what is captured from it, replacing three stores that could disagree under two different mutexes: [design doc](plans/lidar-pipeline-state-model-plan.md) (#555).
- Migrated the lidar server's state fields onto it and removed the divergent `DataSourceManager` accessors, which held a shadow source production never wrote (#555).
- Reported VRLOG replay and recording state from the lidar HTTP API. `GET /api/lidar/playback/status` had returned a hardcoded live status, because its assignment site did not exist (#555).
- Stopped the live listener during VRLOG replay and suppressed live frames while one is active, so live and replayed frames no longer interleaved into the recorder (#555).
- Added `source_mode` and `recording` to proto `PlaybackInfo`, and made the Swift client read the mode instead of inferring it from `is_live` and `seekable` (#555).
- Marked the settling and recording passes of a two-pass PCAP replay, which had been indistinguishable from outside, and identified settled PCAP snapshots by their resolved path (#555).
- Fixed GitHub URL handling and documentation link resolution, and isolated the offline docs folder pages under test (#553).

## August 16, 2026 - Offline docs link validation

- Added link validation scripts for offline documentation integrity (#553).
- Merged TENET 7, cohesive releases (#556).

## August 15, 2026 - Replay windows & coverage gate

- Added start and duration parameters for PCAP replay to the lidar commands, and moved `Run` calls onto a `Config` struct so the window threads through one primitive rather than per-engine flags (#555).
- Clarified replay duration defaults, and documented the new parameters in the performance regression testing guide (#555).
- Updated the LiDAR test commands in CI for clarity and execution time (#555).
- Added tests behind a coverage gate, and enhanced `import_paths_for_patterns` to support build tags (#554).
- Clarified repository source link resolution and build metadata in the offline docs, and improved the link validation logic in the offline docs checker (#553).

## August 14, 2026 - Key documentation standardisation

- Standardised the opening TL;DR paragraphs and heading structure across the key top-level docs, covering `ARCHITECTURE.md`, `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, `COMMANDS.md`, `DEBUGGING.md`, `MAGIC_NUMBERS.md`, `TENETS.md`, and the `data/` and `docs/` hubs (#552).
- Relocated the LOC and coverage chart in `README.md` and clarified its description (#552).
- Recorded the missing PR number against a completed backlog item (#552).

## August 13, 2026 - Embedded Tailscale installer

- Removed Tailscale from the Raspberry Pi image build and moved the installer into the `velocity` binary, so the image now ships with no Tailscale package, apt source, keyring, service, credentials, or state (#551).
- Added `internal/tailscaleinstall`, which downloads the pinned 1.102.2 static release over `net/http`, verifies a baked SHA-256, extracts only the `tailscale` and `tailscaled` entries, and installs under `/opt/velocity-report/tailscale/<version>/` with an atomic `current` and `/usr/local/bin` symlink refresh (#551).
- Hardened the installer against review findings: rejected tar entries over 64 MiB or short of their declared size, included the expected hash in checksum-mismatch errors, refused to overwrite non-symlink PATH entries, and fixed a `0700` extraction mode that stopped the non-root `velocity` account executing the client (#551).
- Kept the privileged boundary a literal sudo allowlist, so the `velocity` service account can run only the fixed install, enable, and disable argv vectors rather than receiving a wildcard grant (#551).
- Deleted the `image/stage-velocity/07-velocity-tailscale/` stage with its apt repository setup, keyring fetch, transient `curl` install, and image-time daemon masking, then updated the remote-access guide, the QEMU and Headscale plans, and the image plans to match (#551).
- Bumped the release to `0.5.1-pre29` across the canonical version surfaces (#551).
- Landed a grouped application dependency bump taking `modernc.org/sqlite` to 1.56.0, with a TypeScript/ESLint compatibility fix and a LiDAR replay test that now waits for the EOF pause (#550).

## August 12, 2026 - Fully-static Linux builds

- Added `make build-radar-static`, producing fully-static linux/amd64 and linux/arm64 binaries with no glibc, `libpcap.so`, or libnl dependency, built entirely inside a hermetic Docker image so contributors need only `docker` and `git` (#513).
- Built the toolchain around `zig cc -target <arch>-linux-musl` as the cgo compiler, with `libpcap.a` compiled from the `third_party/libpcap` submodule pinned to the 1.10.6 release tag, giving host-speed cross-compilation to both architectures without qemu (#513).
- Made the output reproducible: pinned `debian:bookworm-slim` by digest, SHA-256-verified the Go and zig tarballs before extract, defaulted `BUILD_TIME` to the HEAD committer date in UTC, and refused to build from a dirty tree unless `ALLOW_DIRTY=1` (#513).
- Split the Dockerfile into toolchain, libpcap, and build stages so the `libpcap.a` layer only invalidates when the submodule pointer moves, and sourced `GO_VERSION` from `go.mod` so the pin cannot drift (#513).
- Added a `--self-check` flag exercising DNS, UDP and TCP bind, and libpcap, plus `scripts/smoke-test-static.sh` to run the binary in a fresh `debian:bookworm-slim` of the matching architecture, and a `static-build-ci.yml` workflow covering both arches on every build-touching PR (#513).
- Pointed the image build at the static binary path and refreshed the deployment documentation for the `velocity device` commands (#513).
- {patrickod/tailscale-acls} Added an opt-in Tailscale ACL gate for admin and view access, then addressed the Copilot review on it.

## August 11, 2026 - Multi-sensor capabilities & serial rollout

- Replaced the single `radar` and `lidar` fields in `/api/capabilities` with named-object maps keyed by sensor name, updating the Go provider, API tests, frontend types, the Svelte capabilities store, and layout gating (#547).
- Preserved smart polling across the redesign, so radar-only deployments fetch once while LiDAR deployments keep polling for runtime state transitions (#547).
- Documented the empty `lidar: {}` semantics, dropped the unimplemented `last_reading_at` field from the plan and spec, and added `ready` to the status vocabulary, closing the review drift left by the superseded #430 (#547).
- Made enabled database configuration the runtime default for radar serial startup, kept the CLI `--port` as the fallback when no enabled configuration exists, and gave clearer startup errors for invalid saved configuration (#549).
- Added an "Apply enabled config" action on `/app/settings` backed by `POST /api/serial/reload`, with typed API client support and user-facing success and error feedback (#549).
- Validated the rollout on the deployed Pi and HAT at `/dev/ttySC1`, `19200 8N1`: device discovery, configured-port filtering, active-port protection, mismatched-settings diagnostics, and the safe no-op reload path all held while radar ingestion continued (#549).
- Deferred device and baud auto-detection, USB-adapter validation, and deliberately changed-setting reload to a later release, and said so plainly in the serial implementation plan (#549).
- Bumped the release to `0.5.1-pre27` and pointed the remote-release utility at the canonical `image/velocity-binaries/velocity` build (#549).
- {codex/four-platform-build-standardisation-plan} Added a four-platform build target standardisation plan and logged it in the backlog.

## August 10, 2026 - macOS Developer ID signing, LiDAR maths planning & OBB doc recovery

- Completed the first local VelocityVisualiser Developer ID release-signing run: verified a usable `Developer ID Application` identity, signed the app with hardened runtime and timestamping, packaged `VelocityVisualiser-0.5.1-pre26.dmg`, submitted it through the `velocity-report` `notarytool` keychain profile, stapled the accepted ticket, and passed `make verify-mac` (#425).
- Fixed the DMG packaging hang by making Finder layout automation timeout-bounded and best-effort, with `DMG_LAYOUT=0` and `DMG_LAYOUT_TIMEOUT_SECONDS` overrides for local or CI packaging (#425).
- Corrected the release packaging target so `make release-mac` packages the signed app instead of rebuilding after signing, and updated the release docs with the local keychain, notarytool, and GitHub Actions secret boundaries (#425).
- Made unsigned CI DMG outputs explicit: manual or tag runs without the full release secret set now upload `UNSIGNED`-labelled DMG files and artifacts, while partially configured signing secrets fail the workflow early (#425).
- Recovered the useful OBB heading-stability guidance from the superseded #397 as documentation only, keeping the shipped `obb_aspect_ratio_lock_threshold` default at `0.25` and framing `0.15` and `0.10` as replay-validation candidates rather than landed behaviour (#548).
- Added the v0.5.2 [LiDAR maths coherence plan](plans/lidar-maths-coherence-plan.md): bidirectional citations between `data/maths/` and the Go implementation, a formalised L6 confidence model, new maths notes for L8 analytics and L1/L2 timing and geometry, and an unmasked CI gate (#540).
- Reviewed the backlog for the v0.5.2 plans, auditing stale items and correcting overclaims, and added the shape-descriptor plan with a classifier analysis lane outline (#540).
- Corrected the subsample determinism claim and logged a DBSCAN replay defect against the maths plans (#540).
- Refreshed grouped application and documentation dependencies, taking `ruff` to 0.16.1 and `mermaid` to 11.16.1, and pinned TypeScript back to `^5.8.3` for typescript-eslint compatibility (#545, #546).

## August 2, 2026 - Archived prototype references

- Pointed the velocity-coherent plan at archived prototype tags after closing #391 and #390: the prototype was written against the pre-L1-L9 flat `internal/lidar/` layout, and the layered refactor removed every file it touched, so neither branch could be rebased (#544).
- Added a "Prototype source (archived)" section naming `archive/vc-prototype-391` and `archive/algo-selection-390` with `git show` and `git checkout` recipes, and annotated the file table with per-file line and test counts (#544).
- Confirmed no design content needed rescuing: the plan plus the velocity-foreground-extraction architecture doc and the maths proposal are a structural superset of the branch's design document (#544).
- Refreshed grouped documentation dependencies (#543).

## July 30, 2026 - pnpm 11, TypeScript 6 & CI repair

- Moved the web tooling to Node 22 and bumped `packageManager` to `pnpm@11.18.0`, migrating the settings that pnpm 11 renamed (#536, #537).
- Repaired a corrupt `pnpm-lock.yaml` that broke CI: fixed the prettier specifier format, removed duplicate entries, and cleaned up stale dependencies (#537, #541).
- Took TypeScript to 6.0.3 and landed four grouped application dependency bumps across the Go, web, and public-site ecosystems (#536, #537, #541, #542).

## July 29, 2026 - Dependency refresh

- Bumped `@sveltejs/kit` to 2.69.1 and `postcss` to 8.5.18 (#538, #539).

## July 13, 2026 - Dependency refresh

- Refreshed grouped documentation dependencies for the docs site (#533).

## June 24, 2026 - LiDAR PCAP tooling consolidation

- Consolidated the offline LiDAR PCAP tooling into `velocity lidar pcap-split`, folding capture and health scanning, the motion and static timeline, and segment splitting into one tool under a new `lidar` namespace in the multi-call binary (#531).
- Built `pcap-split` as a two-pass design: pass one classifies each frame via the `BackgroundManager`, pass two re-reads the capture and copies each packet into its segment by capture timestamp, so nothing buffers and the shared PCAP reader stays untouched (#531).
- Replaced the per-cell noise-deviation motion signal with a background-drift ratio. The old signal conflated a busy but parked scene with genuine driving and produced false motion on the soma3 capture, while drift ratio is scene-independent. Added `sensor_movement_drift_ratio_threshold` to the L3 config block, default `0.35` (#531).
- Extracted the pipeline timing benchmark into `internal/lidar/lidarbench` with a standalone `cmd/tools/lidar-bench` wrapper, then pointed `make test-perf` and the nightly CI step at it while preserving the `PerformanceMetrics` JSON schema so the committed baselines stayed valid (#531).
- Removed `cmd/tools/pcap-analyse` along with track CSV/JSON export, ML training-data export, and SQLite persistence, capturing the removed pieces as self-contained architecture outlines in `docs/plans/lidar-offline-analysis-tooling-plan.md` (#531).
- Added read-only per-frame settling accessors to `l3grid`, and made frame assembly flush the in-flight frame on close so capture order survives (#531).
- Bumped the version to `0.5.1-pre26` and rewrote the pcap-analysis and performance-regression-testing docs for the new layout (#531).
- Tested and documented the diagonal-Q process-noise gap (K1): the L5 prediction step omits the position-velocity coupling term of the continuous white-noise-acceleration model, underestimating cross-covariance and making the gating ellipse overconfident along the correlation direction (#559).
- Added an opt-in Joseph-form covariance update (K2), default off, which stayed roughly 14 times more symmetric than the naive form over 10k adversarial predict and update cycles while remaining positive-definite (#559).
- Documented the mean-absolute-deviation versus standard-deviation relationship in the L3 background spread (B1): `RangeSpreadMeters` tracks MAD, so a settled cell observing noise of 0.1 converges to about 0.0798, not 0.1 (#559).
- Implemented CLEAR MOT (MOTA and MOTP) in `l8analytics` (M1) as pure computation, reusing `l5tracks.HungarianAssign` for per-frame matching. Ground-truth ingestion and endpoint wiring remain follow-ups (#559).

## June 19, 2026 - Dependency cleanup

- Resolved the Dependabot security-update blockers by locking `dompurify` to 3.4.11 and adding `esbuild` 0.28.1 for Vite (#530).
- Removed unused dependencies: `seaborn`, `scipy`, and `responses` from Python, `flake8` from the alignment tools, `cross-env` from the web package, and `autoprefixer` from the public site (#530).
- Formatted the LiDAR sweeps page with the CI-pinned Prettier version (#530).

## June 11, 2026 - LOC & coverage chart

- Added a nightly LOC and coverage chart: a horizontal stacked SVG breaking down lines of code across js, go, mac, markdown, and scripts, with a hatched overlay marking the uncovered share of each coded language (#509).
- Published the chart to a dedicated orphan `stats` branch so neither `main` nor `public_html` churn each night, force-pushing only when the SVG content actually changes (#509).
- Wired the `loc-coverage-chart.yml` workflow to `workflow_run` after nightly CI succeeds on main: it downloads the coverage artifacts from the triggering run, runs `cloc --vcs=git`, and parses the Go cover profile plus two LCOV files (#509).
- Added a `go-coverage` job producing the merged Go profile under `-tags=pcap`, published `coverage-go`, `coverage-web`, and `coverage-mac` artifacts from nightly CI, and added a `make loc-coverage-chart` target for iterating on the renderer locally (#509).
- Made the chart dark-mode aware: compacted the layout, placed labels adaptively inside or outside segments, switched the uncovered overlay to a transparent red diagonal hatch, and drove outlines and off-bar labels from colour-scheme CSS classes (#529).
- Moved the chart caption out of the SVG into `README.md`, dropped the in-chart title, footer, and percentages, and relabelled "markdown" as "docs" (#529).

## June 10, 2026 - Chart timezone fix & pre25 release

- Fixed a dashboard bug where the Vehicle Count card showed a non-zero count while the timeseries chart below it sat empty between roughly 5pm and midnight in timezones behind UTC. The card sent raw unix timestamps while the chart sent `YYYY-MM-DD` that the server re-interpreted as a calendar day, so the two endpoints queried different windows (#527).
- Settled on one date contract: `/api/radar_stats` and `/api/charts/{timeseries,histogram,comparison}` now take `start` and `end` as ISO 8601 instants, so the server does no calendar-day interpretation and the original bug cannot recur (#527).
- Made `tz` display-only for axis labels and response formatting, and had the frontend build instants from the picked day in the selected display timezone via DST-correct `Intl` offset maths (#527).
- Defaulted the queried range to end at tomorrow-local so today's data is always in range, and fell back to the browser zone when the server default is `UTC` (#527).
- Kept report generation on `YYYY-MM-DD`, since those values land on the report row, in the PDF, and in the report filename, where a colon-bearing instant cannot live (#527).
- Added `docs/radar/architecture/dates-and-timezones.md` as the canonical reference for the DB, the API, and the frontend; storage stays UTC unix epoch seconds throughout (#527).
- Cut `0.5.1-pre25`: refreshed `release.json` and the Raspberry Pi Imager catalogue, and taught `scripts/update-release-json.py` to match both the new versioned and the legacy binary asset names (#528).

## June 9, 2026 - Typst map editor, typstbin hardening, pre24 release & plan graduation

- Built the report map-editor integration: an SVG overlay with style selection, FOV-triangle overlay rendering, tile snapshots loaded only with user consent, and report-overlay visibility plus stale-preview detection (#522).
- Replaced server-side OSM rendering with the consent-gated client editor: removed the dead Overpass module, the unused `/api/map/overpass` proxy, and the server-side OSM site-map renderer with its Phase 0 typst-prototype driver (#522).
- Hardened `typstbin` with a private cache-dir fallback, Windows exec-bit handling, and rejection of asset names that escape the work directory, then refactored the package and added comprehensive rendering and binary-resolution tests (#522).
- Improved Typst report layout: histogram bucket handling, figure clearance and placement, and a surveyor/contact line that renders only when present (#522).
- Added PDF-metadata support with trailer-parsing tests for Typst-generated reports, and consolidated the PDF migration docs and plan links (#522).
- Encapsulated the Docker temp-cache removal in a dedicated build-script function and added a test covering the Docker Go cache cleanup (#523).
- Cut `0.5.1-pre24`: bumped the version, refreshed `release.json` and the Raspberry Pi Imager catalogue, added the Typst report engine entry to the changelog, and refreshed the homepage `stack.png` hero (#523, #525).
- Restructured the June 4 to 9 devlog entries around the actual daily cadence rather than squash-merge dates, splitting the nginx and TLS removal, the unified-binary work, and the Typst migration across the days they were done (#523).
- Graduated eight completed plans to symlinks pointing at the PDF reporting, distribution packaging, and CLI guide hubs, and inverted the visualiser performance investigation, which had been graduated backwards (#526).
- De-circularised those hubs now that their plans resolve back to them, and dropped drift-prone counts from the reference docs so they age better (#526).
- Landed a grouped application dependency bump taking `golang.org/x/sys` to 0.46.0 and `modernc.org/sqlite` to 1.52.0 (#524).

## June 8, 2026 - Typst PDF engine & TeX Live removal

- Implemented Typst PDF generation end to end: a renderer, data preparation, `.typ` templates, and source packaging, making Typst the default report engine in place of LaTeX (#522).
- Added the Typst binary toolchain: `scripts/download-typst.sh` fetches per-target release binaries, and the engine embeds into the `velocity` binary by default, skipped in CI for build speed (#522).
- Removed the legacy TeX stack: the `internal/report/tex` templates and scripts, `pylatex`, the minimal-TeX-Live image stage and CI steps, the VSCode LaTeX config, and the now-unused `gonum` dependency (#522).
- Made OpenStreetMap tiles opt-in for the report site map, defaulting to the offline schematic, hardened the tile cache directory, and replaced emoji POI glyphs with vector pictographs for PDF compatibility (#522).
- Added a third-party licences section to the settings page and drove the Typst report paper size from config (#522).
- Closed out the upgrade mechanism: validated the `BackupDatabase` source path against DSN injection, enforced a pure-Go ARM64 build when pcap support is unavailable, and clarified how a pre-0.5.1 binary handles a stray database (#519).

## June 7, 2026 - Versioned upgrade mechanism & appliance hardening

- Implemented the on-device upgrade mechanism: local-binary upgrade checks, release-asset handling, a consistent database backup before each upgrade, and a `retrySleep` seam to make the upgrade retry path testable, with tests for the update-release-JSON module and binary build paths (#519).
- Streamlined command routing and the install function for the unified binary, and added comprehensive tests for the `device` commands and SQL handling (#519).
- Updated the build scripts and Dockerfile for ARM64 binary compilation and added a coverage check for branch-added internal Go files (#519).
- Hardened the appliance runtime defaults, reasserted them after a cleanup pass, and aligned the CLI and operations docs with the unified `velocity` binary (#519).

## June 6, 2026 - Single-binary close-out, serial race & homepage hero

- Enumerated the `velocity-ctl` sudoers grant to safe verbs instead of a wildcard, split the pcap-pulling command packages into the libpcap CI job so `Test Core` builds without headers, shortened the git SHA in the MOTD banners, and repointed moved-command docs plus asset-naming to the unified `velocity` (#519).
- Closed out the single-binary transition: removed the transitional `velocity-ctl` shim (leaving `velocity-report` as the systemd alias) and added a read-only `velocity data sql` inspection subcommand in its place, keeping the `VERSION` marker for the binaries-only handoff (#519).
- Fixed a data race in the radar serial event fanout: `runEventFanout` now holds the read lock across the non-blocking subscriber sends, so an `Unsubscribe` close can no longer race a send on a closed channel (caught by `-race` in `TestSerialPortManager_EventFanout_FullChannel`) (#518).
- Fixed the public homepage hero by vendoring `three.core.js` alongside `three.module.js`: three 0.184.0 re-exports from the sibling core file, so the browser 404'd on it and the point-cloud scene never initialised (#521).
- Shrank the homepage `stack.png` from ~3.4 MB to ~1 MB and extended the `pdf-stack-render` tool with page-border options and output scaling (#521).
- Repaired the GitHub Pages docs deploy by switching it to the repo's `setup-node-pnpm` composite, which installs the pinned `pnpm@10.18.2` instead of a too-new pnpm that needs `node:sqlite` on Node 20.19.0 (#518).
- Hosted the macOS visualiser unit-test bundle in the app so its proto symbols resolve at link time, and switched `test-mac` to `xcodebuild test-without-building` (#518).
- Added a Go runtime pipeline correctness plan (`docs/plans/go-runtime-pipeline-correctness-plan.md`) and logged it in the backlog (#520).

## June 5, 2026 - Single `velocity` binary, versioned upgrades & Tailscale fixes

- Hardened the path after the TLS layer came out: dropped a `CapabilityBoundingSet` that broke `sudo` and Tailscale, drove Tailscale enrolment through `Start` rather than `EditPrefs`, long-polled `/api/tailscale/status`, pointed `tailscale serve` at the actual `--listen` port, and fixed the image build's `qemu-aarch64-static` architecture check and a stale `pigen_work` container left from cleanup (#517).
- Folded `velocity-report`, `velocity-ctl`, and the local-only `sweep` tool into one multi-call `velocity` binary that dispatches on `argv[0]` and a `serve | device | data | report | tune` namespace tree. `velocity-report` survives as the systemd-facing alias, and `velocity-ctl` was kept as a transitional shim forwarding to `velocity device …` (#519).
- Reworked on-device upgrades into a versioned layout under `/opt/velocity-report/versions/<v>/` with `current`/`previous` symlinks and an atomic `renameat2` swap: migrations run on the new binary before the swap, the running build is verified through `GET /api/version`, three versions are retained, and rollback is now a single symlink flip rather than a copy (#519).
- Embedded the deployment config into the binary (tuning defaults, the LiDAR network profile, udev rules, and the Wi-Fi `wpa_supplicant` fallback now ship via `go:embed` and `velocity device install`), then trimmed `python3-serial`, `minicom`, `jq`, and `curl` from the image's apt surface and deleted the vestigial `02-velocity-python` stage (#519).

## June 4, 2026 - nginx & self-signed TLS removal

- Dropped nginx and the first-boot self-signed local CA, serving plain HTTP on `:80`: the Go server now binds `:80` directly as the non-root `velocity` user via `CAP_NET_BIND_SERVICE`, so the first visit to `http://velocity.local` no longer involves a browser warning or a CA install, and the `--listen` default stays on loopback so production opts into LAN exposure deliberately (#517).
- Documented the HTTP-on-`:80` model, the nginx and TLS removal, and the opt-in Tailscale Serve path for browser-trusted HTTPS on the tailnet (#517).
- Taught the MOTD banner to read version and build metadata from the installed binary rather than baking it in at image build, pointed `dev-ssh-audit` at `/app/` instead of the `/` route that 302-redirects, and fixed dead documentation links (#517).

## June 3, 2026 - Radar listen hardening & dependency refresh

- Hardened the radar serial surface: the default `--listen` and `--lidar-listen` moved from wildcard `:PORT` to loopback `127.0.0.1:PORT`, so the API is localhost-only unless the operator opts into LAN exposure with `0.0.0.0:PORT` (#461).
- Landed a grouped application dependency bump (#516).

## June 2, 2026 - Dependency refresh

- Refreshed grouped documentation and application dependencies across ecosystems in two waves (#514, #515).

## June 1, 2026 - Serial configuration UI

- Added the serial port configuration UI across the Go API and Svelte frontend: device discovery via the `/dev/velocity-radar` udev symlink, sensor-model selection, and a serial test/activation flow under `/api/serial/*`, and retired the legacy `velocity-update` redirect stub in the same pass (#290).

## May 21, 2026 - Radiance-field scene-model review

- Added a decision note reviewing radiance-field methods (NeRF, 3D Gaussian splatting, neural occupancy and SDF fields, dynamic scene fields) against the planned classical L7 plus vector-scene-map path, concluding the classical route wins on the dimensions that matter here: privacy, explainability, deterministic replay, and the Raspberry Pi compute envelope (#512).

## May 17, 2026 - Homepage redesign & point cloud

- Redesigned the public homepage around an instrument aesthetic with LiDAR above the fold and a live point-cloud hero, on a standalone layout that owns its own visual shell without disturbing the guides and community pages (#510).
- Followed up with point-cloud rendering tweaks (#511).

## May 11, 2026 - Release prep, InlineSvgChart fix & `.vrlog` cleanup

- Prepared the 0.5.1 release docs: refreshed the changelog and versioning section, recorded the pre18 release notes, and sorted the backlog's completed entries (#504).
- Hardened `InlineSvgChart` by replacing raw SVG injection with same-origin `<img src>` loading, added theme-aware rendering, moved the repo baseline to Node 20.19.0, and added the offline-docs CI workflow (#505).
- Removed the legacy JSON `.vrlog` path across the Go server and the macOS visualiser: the `Track` speed-field unmarshalling fallback and the visualiser's legacy-JSON warning state are both gone (#506).
- Added the "Butterfly Net" v2 UI design (an interactive prototype, a design plan, and public-site passthrough for the design assets) and tidied the contributing guidance alongside it (#507).
- Fleshed out the v0.5.1 hardening and image-consolidation backlog and plans, adding the single-binary image-consolidation plan and swapping the retired `.vrlog` shim item for the serial-config-UI scope (#508).

## May 7, 2026 - Release pre18 & macOS CI fix

- Cut the `0.5.1-pre18` release: refreshed download links and asset checksums in `release.json` and the Raspberry Pi Imager catalogue (#501).
- Fixed the failing macOS CI run by updating `uuid` to 11.1.1 with matching pnpm overrides, and excluded `mac-ci.yml` from pull-request path triggers so it stops firing on unrelated changes (#502).

## May 6, 2026 - Docs hygiene, LiDAR docs consolidation & Tailscale web UI

- Fixed the remaining plan-hygiene blockers by adding missing canonical links to the CLI and config restructure plans and expanding the offline docs site notes with clearer ownership and build-boundary details (#499).
- Added the `style-fix` skill for repeatable STYLE.md checks and safe auto-fixes, including ignore markers for whole-file skips and length-only skips where mechanical cleanup would do more harm than good (#499).
- Corrected spelling and punctuation across multiple docs and refreshed this devlog so recently merged work no longer carries stale branch tags (#499).
- Consolidated the LiDAR docs cluster: pruned `docs/lidar/LIDAR.md` to a true index, symlinked `lidar-sidecar-overview.md` and `lidar-data-layer-model.md` to `LIDAR_ARCHITECTURE.md`, trimmed `foreground-tracking.md` to design rationale only, moved the ten-layer mermaid diagram into `ARCHITECTURE.md` as its canonical home, and trimmed the LiDAR sections of `ARCHITECTURE.md` to a summary plus link (#499).
- Moved the tuning glossary into `tuning-guide.md`, consolidated the UI documentation cluster (palette, proto-contract, plan moves), and fixed broken relative links in the moved performance investigation doc (#499).
- Updated `data/maths/MATHS.md` to reflect the engine-selectable config schema so the maths reference stops pointing at retired engine-specific knobs (#499).
- Landed the Tailscale work: web UI enable/disable for opt-in tailnet enrolment across Go and Svelte, plus image build and file-based config support, and bumped the version to `0.5.1-pre18` to mark the cut (#472).

## May 5, 2026 - Version ownership cleanup, release prep & docs bookkeeping

- Consolidated version ownership so routine version bumps now touch only `Makefile` and the macOS Xcode project; `set-version.sh --all` now follows that rule directly, and runtime-irrelevant package manifests are pinned to `0.0.0` instead of pretending to be canonical (#497).
- Removed the redundant `app-web-version` meta tag, marked the version-bump consolidation plan complete, and reflected the new single-source versioning approach in the plan and backlog docs (#497).
- Fixed the image build path to restore executable bits on staged binaries before packaging, then refreshed the release JSON metadata for the `0.5.1-pre17` cut (#496, #498).
- Graduated the version-bump consolidation plan into the asset naming architecture doc with explicit workflow and operational notes, and added completed backlog entries for the public protractor tool and embedded offline docs milestone (#499).
- Added Open Graph tags across site pages so shared links carry sane titles and previews instead of the usual social-media guesswork (#500).

## May 4, 2026 - CI build logic cleanup & dependency refresh

- Moved more release and image build logic out of GitHub Actions YAML and into repo-owned scripts and Make targets, added `ensure-dev-web-build`, and rewrote the offline docs stub page so the missing-build state is explained in plain English (#491).
- Fixed `pcap-analyse` to read the correct `TrackState`, `StartUnixNanos`, and `EndUnixNanos` fields, then added focused coverage so the mapping stays fixed (#492).
- Moved the image build container to `golang:1.26-bookworm`, removed the pinned pnpm version from setup, and stripped redundant workflow `chmod` steps that were doing busywork in public (#492, #496).
- Switched Dependabot back to pnpm for the workspace, adjusted its schedule and paths, and landed grouped documentation and application dependency updates in two waves (#489, #493, #494, #495).
- Consolidated version bumps to the Makefile and Xcode project, pinned unused package manifests to `0.0.0`, and cut the `0.5.1-pre17` release metadata (#497, #498).

## May 2, 2026 - Deterministic DHCP image behaviour

- Made DHCP configuration deterministic in the image build, bound the profile to `eth0`, and added first-boot networking checks so the appliance stops improvising with its own network stack (#488).
- Updated image-side troubleshooting to disable `NetworkManager-wait-online.service` and explain the DHCP failure mode more clearly in the README and image docs (#488).
- Enriched build and image metadata with version and git SHA information, added new release asset management/build targets, and cleaned up the stub HTML shown when frontend or docs assets are missing (#491).
- Added frontend asset request handling and corresponding tests, expanded dashboard test coverage, refined `Track` colour/class handling, and refreshed release metadata and download links for the `0.5.1-pre14` cut (#490).

## April 30, 2026 - PDF pipeline simplification & proto CI work

- Removed the Python PDF generator from current documentation, CI setup, Make targets, VS Code settings, and production expectations; the Go report pipeline is now the only supported PDF path, while Python stays for developer tooling only (#485).
- Updated report-pipeline docs, TeX dependency paths, and related scripts so the repository stops talking about removed PDF machinery as if it might still stroll back in later (#485).
- Refactored the proto pipeline so CI calls repo-owned scripts and Make targets instead of growing more shell inside workflow YAML, with better cache-key derivation, prerequisite checks, and clearer DEBUGGING notes (#486).
- {dd/ci/add-swift} Continued the Swift security and CI branch: added CodeQL coverage for Swift, fixed action pinning and native ARM Homebrew handling in proto setup, bumped grpc-swift-protobuf codegen, and polished the macOS About view.

## April 29, 2026 - Offline docs, report polish & dependency refresh

- Landed embedded offline docs Phase 1: added the offline docs site structure and styling, embedded docsite server and validation, `/docs` routing, `offlineDocsUrl` logic with tests, and a Docs navigation entry in the web UI (#480).
- Brought the offline docs experience closer to the main site with a Markdown-rendered index, KaTeX maths support, copied Mermaid ESM chunks, tree-view sidebar navigation, breadcrumb top bar, dark-mode toggle, sticky sidebar header, and accessibility fixes around the theme control (#480).
- Removed `tools/pdf-generator` and the rest of its paperwork trail across docs, CI, scripts, config, and versioning, and updated report-pipeline naming so the current Go implementation is described as the real thing rather than a rumour (#485).
- Continued report-pipeline polish: default paper size is now US Letter, table typography moved to Atkinson Hyperlegible Mono, long tables switched to flow-table handling, and histogram/time-series layouts got clearer labelling, legend placement, spacing, and tests (#481).
- Refreshed cross-ecosystem dependencies and bumped `postcss` in the docs site pipeline (#462, #476).

## April 28, 2026 - Image build repair & release workflow guardrails

- Fixed the failing image build path and tightened GitHub release creation checks so the workflow verifies tag existence before publishing instead of discovering reality at the most inconvenient moment (#479).
- Addressed a sanitisation finding while the security tooling was already on the operating table (#480).
- Continued the offline docs follow-up work from PR #480: added embed-stub steps to Go CI, made offline docs linting non-mutating, tracked review follow-ups in the backlog and plan docs, and suppressed stale link-check reports for runtime-resolved hrefs (#480).
- Kept pushing the report pipeline forward with p98/max reference lines, better histogram and caption layout, balanced long-table rendering, improved TeX spacing, and review-fix passes across Go, TeX, and docs (#481).
- {dd/ci/add-swift} Added CodeQL workflow coverage and repaired invalid action SHA pins.

## April 27, 2026 - Deployment docs & packaging model cleanup

- Clarified setup and TLS guidance for the `0.5.1-pre8` release, refreshed release metadata and checksums, and removed stale nginx and local-CA assumptions from the docs where the system had already moved on (#477).
- Reworked deployment and packaging docs around the versioned single-binary install model, tighter sudo boundaries, clearer CLI architecture, and the current greenfield image assumptions (#478).
- Shipped the first full embedded offline docs path in code as well as prose: Go server support, docs site structure and styles, `offlineDocsUrl` logic with tests, Docs navigation wiring, and build/management scripts (#480).
- Fixed workflow brittleness by building the web frontend before cross-compiling release binaries, verifying tag existence before GitHub release creation, and bumping to `0.5.1-pre10` (#478, #479).
- Continued PDF/report design cleanup with updated table styling docs, Atkinson Hyperlegible Mono italic font assets, template refactors, and a Poppler-based PDF comparison script (#481).

## April 26, 2026 - Chart migration lands

- Completed the chart migration and Python deprecation pass: the Go chart and report pipeline is the production path, while Python is documented as developer tooling rather than deployment runtime (#455).
- Improved report and chart correctness around sparse hourly gaps, expanded charts, DST-safe date ranges, unit/source validation, cosine metadata, and source validation on chart endpoints (#455).
- Added key-metrics tables and further chart polish to the LaTeX report output, including adaptive ticks, histogram percentages, clearer period labels, tighter captions, and better spacing (#455).
- Continued the docs cleanup around embedded offline docs, setup privacy wording, TLS state, and release metadata so the narrative around the platform matches the system that actually exists (#477).

## April 25, 2026 - Pure-Go TeX study reaches a no-go verdict

- Added a feasibility study for replacing `xelatex` with the pure-Go `star-tex` engine, then recorded the practical answer: no, because the current templates rely on LaTeX and XeTeX features that `star-tex` does not implement (#475).
- Added a canonical PDF report design document and kept refining the Go/TeX report output with key-metrics tables, clearer labels, better row colours, improved margins, and more legible comparison-chart wording (#455).
- Hardened report and chart behaviour with DST-safe date ranges, cosine metadata derived from the requested ranges, validation of units and sources, source validation on chart endpoints, and stale preview clearing after SVG load failures (#455).
- Added time-gap detection and expanded-chart handling so sparse hourly data keeps linear timestamp spacing, with matching Go and web changes and tests (#455).
- Added helper scripts for generating test reports from the API and comparing generated PDFs with Poppler tools (#455).

## April 21, 2026 - Browser protractor tool added

- Added a minimal web protractor under `/tools/protractor` that reports alignment angle and colour-grades the acceptable 15-25 degree range (#470).

## April 20, 2026 - Pinout corrections & release automation planning

- Corrected the OPS700 harness diagrams to female-face views, updated the captions to match cable-end orientation, and trimmed the pinout layouts so the diagrams reflect the thing a human would actually see in hand (#473).
- Shared SVG-to-PNG rasterisation across the render tools, moved connector pinout generation into the `tools/` structure, and fixed `make wiring` for current WireViz flag behaviour (#473).
- Added the version-bump consolidation plan and linked it into backlog planning as follow-on work rather than leaving the idea to roam the repo unsupervised (#473).
- Expanded the release JSON automation plan with resolved open questions, a phased implementation checklist, security review guidance, and clearer `DEBUGGING.md` migration notes about flag ordering and `dialout` setup (#474).

## April 19, 2026 - Homepage copy, overlays & release tooling

- Refreshed the homepage hero, headline, CTA, and FAQ copy so the front page explains the project more directly and puts the sample report front and centre (#471).
- Added hardware-stack overlay diagrams for the setup guide and compressed the source photography so the diagrams explain the enclosure contents without hauling around unnecessary image bulk (#471).
- Introduced `scripts/update-release-json.py` with cached asset hashing, `.img.xz` hash extraction, validation mode, and a matching Make target for updating release metadata (#471).
- Refreshed `release.json` and the Raspberry Pi Imager JSON for the next prerelease cut and fixed a YAML parse warning in the action-pin workflow (#471).

## April 18, 2026 - Release metadata cleanup & Tailscale branch work

- Reworked release discovery around `releases.json` as the single source of truth, with per-asset version, URL, and SHA metadata instead of a channel-level grab bag that needed too much interpretation (#469).
- Taught `velocity-ctl upgrade` to consume that metadata directly, verify per-asset SHA-256 hashes before install, and handle prerelease ordering and fallback rules more sanely (#469).
- Added Tailscale to the base image and boot-partition configuration path so operators can opt into `*.ts.net` HTTPS for the web UI without local certificate wrangling (#472).

## April 17, 2026 - Supply-chain hardening & documentation trust fixes

- Added SHA verification to `velocity-ctl upgrade`: binary download is verified against the per-asset `sha256` published in `https://velocity.report/release.json` before install. Hash mismatch aborts; an empty `sha256` entry (older release metadata) warns and continues. Resolves the open TODO in `internal/ctl/manager.go` (#469).
- Pinned all GitHub Actions `uses:` lines across 13 CI workflow files from version tags to commit SHAs (`@<sha> # vX.Y.Z`). Priority order: `softprops/action-gh-release`, `peter-evans/create-pull-request`, `codecov/codecov-action`, then all remaining third-party and first-party actions (#469).
- Replaced CA certificate trust instructions in the setup guide with browser-native exception steps (Chrome/Edge and Firefox/Safari); removed from both step 3 and the troubleshooting table. The CA endpoint remains in nginx but is no longer the advertised path (#469).
- Promoted the Tailscale section from "optional" to "recommended for clean HTTPS"; added explanation that `*.ts.net` provides a valid Let's Encrypt certificate. Dashboard URL updated to `https://<hostname>.<tailnet>.ts.net` form (#469).
- Ran a security review (Malory) of Trivy, Axios, and OpenSSF supply-chain attack surfaces; resolved all three critical findings in this session (#469).

## April 16, 2026 - Setup guide polish & responsive tables

- Added responsive table styling with striped row backgrounds for the docs site (#445).
- Standardised title casing and improved table formatting in the setup guide (#445).
- Removed unused guide images (`guide-aim-sutro`, `guide-angel`) and added `link-ignore` annotations for image paths resolved at build time (#445).
- Bumped version to 0.5.1-pre5 (#445).

## April 15, 2026 - Rack geometry, isometric drawings & assembly prose

- Added fastener hole geometry to the rack model: crossbar, brace, and pipe connection definitions in `rack.json` (#445).
- Generated isometric BOM drawing with title block and combined drawing sheet (#445).
- Produced aiming and cosine-angle SVG overlays via `draw_overlays.py`; added matching guide images (#445).
- Rewrote T-frame assembly section of the setup guide for clarity and correct step ordering (#445).
- Updated cost estimates, deployment options, and cable-length references in the setup guide (#445).
- Refined homepage content and descriptions; updated gradient border styles for light and dark modes (#445).
- Added Makefile targets for wiring diagram generation; added `pyyaml` dependency (#445).
- Addressed Copilot PR review comments across docs, web, and Python code (#445).

## April 14, 2026 - Rack-mount drawing tools & docs site improvements

- Created rack-mount engineering drawing tools: `draw_rack.py`, `draw_overlays.py`, and `model.py` with `drawsvg` dependency (#445).
- Added Eleventy table-of-contents functionality with content preamble and body filters (#445).
- Switched docs site colour scheme to emerald for buttons, links, footer, and section titles (#445).
- Added guide hero image and updated setup guide with engineering drawing references (#445).
- Added `cheerio` dependency for HTML manipulation in Eleventy build (#445).
- Added Makefile targets for diagram installation, rendering, and stale docs-server cleanup (#445).
- Updated setup guide parts list and build overview formatting; removed redundant sections (#445).

## April 13, 2026 - RPi image CI fix & setup guide overhaul begins

- Fixed Raspberry Pi image CI by installing `qemu-user-static` before ARM64 builds; deduplicated QEMU setup action (#467).
- Began setup guide overhaul: added hardware photos, updated prerequisites, corrected dates and content (#445).
- Moved radar wiring documentation to a dedicated directory; added connector pinout SVG generation script (#445).
- Generated DE-9 and M12 connector pinout SVGs with connection parsing logic (#445).
- Updated homepage with Q&A section, enhanced inline code styling, and improved header navigation links (#445).
- Added PoE HAT details and mounting-angle measurement guidance to the setup guide (#445).

## April 12, 2026 - LiDAR docs restructure, directory indices & STYLE compliance

- Deprecated Python matplotlib chart rendering and updated STYLE.md guidelines (#463).
- Restructured `docs/lidar/` as a directory index: consolidated LIDAR.md and LIDAR_ARCHITECTURE.md, added layer summary and implementation status tables (#463).
- Created directory index files for `data/` subdirectories (DATA.md, DATA_STRUCTURES.md, EXPERIMENTS.md, EXPLORE.md, MATHS.md) with README symlinks (#463).
- Added PLATFORM.md, VISUALISER.md, and DOCS.md as documentation hub indices. Enhanced CONFIG.md with primary consumer references and CI parity check (#463).
- Expanded coding standards with file naming conventions. Fixed stale references: OPS243-C → OPS243-A, L8/L9 status, monitor → server (#463).
- Banned compilable code blocks and Author/Authors metadata in design documents. Updated DESIGN.md for chart rendering: matplotlib deprecation, SVG-first architecture, shared abstractions (#465).
- Stripped version-number references from 16 documentation files to make docs timeless. Improved LiDAR maths documentation clarity across classification and taxonomy files (#465).
- Integrated ascfix Markdown formatter into CI, then removed it: corrupts hand-crafted ASCII art. Documented findings as an operations note (#464).
- Removed compilable code blocks from 30 plan files and 8 hub docs: replaced Go, SQL, JSON, YAML, Protobuf, and other fenced blocks with field tables and prose. Banned Author/Authors metadata and added metadata audit to docs-release-prep (#465).
- Fixed tag-triggered release asset builds and image uploads in CI (#466).
- Tightened pnpm override ranges and added node engines constraint (#462).

## April 11, 2026 - README refresh, dependency fixes & documentation polish

- Graduated completed plans: API endpoint specifications, width-check and update-PR-description skills, and release-prep skill documentation (#460).
- Refreshed README.md: expanded alpha-software warning with security notes, broadened audience description, simplified developer commands, and added key-documents table (#463).
- Created MAGIC_NUMBERS.md documenting project-wide numeric constants. Added `check-backtick-paths.py` to detect stale file-path references in Markdown prose (#463).
- Standardised British English spelling (neighbour, metre) and heading capitalisation across documentation. Fixed link formatting in multiple files (#463).
- Added width-check skill for advisory prose line-width validation and update-PR-description skill for generating structured PR descriptions from branch diffs (#463).
- Added release-prep skill documentation. Updated documentation structure guidelines to prefer prose and tables over pre-built code blocks (#460).
- Added detailed API endpoint specifications for serial configuration and testing. Refactored transit deduplication documentation (#460).
- Fixed 19 dependabot alerts across Go, npm, and Python ecosystems (#462).

## April 10, 2026 - documentation standardisation & plan graduation

- Graduated 7 plans to symlinks, consolidated fragmented documentation, removed deprecated files, and fixed 23 dead links after the visualiser directory move (#459).
- Completed the opening-paragraph audit: added narrative introductions to 58 hub docs across LiDAR architecture, platform operations, radar, and UI directories (#459).
- Created the plan-graduation skill with slim hub-doc template and two-PR graduation rule. Added the docs-release-prep skill (#459, #460).
- Resolved the lidar-schema-robustness plan as complete. Added status lines to 7 plans, consolidated webserver-tuning into the fixit plan (#459).
- Added CI docs link health check and refined linting scripts. Auto-built the documentation site when missing from the RPi image (#459).
- Restricted default listen addresses to localhost. Reworked the `/command` allowlist into an advisory catalogue after confirming the OPS24x API command set is config/query-only and non-destructive (no firmware-flash command per AN-010-Z): the endpoint now forwards any command to the sensor, logging a warning for commands outside the documented catalogue rather than rejecting them. The catalogue (`internal/radar/commands.go`, now code+description and completed against AN-010-Z) is exposed read-only via `GET /api/commands` to back a future dashboard command dropdown (#461).

## April 9, 2026 - asset naming, Go report generation & RPi image security

- Implemented versioned asset naming across Go binaries, CI workflows, macOS builds, and pi-gen image output. Binary names now include version and architecture suffixes (#457).
- Separated the velocity service account from the login user in the RPi image: dedicated system account for the service, restricted sudoers to the login user, fixed SSH key ownership (#458).
- Added device entries and custom favicon for the docs site RPi Imager catalogue. Expanded the OS list JSON with Raspberry Pi 5, 4, and 3 support (#456).
- Switched CI Go setup to `go-version-file` for automatic version tracking. Backed out the SonarCloud integration (#451).
- Added the documentation standardisation audit plan with gate definitions and checklist (#452).
- Added Vite config symlink for worktree support (#454).
- Built Go-native SVG chart rendering: histogram and time-series packages with Atkinson Hyperlegible font support, LaTeX template rendering, and a PDF report generation subcommand with ZIP output (#455).
- Began the documentation audit: fixed 8 gate violations, graduated 15 complete plans to symlinks, consolidated the visualiser app directory, reclassified PCAP design docs as plans, and added config cross-references (#459).

## April 8, 2026 - map editor, homepage build & tooling

- Added confirmation modal for mode switching in `MapEditorInteractive` to prevent accidental data loss. Combined angle stepper and remove button into a single row for custom SVG mode (#436).
- Enhanced save error handling on the site settings page with user-visible feedback on failure (#436).
- Groomed the backlog (v0.5.1–v0.5.4): migrated Capabilities API to v0.5.3, Classification enum split to v0.5.8, Clock abstraction to v0.5.2, and PCAP motion tooling to v0.5.6. Reordered fix-it phases within v0.5.4 (#436).
- Fixed `orderedEndpoints` to use stable declaration order instead of shuffling (#436).
- Improved LaTeX log fatal error detection: normalised prefixed lines (`!` and `LaTeX Error:`) and added corresponding test cases (#436).
- Standardised `effective_start` timestamp format in migration 000034 and `schema.sql` (#436).
- Refactored `sync-schema.sh` to use awk for generating `INSERT OR IGNORE` fixture statements (#436).
- Refactored `dev-ssh.sh` to cleanly separate SSH options from remote command arguments (#436).
- Tightened link-checker skip predicate to match only `image/stage-*/files/` paths (#436).
- Updated `devlog-update` skill procedure: added `git fetch` step, gap-fill logic for incomplete existing entries, and broadened amend rules (#436).
- Restructured the homepage download section with per-platform SHA-256 hashes, RPi Imager JSON references, and Docker-based ARM64 cross-compilation (#453).
- Merged the error surface voice audit across Go, JavaScript, Python, and shell scripts (#449).

## April 7, 2026 - RPi image hardening, web map editor & backlog grooming

- Hardened the RPi image cleanup script: `dpkg --purge` of the camera stack triggered an `apt-get autoremove` cascade that removed `librsvg2-bin`, `network-manager`, and other runtime packages. Added `apt-mark manual` protection and a post-purge verification step (#436).
- Added build metadata stamping to the RPi image: `VR_VERSION`, `VR_BUILD_TIME`, and `VR_GIT_SHA` written to `/etc/velocity-report-build` and displayed in the MOTD login banners (#436).
- Refined MOTD Unicode art banners and added `check-quarter-blocks.sh` lint script to detect block-element characters that render incorrectly in some terminal fonts (#436).
- Enhanced TLS certificate generation (`velocity-generate-tls.sh`): improved directory permissions, certificate validity checks, and error diagnostics (#436).
- Built radar SVG map position override feature end-to-end: new `radar_svg_x`/`radar_svg_y` columns in the `site` table (migration 000033), Go model updates, Svelte `MapEditorInteractive` component with SVG upload and draggable position controls, PDF generator support, and clamping logic with 5% border margins (#436).
- Added `map-svg.ts` utility module with SVG rendering types and helper functions for the web frontend (#436).
- Refactored the web settings page layout for better responsiveness. Simplified `Field` component defaults and improved number input styling (#436).
- Added `isDateRangeStale` freshness check for `reportSettings` localStorage: dates older than 18 hours fall back to the default 14-day range. Non-date settings always restore. Shared helper in `$lib/reportSettings.ts` with Jest test coverage (#436).
- Groomed the backlog: split v0.5.6, added paper-implementation gap remediation items (P1/P2/P3), priority-sorted all milestones, performed domain analysis, moved items between milestones, and split v0.6.0 into Deployment & Packaging and macOS Local Server (#436).
- Added four new plan documents: [domain tag vocabulary](plans/domain-tag-vocabulary-plan.md), [asset naming standardisation](plans/asset-naming-plan.md), [PCAP motion detection and scene split](plans/pcap-motion-detection-and-split-plan.md), and [macOS local server](plans/macos-local-server-plan.md) (#436).
- Added `dev-ssh` and `dev-ssh-audit.sh` scripts for SSH access and remote RPi health checks (#436).
- Fixed LaTeX escaping in `ParameterTableBuilder` for monospace rendering. Fixed `fromDatetimeLocalToUnixSeconds` to manually parse datetime strings for consistent cross-browser behaviour (#436).
- Added `devlog-update` skill for automated development log updates from git history (#436).
- Improved LaTeX log error detection: added explicit fatal line signatures and refined pattern matching (#436).
- Hardened shell scripts: refactored `sync-schema.sh` migration logic to use null-delimited reads, enhanced `dev-ssh.sh` host key management with explicit confirmation, and switched `dev-ssh-audit.sh` to UTC timestamps (#436).
- Refined Markdown link checker to skip `image/stage-*/files/` directories. Clarified `velocity-deploy` removal in the remote host upgrade runbook (#436).
- Installed `fonts-noto-color-emoji` in the RPi image for map label rendering. Updated sudoers configuration for specific commands (#436).
- Added UTC timestamp guidelines to `STYLE.md` and `coding-standards.md` (#436).

## April 6, 2026 - Claude code init, security fixes, paper gap analysis & CI linting

- Initialised Claude Code configuration: [CLAUDE.md](../CLAUDE.md), [.claude/agents/](../.claude/agents) (7 personas), [.claude/skills/](../.claude/skills) (8 workflow slash commands), and shared knowledge modules in [.github/knowledge/](../.github/knowledge) (#447).
- Updated vulnerable dependencies across Go, npm, and Python ecosystems. Fixed a dev-mode path traversal vulnerability by normalising `requestedPath` before joining with `buildDir` (#441).
- Added paper-vs-implementation gap analysis ([data/maths/paper-implementation-gap-analysis.md](../data/maths/paper-implementation-gap-analysis.md)): reviewed 24 papers across 11 subsystems, identified 35 gaps with P1/P2/P3 priority tiers (#446).
- Added `download-papers.py` script with DOI/URL resolution, SSRF guards, and dry-run mode (#446).
- Merged Go clock abstraction plan: `timeutil.Clock` interface for pipeline timing, replay pacing, and benchmark instrumentation (#428).
- Added Markdown CI workflows: `check-md-links` for dead link detection, `check-backtick-paths.py` for stale file path references, `public_html` CI for docs site linting. Wired into `make lint-docs` (#447).
- Refreshed [README.md](README.md) with sample PDF report and visualiser demo images. Added `STYLE.md` with writing conventions and British English guidelines (#443, #444).
- Added wiring diagrams and YAML configuration for OPS243-A radar sensor (`docs/hw/`) (#445).
- Updated agent preparedness documentation, added `fix-links` skill, and expanded coding standards with configuration and media guidelines (#443, #447).
- {dd/py/terminal-colour-age-script} Added `age-color` terminal script and new Makefile log convenience targets.

## April 5, 2026 - README & ASCII art refresh

- Refreshed [README.md](README.md) structure: reorganised sections, updated project description and feature list (#443).
- Iterated on ASCII art header designs across documentation files (#443).

## April 1, 2026 - ASCII art update

- Updated ASCII art crosswalk and banner designs in documentation (#442).

## March 31, 2026 - voice quality audit & error message rewrite

- Completed the error surface voice audit across all subsystems: rewrote user-facing error messages in Go HTTP handlers, [internal/cmd/server](../internal/cmd/server) CLI, Python PDF tools, and Svelte web frontend to match the project voice (concise, helpful, no blame, diagnostic hints where useful) (#431, #449).
- Rewrote shell script messages and marked the voice audit plan complete (#431, #449).
- Centralised API error handling in the web frontend for consistent error message display (#436).
- Fixed TLS certificate generation to persist the CA across server certificate renewals, preventing trust breakage when the server cert is regenerated (#436).
- Updated MOTD ASCII art drafts for the RPi login banners (#436).
- Fixed missing `.invalidConfiguration` case in Swift `APIError` switch statements (#440).

## March 30, 2026 - deprecation signalling, autoTuner fix & homepage

- Fixed macOS `APIError` handling in `LabelAPIClientTests` (#440).
- Updated project-wide copy across JS, Go, and Python surfaces: refreshed deprecation messages for legacy deployment targets (#431).
- Fixed a race condition in `AutoTuner` completion persistence: reordered operations to prevent concurrent write conflicts (#436).
- Added Raspberry Pi image section to the homepage with download link and SHA256 checksum (commented out pending first release) (#436).

## March 29, 2026 - RPi image: web build, HTTPS & TLS, image cleanup

- Added Raspberry Pi download section to the homepage: `release.json` data source, per-platform SHA256 hashes, clipboard fallback for copy buttons (#437).
- Fixed homepage mobile layout: resolved light/dark theming split and download card spacing (#439).
- Refined Terry agent coaching workshop documentation (#438).
- Fixed "Web Frontend Not Built" in the RPi image: whitelisted [web/build/](../web/build) in `.dockerignore` and added a web build step before Go compilation in `build-image.sh`. <!-- link-ignore --> (#436).
- Moved TLS termination from Go server to nginx reverse proxy. Go server stays on `:8080` (plain HTTP), nginx handles HTTPS on port 443 (#436).
- Added first-boot TLS certificate generation (`velocity-generate-tls.sh`): per-device ECDSA P-256 local CA (10-year) and server cert (825-day). Idempotent, regenerates on expiry (#436).
- Exposed CA certificate at `GET /ca.crt` via nginx for browser trust installation (#436).
- Installed root-level project documents into the image for on-device reference (#436).
- Documented the TLS strategy in [docs/platform/operations/tls-local-certificates.md](platform/operations/tls-local-certificates.md) (#436).

## March 28, 2026 - RPi image: build pipeline, flash target & first-boot polish

- Consolidated Go version information printing into a single function across [internal/cmd/server](../internal/cmd/server) and [internal/cmd/device](../internal/cmd/device) (#436).
- Updated build process and documentation for RPi images: clarified `build-image.sh` sections and improved error handling (#436).
- Added timestamps to image filenames to prevent collisions during rebuilds (#436).
- Added installation step for `tuning.defaults.json` in the pi-gen run script so the service starts with a valid config (#436).
- Added `make flash-image` target for flashing images to SD card on macOS, with device detection and safety prompts (#436).
- Added `DISABLE_FIRST_BOOT_USER_RENAME` to pi-gen config to prevent the boot wizard overwriting the `velocity` user (#436).
- Refactored systemd service management to prevent crash-loop on boot: the service now waits for the database directory and starts cleanly even on first boot before the sensor is connected (#436).
- Added login MOTD banners warning about the default password and providing help commands (`velocity-ctl status`, `velocity-ctl upgrade`) (#436).
- Suppressed the first-boot user-creation wizard and cancelled pending user renames during image export (#436).
- Moved `data/align/` to its proper location within the reference data structure (#436).
- Enhanced the image build with reference data installation (alignment CSVs, sample VRLOGs) so the appliance ships with test datasets (#436).
- Added `make clean-images` to remove old `.img`, `.zip`, and older `.xz`/`.sha256`/`.info` files from the deploy directory, keeping only the latest build. Recovered 18 GB → 529 MB on first run (#436).
- Updated `.dockerignore` to clarify web frontend asset inclusion (#436).
- Moved [TENETS.md](../TENETS.md) to the repository root and updated all cross-references in [.github/copilot-instructions.md](../.github/copilot-instructions.md), agent files, and documentation (#436).

## March 27, 2026 - RPi image: Pi-gen integration & ARM64 cross-compilation

- Added Raspberry Pi image build support using pi-gen (bookworm-arm64 fork). The `image/` directory now contains pi-gen stage definitions, configuration, and the unified `build-image.sh` script (#436).
- Added `Dockerfile.build` for ARM64 cross-compilation of the Go binary on macOS (Apple Silicon). The Docker build compiles `velocity-report` and `velocity-ctl` for `linux/arm64` with CGO enabled via `zig cc` (#436).
- Added `.dockerignore` to control the Docker build context: whitelists only Go sources, web build output, static assets, and build scripts (#436).
- Improved image extraction and compression logic: the output pipeline now produces `.img.xz` with SHA-256 checksum and `.info` metadata files (#436).

## March 26, 2026 - velocity-ctl, setup guide & architecture docs

- Created `velocity-ctl` as the on-device management tool, replacing the remote `velocity-deploy` script. Implements `backup`, `rollback`, `status`, and `upgrade` subcommands. Designed to run _on_ the Raspberry Pi, not from a development machine (#436).
- Removed `velocity-update` shell script (superseded by `velocity-ctl upgrade`) (#436).
- Removed `velocity-deploy` references from CI workflows, Makefile, and documentation. Removed SSH configuration parsing code and associated tests from the Go codebase (#436).
- Updated CI ARM64 binary build process to produce both `velocity-report` and `velocity-ctl` (#436).
- Added setup guide publication plan with content placeholders and release checklist (#436).
- Added `os-list.json` for the Raspberry Pi Imager catalogue so users can flash images from the official Imager tool (#436).
- Enhanced the setup guide with backup and restore instructions for sensor data (#436).
- Updated architecture documents for ground plane extraction and GPS parsing (#436).

## March 25, 2026 - documentation refresh & RPi image planning

- Added [data/QUESTIONS.md](../data/QUESTIONS.md) with open research questions about hourly comparison data and speed distributions (#433).
- Refactored [README.md](README.md) structure and added [COMMANDS.md](../COMMANDS.md) with make targets reference and ASCII art headers (#434).
- Split the Raspberry Pi image plan into phased delivery (Phase 1 bootable image, Phase 2 OTA, Phase 3 fleet management) (#435).
- Added macOS code-signing and notarisation to the CI workflow and Makefile: `codesign --deep`, `notarytool`, and `stapler` (#425).
- Fixed notarisation auth handling for macOS 13+ keychain profiles and removed the unreliable `spctl` DMG check (#425).
- Added a pre-build guard to verify the visualiser `.app` bundle exists before attempting DMG creation (#425).
- Enhanced notarisation error handling with detailed logging and keychain path resolution (#425).

## March 24, 2026 - config consolidation, ERD refresh & workflow docs

- Consolidated LiDAR immutable/run-config plumbing across radar startup, storage, replay-case management, and backfill tooling (#429).
- Extracted testable helper paths in [internal/cmd/server](../internal/cmd/server) and added focused coverage for the run-config backfill tool (#429).
- Updated immutable run-config and replay-case operations docs, and replaced older scene-management implementation notes with the newer asset plan (#429).
- Switched plan-hygiene reporting to an advisory workflow in CI rather than a hard PR gate (#429).
- Refreshed schema visualisation tooling: added configurable SQLite ERD grouping, updated graph scripts, and regenerated `SCHEMA.svg` (#432).
- Expanded `MATRIX.md` and refreshed the Matrix Tracer agent around the live schema/documentation inventory workflow (#432).
- Tightened Go/API hygiene around JSON tags, dropped-error handling, and build metadata (#421).
- Added fresh plan docs for binary-size reduction, Go structural hygiene, and the dual-tool Claude/Copilot agent workflow architecture (#421, #432).
- Released 0.5.0 🌞 "Sunny Southeast": version set across Go/Python/web/macOS with expanded CHANGELOG (#297).
- Refactored the capabilities API to a multi-sensor named-object format, ultimately carried forward in #547 after #430 was superseded: per-sensor named objects in Go handlers and web stores (#547).
- Added smart LiDAR capability polling: the web frontend retries startup failures, stops polling after a successful radar-only response, and keeps polling when LiDAR is present (#547).
- Added a multi-sensor capabilities plan document and marked the response-shape/navigation work complete after implementation; LiDAR ready/error lifecycle wiring remains follow-up work (#547).
- Expanded web test coverage with a multi-sensor `lidarState` derived store test (#547).

## March 23, 2026 - capabilities gating, stream fix & host upgrade runbook

- Added capabilities API surfaces in radar/admin Go endpoints and covered them with new API and radar tests (#427).
- Wired capabilities through the web client and stores so unfinished LiDAR UI paths can stay hidden until backend support is present (#427).
- Updated the web frontend consolidation plan to reflect the new capability-gating approach (#427).
- Fixed `StreamFrames` hang conditions in replay endpoints to prevent stuck frame streams (#426).
- Added a remote-host upgrade runbook documenting safer deployment and upgrade flow for field systems (#424).

## March 22, 2026 - schema hardening, track cleanup & canonical docs

- Hardened the pre-v0.5.0 schema path across SQL and Go: added replay annotation/evaluation integrity migration work and strengthened label-path coverage (#420).
- Regenerated schema artefacts and refreshed `VRLOG_FORMAT.md`, LiDAR architecture docs, and schema-hardening documentation (#420).
- Added troubleshooting and planning material for schema robustness and garbage-track investigation (#420).
- Cleaned up LiDAR track persistence and analysis paths, including the new `lidar_all_tracks` view, schema updates, export/report changes, and related tests (#419).
- Made docs more canonical across Python/docs surfaces and standardised pre-v1.0 release naming (#422, #423).
- Added canonical docs plan-hygiene CI, 4-hub structure, and Canonical metadata to all 69 plan files with 45 populated hub doc stubs (#422).

## March 21, 2026 - L8-L10 refactor, CLI networking & storage cleanup

- Landed the large L8-L10 refactor across Go packages and docs: reshaped server/package boundaries, updated routes, and continued the monitor → endpoint/client split (#409).
- Moved LiDAR network settings fully to CLI/runtime flags, trimming duplicated config-file state and updating radar/config docs and tests (#415).
- Broke up large [internal/api](../internal/api) server files into narrower admin, middleware, radar, reports, sites, and timeline units (#412).
- Broke up large [internal/db](../internal/db), [internal/lidar/l2frames](../internal/lidar/l2frames), and [internal/lidar/l5tracks](../internal/lidar/l5tracks) files into more focused storage, frame-builder, and tracking units (#412).
- Split tuning/background internals into cleaner accessors, codec, validation, background-manager, and region-specific files (#417).
- Refactored SQLite access through shared storage interfaces for labels and server-facing codepaths (#418).
- Continued general tech-debt cleanup across reports, tracking update logic, transit tooling, and plan/backlog alignment (#411, #416).
- Fixed context propagation and serialmux race issues (#413).
- Refreshed ERD column layout in generated schema docs (#404).

## March 20, 2026 - config refactor & migration tooling

- Reworked the radar/LiDAR configuration model around cleaner startup plumbing and helper extraction in [internal/cmd/server](../internal/cmd/server) (#407).
- Added `config-migrate` with broad coverage for moving existing configs onto the new layout (#407).
- Added `config-validate` to check migrated/runtime configs before deployment (#407).
- Expanded radar flag and config-path test coverage substantially (#407).
- Propagated config changes through PCAP and settling tooling, with matching documentation and example refreshes (#407).
- Converted tuning API from flat dot-path keys to nested JSON format across Go and web surfaces (#407).
- Normalised American→British English: `neighbor` → `neighbour`, `meters` → `metres` across code, comments, and test names (#407).

## March 19, 2026 - breaking migration merge & immutable run config planning

- Landed the breaking schema cleanup across SQL, Go, web, and macOS surfaces (#400).
- Regenerated schema artefacts and aligned v0.5.0 backlog/plan updates around the migration (#400).
- Added the immutable run-config asset plan (#387).
- Added canonical project-files planning for documentation and AI/customisation structure (#405).
- Added Go cleanup planning covering structural hygiene, god-file splitting, and structured logging (#402).
- Expanded Go coverage across frame-builder, monitor, visualiser, analysis, DB, and HTTP utility codepaths (#401).
- Strengthened DB-boundary handling with alignment planning and import-check tooling (#406).

## March 18, 2026 - contributor refresh, schema planning & homepage download

- Rewrote [CONTRIBUTING.md](../CONTRIBUTING.md) with updated contributor guidance, personas, and workflow expectations (#399).
- Expanded the v0.5.0 breaking-schema update plan to cover migration sequencing and cleanup scope (#386).
- Added `VelocityVisualiser.app` download and promo assets to the homepage, including supporting media/conversion tooling (#332).
- {copilot/add-bumper-sticker-designs} Added a Cairo-based bumper sticker generator tool (#403): Python CLI producing SVG/PNG stickers with configurable text and gradient backgrounds.
- {copilot/add-bumper-sticker-designs} Addressed code review feedback on `y_frac` semantics, Cool-S proportions, and step divisor clarity.

## March 17, 2026 - shim removal, MATRIX inventory & sweep worker planning

- Removed remaining backward-compatibility shims across Go, macOS, and Python surfaces, with matching backlog and plan updates (#383).
- Added the Matrix Tracer agent and the new `list-matrix-fields.py` inventory tooling (#394).
- Expanded `MATRIX.md` substantially and updated supporting structure docs around live implementation inventory (#394).
- Added HINT metric observability planning and related data-structure remediation updates (#394).
- Added the distributed sweep-workers plan (#382).
- Added the 100-line plan and checked in experiment notes / documentation cleanup across docs and Python (#379, #395, #398).
- {codex/plan-remaining-obb-heading-stability} Added OBB heading stability plan (#397): documented remaining work for oriented bounding box heading estimation, covering temporal smoothing, velocity-aligned correction, and evaluation metrics.

## March 16, 2026 - header standardisation & backlog prune

- Standardised documentation headers to bullet-list metadata format (`- **Key:** value`) across the repo and updated related tooling/docs to match (#378).
- Pruned backlog and decisions entries via Flo's weekly planning pass, tightening milestone scope and decision tracking (#396).

## March 14, 2026 - data reorganisation, VRLOG refresh & UK spelling

- Reworked VRLOG labelling and replay contracts across Go, Swift, and tooling: refreshed label APIs, run-track endpoints, replay handlers, recorder encoding, analysis/report typing, and `gen-vrlog` / `vrlog-analyse` support (#381).
- Expanded macOS visualiser run-browser and labelling flows alongside the VRLOG changes (#381).
- Added and refreshed VRLOG analysis / format documentation, terminology notes, and related backlog references (#381).
- Reshaped the `data/` tree: moved structures and maths material into [data/structures/](../data/structures) and [data/maths/](../data/maths), added [data/explore/](../data/explore), and relocated exploratory analysis outputs (#385).
- Normalised British English and refreshed repo-wide cross-references, including `convergence-neighbour` naming and documentation path fixes (#385).

## March 12, 2026 - agent stack refresh, light-mode plan & SSE delivery fix

- Reworked AI-agent tooling into the current Appius/Euler/Flo/Grace/Malory/Ruth/Terry stack (#377).
- Added [.github/knowledge/](../.github/knowledge), [TENETS.md](../TENETS.md), portraits, and refreshed agent/instruction docs around the new stack (#377).
- Added the macOS visualiser [light-mode plan](plans/lidar-visualiser-light-mode-plan.md) and linked it into the backlog (#376).
- Fixed SSE subscribers receiving test payloads end-to-end: buffered serialmux subscriber channels, tightened subscriber registration timing, and updated replay reset handling in `AppState` (#380).

## March 11, 2026 - dual frame representation & naming standardisation

- Added [L2 dual representation](plans/lidar-l2-dual-representation-plan.md) in `LiDARFrame` (`Points` + `PolarPoints`), removed repeated polar rebuild work, propagated through adapters, PCAP/network ingestion, perception, pipeline stages, and tests (#364).
- Renamed `PeakSpeedMps` to `MaxSpeedMps` across analysis/reporting, classification, proto, Swift visualiser, and tests; CI fix for remaining references missed in the initial rename (#361, #367).
- Standardised docs naming conventions: all files to `lowercase-with-hyphens.md`, moved schema ERD SVG from [internal/db/](../internal/db) (#366).
- Overhauled LiDAR architecture Mermaid layer diagram with enhanced documentation and added Mermaid flowchart readability utility script (#362).
- Added [coordinate-flow audit](lidar/architecture/coordinate-flow-audit.md) documenting polar/Cartesian transitions per tracking stage with flowcharts, matrices, and single-projection strategies (#363).
- Added 52-entry BibTeX bibliography (`docs/references.bib`) covering L3f, L5h, L6e planned work and existing references (#365).
- Updated BACKLOG with v0.5.0 breaking-change/proto work split and shipped component status (#358).
- Activated shared web cache for worktrees: `make activate-web-cache` for Codex environment setup, reusable Make targets (#360).

## March 10, 2026 - PCAP playback fix & VRLOG analysis metrics

- Hardened PCAP playback and analysis paths: replay timing fixes, speed-ratio controls, datasource/monitor/dashboard updates, database write cleanup, per-frame timing traces in `pcap-analyse`, and matching macOS visualiser model/client changes (#352).
- Implemented all §12.1 "implementable now" VRLOG analysis metrics: per-track detail fields, comparison report, and supporting `vrlog-analyse` code and tests (#356).
- Documented outstanding data-science questions in [CONTRIBUTING.md](../CONTRIBUTING.md), linked reflective-sign pose-anchor proposal from maths README, added Mermaid validation tooling notes (#359).

## March 9, 2026 - LiDAR L7-L10 & metrics-first documentation

- Updated [LiDAR data layer model](lidar/architecture/LIDAR_ARCHITECTURE.md) from six-layer to ten-layer architecture: added L7 analytics, L8 endpoints, L9 client, L10 scene layers to docs and backlog (#351).
- Rewrote contributor personas in [CONTRIBUTING.md](../CONTRIBUTING.md), expanded role guidance for Swift/macOS, Svelte/web, PDF/matplotlib, and platform/observability (#346).
- Added [ticTacTail](plans/tictactail-platform-plan.md) VRLOG inspection command specification: CLI shape, package layout, modes, metrics, and aggregation windows (#347).
- Added `internal/lidar/monitor/` deprecation and migration plan to `server/`, `l7analytics/`, `l8presentation/` (#348).
- Updated 0.5.0 proto plan: [percentile aggregation](plans/speed-percentile-aggregation-alignment-plan.md) decisions, [metrics registry](plans/metrics-registry-and-observability-plan.md) strategy, tagging guidance, and observability/export mapping (#349).
- Added Jess agent standup and planning behaviours (#350).
- British English spelling lint check, backlog decision updates, Python CI bump (#353).

## March 8, 2026 - L7/L8/L9 client planning

- Added LiDAR [L7 analytics and L8 visualisation refactor plan](plans/lidar-l8-analytics-l9-endpoints-l10-clients-plan.md): phased implementation steps and checklist covering docs, L7/L8 boundaries, monitor/, and generated artefacts (#342).

## March 7, 2026 - platform simplification phase 1

- Implemented Phase 1 of [platform simplification](plans/platform-simplification-and-deprecation-plan.md): added deprecation warnings to legacy deployment targets and tools, updated documentation for `velocity-deploy` and Makefile targets (#344).

## March 6, 2026 - compatibility plans

- Documented visualiser speed summary schema improvements, platform simplification status, and updated backlog tracking for completed work (#343).

## March 5, 2026 - contributor guidance, agent prototyping & cleanup

- Added contributor personas and general work themes to [CONTRIBUTING.md](../CONTRIBUTING.md) (#340).
- Added Jess (PM) agent; renamed existing agents with role context: Hadaly→Hadaly (Dev), Ictinus→Ictinus (Architect), Malory→Malory (Pen Test), Thompson→Thompson (Writer) (#339).
- Removed tracked binaries (`gen-vrlog`, `replay-server`, `visualiser-server`), added to `.gitignore`, cleaned misplaced scripts (#341).
- Bumped application dependency group: `go-echarts/v2`, `go-sqlite3`, `google.golang.org/grpc`, `modernc.org/sqlite` (#337).

## March 1, 2026 - config restructure & maths refresh

- Added [`docs/plans/config-restructure-plan.md`](plans/config-restructure-plan.md) documenting the migration from flat to layer-scoped nested tuning config schema (#335).
- Updated ML solver expansion and [velocity-coherent foreground extraction](plans/lidar-velocity-coherent-foreground-extraction-plan.md) maths documents to match new configuration and modelling direction (#335).
- Refreshed backlog references around the config and maths workstream (#335).

## February 28, 2026 - macOS build metadata

- Updated macOS build/release process so build metadata refreshes on every build; improved licensing display in About view; added release signing readiness tasks to backlog (#333).

## February 27, 2026 - DMG packaging & UI polish

- Added versioned DMG export for VelocityVisualiser: automated packaging scripts, Finder-layout automation (`create-dmg`), CI wiring, and updated build/getting-started documentation (#298).
- Second round of macOS UI polish: label taxonomy consolidation, track labelling and navigation improvements, enhanced test coverage for visualiser components (#329).
- Bumped version to `0.5.0-pre14` (#298).
- Added initial code-signing and notarisation pipeline: Makefile targets for `codesign`, `notarytool`, and `stapler`, wired into the CI release workflow (#425).

## February 26, 2026 - replay EOF debugging, build metadata cI/Test plumbing & format docs

- Added [data/structures/README.md](../data/structures/README.md) and [data/structures/VRLOG_FORMAT.md](../data/structures/VRLOG_FORMAT.md), and updated LiDAR architecture/documentation references to the new data format docs (#331).
- Expanded macOS visualiser diagnostics while debugging replay EOF behaviour: added `DevLogger` (replacing `os.Logger`) and increased logging coverage in `AppState`, `ContentView`, `RunBrowserView`, and `RunBrowserState` (#329).
- Simplified debug log output in `AppState` by removing privacy-attribute noise and improving message formatting clarity (#329).
- Added detailed `VisualiserClient` replay RPC diagnostics (`seek()` / `play()` / stream restart path) including connection-state and response logging (#329).
- Hardened replay restart handling in `AppState`: on replay completion, it tries `seek(logStartTimestamp)` + `play()` first and falls back to a full gRPC stream restart if RPCs fail or no playback RPC client is available (#329).
- Updated Go visualiser VRLOG replay loop to pause at EOF (instead of stopping), keep the replay loaded, and reset replay pacing timestamps so restart-from-beginning via `Seek(0)` + `Play()` works cleanly (#329).
- Extended `BuildInfo.swift` generation to macOS test runs and CI workflows (`mac-ci`, `nightly-full-ci`) so `gitSHA`/`buildTime` metadata is available consistently (#329).
- Refined `AboutView` / `ContentView` layout and separated version/build info into clearer lines (#329).

## February 25, 2026 - visualiser test coverage, replay completion & UI refinement

- Refactored `ContentView.swift` to extract testable helper functions: `KeyAction` enum (25 cases), `handleKeyPress()`, `assignLabelByIndex()`, standalone row/toolbar/panel views (#329).
- Extended keyboard label shortcuts from 4 → 9 (keys 1–9 map to `ObjectClass` proto enum order: noise, dynamic, pedestrian, cyclist, bird, bus, car, truck, motorcyclist) (#329).
- Fixed label panel sync: replaced `@State lastAssignedLabel` with computed `currentLabel` derived from `appState.userLabels`, so keyboard shortcuts and button clicks both update the highlight (#329).
- Added up/down arrow key track navigation (`selectNextTrack` / `selectPreviousTrack`) using `trackListOrder` published by `TrackListView`, so navigation follows the visible sort order (first-seen or max-speed) (#329).
- Consolidated Track Inspector and Label Panel: removed duplicate track/run ID display; header now shows full run ID in grey; label section uses "Labels" subheading instead of separate "Label Track" panel (#329).
- Reorganised Track Inspector components and enhanced data display (3D bounding-box labels, sparkline colour coding, speed display logic) (#329).
- Added replay completion handling across Go + macOS visualiser playback: server pauses at EOF instead of closing the stream, macOS playback controls/AppState detect replay completion, and replay state tests were updated for the new behaviour (#329).
- Added/expanded build metadata plumbing for the macOS visualiser: generated `BuildInfo.swift` during macOS builds, ignored generated `BuildInfo.swift` in git, and surfaced build information in `AboutView` (#329).
- Improved playback/replay robustness diagnostics: enhanced `VisualiserClient` stream handling/error logging and `AppState` replay completion detection with additional tests (#329).
- Added rendering options / UI controls for velocity arrows and updated related Swift tests (#329).
- Refactored `RunBrowserView`, expanded UI coverage (`UICoverageBoostTests` / comprehensive view tests), and fixed `FilterBarView` layout sizing consistency issues (#329).
- Applied Swift safety/polish fixes: reduced force-unwraps, addressed actor-isolation issues, normalised whitespace, and fixed range-slider edge cases (#330).
- Test coverage on `ContentView.swift` improved from 55.97% → 86.65% (3045/3514 lines). Total unit tests: 1032 (#329).

## February 24, 2026 - label taxonomy consolidation & UI polish

- Added `ObjectClass` protobuf enum and updated `Track` and `LabelEvent` messages to use it (replaces free-form string classification) (#328).
- SQL migrations (`000029`) to expand and normalise label vocabulary across the database (#328).
- Go server: renamed `ClassLabel` → `ObjectClass`, added `ClassifyFeatures` method for VRLOG replay reclassification (#328).
- SvelteKit frontend: expanded `DetectionLabel` union type, updated colours and tests (#328).
- macOS visualiser: updated classification labels, tag pills in `TrackListView` for classification and quality indicators (#328).
- Added classification maths specification and [label vocabulary consolidation plan](plans/label-vocabulary-consolidation-plan.md) (#328).
- Refactored playback state management: `PlaybackControlsDerivedState`, `PlaybackRPCClient` protocol, stream termination handling (#328).
- Added `trackMaxSpeed` to `AppState` and updated `TrackHistoryGraphView` to use persistent max speed with dashed line indicator (#328).
- Added `AboutView` with licensing information; renamed app references to VelocityReport (#328).
- User labels caching for immediate UI feedback; playback state reset on new VRLOG replay (#328).
- Enhanced `TimeDisplayView` with fallback for frame-index display (#328).
- Renamed `format-markdown` Makefile target to `format-docs` for clarity (#328).
- Completed HINT sweep polish items: TypeScript types, Continue button, carried badge, `exportLabels` removal, page subtitle (#328).
- Completed [Python venv consolidation](plans/tooling-python-venv-consolidation-plan.md) to single root `.venv/` (PR #320) (#320).
- Added [PDF generation migration-to-Go plan](plans/pdf-go-chart-migration-plan.md) (PR #321, decision D-17) (#321).
- Completed SWEEP/HINT platform hardening and polish backlog items; updated BACKLOG.md milestones (#328).
- Added `TestResults/` to `.gitignore` for Xcode test artifact cleanup (#329).
- Bumped version to `0.5.0-pre13` (#328).

## February 23, 2026 - settling evaluation, backlog alignment & vector scene map

- Implemented `settling-eval` CLI tool (`cmd/settling-eval`) for evaluating background grid convergence from PCAP files (#319).
- Added `SettlingReport` structure and JSON reporting methods to `l3grid` package (#319).
- Refactored settling-eval to use `l3grid.SettlingReport`, streamlining report generation (#319).
- Added unit tests for `IsSettlingComplete`, `EvaluateSettling` zero-cells edge case, and settling eval coverage (#319).
- Fixed race conditions in settling eval tests and VRLog seek tests (use atomic return values instead of `reader.CurrentFrame()`) (#319).
- Created [DECISIONS.md](DECISIONS.md) executive decisions register; resolved 16 design decisions with rationale (#315).
- Deprecated ROADMAP.md in favour of [BACKLOG.md](BACKLOG.md) as single source of truth for project-wide work items (#318).
- Moved `DESIGN.md` to [`docs/ui/DESIGN.md`](ui/DESIGN.md) and updated all cross-references (#319).
- Reorganised BACKLOG.md milestones: added v0.5.1 for serial port configuration UI, adjusted v0.7/v0.8 item placements (#319).
- Added 6 missing GitHub issues to BACKLOG.md (#4, #7, #8, #103, #122, #148); fixed #290→#11 reference (#319).
- Updated [vector scene map](lidar/architecture/vector-scene-map.md) architecture: integrated OSM Simple 3D Buildings as structure priors, enhanced geometry prior service design (#319).

## February 22, 2026 - PCAP performance, OBB heading & region-adaptive parameters

- PCAP performance hardening (PR #313, 68 files): fixed `finalizeFrame` deadlock, added `foreground_max_input_points` tuning for DBSCAN decimation (#313).
- Used local random generator in `uniformSubsample` to avoid lock contention during concurrent DBSCAN calls (#313).
- Prevented miss counter advancement during frame throttle in tracking pipeline (#313).
- Updated `MaxFrameRate` to 25 in radar and tracking pipeline to prevent frame drops (#313).
- Added size-based chunk rotation to `.vrlog` recorder; prevented overflow in frame offset/length checks in replayer (#313).
- Refactored logging: removed debug flags, implemented structured log-level flag (`--log-level`), replaced trace logs with diagnostic logs (#313).
- Added backoff logging to PCAP real-time processing for diagnostics (#313).
- Added unit tests for DBSCAN subsampling, dropped frame handling, `ForegroundMaxInputPoints` config, and recorder/replayer error paths (#313).
- OBB heading stability (PR #310): added 90° jump rejection guard with heading source tracking; removed canonical-axis normalisation (#310).
- Standardised bbox dimensions: removed `_avg` duplication; both Swift and web visualisers use per-frame cluster dims (#310).
- Updated protobuf schema: renamed `bbox_length_avg` → `bbox_length`, moved `heading_source` to field 35 (#310).
- Added geometry-coherent tracking maths proposal with cross-references to existing proposals (#310).
- Implemented [region-adaptive parameters](lidar/operations/adaptive-region-parameters.md) (PR #307): per-region `ClosenessMultiplier` and `NeighborConfirmationCount` in `ProcessFramePolarWithMask` (#307).
- Added `UpdateConfig` method to `Tracker` for runtime config updates via WebServer (#307).
- Created [VISION.md](VISION.md) with project-wide vision statement and technical design language (#311).
- Bumped version to 0.5.0-pre12 (#313).

## February 21, 2026 - documentation reorganisation & maths specifications

- Reorganised [docs/plans/](plans) directory (PR #308, 35 files): consolidated and restructured plan documents (#308).
- Comprehensive LiDAR documentation overhaul (PR #295, 90 files): created [velocity-coherent foreground extraction](plans/lidar-velocity-coherent-foreground-extraction-plan.md) maths spec, added status fields to docs, created getting started guide and config parameter tuning guide (#295).
- Moved maths proposals to [data/maths/proposals/](../data/maths/proposals) with consistent naming convention (#295).
- Added [documentation standardisation plan](plans/platform-documentation-standardisation-plan.md) with metadata and validation gates (#295).
- Updated ROADMAP.md (PR #312): aligned roadmap entries with BACKLOG.md priorities (#312).
- Added macOS process profiling script (`macos_profile_lidar.sh`) and corresponding Makefile targets (#305).

## February 20, 2026 - design plans, test coverage & CI improvements

- Created [platform simplification and deprecation plan](plans/platform-simplification-and-deprecation-plan.md) (PR #300): deprecation signalling, deploy retirement gate, migration task list (#300).
- Created [quality coverage improvement plan](plans/platform-quality-coverage-improvement-plan.md) (PR #294): target 95.5% across all components, exclude `cmd/`, add logic extraction strategy and macOS Swift app (#294).
- Created LiDAR [multi-model ingestion and configuration](lidar/architecture/multi-model-ingestion-and-configuration.md) architecture proposal (PR #303): sensor auto-detection, DB-driven config (#303).
- Created LiDAR [network configuration](lidar/architecture/network-configuration.md) design document (PR #302): interface selection, network diagnostics, hot-reload UDP listener binding (#302).
- Created visualiser algorithm diffing design document (PR #299): visual comparison of algorithmic outputs (#299).
- CI performance improvements (PR #292): streamlined macOS CI, added nightly full CI, removed deprecated performance regression test (#292).
- Refactored test setup: replaced direct file handling with template DB cloning; simplified schema consistency checks (#292).
- Expanded Go test coverage (PR #289): added unit tests for debug logging, tracking pipeline, SQLite analysis run comparison, PCAP handling, SSE streaming, recorder error handling, track observations, labelling progress (#289).
- Added OBB serialisation to `frameBundleToProto` with tests (#293).
- Added lifecycle parameter sweep scripts and kirk0 configuration permutations for tuning (#293).
- Fixed out-of-bounds errors and tuned tracking parameters (PR #293) (#293).
- Updated [LiDAR data layer model](lidar/architecture/LIDAR_ARCHITECTURE.md) documentation with visualisation details (#293).
- Added serial configuration backend: DB layer with `radar_serial_config`, API CRUD handlers, and a reload manager that hot-swaps serial port bindings without restarting the service (#290).
- Added serial configuration UI to the Settings page: create/edit/delete dialogs, port test dialog, and deduplicated port options (#290).
- Expanded Go test coverage for serial config reload and added Jest threshold enforcement for the web frontend (#290).

## February 19, 2026 - LiDAR layer alignment & architecture review

- Implemented LiDAR 6-layer alignment refactor: split `l3grid/background.go` into persistence, export, and drift files (#280, #284).
- Split `monitor/webserver.go` into data-source and playback handler files (#284).
- Extracted domain comparison logic from `storage/sqlite` into `l6objects` (#284).
- Added HTTP method prefixes and middleware wrappers to route tables (#284).
- Fixed route conflict panic from duplicate route registrations (#284).
- Consolidated architecture docs, created [BACKLOG.md](BACKLOG.md) for deferred work items (#284).
- Documented further opportunities to reduce library size and complexity (#284).
- Completed review items 11–14 and P1–P3 from LiDAR layer alignment review (#284).
- Removed redundant method-not-allowed tests (mux handles 405 via method-prefixed routes) (#284).
- Migrated debug logging from `Debugf` to structured levels: `Opsf`, `Diagf`, `Tracef` (#287).
- Added shared colour palette module and CSS standard utility classes for frontend components (#286).
- Added [vector scene map](lidar/architecture/vector-scene-map.md) and 3D ground plane architecture documentation (#285).
- Added mathematical specifications and standardised config key ordering (#288).
- Added database naming standardisation guide and pull-request template (#291).

## February 18, 2026 - design system & teX/Chart updates

- Created [`DESIGN.md`](ui/DESIGN.md) with project-wide design principles and frontend design language (#282).
- Conducted comprehensive design review against `DESIGN.md`, producing improvement plan (#283).
- Updated Python PDF generator TeX configuration for minimal precompiled install (#281).
- Enhanced Svelte chart components (RadarOverviewChart) (#281).
- Updated Go CI integration tests to use minimal TeX tree (`build-texlive-minimal`) instead of full TeX Live install (#280).
- Trimmed CI TeX Live packages: dropped `texlive-fonts-extra` (~500 MB) and `latexmk`; added `--no-install-recommends` (#280).

## February 16, 2026 - LiDAR track improvements, 6-layer data model & refactor plans

- Implemented suspend and resume functionality for auto-tune sweeps with checkpoint persistence (#276).
- Added per-frame OBB dimensions and improved heading handling in LiDAR tracking (#276).
- Enhanced cluster size filtering, track pruning, and classification updates (#276).
- Serialised frame callback processing in `frame_builder.go` to prevent data races (#276).
- Added gap detection in `MapPane.svelte` to prevent spaghetti lines in track visualisations (#276).
- Added height band filtering parameters to tuning configuration (#276).
- macOS visualiser: added ground reference grid toggle, background grid points toggle, track filtering with dual-handle range slider (#270, #276).
- Bumped version to 0.5.0-pre8 and 0.5.0-pre9 (#270, #276).
- Created [LiDAR 6-layer data model](lidar/architecture/LIDAR_ARCHITECTURE.md) documentation (OSI-style) (#277).
- Added [LiDAR labelling QC enhancements](plans/lidar-visualiser-labelling-qc-enhancements-overview-plan.md) plan (#278).
- Created LiDAR refactor plans for package restructuring (#279).

## February 15, 2026 - HINT tuning system

- Implemented Human-Involved Numerical Tuning ([HINT](plans/lidar-sweep-hint-mode-plan.md)) system (renamed from RLHF) (#270).
- Replaced HTTP client with in-process `DirectBackend` for sweep runner, eliminating HTTP overhead (#270).
- Added long-polling for HINT status and PCAP completion (#270).
- Refactored label taxonomy: `good_vehicle`/`good_pedestrian` → `car`/`ped`; added `impossible` label (#270).
- Refactored all default parameters to load from `tuning.defaults.json` instead of hardcoded values (#270).

## February 14, 2026 - sweep schema fixes & documentation updates

- Fixed sweep parameter schema and config compatibility issues from PR review (#274).
- Updated documentation to reflect current code state: corrected Makefile target count (59→101), Go version (1.21+→1.25+), SQLite version (3.51.2), Python version (3.11+) (#274).
- Fixed broken doc links and wrong paths in [DEBUGGING.md](../DEBUGGING.md) (#274).
- Expanded repo structure in `copilot-instructions.md` (5→15 internal packages) (#274).
- Fixed setup guide frontmatter cost and typos (#274).
- Dependency update: bumped `markdown-it` 14.1.0→14.1.1 in docs site (#272).

## February 12, 2026 - precompiled LaTeX plan & test expansion

- Created design document for [precompiled LaTeX `.fmt`](plans/pdf-latex-precompiled-format-plan.md) support in PDF generator (#271).
- Expanded test coverage across Go, Python, and macOS components (#269).

## February 11, 2026 - RLHF score explainability, label provenance, vRLog replay & track labelling

- Implemented `RLHFTuner` engine with RLHF API endpoints and handler tests (#264).
- Added RLHF mode to sweep dashboard UI and Svelte sweeps page (#264).
- Implemented score component breakdown: `ScoreComponents`, `ScoreExplanation`, and `/explain` API endpoint (#264).
- Added class/time coverage gates for RLHF continue validation (#264).
- Implemented `label_source` provenance tracking with IoU-based confidence (#264).
- Added schema/version stamp fields in sweep persistence (migration 9.1) (#264).
- Fixed VRLog seek race condition; fixed int64 overflow in temporal spread calculation (#264).
- Boosted RLHF test coverage to 91.9%; web test coverage to 97% (#264).
- Created RLHF expansion plan with ML solver-inspired optimisation approach (#265).
- Designed [`velocity.report-imager`](plans/deploy-rpi-imager-fork-plan.md) (RPi Imager fork) for simplified deployment (#266).
- Added comprehensive Swift tests for macOS visualiser (#268).
- Expanded Go test coverage: Runner, sweep, tracking API, UDP listener, tracking pipeline (#267).
- Simplified packet handling by directly using polar points in `FrameBuilder` (#267).
- Bumped version to 0.5.0-pre7 (#264).
- Implemented `.vrlog` recording and replay for track labelling workflow (#262).
- Added `FrameRecorder` interface, `vrlog_path` field, and playback API endpoints (#262).
- Implemented VRLOG replay in visualiser publisher and gRPC control delegation (#262).
- macOS visualiser: run browser, run-track labelling support, side panel for track selection (#262).
- Added VRLOG safe directory configuration with absolute path validation (#262).
- Implemented background snapshot sending during VRLOG replay (#262).
- Enhanced tuning parameters and acceptance metrics tracking in background processing (#262).
- Added label taxonomy and classification details for detection and quality in LiDAR terminology (#262).
- Bumped version to 0.5.0-pre6 (#262).

## February 10, 2026 - label-aware auto-tuning & LiDAR refinement

- Implemented track label-aware auto-tuning: scoring incorporates human labels (#250).
- Enhanced LiDAR tuning refinement with updated parameters and thresholds (#259).
- Added PCAP analysis improvements for tune benchmarks (#254).
- Expanded Go unit test coverage across multiple packages (#253, #257).
- Created [frontend consolidation](plans/web-frontend-consolidation-plan.md) design document (#251).
- Designed Swift label plan for macOS visualiser track labelling workflow (#261).

## February 8, 2026 - documentation audit & roadmap

- Comprehensive audit of all 29 LiDAR documentation files against actual codebase (#246).
- Identified 12 discrepancies between docs and implementation status (#246).
- Updated README, devlog, and 9 other documentation files with current status (#246).
- Produced consolidated LiDAR roadmap with prioritised future work (P0–P3) (#246).
- Cross-referenced approved track labelling design document across relevant docs (#246).
- Implemented auto-tuning system (`sweep/auto.go`): iterative grid narrowing, multi-objective scoring (#246).
- Enhanced sweep dashboard: two new heatmaps (tracks, alignment), PARAM_SCHEMA with sane defaults (#246).
- Increased chart height from 300px to 450px, changed grid layout from 6 to 3 columns (#246).
- Fixed PCAP replay methods to use full file path for `pcap_file` parameter (#246).
- Created design document for [track labelling, ground truth evaluation, and label-aware auto-tuning](plans/lidar-track-labelling-auto-aware-tuning-plan.md) (8 phases) (#246).
- Created [dynamic algorithm selection](plans/lidar-architecture-dynamic-algorithm-selection-plan.md) design spec for LiDAR foreground extraction (#248).
- Designed `lidar_transits` table schema for dashboard/report integration (#246).
- Identified label API route gap: CRUD handlers exist but routes not registered (#246).

## February 7, 2026 - param sweep dashboard & auto-tune mode

- Consolidated LiDAR configuration into single config struct with fluent setters (#245).
- Implemented parameter sweep dashboard with ECharts bar charts and results table (#245).
- Added auto-tuning mode toggle and recommendation card to sweep dashboard (#246).
- Implemented settle mode support in sweep runner: `once` and `per_combo` (#245).
- Added iteration validation and clamping in `Sample` method (#245).
- Created sweep sampler, scoring, and chart data preparation utilities (#224).

## February 6, 2026 - macOS visualiser M5–M7

- M5: Algorithm upgrades: Hungarian association, ground removal, OBB estimation, occlusion coasting (#243).
- M6: Debug overlays: gating ellipses, association lines, residuals via gRPC; label API handlers (#243).
- M7: Performance hardening: Swift buffer pooling, PointCloudFrame reference counting, frame skip cooldown (#244).

## February 5, 2026 - macOS visualiser M3.5–M4 & settling time optimisation

- M3.5: Split streaming: background snapshots every 30s + foreground-only per-frame (78→3 Mbps) (#240).
- M4: Tracking interface refactor: `TrackerInterface`, `ClustererInterface`, golden replay tests (#240).
- Added [LiDAR settling time optimisation](lidar/operations/settling-time-optimisation.md) design document (#242).

## February 4, 2026 - macOS visualiser M0–M3

- M0: Schema + synthetic: protobuf schema, gRPC server, synthetic data generator, SwiftUI+Metal renderer (#237).
- M1: Recorder/replayer: `.vrlog` format, seek/pause/rate control, deterministic playback (#238).
- M2: Real point clouds: `FrameAdapter`, decimation modes, 70k+ points at 30fps (#239).
- M3: Canonical model: `FrameBundle` as single source of truth, LidarView + gRPC from same model (#239).
- Added app icon assets (#241).

## February 3, 2026 - macOS visualiser architecture

- Designed macOS visualiser architecture (SwiftUI + Metal + gRPC) (#236).

## February 2, 2026 - map feature & CI refactor

- Added interactive map component for site visualisation (#233).
- Refactored CI pipeline with end-to-end test support (#232).
- Dependency updates across application group (#234).

## February 1, 2026 - documentation homepage

- Updated homepage spacing and added hamburger menu (#235).
- Refined documentation site styling (#235).

## January 31, 2026 - dependency injection & test coverage

- Implemented dependency injection interfaces: `CommandExecutor`, `UDPSocket`, `PCAPReader`, `DataSourceManager` (#229).
- Refactored `UDPListener` to use `SocketFactory` for testability (#229).
- Created `RealDataSourceManager` wrapping WebServer operations (#229).
- Added sweep sampler for parameter sweep iterations with CSV output (#224).
- Added `BackgroundFlusher` for periodic persistence with mock implementations (#224).
- Added `BackgroundConfig` with validation and fluent setters (#224).
- Added chart data preparation utilities for LiDAR visualisation (#224).
- Increased Go test coverage to 85.9% on critical packages (#224).
- Restructured documentation paths to use `public_html` (#228).
- Added JavaScript unit tests for `TRACK_COLORS` in LiDAR types (#230).
- Extended WebServer and BackgroundManager test coverage (#231).
- Bumped version to 0.4.2 (#229).

## January 30, 2026 - test coverage expansion

- Increased Go test coverage from ~38% to 73.1% on testable packages (#213).
- Added comprehensive tests: monitoring, serialmux factory/mock, LiDAR arena, quality scoring (#213).
- Added admin routes integration tests and serialmux extended tests (#217).
- Enhanced tracking tests: `GetAllTracks`, speed history, quality metrics, spatial coverage (#217).
- Added CONTRIBUTING guide (#214).
- Fixed CI version check scripts and changelog links (#219, #221).

## January 29, 2026 - release v0.4.0 & setup guide

- Released version 0.4.0 with comparison reports, site config, and transit worker (#209).
- Created comprehensive setup guide for Citizen Radar deployment (#199).
- Added code coverage badges (Go, Python, Web) with Codecov integration (#211, #212).
- Added coverage documentation and CI workflow updates (#211).
- Enhanced documentation site: dark mode, Tailwind v4 CSS, KaTeX math rendering (#199).
- Fixed documentation CI to use pnpm instead of yarn (#208).

## January 25, 2026 - radar config SCD & comparison reports

- Implemented site config periods with cosine correction (Type 6 SCD pattern) (#196).
- Added boundary hour filtering to `RadarObjectRollupRange` for improved data accuracy (#196).
- Added histogram aggregation with configurable `max_bucket` (#196).
- Enhanced PDF report generation: detailed data tables, velocity unit support, percentile lines (#196).
- Added `compare_source` to `ReportRequest` for dual-source comparison (#196).
- Added `min_speed_used` to `RadarStatsResult` API responses (#196).
- Implemented save/load report settings from local storage (#196).
- Schema ordering fix: foreign key dependency-aware table creation (#196).
- Added security validation for PDF path (path traversal prevention) (#196).
- Bumped version to 0.4.0-pre9 (#196).

## January 20, 2026 - transit worker inspector

- Added full-history run capability to transit worker and API (#195).
- Implemented transit CLI: `analyse`, `delete`, `migrate`, `rebuild` commands (#195).
- Added transit deduplication plan and tests (#195).
- Enhanced transit worker UI with run management features (#195).
- Updated model version default from `rebuild-full` to `hourly-cron` (#195).
- Bumped version to 0.0.4-pre8 (#195).

## January 19, 2026 - comparison report generator

- Added comparison-period report generation with dual-period outputs (T1/T2) (#192).
- Enhanced PDF report with comparison metrics and improved labelling (#192).
- Refactored `chart_builder` to use integer indices for x-axis (#192).
- Added PDF generator version tracking in `set-version` script (#192).
- Bumped version to 0.0.4-pre7 (#192).

## January 17, 2026 - track visualisation UI fixes

- Fixed click detection to check track history, not just head position (#190).
- Filtered (0,0) noise points from rendering (backend and frontend) (#190).
- Added timestamp sorting for coherent track history lines (#190).
- Progressive track reveal during playback (point-by-point as timeline advances) (#190).
- Added pagination (50 tracks/page) with navigation controls to TrackList component (#190).
- Added "Min Observations" filter (1+/5+/10+/20+/50+) to filter noise tracks (#190).
- Fixed timeline sync with pagination (TimelinePane shows paginated subset via `onPaginatedTracksChange` callback) (#190).
- Fixed label truncation (removed `.slice(-6)`, increased sidebar width to 500px, left margin to 120px) (#190).
- Increased `HitsToConfirm` from 3 to 5 (tracks require 5 consecutive observations before confirmation) (#190).
- Added physical plausibility checks: `MaxReasonableSpeedMps=30.0`, `MaxPositionJumpMeters=5.0` in Mahalanobis gating (#190).
- Increased API limit from 100 to 1000 tracks (`getTrackHistory` default=500) (#190).

## January 16, 2026 - adaptive region segmentation

- Implemented adaptive region segmentation in BackgroundGrid for distance-aware thresholds (#190).
- Added `RegionParams` struct with configurable `ThresholdMultiplier` and `WarmupFrames` per region (#190).
- Default regions: near (0-30m, 1.0x), mid (30-60m, 1.2x), far (60-100m, 1.5x), extended (100m+, 2.0x) (#190).
- Fixed `WarmupFramesRemaining` initialisation logic (reset on grid clear, decrement per frame) (#190).
- Added region identification to `ProcessFramePolarWithMask` for per-point threshold scaling (#190).
- Added region dashboard HTML template embedded in Go webserver via `html/template` (#190).
- Fixed JSON serialisation for region parameters in API responses (#190).
- Aggressively tuned thresholds to achieve <30 false positives target (from 150+) (#190).
- Fixed potential XSS vulnerability (code scanning alert #33) with HTML escaping (#190).

## January 13, 2026 - warmup trails fix

- Fixed false positive foreground classifications during grid warmup (~100 frames) (#188).
- Implemented dynamic threshold multiplier: 4x at count=0, tapering to 1x at count=100 (#188).
- Fixed `recFg` accumulation during cell freeze (reset to 0 on thaw) (#188).
- Added track quality metrics for investigation (#188).
- Enhanced grid plotter visualisation for debugging (#188).

## January 11, 2026 - PCAP analyse benchmarking

- Extended pcap-analyse tool with performance benchmarking capabilities (#187).
- Added CI pipeline integration for automated benchmark runs (#187).
- Improved frame processing performance metrics (#187).

## January 9, 2026 - test coverage expansion

- Added comprehensive unit tests across LiDAR pipeline (~3,363 lines of new test code) (#186).
- Improved coverage for background processing, clustering, and tracking modules (#186).
- Added edge case testing for frame builder and parser (#186).

## January 6, 2026 - foreground forwarding & debugging

- Implemented foreground point forwarding to UDP port 2370 for downstream processing (#176).
- Added PCAP realtime replay mode for development/testing (#176).
- Created parameter tuning UI for runtime adjustment of background model settings (#176).
- Added AV Range Image Format Alignment architecture document (dual return handling) (#182).
- Fixed build failure with stub generation for pcap-disabled builds (#180).
- Applied security fixes for path validation (#176).

## January 3, 2026 - DB stats API

- Added `GET /api/db/stats` endpoint for database size and table statistics (#174).
- Implemented path traversal security hardening in file operations (#174).
- Added duplicate snapshot cleanup utility (#174).

## January 2, 2026 - LiDAR documentation updates

- Restructured LiDAR documentation for improved navigation (#173).
- Added velocity-coherent foreground extraction design document (1,456 lines) (#173).
- Merged in upstream dependency updates for documentation and application packages (#171, #172).

## December 28, 2025 - LiDAR alignment planning

- Created comprehensive alignment planning document for multi-sensor fusion (#170).
- Documented clustering algorithms comparison (DBSCAN vs HDBSCAN) (#170).
- Added occlusion handling strategies and static pose alignment procedures (#170).
- Designed motion capture architecture for dynamic calibration (#170).

## December 16, 2025 - AV-LIDAR integration plan

- Added comprehensive integration plan for LIDAR frame analyser (913 lines) (#167).
- Documented frame data flow from sensor to classification pipeline (#167).
- Specified integration points with AV perception stack (#167).

## December 10, 2025 - LiDAR track visualisation UI

- Implemented `MapPane.svelte` canvas component for real-time track rendering (#158).
- Added `TimelinePane.svelte` with D3-based SVG timeline and playback controls (#158).
- Created `TrackList.svelte` sidebar with track selection and filtering (#158).
- Added background grid overlay API for spatial visualisation (#158).
- Integrated WebSocket updates for live track streaming.

## December 9, 2025 - background grid standards & PCAP split

- Documented LiDAR background grid export standards and format options (#160).
- Added pcap-split tool design specification (1,094 lines) for PCAP file segmentation (#159).
- Defined foreground research export formats for offline benchmarking and ML work.

## December 2, 2025 - CLI architecture guide

- Created CLI comprehensive guide with long-term architecture vision (1,715 lines) (#155).
- Documented command structure, flag conventions, and extension patterns (#155).
- Added LiDAR foreground tracking API implementation notes (Phases 2.9-3.6) (#144).

## December 1, 2025 - release 0.3.0, phases 3.6-3.7 analysis tooling & ML pipeline roadmap

- Implemented `velocity-deploy` deployment manager (install, upgrade, rollback, backup, health commands) (#117).
- Added hourly transit worker job with UI toggle for background processing (#146).
- Created `scan_transits` backfill tool for historical data processing (#146).
- Baselined all components to version 0.2.0, then bumped to 0.3.0 (#145, #152).
- Reorganised SQL migrations, inserted original schema as 000001 (#151).
- Added `set-version.sh` utility for cross-codebase version updates (#156).
- Created time-partitioned data tables specification (2,980 lines) (#147).
- Added speed limit schedules feature spec (school zones, time-based limits) (#154).
- Completed security review of data partitioning plan (CVE fixes for path traversal, SQL injection, race conditions) (#150).
- Implemented `AnalysisRun` type for versioned parameter configurations with `params_json` storage (#144).
- Added `RunParams` type capturing all configurable parameters (background, clustering, tracking, classification) (#144).
- Created `RunTrack` type extending track data with user labels and quality flags for ML training (#144).
- Implemented `AnalysisRunStore` with database operations: `InsertRun()`, `CompleteRun()`, `GetRun()`, `ListRuns()` (#144).
- Added track management: `InsertRunTrack()`, `GetRunTracks()`, `UpdateTrackLabel()` (#144).
- Created labelling progress API: `GetLabelingProgress()`, `GetUnlabeledTracks()` (#144).
- Added split/merge detection types: `RunComparison`, `TrackSplit`, `TrackMerge` for run comparison (#144).
- Renumbered phases: 4.0→3.7 (Analysis Run), 4.1→4.0 (Labelling UI), 4.2→4.1 (ML Training) (#144).
- Created comprehensive ML Pipeline Roadmap documentation (now tracked in [docs/lidar/operations/track-labelling-ui-implementation.md](lidar/operations/track-labelling-ui-implementation.md) and related LiDAR plan docs) (#144).
- Planned Phase 4.0 Track Labelling UI: SvelteKit routes, track browser, trajectory viewer, labelling panel (#144).
- Planned Phase 4.1 ML Classifier Training: feature extraction, Python training pipeline, Go model deployment (#144).
- Planned Phase 4.2 Parameter Tuning: grid search, quality metrics, objective function optimisation (#144).
- Recommended implementation order: ✅3.7 → 4.0 → 4.2 (parallel) → 4.1 → 4.3 (#144).
- Implemented `cmd/tools/pcap-analyze/main.go` for batch PCAP processing through full tracking pipeline (#144).
- Full pipeline: parse UDP → build frames → background subtraction → clustering → tracking → classification (#144).
- Added output formats: JSON (complete results), CSV (track table), binary foreground research blobs (#144).
- Computed track speed-summary features from speed history (#144).
- Added `SpeedHistory()` getter to `TrackedObject` for external speed-summary computation (#144).
- Added `GetAllTracks()` method to `Tracker` for retrieving all tracks including deleted (#144).
- Added build tag `pcap` to `integration_test.go` for conditional test execution (#144).

## November 30, 2025 - phases 2.9-3.5 tracking pipeline, SQL schema, REST API & pose simplification

- Removed `internal/lidar/pose.go` and `internal/lidar/pose_test.go` (deferred to future phase) (#144).
- Removed pose-related fields from `ForegroundFrame`, `TrainingFrameMetadata`, `TrainingDataFilter`, `TrackObservation`, `WorldCluster`, `TrackSummary` (#144).
- Updated SQL schemas to remove `pose_id` columns from `lidar_clusters`, `lidar_tracks`, `lidar_track_obs` (#144).
- Updated `track_store.go` and `track_api.go` to use simplified signatures (#144).
- Research export data stored in polar (sensor) frame, which is pose-independent (#144).
- Implemented `TrackAPI` struct in `internal/lidar/monitor/track_api.go` (#144).
- Added endpoints: `GET /api/lidar/tracks`, `GET /api/lidar/tracks/active`, `GET /api/lidar/tracks/{id}` (#144).
- Added endpoints: `PUT /api/lidar/tracks/{id}`, `GET /api/lidar/tracks/{id}/observations` (#144).
- Added endpoints: `GET /api/lidar/tracks/summary`, `GET /api/lidar/clusters` (#144).
- Created JSON response structures: `TrackResponse`, `ClusterResponse`, `TracksListResponse`, `TrackSummaryResponse` (#144).
- Supports both in-memory tracker (real-time) and database queries (#144).
- Created migration `000009_create_lidar_tracks.up.sql` with `lidar_clusters`, `lidar_tracks`, `lidar_track_obs` tables (#144).
- Implemented persistence in `track_store.go`: `InsertCluster()`, `InsertTrack()`, `UpdateTrack()`, `InsertTrackObservation()` (#144).
- Added queries: `GetActiveTracks()`, `GetTrackObservations()`, `GetRecentClusters()` (#144).
- Implemented rule-based classification in `classification.go` with object classes: pedestrian, car, bird, other (#144).
- Added speed-history summary computation for track classification features (#144).
- Added `ObjectClass`, `ObjectConfidence`, `ClassificationModel` fields to `TrackedObject` (#144).
- Phase 2.9: Implemented `ProcessFramePolarWithMask()` for per-point foreground/background classification (#144).
- Phase 3.0: Added `WorldPoint` struct and `TransformToWorld()` with pose support (#144).
- Phase 3.1: Implemented `SpatialIndex` with Szudzik pairing, `DBSCAN()` with eps=0.6m, minPts=12 (#144).
- Phase 3.2: Implemented Kalman tracking with `TrackedObject`, `Tracker`, Mahalanobis gating (#144).
- Added track lifecycle: Tentative → Confirmed → Deleted with hits/misses counting (#144).
- Added classification research export support: `ForegroundFrame`, `EncodeForegroundBlob()`/`DecodeForegroundBlob()` (#144).

## November 29, 2025 - distribution & tracking plans

- Created distribution and packaging plan document (1,636 lines) (#124).
- Created LIDAR foreground extraction and tracking implementation plan v2 with polar/world frame separation (#125).
- Documented Szudzik pairing function for spatial indexing (#125).

## November 19, 2025 - database migration system

- Implemented database migration system using golang-migrate (#121).
- Created 12 migration files covering schema evolution (#121).
- Integrated migration CLI commands into main binary (#121).

## November 14, 2025 - migration system design

- Added database migration system design document (#106).
- Evaluated golang-migrate vs custom solution (#106).
- Documented migration file conventions and versioning strategy (#106).

## November 7, 2025 - LaTeX security fix

- Fixed LaTeX injection vulnerability (CVE-9.8 severity) with `escape_latex()` function (#99).
- Sanitised all user inputs before PDF generation (#99).
- Fixed JavaScript download bug in report generation (#99).

## November 6, 2025 - Python venv consolidation & AI agents

- Consolidated Python virtual environments to single repository root `.venv/` (#92).
- Added Malory (security) and Thompson (communications) custom AI agents (#94).
- Merged multiple dependabot dependency updates (#63 to #90).

## November 5, 2025 - docs restructure & path security

- Restructured Eleventy documentation site with syntax highlighting, typography plugin, breadcrumbs (#58).
- Added community page to documentation (#58).
- Implemented path validation to prevent traversal attacks in file operations (#59).

## November 4, 2025 - build metadata & PCAP API

- Added GIT SHA and build time to HTML meta tags via `set-build-env.js` (#56).
- Moved PCAP/live data source flag from CLI to runtime API (`POST /api/lidar/source`) (#55).
- Updated Makefile naming conventions (162+ line changes) (#57).

## November 1, 2025 - PCAP security & grid visualisation

- Implemented path traversal protection with `--lidar-pcap-dir` flag using `filepath.Join()` + `filepath.Abs()` + prefix checking (#54).
- Added file validation: regular files only, `.pcap`/`.pcapng` extensions required, 403 Forbidden for path escape (#54).
- Added systemd integration: service auto-creates PCAP directory via `ExecStartPre` (#54).
- Enhanced 4K-optimised dashboard (25.6×14.4" @ 150 DPI): 3 polar/spatial charts + 4 stacked metric panels (#54).
- Added PCAP snapshot mode with configurable interval/duration, auto-numbered directories, metadata JSON (#54).
- Created API helper scripts: grid reset, PCAP replay, background status fetching (#54).
- Added Makefile targets for noise sweep/multisweep plotting (#54).
- Added Python plotting tools: polar/cartesian heatmaps with live and PCAP replay modes (#54).
- Consolidated DEBUG-LOGGING-PLAN, GRID-ANALYSIS-PLAN, GRID-HEATMAP-API, LIDAR-PCAP-Debug docs into sidecar overview (#54).

## October 31, 2025 - grid analysis API & debug logging

- Added `GET /api/lidar/grid_heatmap` endpoint for spatial bucket aggregation (40 rings × 120 azimuth buckets) (#54).
- Implemented `GetGridHeatmap()` with configurable bucket size and settled threshold (#54).
- Response includes summary stats and per-bucket metrics: fill/settle rates, mean range/times seen, frozen cells (#54).
- Added Python plotting tools: polar (ring vs azimuth) and cartesian (X-Y) heatmaps (#54).
- Created noise analysis scripts: `plot_noise_sweep.py`, `plot_noise_buckets.py` (#54).
- Added comprehensive logging: grid reset timing, API call logs, rate-limited population tracking (#54).
- Enhanced FrameBuilder diagnostics: eviction logging, frame callback, improved azimuth wrap detection (#54).
- Re-enabled `SeedFromFirstObservation` with `--lidar-seed-from-first` flag (#54).
- Added settle time flag, configurable background flush interval and frame buffer timeout (#54).
- Added Makefile targets: dev-go, log-go-tail, log-go-cat, dev-go-pcap (#54).
- Fixed frame eviction callback delivery bug (#54).

## October 30, 2025 - PCAP debugging & development tools

- Enhanced frame eviction logging and finalised frame callback delivery path (#54).
- Added diagnostics for non-zero channel counts in ParsePacket (#54).
- Improved azimuth wrap detection for large negative jumps (>180°) (#54).
- Added --debug flag for frame completion and PCAP parsing logs (#54).
- Created local API helper scripts for PCAP replay and background status (#54).
- Consolidated dev-go logic into reusable run_dev_go function in Makefile (#54).
- Added log-go-cat and log-go-tail targets (#54).
- Corrected log directory name in .gitignore (#54).

## October 29, 2025 - configuration & documentation cleanup

- Updated lidar configuration flags for clarity and consistency (#54).
- Enhanced documentation for database path and command flags (#54).
- Added `SeedFromFirstObservation` parameter for PCAP mode background initialisation (#54).
- Removed outdated Frontend Units Override Feature documentation (#54).

## October 28, 2025 - PCAP support foundation

- Added PCAP file replay support with BPF filtering for multi-sensor files (#54).
- Integrated with existing parser and frame builder for seamless replay (#54).
- Added background persistence during PCAP replay with configurable flush intervals (#54).
- Added `--lidar-pcap-mode` flag to disable UDP listening for replay-only mode (#54).
- Added `POST /api/lidar/pcap/start` endpoint for triggering PCAP replay via API (#54).
- Updated LiDAR sidecar overview with classification, filtering, and metrics implementation details (#54).

## October 27, 2025 - formatting & linting

- Added formatting and linting commands to Makefile (#51).

## October 23, 2025 - sites, timezones & JavaScript tests

- Updated file prefix conventions for reports (#49).
- Added timezone handling for sites (#49).
- Added JavaScript test suite with CI integration (#49).

## October 21, 2025 - Vite security update

- Bumped vite from 7.1.5 to 7.1.11 for security fix (#48).

## October 14, 2025 - PDF generator cleanup

- Cleaned up PDF generator code and structure (#46).

## October 13, 2025 - report templates & tests

- Tweaked LaTeX report templates (#44).
- Added report generation tests (#44).

## October 3, 2025 - PDF report initialisation

- Initialised PDF report generation with LaTeX templates (report.pdf) (#42).

## September 27, 2025 - background parameters & multisweep

- Added configurable parameters: `closeness_multiplier`, `neighbor_confirmation_count` (#40).
- Created multisweep tool for parameter exploration (#40).
- Fixed export destination to use `os.TempDir()` (#39).

## September 23, 2025 - background diagnostics & monitor APIs

- Centralised runtime diagnostics with [internal/monitoring](../internal/monitoring) logger and per-manager `EnableDiagnostics` flag (#38).
- Added BackgroundManager helpers: `SetNoiseRelativeFraction`, `SetEnableDiagnostics`, `GetAcceptanceMetrics`, `ResetAcceptanceMetrics`, `GridStatus`, `ResetGrid` (#38).
- Added monitor API endpoints: `GET/POST /api/lidar/params`, `GET /api/lidar/acceptance`, `POST /api/lidar/acceptance/reset`, `GET /api/lidar/grid_status`, `POST /api/lidar/grid_reset` (#38).
- Created `cmd/bg-sweep` CLI: incremental & settle modes, per-noise grid reset, live bucket discovery, CSV output (#38).

## September 22, 2025 - background model fixes & snapshot export

- Wired BackgroundManager into LiDAR pipeline with self-contained snapshots (#38).
- Persisted per-ring elevation angles (`ring_elevations_json`) with each `lidar_bg_snapshot` (#38).
- Centralised snapshot-to-ASC export with elevation fallbacks (#38).
- Added backfill tool for populating `ring_elevations_json` in existing snapshots (#38).
- Improved `ProcessFramePolar`: restrict neighbour confirmation to same-ring, update spread EMA relative to previous mean (#38).
- Fixed concurrent SQLite update pattern to avoid SQLITE_BUSY (#38).

## September 21, 2025 - server & serialMux consolidation

- Centralised HTTP server and UI paths into [internal/api](../internal/api) (#38).
- Standardised on single SQLite DB (`sensor_data.db`) in [internal/db](../internal/db) (#38).
- Added LiDAR background snapshot persistence with manual HTTP trigger (#38).
- Added `--disable-radar` flag and robust `DisabledSerialMux` (#38).
- Merged duplicate LiDAR webservers; canonical monitor accepts injected `*db.DB` and `SensorID` (#38).
- Moved radar event handlers to [internal/serialmux/handlers.go](../internal/serialmux/handlers.go), classification to `parse.go` (#38).
- Added unit tests for serialmux (DisabledSerialMux, classification, config parsing, event handlers) (#38).

## September 20, 2025 - snapshot & persistence improvements

- Hardened BackgroundGrid persistence with RW-mutexes and copy-under-read (#38).
- Added DB access for snapshots via GetLatestBgSnapshot helper (#38).
- Added monitor endpoint to fetch, gunzip/gob-decode and summarise stored snapshots (#38).
- Moved manual persist endpoint into lidar monitor webserver (#38).

## September 19, 2025 - backgroundManager & polar processing

- Introduced BackgroundManager registry with `NewBackgroundManager` constructor (#38).
- Added managers discoverable via `GetBackgroundManager`/`RegisterBackgroundManager` (#38).
- Implemented snapshot serialisation (gob + gzip) with `Persist` method (#38).
- Added `InsertBgSnapshot` in lidar DB layer (#38).
- Implemented `ProcessFramePolar`: bin by ring/azimuth, EMA updates, neighbour-confirmation, freezing heuristics (#38).

## September 18, 2025 - polar-first refactor

- Centralised spherical→Cartesian math into `transform.go` helper (#38).
- Introduced `PointPolar` type; parser now emits polar-first (#38).
- Added `FrameBuilder.AddPointsPolar([]PointPolar)`, removed legacy `AddPoints([]Point)` (#38).
- UDP listener forwards polar points directly (#38).

## September 17, 2025 - background model & transform design

- Designed sensor-frame background model (ring × azimuth) for foreground masking (#38).
- Two-level settling per cell: fast noise settling, slow parked-object settling (#38).
- Designed BackgroundGrid snapshot persistence and warm-start on load (#38).
- Planned spherical→Cartesian refactor with polar/cartesian point type split (#38).
- Planned world-grid (height-map / ground estimate) on masked Cartesian points (#38).

## September 15, 2025 - velocity graph

- Added velocity graph component to web frontend (#37).

## September 13, 2025 - LiDAR frame parsing & test improvements

- Implemented LiDAR packet parsing into complete 360° frames (#35).
- Added units, velocity, and timezone configuration support (#36).
- Eliminated implementation dependencies in parse tests with local test constants (#35).
- Fixed boundary conditions in PCAP extraction loop bounds (#35).
- Streamlined extractUDPPayloads by removing redundant conditional checks (#35).

## September 12, 2025 - frame builder tests & time-based detection

- Fixed 3 previously failing frame builder tests with realistic production data patterns (#35).
- Moved PCAP integration test to [internal/lidar/integration_test.go](../internal/lidar/integration_test.go) (#35).
- Created `internal/lidar/testdata/` directory following Go conventions (#35).
- Increased test point counts to 60,000 points matching production (#35).
- Implemented hybrid frame detection: time-based primary with azimuth validation (#35).
- Integrated motor speed extraction from packet tail (bytes 8-9) (#35).
- Added dynamic frame duration based on actual RPM (50ms at 1200 RPM, 100ms at 600 RPM) (#35).
- Added --sensor-name flag for flexible deployment (#35).
- Enhanced code documentation in extract.go with packet structure details (#35).

## September 11, 2025 - memory optimisation & frame rate fixes

- Analysed Hesai Pandar40P UDP packet structure via Wireshark (#35).
- Discovered Ethernet tail issue: extra 4 bytes appended to UDP packets (#35).
- Fixed tail offset from last 6 bytes to last 10 bytes (#35).
- Validated correct UDP sequence extraction and point parsing (#35).
- Confirmed proper frame characteristics: ~69,000 points per frame, ~100ms duration (#35).

## September 8, 2025 - LiDAR parser initialisation

- Initialised LiDAR parser for Hesai Pandar40P protocol (#34).
- Added UDP listener for sensor data ingestion (#34).
- Created basic packet parsing structure (#34).

## September 5, 2025 - telraam integration

- Added Python tool to fetch Telraam traffic counting data (#33).

## September 2, 2025 - uniFi protect integration

- Added Python tool to fetch UniFi Protect camera data (#31).

## August 27, 2025 - production web assets

- Fixed and bundled production web assets in Go binary (#30).

## August 26, 2025 - frontend integration & middleware

- Integrated Svelte frontend with Go backend server (#25).
- Added Flush method to loggingResponseWriter for proper streaming (#26).
- Moved DB schema declaration to `.sql` file (#27).
- Fixed RadarObjects query and migration (#28).
- Added VSCode settings for development (#28).

## August 25, 2025 - Svelte dashboard

- Created first dashboard slices with Svelte, svelte-ux, layerchart (#23).
- Fixed Svelte theme configuration (#24).
- Added Tailwind CSS styling (#23).

## August 21, 2025 - favicon & logging middleware

- Added favicon serving (#22).
- Implemented LoggingMiddleware with colour-coded HTTP status codes (#22).

## August 20, 2025 - radar stats API

- Added `/api/radar_stats` endpoint for aggregated radar statistics (#21).

## July 23, 2025 - documentation merge

- Merged gh-pages branch into main for unified documentation (#16).

## July 10, 2025 - README enhancement

- Added ASCII art logo to README (#14).

## June 28, 2025 - code of conduct

- Added CODE_OF_CONDUCT.md for community guidelines (#13).

## June 27, 2025 - radarObject parsing & project structure

- Rebased and implemented RadarObject parsing (#12).
- Restructured into [internal/cmd/server/](../internal/cmd/server), `internal/*` packages (#12).
- Renamed project to velocity.report (#12).
- Added Apache 2.0 licence (#12).
- Implemented JSON parsing for radar data (#12).
- Added unit tests for parsing (#12).

## June 3, 2025 - radar objects table

- Created `radar_objects` SQL table.
- Added RadarObjects database functions.

## May 30, 2025 - live tail & command fixes

- Fixed live tail WebSocket functionality.
- Fixed command sending to serial port.

## May 26, 2025 - serial port configuration

- Updated serial port configuration handling.
- Updated event list SQL queries.

## May 22, 2025 - serialMux abstraction

- Initialised SerialMux for multiple subscriber support.
- Fixed graceful shutdown handling.
- Fixed x/net dependabot warning.

## May 16, 2025 - dev server & web skeleton

- Created working dev server configuration.
- Began web app skeleton with package namespace.
- Added systemd unit file for deployment.
- Fixed nested `/api/` route handling.
- Added `/debug/tailsql` and `/debug/backup` routes.

## May 12, 2025 - SQLite migration & serial tests

- Replaced DuckDB with SQLite (modernc.org/sqlite for pure Go).
- Added serialReader unit tests.
- Implemented bufio for serial port buffering.

## April 11, 2025 - command logging & handler extraction

- Added command logging to database.
- Extracted serialPortHandler into separate function.

## March 21, 2025 - serial reader & API improvements

- Implemented uptime parsing and validation.
- Added readline counter for serial data.
- Improved serial reader reliability.
- Updated backup filenames and intervals.
- Renamed execute endpoint.
- Set commandID from database.
- Added JSON response logging.
- Fixed timestamp casting in SQL.
- Added API verb support for commands.

## March 20, 2025 - baud rate & schema updates

- Set serial baud rate to 19.2k.
- Updated schema to v0.0.2 with uptime field.
- Added POST /execute endpoint.

## March 17, 2025 - project initialisation

- Initialised repository with Go 1.24.
- Created initial server structure with Gin HTTP framework.
- Set up serial port reader for radar sensor.
- Added gocron for backup scheduling.
- Configured DuckDB for initial data storage.
- Added .gitignore for database files and backup directory.
