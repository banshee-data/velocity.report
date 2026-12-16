# Research briefing, November 30 to December 7, 2026

- **Status:** Complete. No definition, benchmark kind, threshold or registered metric changed.
  Nothing adopted as a reference. One paper read in full: AGI-Coop (Zhu et al., arXiv
  2612.06581), a Purdue dataset of a signalised intersection seen by one roadside LiDAR unit, two
  instrumented vehicles and two camera drones, whose labelling method fixes each vehicle's
  dimensions from its temporally aggregated LiDAR points before any per-frame refinement, as the
  behaviour plan's Section 8.3 already requires. Two open questions: whether AGI-Coop's scripted
  passes can rehearse the external-reference scorer once released, and whether the ESRA3
  questionnaire can supply the attitudes plan's km/h edge.
- **Scope:** Roadside and infrastructure LiDAR perception, and the safety and behaviour literature
  the analytics cite, first listed or newly surfaced November 30 to December 7, 2026. No
  third-party briefing was supplied. Nothing the October 10, 12, 19 and 26 or November 2, 9, 16,
  23 and 30 briefings evaluated is repeated here, except where this week adds to it.
- **Related:**
  [behaviour analytics plan](../../../plans/lidar-behaviour-analytics-plan.md),
  [external-reference protocol](../../../plans/lidar-external-reference-campaign-protocol.md),
  [attitudes plan](../../../plans/platform-speeding-attitudes-and-aggressive-driving-plan.md),
  [previous briefing](research-briefing-2026-11-30.md)

Paper and research-report citation keys are mapped in the [reference audit](reference-audit.md);
full entries are in [references.bib](../../../../data/maths/references.bib).

All three discovery routes were run. The arXiv past-week listings answered (cs.RO, cs.CV and
eess.SP, 2,425 unique entries announced December 1 to 7, none of them in the listing the
previous briefing filtered) and were filtered by title. One paper bears directly on the project:
a real-world cooperative perception dataset with an infrastructure LiDAR at a signalised
intersection. The organisation watchlist found one new item, an IIHS release on automatic
emergency braking that is out of scope. The topic queries found one journal paper first issued in
the window, a 39-country analysis of self-reported speeding and attitudes in _Accident Analysis
and Prevention_, whose host refused this session, and surfaced the results of the Gaithersburg
stop-sign data collection that earlier briefings recorded only as an announcement. This was a
quiet week for the safety literature.

## Answer

Nothing changes a definition, threshold, benchmark kind or registered metric.

AGI-Coop's labels are built the way the behaviour plan says a vehicle's extent must be estimated.
For each vehicle track, "dimensions are first estimated from the temporally aggregated LiDAR
points cropped around the corresponding detections", and only then are pose and dimensions
refined frame by frame where LiDAR evidence suffices. Boxes with fewer than five LiDAR points
across the three ground sensors are excluded from evaluation. Both choices agree with Section
8.3's temporal extent rule and with the suppression of a following record while either party's
extent is unconverged. The dataset is not a Pandar40P reference: its roadside unit carries a
32-beam Velodyne and a 64-beam Ouster, its benchmarks are cooperative detection and tracking, and
its car-following episodes are scripted encounters between two instrumented vehicles, not
naturalistic traffic. Its full release and licence are announced for publication. Q1 asks whether,
once released, its scripted passes of two GNSS/IMU-equipped vehicles past a fixed LiDAR are a
useful rehearsal set for the external-reference campaign's scorer.

The ESRA3 paper (Nikolaou et al., _Accident Analysis and Prevention_, December 2026) analyses
self-reported speeding frequency, acceptability and intentions among more than 37,000 respondents
in 39 countries. It measures what people say, like the AAA Foundation study the attitudes plan
already uses, and nothing in it is a share of passages. The plan has an open question on what
edge a km/h jurisdiction's limit-relative share should use, and says the share above the limit
alone stands "until an attitudes source for that jurisdiction exists". Q2 asks whether ESRA3 is
that source; on what the search summaries say it measures, it may give a jurisdiction's reported
frequency of speeding but not a speed the public calls speeding, which is what an edge needs.
Every ESRA3 figure here is **Confirm**.

The Gaithersburg results now published by the camera vendor (about 31% of passages at nine
approaches came to a full stop, November 9 to 19) are a camera enforcement-vendor measurement
whose definitions were not read. They are recorded, not compared with anything.

## Genuinely new this week

