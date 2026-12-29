# Research briefing, December 14 to 21, 2026

- **Status:** Complete. No definition, benchmark kind, threshold or registered metric changed.
  Nothing adopted as a reference. Two sources read in full or in their method sections: the
  December 16 release of Waymo's Safety Impact Data Hub, which removes its fatal-outcome comparison
  pending a new methodology paper and whose serious-injury figures reproduce from its own counts,
  and Blanco-Claraco's estimate of constant beam-elevation offsets in six public LiDAR datasets
  (arXiv 2612.28101), which no repository design names. Two open questions: an elevation-offset
  term in the ground-plane calibration design, and a reopening trigger on the crash-data plan's
  fatal-rate entry.
- **Scope:** Roadside and infrastructure LiDAR perception, and the safety and behaviour literature
  the analytics cite, first listed or newly surfaced December 14 to 21, 2026. No third-party
  briefing was supplied. Nothing the October 10, 12, 19 and 26, November 2, 9, 16, 23 and 30, or
  December 7 and 14 briefings evaluated is repeated here, except where this week adds to it.
- **Related:**
  [crash-data plan](../../../plans/platform-crash-data-integration-plan.md),
  [human crash baselines analysis](../../../platform/operations/human-crash-baselines-analysis-2026-10.md),
  [ground-plane extraction design](../../architecture/ground-plane-extraction.md),
  [ground-plane maths](../../../../data/maths/ground-plane-maths.md),
  [behaviour analytics plan](../../../plans/lidar-behaviour-analytics-plan.md),
  [previous briefing](research-briefing-2026-12-14.md)

Paper and research-report citation keys are mapped in the [reference audit](reference-audit.md);
full entries are in [references.bib](../../../../data/maths/references.bib).

All three discovery routes were run. The arXiv past-week listings answered (cs.RO, cs.CV and
eess.SP, 1,921 unique entries announced December 15 to 21) and were filtered by title; 84 matched
the filter and six were opened. One paper bears on the project: a measurement of constant
beam-elevation offsets in published LiDAR recordings, which turn flat ground into a shallow cone.
The organisation watchlist found one release, the December 16 update of the Waymo Safety Impact
Data Hub. The AAA Foundation, IIHS, Valgo and the Waymo research page listed nothing new in scope.
The topic queries surfaced a trade-press account of fleet telematics close-following events on
British motorways, a company questionnaire release and an IIHS fleet speed-assistance report, none
read. No journal paper on the safety watchlist was found to be first issued in the window.

## Answer

Nothing changes a definition, threshold, benchmark kind or registered metric.

Waymo's hub now covers 339.1 million rider-only miles through September 2026 in eleven areas, with
benchmarks added for six cities. It reports four police-report-confirmed vehicle involvements in
crashes with a suspected serious injury or worse, 0.012 per million miles, against an aligned human
benchmark of 0.225. The release removes the "Any Fatal" outcome from its download because
forthcoming research "investigates specifically fatal outcomes". The rates reproduce from the
counts and miles (below), and the dominant uncertainty is the Waymo count of four, with four more
vehicle involvements awaiting police reports that would double it. The crash-data plan cites human
area rates, not Waymo's comparison, so nothing it holds is withdrawn. Q2 asks whether the plan's
fatal-rate entry should name the forthcoming paper as the document that reopens it.

Blanco-Claraco shows that on six public datasets the published point clouds behave as if every beam
elevation were off by a constant of the unit, 0.075 to 0.24 degrees, so flat ground at horizontal
distance x appears raised by about x times the offset. For a fixed roadside sensor there is no
odometry to accumulate the error; it could appear as a static, azimuth-invariant cone of about
6.5 to 20.9 cm at 50 m. A consistent distortion may be partly absorbed by the background model,
but foreground extraction and planar speed are not proven invariant. Absolute heights and fitted
ground surfaces can also change. None of the corrected units is a Pandar40P. The ground-plane
design's calibration section names pitch, roll and yaw only.
Q1 asks whether it should name the elevation offset as a separate term.

