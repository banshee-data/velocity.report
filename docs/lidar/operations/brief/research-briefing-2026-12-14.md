# Research briefing, December 7 to 14, 2026

- **Status:** Complete. No definition, benchmark kind, threshold or registered metric changed.
  Nothing adopted as a reference. Two sources read in full or in their method sections: the AAA
  Foundation's _Public Attitudes Towards Alcohol-Impaired Driving Countermeasures, United States,
  2026_ (released December 14), a questionnaire whose self-reported shares stay out of the
  crash-data plan's sober cohort, and He and Liu's resolution-aware radar clustering (arXiv
  2612.08629), whose reciprocal neighbourhood rule the project's `range_adaptive_eps` option
  already uses. Three open questions: a sparsity diagnostic beside clustering scores, a place for
  collision-avoidance reference models in the crash-data plan, and the Vias motorway
  following-time measurement as an external distribution.
- **Scope:** Roadside and infrastructure LiDAR perception, and the safety and behaviour literature
  the analytics cite, first listed or newly surfaced December 7 to 14, 2026. No third-party
  briefing was supplied. Nothing the October 10, 12, 19 and 26, November 2, 9, 16, 23 and 30, or
  December 7 briefings evaluated is repeated here, except where this week adds to it.
- **Related:**
  [behaviour analytics plan](../../../plans/lidar-behaviour-analytics-plan.md),
  [crash-data plan](../../../plans/platform-crash-data-integration-plan.md),
  [attitudes plan](../../../plans/platform-speeding-attitudes-and-aggressive-driving-plan.md),
  [range-adaptive DBSCAN report](../l4-range-adaptive-eps-2026-10.md),
  [previous briefing](research-briefing-2026-12-07.md)

Paper and research-report citation keys are mapped in the [reference audit](reference-audit.md);
full entries are in [references.bib](../../../../data/maths/references.bib).

All three discovery routes were run. The arXiv past-week listings answered (cs.RO, cs.CV and
eess.SP, 2,095 unique entries announced December 8 to 14) and were filtered by title. Two papers
bear on the project: a radar clustering front end whose per-return radius and reciprocal edge rule
are the same family as the project's range-adaptive DBSCAN experiment, and a Waymo-led chapter on
collision-avoidance driver behaviour reference models, the model-based counterpart of the
crash-rate baselines the crash-data plan already holds. The organisation watchlist found one new
report, the AAA Foundation's alcohol countermeasures questionnaire, published the day this review
ran. The topic queries surfaced an older observed measurement new to the repository: the Vias
institute's count of following times on Belgian motorways. No journal paper on the safety
watchlist was found to be first issued in the window.

## Answer

Nothing changes a definition, threshold, benchmark kind or registered metric.

The AAA Foundation report is a questionnaire of 4,445 U.S. adults, fielded September 22 to October
5, 2026, on support for, concern about and perceived effectiveness of alcohol-impaired driving
countermeasures. Its headline, that 9.7% of drivers report driving in the past year when they
thought their blood alcohol concentration might be over the limit, is a share of respondents over
a recall window. The crash-data plan's sober cohort is a crash involvement rate per vehicle-mile
with alcohol-involved drivers removed. The two answer different questions with different
denominators and are never printed side by side. The report changes nothing in either plan.

He and Liu's radar front end sets each return's neighbourhood from its local resolution cell and
joins two returns only when each lies within the other's radius. The project's
`range_adaptive_eps` option, measured in October, already applies that reciprocal rule, and found
that at 20 to 50 m the Pandar40P's horizontal sampling is not what fragments vehicles. What is new
is a general bound: under any minimum cluster size M ≥ 2, an object seen by a single return
cannot be recovered at an IoU threshold above 1/M, so recall is at most one minus the share of
such observations. That bound needs IoU matching, which the project's pooled W3 retention does
not use, so it does not carry over as a ceiling. Q1 asks whether the clustering reports should
print a sparsity diagnostic instead: the share of labelled returns in object-instants with fewer
than the project's minimum of eight points.

The CA-DBRM chapter describes reference models of a human responder's collision avoidance, used to
decide whether a crash in a test scenario was preventable under the UNECE ADS regulation's
"competent and careful human driver" standard. They are models, not rates, and they need
near-crash and crash data the sensor does not see. Q2 asks whether the crash-data plan should say
so in one paragraph, so the term is not later mistaken for something a site could supply.