| Source                                                                                                                                                          | First listed | Status       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ |
| Zhu, Bai, Wang, Olaniyi et al. (Purdue), _AGI-Coop: A Real-World Air-Ground-Infrastructure Cooperative Perception Dataset_, arXiv 2612.06581                    | December 3   | Read         |
| Nikolaou, Harkin, Garefalakis, Yannis and Surges, _Road users' safety attitudes towards speeding across 39 countries_, _Accident Analysis and Prevention_       | December     | **Confirm**  |
| Wang et al., _EVHW: An RGB-Event Dataset and Benchmark for Roadside Highway Perception Across Lighting Conditions_, arXiv 2612.06771                            | December 4   | Read in part |
| Chen, Nguyen, Leong et al., _Labelled Multi-Object Fusion for Distributed Tracking in Partially Observable Heterogeneous Sensor Networks_, arXiv 2611.39539     | December 1   | Read in part |
| Tan et al., _CuLaG-Net: Joint Curb, Lane, and Ground Detection from LiDAR_, arXiv 2612.02816                                                                    | December 3   | Read in part |
| Alqahtany, Syed, Al Abdulwahid and Akarma, _Analytical Design of a Secure Edge-Cloud Watchlist Identification Pipeline for Road Surveillance_, arXiv 2612.00106 | December 2   | Read in part |
| IIHS, _Automakers fulfill final goal of autobrake pledge_ (news release)                                                                                        | December 2   | Read in part |

The ESRA3 paper is ScienceDirect PII S0001457526003817; the publisher answered 403 and the
authors' group page at nrso.ntua.gr did not resolve, so every figure is from search summaries:
more than 37,000 respondents in 39 countries in the 2023 ESRA3 wave; reported speeding is common
on every road type; perceived social acceptability goes with more reported speeding, and
intention to comply and support for enforcement with less. A conference
version was presented at Road Safety on Five Continents, Leeds, September 2025. It feeds Q2.

EVHW is a paired RGB and event-camera dataset from fixed highway viewpoints by day, dusk and
night. Its sensors are cameras, which Tenet 1 rules out for a deployment. Read: abstract. Not
adopted.

Chen et al. fuse labelled tracks from several sensors with partial fields of view as a
multi-dimensional assignment solved by integer programming. The project has one sensor per
deployment and the L7 plan's multi-sensor fusion is parked. Read: abstract. Not adopted.

CuLaG-Net detects curbs, lane markings and drivable ground jointly from one vehicle-mounted scan
in about 1.65 ms. Its observation that each structure's robustness to coarser sampling follows its
physical scale is general, but the project's ground and lane geometry are fixed-site L7 questions
answered from accumulated static returns, not from one scan. Read: abstract. Not adopted.

The watchlist identification paper designs a roadside face-recognition cascade. It is recorded
only because its base-rate arithmetic reproduces from its abstract and is the general reason any
rare-event flag from a roadside counter is a lead and not a finding: with a true-positive rate of
0.855 and a false-positive rate of 9.6 × 10⁻⁶, positive predictive value is 0.855p / (0.855p +
9.6 × 10⁻⁶ (1 − p)), which is 0.899 at a prevalence p of 10⁻⁴ and 0.082 at 10⁻⁶, matching the
paper's 89.9% and 8.2%. Identifying people is what Tenet 1 forbids. Read: abstract. Not adopted.

The IIHS release reports that the manufacturers in the 2016 voluntary commitment have met its
final goal for automatic emergency braking. It concerns vehicle equipment, which the sensor cannot
observe. Read: the news index entry. Not adopted.

## Newly surfaced older work

| Source                                                                                                                                                          | Surfaced because                                                       | Status      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------- |
| City of Gaithersburg stop-sign data collection, November 9 to 23, 2026 (carried since November 9)                                                               | Results published on a vendor page, found by the stop compliance query | **Confirm** |
| NHTSA Safety Research Portfolio Public Meeting and ADS workshop, December 1 to 2, 2026 (recorded November 2 as an event)                                        | The meeting has now been held                                          | **Confirm** |
| Self-occlusion-aware extended-object tracking via affine-invariant algebraic ellipse fitting, _International Journal of Control, Automation and Systems_ (2026) | Found by the extent query                                              | **Confirm** |