## Genuinely new this week

| Source                                                                                                                                            | First listed  | Status       |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------ |
| Waymo, _Safety Impact Data Hub_, release of December 16, 2026, with its release notes                                                             | December 16   | Read in part |
| Blanco-Claraco, _The Bend Is in the Data: Apparent Beam Elevation Offsets in Six Public LiDAR Datasets, Estimated from Gravity_, arXiv 2612.28101 | December 17   | Read in part |
| Optix fleet telematics analysis of winter motorway events, by trade-press summary                                                                 | December 2026 | **Confirm**  |
| Nationwide, holiday driving release citing its 2026 driving questionnaire                                                                         | December 17   | **Confirm**  |
| Reichardt, Speckert, Musiat and Wasenmüller, _Revisiting Point Cloud Representations Across Heterogeneous Sensors_, arXiv 2612.30305              | December 21   | Read in part |
| Kim, Quintero and Katariya, _When Does Surrounding Traffic Help Vehicle Re-Identification?_, arXiv 2612.25573                                     | December 17   | Read in part |
| Hortelano, Jiménez-Bermejo and Villagra, _LOGIC+: LiDAR-Only Geometric-Intensity Confidence Grids for Drivable Area Estimation_, arXiv 2612.24727 | December 16   | Read in part |
| Rothenhäusler et al., _Learning Occlusion-Aware Driving with Self-Play_, arXiv 2612.30369                                                         | December 21   | Read in part |

"First listed" is the arXiv announcement date; the elevation paper was submitted December 17 and
revised December 18.

Reichardt et al. compare learned point-cloud operators for detection across stereo, time-of-flight,
LiDAR and radar, and find that kNN operators on unstructured points do best in sparse outdoor
scenes. The project's L4 is a geometric clusterer with no trained detector. Read: abstract. Not
adopted. Licence CC BY 4.0.

PEAT re-identifies a vehicle across cameras from its appearance, its transit time and the vehicles
around it. Re-identification across sensors is identity linkage, which Tenet 1 excludes by
architecture: a velocity.report site counts passages and never links them to a vehicle seen
elsewhere. Read: abstract. Not adopted, and not a candidate.

LOGIC+ estimates drivable area on a vehicle from geometric and intensity confidence grids fused in
a linear opinion pool, without training, on the Waymo Open Dataset. A fixed sensor learns its
static scene from the background model and does not need a per-frame drivable-area estimate. Read:
abstract. Not adopted. Licence CC BY 4.0.

Rothenhäusler et al. train driving policies in simulation from Waymo Open Motion scenes and find
that policies trained with occluded observations still collide in up to 40% of left-turn and
parked-car scenarios with hidden conflicts. Simulated policy outcomes are not an observed
population. Read: abstract. Not adopted.

The Optix analysis, by search summary of a trade-press article, counted more than 545,000
telematics safety events from commercial fleets over two UK winters (November to January). On the
M25 it found more than 2,600 events, 859 of them close following, of which 474 had a gap under one
second. The article's arithmetic holds: 70 mph is 31.3 m/s, so one second is about 31 m, and 31 of
the Highway Code's 96 m stopping distance at 70 mph is 0.32. The events are triggered on equipped
fleet vehicles, so their denominator is events, not passages or vehicle-miles, and a count of
events is not a share of anything a roadside sensor observes. highways-news.com was refused by the
session. Recorded only.

Nationwide's December 17 release reports, by search summary, that more than 90% of respondents to
its January 2026 questionnaire say they have seen more phone use and more aggressive driving in the
past year. It is self-reported perception, and the attitudes plan keeps such shares off any
comparison with observed passages. Recorded only.

## Newly surfaced older work