The Vias motorway measurement (report 2023-R-01, by search summary) timed close to four million
passenger cars and reported that 58% of following cars kept under two seconds. It is an observed,
roadside population of the kind the behaviour plan's `external_distribution` rows describe, but
its time definition, sites and instrument were not read. Q3 asks whether it should be read and
recorded as an external distribution for motorway following time. Every Vias figure is
**Confirm**.

## Genuinely new this week

| Source                                                                                                                                                           | First listed | Status       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ |
| Arnold, Zhang, Bai, Parker and Steinbach, _Public Attitudes Towards Alcohol-Impaired Driving Countermeasures, United States, 2026_, AAA Foundation               | December 14  | Read         |
| He and Liu, _Resolution-Aware Graph Clustering With Doppler-Consistent Temporal Recovery for Multi-Radar Automotive Tracking_, arXiv 2612.08629                  | December 8   | Read in part |
| Engström, Markkula, Bin-Nun, Zlocki, Donà, Kitajima, Nakamura and Brostek, _Collision Avoidance Driving Behaviour Reference Models (CA-DBRMs)_, arXiv 2612.14304 | December 10  | Read in part |
| Huang, Shi, Zhang, Liu, He and Li, _R2V-LiDARGen: Cross-Embodiment LiDAR Generation from Roadside Infrastructure to Vehicles_, arXiv 2612.14275                  | December 10  | Read in part |
| _Ensemble Detectors with Domain-Adaptive Post-Processing for Sim2Real Roadside LiDAR Object Detection_, arXiv 2612.10497                                         | December 8   | Read in part |
| Lee and Wang, _Interpretable Prediction of Human Drivers' Crossing Order and Pre-Entry Speed Reduction in Unprotected Left-Turn Interactions_, arXiv 2612.11530  | December 8   | Read in part |
| Elallaf, Sizemore, Zhang, Jacobs and Liang, _Location-Conditioned Crash Risk Estimation from Satellite Imagery_, arXiv 2612.12323                                | December 9   | Read in part |
| He and Liu, _Unified Hypothesis-Driven Multi-Object Tracking and Point Cloud Segmentation for Asynchronous Automotive Radars_, arXiv 2612.12224                  | December 9   | Read in part |
| Zhao, Jiang, Yang and Yang, _SRCE: Sensor-Relative Context Encoding for Ultra-Sparse LiDAR Object Detection_, arXiv 2612.14576                                   | December 10  | Read in part |
| Lee et al., _X-MOS_ (arXiv 2612.10540) and _LoRa-MOS_ (arXiv 2612.10538), LiDAR moving object segmentation                                                       | December 8   | Read in part |

"First listed" is the arXiv announcement date where the listing gives one; the radar clustering
paper was submitted December 5.

R2V-LiDARGen synthesises vehicle-mounted LiDAR scans from synchronised roadside observations. Its
overall Chamfer distance of 1.7035 against reductions of 2.56% and 30.34% implies baselines of
about 1.748 (geometry-based RS2AD-LiDAR) and 2.445 (an adapted RangeLDM); the figures reproduce.
It turns roadside data into training data for vehicles, the opposite of anything a deployment
does. Read: abstract. Not adopted.

The sim2real ensemble report is the third-placed entry in the UrbanTwin LUMPI track whose winner
the November 9 briefing recorded (arXiv 2611.03936). It detects in simulated-to-real roadside
LiDAR at a German intersection with ensembled learned detectors; the project's L4 is a geometric
clusterer with no trained detector. Read: abstract. Not adopted. Its licence is CC BY 4.0.

Lee and Wang predict crossing order and pre-entry speed reduction in 111 unprotected left-turn
encounters by 14 drivers in controlled interactions. A clearance-time logistic regression (AUC
0.943) did at least as well as a feature-selected explainable boosting machine (0.924). That a
single clearance time carries most of the crossing-order signal agrees with the behaviour plan's
use of clearance and accepted gap as pair measures, but 14 participants in a controlled setting
are not a roadside population. Read: abstract. Not adopted.