The Gaithersburg results page, at a host that did not resolve from this session, is attributed by
search summary to Obvio, a stop-sign camera vendor, and cites its daily and hourly exports. It
reports 40,206 "violations" at nine approaches from November 9 to 19 and 17,657 full stops,
"31%". The two counts sum to 57,863, and 17,657 / 57,863 is 30.5%, so the stated share
reproduces if every observed passage is one or the other; per-approach non-stopping shares are
given as about 63% to 86%. The window ends four days before the November 9 to 23 period the
city's release announced, and the definitions of a full stop, the speed threshold, the counting
zone and whether turning or yielding movements count were not read. The behaviour plan's Section
8.11 separates physical cessation (`min_speed`, `stop_duration`) from the `legal` outcome
`stop_outcome` and allows an indeterminate outcome; a vendor share whose epsilon is unknown can
be compared with none of it. "Violation" is a stem the wording guard refuses on a page. Recorded
only.

The NHTSA meeting was held at USDOT headquarters on December 1; no agenda, slides or recording
were found. Nothing to evaluate until materials are posted.

The ellipse-fitting paper models a vehicle's extent as an ellipse inside a Kalman filter and
reports, by search summary, lower extent error on a real LiDAR vehicle sequence, largest during
partial visibility. The publisher page was not fetched; whether its sensor is vehicle-mounted or
fixed, and its figures, are **Confirm**. The behaviour plan's extent belief is a rectangle with
per-face provenance, and an ellipse has no bumper face for Section 8.3's endpoint gap. Not
adopted on a summary.

## Zhu et al.: AGI-Coop, an air-ground-infrastructure cooperative perception dataset (arXiv 2612.06581, December 3, 2026)

Lyles School of Civil and Construction Engineering, Purdue University; corresponding author
Yiheng Feng. Read in full from the arXiv PDF, including the supplementary material (sensor table
and tracking benchmarks).

### 1. What it measures and what it is not

A labelled dataset recorded at one signalised urban intersection on a weekday from 15:00 to
18:00, through the evening peak. Five agents: two instrumented vehicles (an Ouster OS1-64 and a
Velodyne VLP-32C on the roofs, cameras, GNSS/IMU), one roadside unit at the north-east corner (a
32-beam Velodyne with −30° to +10° vertical field of view and a 64-beam Ouster with −11.25° to 0°,
both at 10 Hz, plus a camera and a long-range radar), and two camera drones, one hovering at about
122 m over a 175 m by 100 m study area and one following vehicle I at about 70 m. The two
instrumented vehicles drove 30 scripted interactions, including car-following, opposing
approaches, simultaneous turns and crossings, among ordinary traffic.

The labels are 3D boxes with position, dimensions, yaw and class (car or truck). They are
initialised from the hovering drone's tracked detections, then "dimensions are first estimated
from the temporally aggregated LiDAR points cropped around the corresponding detections", then
pose and dimensions are refined frame by frame by annotators "whenever sufficient LiDAR evidence
is available". Only the 6,145 frames in which all three ground agents were recording were labelled
by hand; the rest were labelled automatically by a model trained on them. Every benchmark uses the
hand-labelled frames only, and boxes with fewer than five LiDAR points across the three ground
sensors are excluded. The benchmarks score cooperative 3D detection (BEV and 3D AP at IoU 0.3,
0.5 and 0.7, classes merged) and tracking (AB3DMOT, AMOTA, MOTP, identity switches).

It is not a naturalistic following study: the following episodes are scripted between two
research vehicles. It is not a Pandar40P measurement, not a speed or headway dataset, and its
reference is a drone-initialised, human-refined box, not an independent instrument such as RTK.

### 2. The maths

The stated totals reproduce. Hand and automatic boxes, 400,563 + 3,273,636 = 3,674,199, are the
"3.67M". Drone images, 54,724 hovering + 29,328 escort = 84,052, match. Hand-labelled frames carry
400,563 / 6,145 = 65.2 boxes each, and automatically labelled frames 3,273,636 / (54,724 − 6,145)
= 67.4, so the two subsets have similar density. Of the automatic boxes, 87.3% are at confidence
0.8 or above, which leaves about 416,000 below it.

Two figures need care. First, three ground sensors at 54,724 frames would give 164,172 sweeps
against the 163,053 reported, 1,119 fewer (0.7%), so some frames lack one ground agent; the paper
does not say which, and the hand-labelled subset is defined by all three being present. Second,
54,724 frames correspond to about 91 minutes at a nominal 10 Hz, compared with a three-hour
collection window. The escort drone's 29,328 frames correspond to about 49 minutes at that
rate. These frame-count equivalents establish neither contiguous coverage nor exposure time; use
released timestamps and valid observation intervals before computing either.