| Source                                                                                                                  | Surfaced because                                               | Status      |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------- |
| Yahoodik et al. 2026, IIHS report on intelligent speed assistance for fleets                                            | Cited on the IIHS speed research page, updated December 2026   | **Confirm** |
| _Zeroing in on Traffic Fatalities in the United States: Using a Safe System Attribution Schema_, IRCOBI 2026, IRC-26-75 | Fourth entry on the Waymo research page; not in the repository | **Confirm** |
| NHTSA, FMVSS No. 127 light-vehicle automatic emergency braking proposal, Federal Register 2026-24140, November 27, 2026 | Found by the following-distance query                          | **Confirm** |

The IIHS speed page, by search summary, cites a recent report on why fleets should adopt
intelligent speed assistance and how. The attitudes plan names speed assistance as a countermeasure
in its questionnaire material; a fleet implementation report does not touch an observed quantity.
Recorded only.

The IRCOBI paper's title appears on the Waymo research page with no abstract read. Its subject, an
attribution schema for US traffic fatalities under the Safe System approach, sits near the
crash-data plan's harm paragraph but is a classification of crashes, not a rate. Listed under To
fetch.

The NHTSA notice proposes a two-year delay of the FMVSS No. 127 compliance date and, by search
summary, seeks data on rear-end crash risk from following vehicles under maximum braking at 113 to
145 km/h. It is a vehicle standard, not a measurement, and comments close on January 26, 2027.
The public-inspection.federalregister.gov host was refused by the session. Recorded only.

## Waymo Safety Impact Data Hub, release of December 16, 2026

**What it measures and what it is not.** Rider-only crashed-vehicle involvements of Waymo vehicles
from NHTSA Standing General Order reports, SGO data published November 16, 2026, through September
2026, over 339.1 million rider-only miles in eleven areas (Phoenix 102.126 million, San Francisco
Bay Area 99.105, Los Angeles 82.461, Austin 26.911, Atlanta 12.013, Miami 4.017, Dallas 3.551,
Orlando 3.325, Nashville 2.396, Houston 1.957, San Antonio 1.237). The human benchmark is a
police-reported crashed-vehicle rate weighted to where Waymo drives. The serious outcome is "a
crash where any road user is seriously injured or killed", confirmed from police reports requested
for SGO crashes with alleged serious or fatal severity, with no under-reporting adjustment. The
any-injury outcome carries "a 32% underreporting adjustment ... according to Blincoe et al (2023)".
The release adds benchmarks for Dallas, Houston, Miami, Nashville, Orlando and San Antonio. It
moves collisions with a pedestrian, cyclist or motorcyclist who had already been struck by another
vehicle into secondary events, which regroups six SGO reports. It removes "Any Fatal" from the
comparison download. It is a company comparison of an automated fleet with an aligned human
population, not a human-only rate table.

**The maths.** The location miles sum to 339.099 million, matching the stated 339.1. Four
involvements over 339.1 million miles is 0.0118 per million, printed as 0.012. The page's reduction
of 94.765% implies a benchmark of 0.0118 / (1 − 0.94765) = 0.2253, consistent with the stated
0.225. An exact Poisson 95% interval on four events is 1.090 to 10.242, or 0.0032 to 0.0302 per
million miles, a reduction of 86.6% to 98.6% against 0.2256. The page prints 85.2% to 98.8%,
slightly wider, as a ratio interval that also carries benchmark uncertainty would be; its interval
method was not read. Counting the four pending vehicle involvements gives eight, 0.0236 per million
(printed 0.024), and an exact interval of 0.0102 to 0.0465, a reduction of 79.4% to 95.5%. The
benchmark implies 0.2256 × 339.1 = 76.5 expected involvements, so 72.5 fewer than observed; the
page says 71. That difference was not traced, and may come from the dynamic benchmark's per-area
weighting. The 32% adjustment reproduces the Blincoe non-fatal injury multiplier the [human crash
baselines analysis][hcb] records: 1 / (1 − 0.32) = 1.47. The uncertainty that dominates is the
Waymo count, four events with four more unresolved, not the benchmark.