STARR predicts a crash probability per location from satellite imagery, a location encoder and an
hour-of-week prior, lowering the Brier score from 0.1171 to 0.1118 (4.5%) against an image-only
model. It is a predicted label, not an exposure-normalised rate, and its output word is one the
wording guard refuses on a page. If it were ever cited, the proposed `published_model` kind
would be the only fit, and nothing here proposes that. Read: abstract. Not adopted.

He and Liu's companion tracking paper keeps radar track identity through observation gaps with
fragment reconciliation and separate survival and reporting scores; the project's L5 coasting and
the fragment-join work cover the same ground for one LiDAR. SRCE improves detection of distant
objects with one to five returns using the geometry of nearby surfaces relative to the sensor, a
learned detector on a vehicle. X-MOS and LoRa-MOS are journal and conference versions of learned
moving-object segmentation across sensors and ranges. Read: abstracts. None adopted.

## Newly surfaced older work

| Source                                                                                                            | Surfaced because                                                                | Status      |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------- |
| Vias institute, _Gedragsmeting volgafstanden op autosnelwegen_, report 2023-R-01-NL (2023)                        | Cited in August to November 2026 coverage of a Belgian two-second rule for 2027 | **Confirm** |
| Qu and Jiang, an evaluation of the power model of speed and road safety, _Accident Analysis and Prevention_, 2026 | Found by the speed change query; not in the repository                          | **Confirm** |
| Pedestrian injury severity by MAIS classification, _IATSS Research_, 2026 (ScienceDirect PII S0386111226000270)   | Found by the impact speed query; not in the repository                          | **Confirm** |

The Vias report, by search summary, timed close to four million passenger cars and 400,000 buses
and lorries on Belgian motorways. Among passenger cars following another vehicle, defined as a
following time of up to five seconds, 58% kept under two seconds; coverage reports 27% under one
second, a figure not traced to the report. Secondary coverage says Belgium will make two seconds a
legal minimum in 2027; no legal text was found. Whether the time is measured bumper to bumper
(net) or front to front (gross), at how many sites and with what instrument, decides which
registered measure it could describe. The vias.be host refused this session. Q3.

Qu and Jiang's paper is, by its abstract stub, "broadly supportive of the power model". The
crash-data plan's speed-change entries rest on Nilsson's and Elvik's estimates; a supportive
re-estimate changes nothing until its exponents are read. **Confirm**; recorded only.

The _IATSS Research_ paper reports, by search summary, that a 10 km/h higher impact speed raises
the risk of serious injury 1.6 times and of death 3.3 times. Neither the population, the impact
speed reconstruction nor the model was read. The harm-curve entries in the crash-data plan stay
as they are. **Confirm**; recorded only.

## Arnold et al.: public attitudes towards alcohol-impaired driving countermeasures, AAA Foundation, December 2026

Read in full from the AAA Foundation PDF linked by the AAA newsroom release (the summary link
serves the same file): front matter, methods, Tables 4 to 6 and 10, the limitations, and the
questionnaire in the appendix.

### 1. What it measures and what it is not

Three tasks. A longitudinal analysis of support for a 0.05 BAC limit and for in-vehicle impairment
prevention technology from the Traffic Safety Culture Index, waves of about 2,700 licensed drivers
from 2018. A coded sample of social-media and news comments. And a new questionnaire to SSRS's
probability-based Opinion Panel: 7,532 invited, 4,445 qualified respondents aged 18 and over,
English and Spanish, September 22 to October 5, 2026, weighted to the adult population on
thirteen characteristics. Its quantities are support, concern, trust, familiarity and perceived
effectiveness for a 0.05 limit, roadside breath tests, field sobriety tests, checkpoints,
interlocks for convicted drivers, and breath-, touch-, camera- and performance-based in-vehicle
systems; plus self-reported drinking, travel home, and driving when the respondent "thought you
might have been over the BAC limit" in the past 12 months (item 123) or ever (item 124).

It is self-reported and attitudinal. It observes no driving, no BAC, and no crash. The release's
9.7% (past year) and 31.1% (ever) are shares of respondents; the report's text says "one in ten
drivers" and "nearly one-third", and the base of the percentage was not found in the text read.
The questionnaire also asks how often in the past 30 days the respondent drove 15 mph over the
limit on a freeway, 10 mph over on a residential street, or "aggressively by switching lanes
quickly and/or very close behind another car" (item 112); the report as read does not tabulate
those items.