The dominant uncertainty for the project's purpose is the reference itself. The paper reports the
automatic labeller's agreement with hand labels (BEV AP 95.8% at IoU 0.5, 71.4% at 0.7) but no
agreement figure between annotators, and no comparison of box dimensions with the instrumented
vehicles' known dimensions, which the dataset would allow.

### 3. What the sensor can and cannot observe of it

The roadside unit is the part that resembles a deployment: a fixed corner mount, LiDAR only for
geometry, no identity. The drones and vehicle cameras are what Tenet 1 rules out on a deployment,
and here they are the labelling instrument, not the measurement. The infrastructure Ouster packs
64 beams into an 11.25° band below the horizon, about 0.18° apart on average, a far denser
near-road sampling than a Pandar40P's 40 beams spread over about 40°, so extent and detection
figures will not transfer to the project's sensor. What transfers is the method: extent from
accumulated points along a track, then pose per frame.

### 4. Where it lands in the repository

The behaviour plan, Section 8.3, already holds the labelling principle: "Use temporal extent and
orientation beliefs, with class priors where justified", never cluster extrema or an unqualified
OBB centre, and a following record is suppressed while "either party's extent belief
unconverged". The minimum-support exclusion matches the plan's requirement of current
observation support for both parties (Section 7.2, following headway row).

The plan's remaining work names "the held-out physical validation run itself, which needs
independently annotated references". AGI-Coop's references are not independent of LiDAR (they are
refined against it) and are not on a Pandar40P, so they cannot be that run. The
[campaign protocol](../../../plans/lidar-external-reference-campaign-protocol.md)
plans the independent version: an RTK probe vehicle driven past a surveyed sensor. AGI-Coop's two
instrumented vehicles carry GNSS/IMU and repeatedly pass a fixed LiDAR in 30 distinct scripted
interactions. That is an interaction count, not a count of passes. Whether the release includes
their GNSS/IMU trajectories and body dimensions, and what positional accuracy those trajectories
support, is **Confirm**. That is Q1.

Earlier briefings recorded DAIR-V2X, V2X-Seq and TUMTraf as camera-and-LiDAR cooperative sets;
AGI-Coop is the first with a drone-initialised reference at an intersection a roadside LiDAR also
sees. Its Table 1 comparison of fifteen cooperative datasets is a useful index and is not
reproduced here.

### 5. Verdicts

| Claim or recommendation                                                                        | Verdict                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estimate a vehicle's dimensions from temporally aggregated points, then refine pose per frame  | Already holds: [behaviour plan, Section 8.3](../../../plans/lidar-behaviour-analytics-plan.md#83-following-behaviour)                                           |
| Exclude boxes with fewer than five points from evaluation                                      | Already holds in spirit: Section 7.2's observation-support requirement and the unconverged-extent suppression; no point-count floor is adopted from this source |
| Roadside infrastructure gives larger cooperative gains than a second vehicle                   | Not adopted: cooperative detection is out of scope for a single fixed sensor                                                                                    |
| Drone imagery as a labelling or fusion source                                                  | Not adopted: a camera on a deployment is excluded by Tenet 1; as an offline reference it is the dataset's choice, not the project's                             |
| The scripted passes of two GNSS/IMU vehicles past a fixed LiDAR as a rehearsal set for scoring | New, logged as Q1                                                                                                                                               |

### 6. Rights

The arXiv listing carries the arXiv non-exclusive distribution licence only; the text may be cited
and briefly quoted, not reproduced. A sample is hosted at purr.purdue.edu; "the full dataset and
codebase will be publicly released upon publication", with no licence stated yet. Any use of the
data waits on that licence, including whether it permits only non-commercial use.

### 7. What a velocity.report survey could give back

A research-note hypothesis the project's own data can test without AGI-Coop: for a vehicle class
on a fixed Pandar40P, the dimensions estimated from a track's aggregated points converge to within
a stated tolerance after a number of frames that grows with range. AGI-Coop could give the same
curve for its roadside Ouster against its hand labels, which would say whether the convergence
shape, not its scale, carries across sensors. It needs the released data and the instrumented
vehicles' true dimensions.

## Nikolaou et al.: road users' safety attitudes towards speeding across 39 countries (_Accident Analysis and Prevention_, December 2026)

National Technical University of Athens and the Vias institute (ESRA consortium). Not read: the
publisher refused the session and the authors' page did not resolve. Every statement below is
from search summaries and carries **Confirm**.