**What the sensor can and cannot observe.** Nothing here. A site observes passages, not crashes,
and the hub's benchmarks are area rates aligned to a fleet's mileage, not to any street.

**Where it lands.** The crash-data plan holds human area rates: the fatal-rate paper (Scanlon et
al. 2026, _Traffic Injury Prevention_), the sober paper, the IIHS Teoh preprint and Valgo. It does
not cite the hub. The [analysis][hcb] already records the under-reporting adjustment as a per-rate
field, in its "Valgo Human Crash Baselines" and "How to incorporate the datasets" sections. Waymo's
removal of its fatal comparison does not withdraw the fatal-rate paper's human rates, which are a
separate published table; it does announce a new fatal methodology that the plan would want to
read.

| Claim or change                                                    | Verdict                                                                                                       |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Serious-injury-or-worse rate 0.012 against 0.225 per million miles | Reproduces; not adopted, the plan cites human rates, not fleet comparisons                                    |
| "Any Fatal" removed pending new research                           | New; logged as Q2, a reopening trigger on the fatal-rate entry                                                |
| Any-injury benchmark carries a 32% under-reporting adjustment      | Already holds: the analysis records the Blincoe 1.47 multiplier, and the two are the same correction          |
| Secondary-event rule for vulnerable road user crash types          | Not adopted; a classification of fleet crashes, nothing the plan carries                                      |
| Dallas above benchmark on one crash in 3.551 million miles         | Not adopted; secondary coverage only (**Confirm**), and one event in 3.6 million miles carries no stable rate |

**Rights.** No licence statement was found on the hub page or the release notes; the page links
"Research Terms", which were not read. Nothing is reproduced beyond the figures quoted above with
credit. **Confirm** before any download is used.

**What a survey could give back.** Nothing. A site's passages cannot test a fleet crash rate.

## Blanco-Claraco, apparent beam elevation offsets, arXiv 2612.28101, December 17, 2026

**What it measures and what it is not.** Five open-source LiDAR-inertial odometry methods were run
on thirteen public datasets. On most, every method's trajectory "bends against gravity into a bowl
or a dome, its tilt growing linearly with distance". On six datasets (seven units: Ouster OS1-128,
OS1-64 and OS0-128, Hesai XT32 and RoboSense Ruby Plus) the bend is a property of the unit: the
clouds behave as if "every beam elevation were off by a constant of the unit". The correction for
each unit is the median of the five methods' nulls, the offset at which each stops bending,
measured against the recording's own accelerometer. It is an inference from odometry, not a
measurement on the sensor, and the author says so: "We do not show that the elevation table of the
sensors is wrong", since an incidence-dependent range bias or a driver step "could produce a
similar cone". Units of the same model need corrections of opposite sign, which "rules out a bias
of the model".

**The maths.** Figure 1's geometry: a beam at elevation θ placed at θ + δ, keeping its range r,
moves a point by r(sin(θ + δ) − sin θ) ≈ r cos θ · δ vertically, so a point on flat ground at
horizontal distance x is raised by about xδ. Table 3's corrections are medians of five nulls and
reproduce: Odyssey's +0.102, +0.101, +0.088, +0.098 and +0.107 sort to a median of +0.101; MCD's
−0.238, −0.265, −0.238, −0.240 and −0.236 give −0.238. The abstract's 0.075 to 0.24 degree range is
the span of the magnitudes of the seven units' corrections. On KITTI's HDL-64E the procedure
gives +0.202 ± 0.014 degrees against the 0.205 to 0.22 degrees earlier work applies. The Hesai XT32
correction, −0.075 ± 0.056, is the least certain of the seven, with one method's null at −0.190. At
0.1 degrees the vertical displacement is about 1.7 cm at 10 m, 3.5 cm at 20 m and 8.7 cm at 50 m.
At 50 m, 0.075 to 0.24 degrees corresponds to about 6.5 to 20.9 cm in magnitude.