### 2. The maths

The stated margin of error is "no greater than ±1.6 percentage points" for the full sample. Simple
random sampling at n = 4,445 and p = 0.5 gives 1.96 × √(0.25 / 4,445) = ±1.47 points, so the
stated figure implies a design effect of (1.6 / 1.47)² ≈ 1.18 from weighting. Completion is 4,445
of 7,532 invited, 59.0% of invitations, before panel recruitment losses, which the report does
not state. Table 6's drinking-status counts sum to 4,444 of 4,445 and its weighted shares to
100.0%. The travel-home rows are internally consistent: 400 respondents at 25.0% and 689 at 43.0%
both imply a base of about 1,600 monthly drinkers who drink away from home.

If the 9.7% is over the 4,178 respondents who drove in the past 30 days, its 95% interval with
that design effect is about ±1.0 point (1.96 × √(0.097 × 0.903 / 4,178) × √1.18 = 0.0098). That
base is an assumption, so the interval is **Confirm**.

The dominant uncertainty is not sampling. It is what respondents report about a limit most of them
could not compute: 55% underestimated the drinks needed to reach 0.08 in two hours, and just over
half named their state's limit correctly. "Thought you might have been over" measures belief, not
BAC.

### 3. What the sensor can and cannot observe of it

Nothing. A roadside LiDAR sees passages, not people, and nothing about impairment. A share of
adults per year who report a behaviour is never set beside a share of passages per period, nor
beside a crash involvement rate per vehicle-mile. The questionnaire's speeding items (15 mph over
on a freeway, 10 mph over on a residential street) are limit-relative edges of the kind the
attitudes plan already takes from the 2026 attitudes report; the observed share above an edge and
the reported frequency of exceeding it remain two quantities.

### 4. Where it lands in the repository

The [crash-data plan](../../../plans/platform-crash-data-integration-plan.md) holds the sober
cohort from the Waymo sober-baseline paper (fatal involvement 1.42 to 1.10 per 100 million miles,
a 23% reduction, as the [human crash baselines analysis][hcb] records). The report's
introduction cites a separate statistic, that "nearly one third of motor vehicle fatalities"
involve alcohol. That is a share of deaths; the sober paper's 23% is a change
in involved vehicles per mile. They are not two estimates of one number, and neither is checked
against the other here.

The [attitudes plan](../../../plans/platform-speeding-attitudes-and-aggressive-driving-plan.md)
cites the 2025 Traffic Safety Culture Index and the 2026 speeding attitudes report from the same
authors' group, and calls such instruments questionnaires; this report is the same kind of source
on a different behaviour. Its own title passes the wording guard's stems; its item 112 text does
not ("aggressively"), so any quotation of that item goes in a field the guard skips.

Table 10 is the one finding with a bearing on the project's own design: of the four in-vehicle
systems, the camera-based one drew the largest share "extremely or very concerned" about data
privacy and surveillance (64.2%, against 58.4% to 60.5%). It concerns cameras inside vehicles, not
roadside sensors, and it is an attitude, not an evidence base for Tenet 1, which holds by
architecture. It is recorded, not cited.

### 5. Verdicts

| Claim or recommendation                                                           | Verdict                                                                                                                                                         |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9.7% of drivers drove in the past year thinking they might be over the limit      | Not adopted: a self-reported share of respondents; nothing on a page measures impairment, and the sober cohort is a different quantity                          |
| Nearly one third of motor vehicle fatalities involve alcohol (Eichelberger, 2026) | Not adopted: a share of fatalities from a secondary citation; the crash-data plan's sober cohort stays the only alcohol-related figure, with its own definition |
| Camera-based in-vehicle systems draw the most privacy and surveillance concern    | Recorded only: an attitude about in-vehicle cameras; Tenet 1 does not rest on it                                                                                |
| Self-reported speeding at 15 mph over (freeway) and 10 mph over (residential)     | Already holds: the attitudes plan's edges come from the 2026 attitudes report; this report does not tabulate these items                                        |
| Support for countermeasures, messaging effects                                    | Not adopted: out of scope for a speed and behaviour report                                                                                                      |

### 6. Rights