1. **What it measures.** A questionnaire, ESRA3, fielded online in 2023 to more than 37,000 road
   users in 39 countries. Self-reported frequency of speeding by road type, perceived social
   acceptability, intention to comply and support for enforcement, modelled with mixed effects.
   Self-reported, not observed; a share of respondents, not of passages.
2. **The maths.** No figure was read, so nothing is re-derived.
3. **What the sensor can observe of it.** Nothing directly. A site's limit-relative share is a
   share of passages per period; a country's reported speeding frequency is a share of people
   over a recall window. The two are never printed side by side.
4. **Where it lands.** The attitudes plan's open question on km/h jurisdictions leaves "the share
   above the limit only until an attitudes source for that jurisdiction exists". ESRA3 covers
   many such jurisdictions. Whether its items include a speed that respondents call speeding, as
   the AAA study's Figures 4 and 5 do, decides whether it can supply an edge or only context. The
   ESRA3 speeding thematic report from Vias is the place to check the items. That is Q2.
5. **Verdict.** New, logged as Q2; nothing enters the safety-reference edition on a summary.
6. **Rights.** Not read; ScienceDirect open-access status and licence are **Confirm**.
7. **What a survey could give back.** Nothing that tests the paper: a roadside sensor cannot see
   who reports what. A site in a km/h jurisdiction prints its observed share above the limit
   with no attitudes comparator, as the plan already says.

## What changes

Nothing in a definition, threshold, benchmark kind, registered metric or reference list. This
briefing is linked from the behaviour plan's list of research briefings. Two open questions are
logged below. Neither is added to a plan's open questions until the owner decides it, because
each waits on a document this session could not read.

## Open questions