**What the sensor can and cannot observe.** The project's Pandar40P is fixed, so there is no
odometry and no bend that grows with travel. A constant offset instead appears as a static cone,
the same at every azimuth. The L3 background model may learn the cone along with the road, but
range/height gates and
assignment to background cells can change. Nearby vehicle and road points may share much of the
vertical bias; the residual depends on their individual ranges and elevations. The horizontal
coordinates scale by cos(θ + δ) / cos θ, a relative change of approximately −δ tan θ (δ in
radians). For illustration, a 50 m slant range at −10 degrees and a +0.24-degree offset changes
horizontal range by about +3.6 cm and height by +20.6 cm. This is not a measured speed error;
changes in range, view angle or cluster membership mean the derived speed need not be invariant.
What can also change: heights in the sensor frame, the fixed height band
(`height_band_floor` −2.8 m against a road near −2.3 m at the deployed mount, per
[CONFIG.md](../../../../config/CONFIG.md)), whose nominal 0.5 m margin is greater than this
illustrative displacement within 50 m (not a
guarantee for every observed point), and any ground surface fitted across range. On level ground,
pitch or roll tilt varies sinusoidally with azimuth, whereas the ideal uniform offset does not.
Matched-radius opposing-sector means cancel first-order tilt, while differences retain it. Road
crown, camber and a narrow street sector can confound the fit. An independent surveyed height or
level reference, observations across ranges and sectors, and held-out checks are needed to
separate the effects. Whether the project's units carry such an offset is not known.

**Where it lands.** Grep finds no mention of a uniform elevation offset. The
[ground-plane design](../../architecture/ground-plane-extraction.md), under "Sensor mount
calibration", names pitch, roll and yaw and an automatic tilt estimate from settled tile normals.
The [facet registration
review](../../../../data/maths/proposals/20261008-facet-registration-maths-review.md), Section 4.8,
works with the Pandar40P's elevation table as read from hardware, as does the state estimation
plan's synthetic sensor. Published scene assets are measured geometry in the sensor's frame and
would carry the cone into any height they publish.

| Claim or recommendation                                                                     | Verdict                                                                                                                          |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Published clouds of seven units behave as if beam elevations were off 0.075 to 0.24 degrees | New; recorded. Not a claim about the Pandar40P, which was not tested                                                             |
| Flat ground becomes a cone of slope δ                                                       | New to the repository; logged as Q1 for the ground-plane design                                                                  |
| Dataset authors should publish the elevation table that produced the clouds                 | Already holds in spirit: VRLOG and scene assets record build provenance; whether they record the calibration table is part of Q1 |
| Report vertical error or bend beside position error                                         | Not applicable; a fixed sensor has no trajectory                                                                                 |

**Rights.** arXiv non-exclusive distribution licence; figures may be cited with credit, not
reproduced. The correction tool (github.com/MOLAorg/lidar_bag_correction) and the per-run results
(Zenodo 10.5281/zenodo.25377795) carry licences that were not read.

**What a survey could give back.** A screening hypothesis: on a settled background from a kirk0
capture, fit ground heights as a + bx + cy + δr, where r is horizontal range. Check matched-radius,
opposing sectors and hold out road patches. A nonzero fitted δ is evidence of an apparent radial
shape, not identification of a hardware error; a single road patch or same-LiDAR labels cannot
supply independent height truth. Report source ring, range and azimuth coverage, uncertainty and
insufficient evidence where those identities are preserved. Per-ring differences cannot attribute
the discrepancy to the sensor on one fixed site; see the
[December 28 briefing](research-briefing-2026-12-28.md). First compare the replay's actual
per-channel elevation table with the factory correction export if the sensor-to-capture identity
is established. Keep apparent
bias, factory table provenance and independent reference evidence separate. A research note can
report the screened fit and its uncertainty; do not change the parser or tracker defaults.