"This publication is distributed by the AAA Foundation for Traffic Safety at no charge, as a public
service. It may not be resold or used for commercial purposes without the explicit permission of
the foundation. It may, however, be copied in whole or in part and distributed for free via any
medium, provided the Foundation is given appropriate credit as the source of the material." The
project's use is non-commercial and credits the Foundation; nothing is reproduced beyond the
figures and short quotations above.

### 7. What a velocity.report survey could give back

Nothing that tests this report. A site cannot see impairment or who answers what. The nearest
observable, a change in passages by hour of week, cannot be attributed to alcohol and is not
offered as a proxy.

## He and Liu: resolution-aware graph clustering for multi-radar tracking (arXiv 2612.08629, December 2026)

Corresponding address at the University of Wollongong. Read from the arXiv PDF: the abstract,
Sections I to III-A and Figures 1 to 3; the tracking and fusion results in Section IV were read
only as the abstract reports them.

### 1. What it measures and what it is not

A training-free clustering front end for sparse 77 GHz automotive radar returns (range, azimuth,
ego-motion-compensated radial velocity, radar cross section) from four radars on a moving vehicle,
scored on the 28 official RadarScenes validation sequences by the share of annotated object
observations recovered at IoU 0.75, and transferred to MAN TruckScenes by changing only the
sensor scales. It is not LiDAR, not a fixed sensor, and its Doppler test has no analogue in a
Pandar40P's returns.

### 2. The maths

Three limits of fixed-radius DBSCAN are stated and the first and third re-derive.

- **Resolution-limited fragmentation.** Adjacent cells at range r and angular spacing a are a
  chord 2r sin(a/2) ≈ r·a apart, so a fixed radius ε links them directly only out to
  r⋆ = ε / a. For the Pandar40P's 0.2° azimuth step at 10 Hz (0.00349 rad) and the default
  `foreground_dbscan_eps` of 1.0 m in `config/tuning.defaults.json`, r⋆ is about 286 m, beyond
  the sensor's rated 200 m. Horizontal sampling never fragments a vehicle by this mechanism, which
  is what the October range-adaptive experiment found from the other direction.
- **Single-return ceiling.** With a minimum output cluster of M ≥ 2 and an object seen by one
  return, the intersection is at most 1 and the union at least M, so IoU ≤ 1/M ≤ 0.5. At an IoU
  threshold of 0.75 such observations never count, so recall ≤ 1 − π₁, where π₁ is their share.
  The bound is correct and general: it holds for any IoU threshold above 1/M.
- **Radius.** εᵢ = clip(√(Δr² + ℓₜ² + w₀²) + κ·dᵢ⁽³⁾, ε_min, ε_max), with ℓₜ = r·a(θ) and dᵢ⁽³⁾ the
  distance to the third-nearest return, and an edge only when dᵢⱼ ≤ min(εᵢ, εⱼ). The minimum makes
  the relation symmetric and lets the denser side of a boundary refuse a link.

The headline figures (71.7% recovery against 46.9% for the best of six tuned baselines; 47% less
background contamination at matched recovery; a GOSPA reduction of 0.36 m; 26% fewer identity
switches with grouped fusion) are as the PDF prints them. The arXiv abstract metadata carries
unexpanded macros in their place, so a citation must take them from the PDF. They were not
re-derived from the results tables.

### 3. What the sensor can and cannot observe of it

A Pandar40P vehicle at 20 to 50 m returns tens of points, not one, and has no Doppler. The
radius law and the reciprocal rule transfer; the Doppler-consistency test and the temporal
recovery of isolated moving returns do not, because the project's foreground has no radial
velocity and its L5 tracker already carries an object through frames with too few points to
cluster.

### 4. Where it lands in the repository

The reciprocal rule already holds: `internal/lidar/l4perception/range_adaptive_eps.go`
implements a per-point neighbourhood that grows with range and joins two points when their
horizontal distance is within the nearer point's radius, which is the smaller radius, after
Fontalvo et al. The [October 2026 report](../l4-range-adaptive-eps-2026-10.md) measured it on
kirk0 (experiment l4clus0001) and found fragmentation at 20 to 50 m unchanged at 54% and 46% of
object-instants, because horizontal spacing there (0.12 to 0.29 m) is far inside the radius.