**Q1. AGI-Coop as a rehearsal set for the external-reference scorer.** The external-reference
campaign protocol predeclares how an RTK probe vehicle's passes past a surveyed sensor qualify,
tune and score; no field work has started. AGI-Coop, once released, may provide usable trajectories
from scripted interactions between two GNSS/IMU vehicles at a fixed roadside LiDAR, with
drone-initialised hand labels.
Should the protocol name it as a rehearsal set for the scorer and the qualification rules (never
as a Pandar40P reference, and never counted toward the campaign's feasibility result)? If yes,
the protocol gains one paragraph and the data's licence is recorded first; if no, nothing
changes. Reopened by the release, which must include the vehicles' trajectories and dimensions to
matter.

**Q2. ESRA3 as the attitudes source for a km/h edge.** The attitudes plan prints only the share
above the limit in a km/h jurisdiction until a local attitudes source exists. Does the ESRA3
speeding thematic report or the journal paper ask respondents what speed they call speeding, by
road type? If it does, should the plan name it as the candidate source for those edges, under the
same `surveys` entry rules as the AAA figures; if it asks only frequency, the plan's current
answer stands and the plan records why. Reopened by reading the ESRA3 questionnaire items.

## Sources checked

| Source                                                                                         | Status                                                                   |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Zhu et al., AGI-Coop, arXiv 2612.06581                                                         | Read (arXiv PDF, including supplementary material)                       |
| Nikolaou et al., ESRA3 speeding attitudes, _AAP_, PII S0001457526003817                        | **Confirm** (ScienceDirect 403; nrso.ntua.gr unresolved; summaries only) |
| arXiv 2612.06771, 2611.39539, 2612.02816, 2612.00106                                           | Read in part (abstracts, arXiv API)                                      |
| arXiv 2612.01257, 2612.07716, 2611.41029                                                       | Read in part (abstracts; not about roadside traffic, not listed above)   |
| IIHS, autobrake pledge release, December 2, 2026                                               | Read in part (news index entry)                                          |
| Gaithersburg stop-sign results page (vendor-attributed)                                        | **Confirm** (host unresolved; search summary only)                       |
| NHTSA Safety Research Portfolio Public Meeting, December 1 to 2, 2026                          | **Confirm** (events listing by search summary; no materials found)       |
| Ellipse-fitting extended-object tracking, _IJCAS_ 2026                                         | **Confirm** (search summary only)                                        |
| arXiv past-week listings, cs.RO, cs.CV, eess.SP                                                | Read (2,425 unique titles, December 1 to 7)                              |
| Waymo safety research page                                                                     | Read (60 entries; none new since November 30)                            |
| Valgo news page                                                                                | Read (one post, June 19, 2026)                                           |
| IIHS news index                                                                                | Read (ten most recent items, to December 2)                              |
| AAA Foundation home page                                                                       | Read (latest research listed October 2026)                               |
| Palermo harm-curve study, Waymo fatal-rate benchmarks, IIHS Waymo study, PRISA, `2611.04988`   | Superseded (held or recorded in earlier briefings)                       |
| Applied Sciences rectangle edge matching, Dong et al. _Sensors_ 26(12) 3755, Wu et al. AAP 236 | Superseded (held or recorded in earlier briefings)                       |
| _Sensors_ 26(21) 6815, FMCSA Mississippi headway project, AAA _American Driving Survey: 2025_  | Superseded (recorded in earlier briefings; still To fetch where listed)  |

## Provenance

Searched December 7, 2026, extended mode: Waymo safety research new paper December 2026; AAA
Foundation for Traffic Safety new report December 2026; IIHS study speeding December 2026; NHTSA
FHWA FMCSA research report speeding following distance released December 2026; roadside LiDAR
vehicle tracking infrastructure paper December 2026; pedestrian impact speed fatality risk new
study 2026; human crash baseline automated driving sober benchmark study December 2026; following
distance headway tailgating study published December 2026; Valgo humanbaselines new release
December 2026; 85th percentile speed limit setting research 2026 NCHRP report; post-encroachment
time surrogate safety LiDAR intersection 2026; stop sign compliance observational study 2026 full
stop rate; SWOV ITF OECD road safety speed report December 2026; speeding aggressive driving
national survey results released December 2026; crash involvement rate per vehicle mile exposure
FARS police-reported study 2026; speed change crash risk power model study 2026 Accident Analysis
and Prevention; new vehicle trajectory dataset released December 2026 drone LiDAR intersection;
LiDAR headway measurement following distance enforcement 2026; infrastructure LiDAR vehicle
length extent estimation self-occlusion 2026; and three follow-ups on found sources (the ESRA3
paper's title, the Gaithersburg results, and the NHTSA meeting's materials). As in earlier weeks,
the `preprint` variants of the topics were folded into the arXiv listing route rather than run as
separate web queries. One search result pointed back at this repository's own pull request; it
was not used as a source.

arXiv: the past-week listings for cs.RO, cs.CV and eess.SP were fetched from arxiv.org with
`curl` on December 7 and filtered by title for LiDAR, roadside, infrastructure, headway,
car-following, crash, surrogate, V2X, intersection, traffic, pedestrian, occlusion, collision,
trajectory, point cloud, driver, road, tracking and safety terms. Abstracts and dates came from
the arXiv API and the licence from the abstract page. The AGI-Coop PDF was read with `curl` and
`pdftotext`; the sums in its section are from its Sections 3 and 4, Table 1 and Table S1. The
positive predictive values in the watchlist paragraph were computed from that paper's abstract.
`WebFetch` read the Waymo research page, the Valgo news page, the IIHS news index and the AAA
Foundation home page. ScienceDirect and tandfonline.com answered 403; nrso.ntua.gr, vias.be and
the Gaithersburg results host were refused or did not resolve; trid.trb.org answered 503. The PDF
is not committed.

## To fetch

- Nikolaou et al., _Road users' safety attitudes towards speeding across 39 countries_,
  https://www.sciencedirect.com/science/article/pii/S0001457526003817: the questionnaire items by
  road type, the sample per country and the licence, for Q2.
- ESRA3 thematic report on speeding (Vias),
  https://www.vias.be/publications/ESRA2023%20Thematic%20report%20nr.%207/Speeding.pdf: whether
  any item asks the speed respondents call speeding, for Q2.
- AGI-Coop sample and release, https://purr.purdue.edu/projects/cooperativepercep: the licence,
  and whether the instrumented vehicles' GNSS/IMU trajectories and body dimensions are included,
  for Q1.
- Gaithersburg stop-sign results, https://lds-gaithersburg.ploy.build/ and the city's own page,
  https://www.gaithersburgmd.gov/Home/Components/News/News/10247: the definition of a full stop,
  the counting zone and the sensor, before any figure is quoted beyond this briefing.
- Ellipse-fitting extended-object tracking,
  https://link.springer.com/article/10.1007/s12555-026-00211-6: whether the sensor is fixed, and
  the extent error figures.

Carried from November 30 and still unread: the PIMOT _Scientific Reports_ paper, the Possenti
toolkit's LiDAR routines, the RSLaA supplementary material, the _Sensors_ 26(21) 6815 camera
headway paper, and the _American Driving Survey: 2025_; and from earlier weeks, the items listed
in those briefings' To fetch sections.