## What changes

No definition, threshold, benchmark kind, registered metric or reference list changes. This
briefing is linked from the behaviour plan's list of research briefings. The ground-plane design
records Q1's diagnostic boundary, but its screening experiment and Q2 remain open.

## Open questions

**Q1. A uniform elevation offset in the ground-plane calibration design.** Blanco-Claraco shows
that published clouds from seven units of four makes, a Hesai among them, behave as if every beam
elevation were off by 0.075 to 0.24 degrees, which turns level ground into a cone. The
ground-plane design's "Sensor mount calibration" section now names a separate intrinsic
hypothesis, distinct from rigid pitch, roll and yaw. A one-off screening note on an existing
kirk0 capture remains an open experiment. The design and note must distinguish a screen from
calibrated correction; 0.05 degrees is about 4.4 cm at 50 m, not an adopted threshold. No
correction follows from a fit alone. Reopened by any ground-surface or published-height work
that compares heights across ranges beyond 30 m.

**Q2. A reopening trigger on the crash-data plan's fatal-rate entry.** Waymo's hub removed its "Any
Fatal" comparison on December 16 because a new fatal-outcome methodology is being prepared for peer
review. The plan's fatal-rate entry cites the human rates of Scanlon et al. 2026, which the removal
does not withdraw. Should the entry add one line naming the forthcoming paper as the document that
reopens it, so its denominators and definitions are compared when it appears? If no, the next
briefing that finds the paper evaluates it as usual. Reopened by the paper's appearance.

## Sources checked

| Source                                                                                           | Status                                                                                  |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Waymo Safety Impact Data Hub release notes, December 16, 2026                                    | Read in part (the December 16 release row, PDF from storage.googleapis.com)             |
| Waymo Safety Impact page                                                                         | Read in part (miles by location, outcome definitions, the all-areas interval, `curl`)   |
| Blanco-Claraco, arXiv 2612.28101v2                                                               | Read in part (abstract, Section 1 and Figure 1, Section 4.1, Tables 1 and 3, Section 6) |
| arXiv 2612.30305, 2612.25573, 2612.24727, 2612.30369, 2612.24454                                 | Read in part (abstract pages)                                                           |
| Optix winter motorway analysis                                                                   | **Confirm** (highways-news.com refused; trade-press search summaries only)              |
| Nationwide holiday release, December 17                                                          | **Confirm** (search summary only)                                                       |
| Electrek, Tesla and Waymo injury counting, December 17                                           | **Confirm** (secondary commentary on the hub; search summary only)                      |
| Yahoodik et al. 2026, IIHS fleet speed assistance                                                | **Confirm** (cited on the IIHS speed page by search summary)                            |
| IRCOBI 2026 IRC-26-75, Safe System attribution of US fatalities                                  | **Confirm** (title on the Waymo research page only)                                     |
| NHTSA FMVSS No. 127 proposal, Federal Register 2026-24140                                        | **Confirm** (public-inspection host refused; search summary only)                       |
| arXiv past-week listings, cs.RO, cs.CV, eess.SP                                                  | Read (1,921 unique titles, December 15 to 21)                                           |
| Waymo safety research page                                                                       | Read (first ten entries; none new since December 14)                                    |
| Valgo news page                                                                                  | Read (one post, June 19, 2026)                                                          |
| IIHS news index                                                                                  | Read (ten most recent items, to December 17; none in scope)                             |
| AAA Foundation home page                                                                         | Read (latest research December 2026, the alcohol countermeasures report)                |
| AAA alcohol countermeasures report; Gaithersburg stop study; Waymo sober and fatal-rate papers   | Superseded (held or recorded in earlier briefings)                                      |
| _Sensors_ camera headway paper (s26216815); roadside wrong-way paper (s26216770); Schäfer et al. | Superseded (recorded in earlier briefings or held in the behaviour plan)                |