The single-return ceiling does not carry over to W3 as a bound. The
[W3 retention report](../w3-retention-fragmentation-kirk0-2026-10.md) pools retention over labelled
returns, and `internal/lidar/perframeeval/retention.go` counts a labelled return as retained when
it reaches any accepted cluster, with no IoU match. DBSCAN applies
`foreground_min_cluster_points` (8) to a neighbourhood, not to an object, so a sparse object's
returns can still be retained by joining nearby foreground returns. Even if every return of an
object-instant below eight returns were lost, the limit on retention would be one minus their
share, not the share itself, and it holds only under an isolation assumption the pipeline does not
guarantee. What the reports could print is a sparsity diagnostic: the share of labelled returns in
object-instants below eight returns, per range band, read beside retention and not as a ceiling.
That is Q1.

### 5. Verdicts

| Claim or recommendation                                                 | Verdict                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Per-return radius from the local resolution cell                        | Already holds: `range_adaptive_eps`, measured in l4clus0001; it did not move W3 at 20 to 50 m                            |
| An edge only when each return lies within the other's radius            | Already holds: the nearer point's radius in `range_adaptive_eps.go`                                                      |
| A sparsity term from the distance to the third-nearest return           | Not adopted: the Pandar40P's fragmentation at those ranges was not a radius problem; no arm is proposed on this evidence |
| Doppler-consistent adjacency and temporal singleton recovery            | Not adopted: no radial velocity in the foreground; L5 coasting carries sparse frames                                     |
| Recall at IoU above 1/M is bounded by one minus the single-return share | New, logged as Q1, as a sparsity diagnostic beside clustering results, not a ceiling for W3's pooled retention           |

### 6. Rights

The arXiv listing carries the arXiv non-exclusive distribution licence only: cite and quote
briefly, do not reproduce. RadarScenes, used for its figures, is CC BY-NC-SA 4.0 as the paper's
Figure 1 caption states.

### 7. What a velocity.report survey could give back

A testable note: on kirk0's reviewed objects, the share of labelled returns in object-instants
below the minimum cluster size rises with range, and the unretained returns beyond 50 m come mostly
from those object-instants. If so, the next clustering arm should change the minimum, not the
radius. Testing it needs the per-return attribution the foreground-complete observation log
records, because W3's reduced evidence cannot say why a return reached no cluster.

## Engström et al.: collision avoidance driving behaviour reference models (arXiv 2612.14304, December 2026)

Waymo, University of Leeds, fka, the European Commission's Joint Research Centre, JARI and
cogniBIT. A chapter from a breakout session at the 2026 Automated Transportation Symposium. Read
from the arXiv PDF: Sections 1, 3.1 and 4.1 and Table 1; the review of individual models in
Section 2 was read only for its list.

1. **What it measures.** Nothing; it is a review and position chapter. A CA-DBRM is a model of a
   human responder's evasive braking and steering in a conflict, used as a benchmark: an ADS that
   fails to avoid a crash the reference model avoids has failed the test. Named models include
   JAMA's Careful and Competent Driver Model, the Fuzzy Safety Driver Model, BMW's Stochastic
   Cognitive Model, Waymo's NIEON and Reference Driver, cogniBOT and Nuro's fractional collision
   model. Their parameters come mostly from naturalistic data, and Table 1 shows validation of
   collision frequency in some and of severity in only one.
2. **The maths.** None to re-derive. The chapter's one quantitative anchor is an initiator
   reference set at the worst-performing 5th percentile of a responder population (Kitajima et
   al.), a percentile of a modelled population, not of observed passages.
3. **What the sensor can observe of it.** The inputs such models are fitted to (brake onset,
   response latency, deceleration) are quantities the behaviour plan registers for passages. The
   chapter's data requirements are not: crashes and near-crashes with outcomes, from "the targeted
   driver population". A site sees neither crashes nor a population of people.
4. **Where it lands.** Not in the repository. The crash-data plan holds human baselines as rates
   (status-quo and sober cohorts per vehicle-mile); the regulation the chapter cites defines the
   standard as "a level of safety in mixed traffic at least equivalent to that of a competent and
   careful human driver", which CA-DBRMs make executable as a boundary in scenario space. The
   behaviour plan's `braking_onset` and response latency already cite Liu, Engström and Markkula's
   brake-onset method (November 23 briefing). Q2 asks whether the crash-data plan should name
   CA-DBRMs as a third kind of human reference, beside status-quo and sober rates, with the
   statement that no site measurement validates one.
5. **Verdict.** New, logged as Q2. The chapter's own wording characterises people; any mention in
   the repository uses "reference model" and "responder" and quotes the regulation's phrase only
   as its title for the standard.
6. **Rights.** arXiv non-exclusive distribution licence only: cite and quote briefly.
7. **What a survey could give back.** A distribution of brake-onset latency for passages that
   decelerate behind a slowing leader, per site and period, is the kind of naturalistic input
   such models are fitted to. It is offered as context for model builders, never as validation of
   a model or as a level of safety.

## What changes

Nothing in a definition, threshold, benchmark kind, registered metric or reference list. This
briefing is linked from the behaviour plan's list of research briefings. Three open questions are
logged below; none is added to a plan until the owner decides it.

## Open questions

**Q1. A sparsity diagnostic beside clustering results.** He and Liu show that recall at an IoU
threshold above 1/M can never exceed one minus the share of observations too sparse to cluster.
W3's pooled retention has no IoU match and DBSCAN's minimum applies to neighbourhoods, so no such
ceiling follows for it. Should the W3 retention and fragmentation reports print, per range band,
the share of labelled returns in object-instants with fewer than `foreground_min_cluster_points`
(8) foreground returns, as a diagnostic read beside retention and not as a bound? If yes, the W3
method gains one column and the next clustering experiment's rule names it; if no, nothing
changes. Reopened by the next clustering arm proposed for ranges beyond 50 m.

**Q2. Collision-avoidance reference models in the crash-data plan.** The crash-data plan holds
human baselines as exposure-normalised rates. The UNECE ADS regulation, in force from 2027 per the
chapter, sets its standard as equivalence to a modelled careful human responder, which is a model
and not a rate. Should the crash-data plan add one paragraph naming CA-DBRMs as a third kind of
human reference, stating that a site's passages can supply fitted inputs such as brake-onset
latency but never validate a model or a level of safety? If no, the plan stays silent and the term
stays out of the repository. Reopened by any request to cite a reference model on a report page.

**Q3. Vias motorway following times as an external distribution.** Vias report 2023-R-01
measured following times for close to four million passenger cars on Belgian motorways. Should it
be read and, if its definition is net or gross time gap from a roadside instrument, recorded in
the behaviour plan as an `external_distribution` for motorway following time, with its edge at two
seconds cited and not used as a verdict? A Belgian legal two-second minimum, if enacted, would be a
`legal` benchmark for Belgian sites only. Reopened by reading the report and the 2027 legal text.

## Sources checked

| Source                                                                                               | Status                                                                 |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| AAA Foundation, alcohol-impaired driving countermeasures, December 2026                              | Read (full PDF via the AAA newsroom; the release read with `WebFetch`) |
| He and Liu, arXiv 2612.08629                                                                         | Read in part (Sections I to III-A and Figures 1 to 3 of the arXiv PDF) |
| Engström et al., CA-DBRMs, arXiv 2612.14304                                                          | Read in part (Sections 1, 3.1, 4.1 and Table 1 of the arXiv PDF)       |
| arXiv 2612.14275, 2612.10497, 2612.11530, 2612.12323, 2612.12224, 2612.14576, 2612.10540, 2612.10538 | Read in part (abstracts, arXiv API)                                    |
| arXiv 2612.13143, 2612.12175                                                                         | Read in part (abstracts; vehicle-mounted or camera, not listed above)  |
| Vias report 2023-R-01-NL, motorway following distances                                               | **Confirm** (vias.be refused; search summaries only)                   |
| Qu and Jiang, power model evaluation, _AAP_ 2026                                                     | **Confirm** (abstract stub by search summary)                          |
| _IATSS Research_ pedestrian injury severity, PII S0386111226000270                                   | **Confirm** (search summary only)                                      |
| arXiv past-week listings, cs.RO, cs.CV, eess.SP                                                      | Read (2,095 unique titles, December 8 to 14)                           |
| Waymo safety research page                                                                           | Read (first eight entries; none new since December 7)                  |
| Valgo news page                                                                                      | Read (one post, June 19, 2026)                                         |
| IIHS news index                                                                                      | Read (ten most recent items, to December 2)                            |
| IIHS Utah 0.05 release, Palermo harm-curve study, PRISA, DTC-FM, Wu et al. AAP 236                   | Superseded (held or recorded in earlier briefings)                     |
| UrbanTwin LUMPI winner, arXiv 2611.03936; NHTSA research meeting, December 1 to 2                    | Superseded (recorded in earlier briefings; no meeting materials found) |