## Provenance

Searched December 21, 2026, extended mode: roadside LiDAR tracking infrastructure paper December
2026; AAA Foundation for Traffic Safety new report December 2026; Waymo safety research new paper
December 2026 human benchmark crash rate; IIHS study speeding December 2026; NHTSA FHWA FMCSA
research report speeding following distance released December 2026; human crash baseline automated
driving sober benchmark study December 2026 Valgo; following distance headway tailgating study
published December 2026; pedestrian impact speed fatality risk curve new study December 2026;
speeding aggressive driving national survey results released December 2026; 85th percentile speed
limit setting research 2026 NCHRP report; post-encroachment time surrogate safety LiDAR
intersection December 2026; crash involvement rate per vehicle mile exposure study December 2026;
speed change crash risk power model study 2026 Accident Analysis and Prevention; stop sign
compliance observational study 2026 full stop rate; new vehicle trajectory dataset released
December 2026 drone LiDAR intersection; SWOV ITF OECD road safety speed report December 2026;
infrastructure LiDAR vehicle length extent estimation occlusion 2026 preprint; LiDAR headway
measurement following distance enforcement 2026; and three follow-ups on found sources (the Waymo
hub update, the Federal Register notice and the Optix figures, the last in standard mode). As in
earlier weeks, the `preprint` variants of the topics were folded into the arXiv listing route
rather than run as separate web queries. Two search results pointed back at this repository's own
pull requests; they were not used as sources.

arXiv: the past-week listings for cs.RO, cs.CV and eess.SP were fetched from arxiv.org with `curl`
on December 21 and filtered by title for LiDAR, roadside, infrastructure, headway, following,
crash, surrogate, V2X, intersection, traffic, pedestrian, occlusion, background, point cloud,
vehicle speed, tracking, road safety and driver terms. The arXiv API answered "Rate exceeded", so
abstracts, dates and licences came from the abstract pages. The PDF of 2612.28101v2 was read with
`curl` and `pdftotext`. The Waymo release notes PDF and the Safety Impact page were fetched with
`curl`; the interval and miles were taken from the page's chart data. `WebFetch` read the Waymo
research page, the IIHS news index, the Valgo news page and the AAA Foundation home page.
highways-news.com and public-inspection.federalregister.gov were refused by the session's network
settings. The Poisson intervals were computed by bisection on the Poisson distribution function. No
PDF is committed.

## To fetch

- Waymo, forthcoming fatal-outcome methodology paper (not yet public): its denominators,
  definitions and alignment, for Q2.
- Waymo Safety Impact Data Hub research terms, linked from https://waymo.com/safety/impact/: the
  reuse terms of the downloads, and the hub's interval method.
- _Zeroing in on Traffic Fatalities in the United States: Using a Safe System Attribution Schema_,
  IRCOBI 2026, paper IRC-26-75 (linked from https://waymo.com/safety/research/): its schema and
  whether it carries any exposure denominator.
- Optix winter motorway analysis,
  https://highways-news.com/fleet-telematics-data-highlights-tailgating-as-a-major-motorway-safety-risk/:
  the event trigger, the gap definition and the instrument.
- Yahoodik et al. 2026, the IIHS fleet speed assistance report (cited on
  https://www.iihs.org/research-areas/speed): whether it reports observed speed distributions.
- Blanco-Claraco, the correction tool and Zenodo record licences, for Q1 if a fit reuses either.

Carried from December 14 and still unread: the Vias motorway following-time report and the Belgian
legal text (Q3 of that briefing), Qu and Jiang's power model evaluation, the _IATSS Research_
pedestrian injury paper; and from earlier weeks, the items listed in those briefings' To fetch
sections.

[hcb]: ../../../platform/operations/human-crash-baselines-analysis-2026-10.md