## Provenance

Searched December 14, 2026, extended mode: roadside LiDAR vehicle tracking infrastructure paper
December 2026; AAA Foundation for Traffic Safety new report December 2026; Waymo safety research
new paper December 2026 crash rate human benchmark; IIHS study speeding December 2026; NHTSA FHWA
FMCSA research report speeding following distance released December 2026; pedestrian impact speed
fatality risk new study 2026; human crash baseline automated driving sober benchmark study December
2026 Valgo; following distance headway tailgating study published December 2026; 85th percentile
speed limit setting research 2026 NCHRP report; post-encroachment time surrogate safety LiDAR
intersection 2026; speeding aggressive driving national survey results released December 2026;
crash involvement rate per vehicle mile exposure FARS police-reported study December 2026; speed
change crash risk power model study 2026 Accident Analysis and Prevention; stop sign compliance
observational study December 2026 full stop rate; new vehicle trajectory dataset released December
2026 drone LiDAR intersection; LiDAR headway measurement following distance enforcement December
2026; SWOV ITF OECD road safety speed report December 2026; infrastructure LiDAR vehicle length
extent estimation self-occlusion December 2026; and one follow-up on a found source (the Vias
motorway measurement). As in earlier weeks, the `preprint` variants of the topics were folded into
the arXiv listing route rather than run as separate web queries. One search result pointed back at
this repository's own pull request; it was not used as a source.

arXiv: the past-week listings for cs.RO, cs.CV and eess.SP were fetched from arxiv.org with `curl`
on December 14 and filtered by title for LiDAR, roadside, infrastructure, headway, following,
crash, surrogate, V2X, intersection, traffic, pedestrian, occlusion, extent, background, speed,
point cloud, radar, vehicle, driving, road and tracking terms. Abstracts and dates came from the
arXiv API and licences from the abstract pages. One listing entry carried an identifier the API
resolved to an unrelated paper; the roadside sim2real report was found by title as 2612.10497. The
PDFs of 2612.08629 and 2612.14304 and the AAA Foundation report were read with `curl` and
`pdftotext`; the sums in the AAA section are from its methods text and Tables 4 to 6 and 10, and
the bound and fragmentation range in the radar section from its Section II. `WebFetch` read the
AAA newsroom release, the Waymo research page, the Valgo news page and the IIHS news index.
ScienceDirect and the FMCSA project page answered 403; vias.be, purr.purdue.edu, the Gaithersburg
hosts and newmobility.news were refused by the session's network settings; trid.trb.org did not
answer. No PDF is committed.

## To fetch

- Vias, _Gedragsmeting volgafstanden op autosnelwegen_, report 2023-R-01-NL,
  https://www.vias.be/publications/Gedragsmeting%20volgafstanden%20op%20autosnelwegen/Gedragsmeting_volgafstanden_op_autosnelwegen.pdf:
  the time definition (net or gross), sites, instrument, period and the under-one-second share,
  for Q3; and the Belgian legal text for the 2027 two-second rule.
- Qu and Jiang, power model evaluation, _Accident Analysis and Prevention_ 2026 (DOI not found):
  the exponents and data, before the crash-data plan's speed-change entries are compared with it.
- Pedestrian injury severity by MAIS, _IATSS Research_ 2026,
  https://www.sciencedirect.com/science/article/pii/S0386111226000270: the population, the impact
  speed reconstruction and the model behind the 1.6 and 3.3 ratios.
- He and Liu, arXiv 2612.08629, Section IV tables: the per-range share of single-return
  observations on RadarScenes, if Q1 is taken up and a comparison is wanted.

Carried from December 7 and still unread: the ESRA3 journal paper and Vias thematic report on
speeding (Q2 of that briefing), the AGI-Coop release and licence, the Gaithersburg results and the
ellipse-fitting extent paper; and from earlier weeks, the items listed in those briefings' To fetch
sections.

[hcb]: ../../../platform/operations/human-crash-baselines-analysis-2026-10.md
