# Research briefing, December 21 to 28, 2026

- **Status:** Complete. No definition, benchmark kind, threshold or registered metric changed.
  Nothing adopted as a reference. Two sources read in their method sections: Zhong's LEVEL
  estimator for a uniform LiDAR elevation offset (arXiv 2612.34621), an independent second
  measurement of the effect the December 21 briefing's Q1 raised, and Adjei Owusu et al.'s
  roadside LiDAR digital shadow of a signalised intersection (arXiv 2612.32613). One open
  question, an addendum to the December 21 briefing's Q1.
- **Scope:** Roadside and infrastructure LiDAR perception, and the safety and behaviour literature
  the analytics cite, first listed or newly surfaced December 21 to 28, 2026. No third-party
  briefing was supplied. Nothing the October 10, 12, 19 and 26, November 2, 9, 16, 23 and 30, or
  December 7, 14 and 21 briefings evaluated is repeated here, except where this week adds to it.
- **Related:**
  [ground-plane extraction design](../../architecture/ground-plane-extraction.md),
  [ground-plane maths](../../../../data/maths/ground-plane-maths.md),
  [behaviour analytics plan](../../../plans/lidar-behaviour-analytics-plan.md),
  [benchmark validation plan](../../../plans/lidar-driving-behaviour-benchmark-validation-plan.md),
  [annotation-scored tuning](../annotation-scored-tuning.md),
  [previous briefing](research-briefing-2026-12-21.md)

Paper and research-report citation keys are mapped in the [reference audit](reference-audit.md);
full entries are in [references.bib](../../../../data/maths/references.bib).

All three discovery routes were run in a holiday week. The arXiv past-week listings answered
(cs.RO, cs.CV and eess.SP, 1,499 unique entries announced December 22 to 25) and were filtered by
title; 120 matched the filter and seven were opened. Two papers bear on the project: a second,
independent estimator of the constant beam-elevation offset that last week's Blanco-Claraco paper
measured, and a roadside LiDAR pipeline with count and track-continuity figures from a signalised
intersection. The organisation watchlist found nothing new in scope: the AAA Foundation's December
release is the alcohol countermeasures questionnaire already recorded, the IIHS news index lists
vehicle ratings only, Valgo lists nothing after June 19, and the Waymo research page is unchanged.
The topic queries surfaced no journal paper on the safety watchlist first issued in the window.

## Answer

Nothing changes a definition, threshold, benchmark kind or registered metric.

LEVEL estimates a uniform elevation offset from the shape of the ground in raw scans, with no
poses, inertial data or ground truth, by fitting each scan's ground heights along the direction of
travel as a constant, a pitch term and a cone term. On the same two datasets, its values agree
with Blanco-Claraco's, which were obtained by a different method: KITTI's HDL-64E at 0.200 to
0.202 degrees for the two odometry hosts against 0.202, and Odyssey's OS1-128 at 0.104 (sensor
value) against 0.101. Two methods now find the cone. Neither tested a Pandar40P.

LEVEL's own limits say why it does not transfer to a fixed roadside sensor as published. It needs
ground ahead of and behind a moving vehicle, discards scans that overlap by more than 70%, and
relies on kilometres of varied road to average away vertical curvature, which is even in range like
the cone. A fixed sensor sees one road geometry in every frame. Its window rule also fails on
the Pandar40P: from the repository's angle correction file at a 2.3 m mount, at most 12 lasers
reach flat ground within any range window of ratio three between 5 and 60 m, below the 20 the
rule requires. By that rule the estimator reports itself not applicable. The addendum to Q1 asks
whether the ground-plane design should record these conditions if it names the offset.

Adjei Owusu et al. report 93.7% count accuracy against manual camera counts. The figure
reproduces as the mean of six window ratios. It is a net count comparison, so misses and spurious
tracks in one window cancel. The repository's annotation scoring already matches tracks to labels
and reports fragmentation separately, so nothing is adopted.

## Genuinely new this week

| Source                                                                                                                                                                  | First listed | Status       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ |
| Zhong, _LEVEL: Calibrating the LiDAR Elevation Offset to Suppress Vertical Drift in LiDAR Odometry_, arXiv 2612.34621                                                   | December 22  | Read in part |
| Adjei Owusu, Al-dabbagh, Bhowmik, Comert and Karimoddini, _Developing Traffic Signal Digital Shadows from Roadside LiDAR and SPaT Data_, arXiv 2612.32613               | December 22  | Read in part |
| Yang, Liu, Ai and Zhang, _Temporal Prediction and Perception-Guided Compression of Roadside LiDAR Features for Cooperative 3D Detection and Tracking_, arXiv 2612.39400 | December 24  | Read in part |
| Zhang et al., _A crash dataset of vehicles using L2+ driver assistance: time series and scene semantics_, arXiv 2612.31463                                              | December 22  | Read in part |
| Nagata, _An Open-Source Simulator of Random Noise Attacks on Velodyne VLP-16 and VLP-32C LiDARs_, arXiv 2612.33147                                                      | December 22  | Read in part |
| Cui et al., _Enhancing 3D Visual SLAM via Roadside Infrastructure and Cloud-aggregated References_, arXiv 2612.32457                                                    | December 22  | Read in part |
| Wu, Wong, Li, Li and Qiu, _CooperTrace: Cooperative Multi-Modal End-to-End Motion Prediction via V2X Communication_, arXiv 2612.37560                                   | December 23  | Read in part |

"First listed" is the arXiv announcement date. LEVEL was submitted December 21 and the digital
shadow paper December 19.

Yang et al. predict roadside LiDAR features forward to a vehicle's query time and compress them for
cooperative detection under 200 to 400 ms delays. The project sends no features to a vehicle and
makes no runtime network call by Tenet 4. Read: abstract. Not adopted.

Zhang et al. assemble 326 crashes of vehicles with driver assistance from dashcam videos shared on
social media, with speed and mode read from the vehicle display. The population is crashes someone
chose to post, not a sample of crashes, and the instrument is a camera. Read: abstract. Recorded
only.

Nagata simulates random-noise spoofing of Velodyne units on existing point clouds, with per-point
labels for injected points. A spoofing model is a security test input, not a measurement claim; it
is noted for the security review, which owns sensor-input threats. Read: abstract. Licence CC BY
4.0. Not adopted.

Cui et al. use roadside infrastructure point clouds as global references to correct a vehicle's
visual SLAM map. Localising a vehicle is outside the project's measurement. Read: abstract. Not
adopted.

CooperTrace fuses LiDAR and camera across connected vehicles for motion prediction. It needs
cameras and V2X communication, which Tenets 1 and 4 exclude. Read: abstract. Not adopted.

## Newly surfaced older work

| Source                                                                                                                      | Surfaced because                          | Status      |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------- |
| Arnob, Shang and Li, roadside LiDAR bumper-to-bumper vehicle length estimation, poster listed on the first author's page    | Found by the extent query; no paper found | **Confirm** |
| _Optimizing the long-range consistent extraction of vehicle trajectory using low-channel roadside LiDAR data_, ResearchGate | Found by the extent query                 | **Confirm** |
| MITRE, _Advanced Driver Assistance System Crash Rate Assessment Using Vehicle-Level Mileage_, PR-25-1823, 2025              | Found by the exposure query               | **Confirm** |

By search summary, Arnob et al. estimate bumper-to-bumper length from roadside LiDAR with a
trajectory-aligned morphological method against occlusion. The summary says it was validated
against vehicle specifications identified by a vision-language model, with a 0.298 m mean absolute error.
That would bear on the extent work in
the [box extent measured-length report](../box-extent-measured-length-kirk0-2026-11.md), but the
page was refused by the session and no paper or preprint was found. Listed under To fetch.

The ResearchGate entry, by search summary, studies point sparsity and occlusion in long-range
trajectory extraction with a low-channel roadside unit and reports per-frame length and width.
ResearchGate was not fetched. Listed under To fetch.

The MITRE assessment, by search summary, computes a crash rate for driver-assistance vehicles from
vehicle-level mileage, 2.17 crashed vehicles per million miles against 3.46 from NHTSA's 2021
statistics, and attributes part of the gap to data inaccuracies. It is a fleet comparison from
2025 that the crash-data plan does not cite; a site observes no crashes. Recorded only.

## Zhong, LEVEL, arXiv 2612.34621, December 22, 2026

**What it measures and what it is not.** An effective elevation offset common to all beams of a
mechanically spinning multi-beam LiDAR, modelled as "reporting every beam at an elevation that is
too low by a constant δ0", and its effect on scan-to-map odometry on road vehicles. The author is
explicit that it is an effective quantity: "The data do not tell whether the beam angles stored in
the sensor are wrong by this amount or whether another effect mimics it; a range bias that grows
with the incidence angle ... also lowers distant ground." The sensor value is estimated from raw
scans of a moving vehicle on KITTI (HDL-64E), Odyssey (OS1-128), Boreas-RT (Alpha Prime) and the
author's test vehicle (128-beam Ouster). The host value refines it per odometry with two runs on a
reference sequence. It is not a measurement on a fixed sensor, and it tested no Hesai unit.

**The maths.** Equation 2: a ground return at horizontal range ρ from a sensor at height h appears
at z ≈ −h − δ0ρ, so level ground becomes a cone. The paper's examples reproduce: at 0.2 degrees,
15 m × tan 0.2° = 5.2 cm and 50 m × tan 0.2° = 17.5 cm, against the stated 5 and 17 cm. The drift
law r(δ) = κ(δ⋆ − δ), with κ = 26 degrees per kilometre per degree, gives 0.2 × 26 = 5.2 degrees
per kilometre for an uncorrected 0.2 degrees, the paper's "about 5", and reaches the offset itself
after 1/26 km = 38 m, as stated. The per-scan model is zj = c0 + c1xj + c2|xj| over 1 m bins in
a strip |y| ≤ 1.5 m ahead of and behind the sensor. It is fitted by Huber-weighted least squares;
c1 absorbs pitch and δ̂ = −c2. The sensor value is the median over scans, with a block-bootstrap
standard error. Four checks gate it: C1, at least 300 valid scans and a standard error below
0.01 degrees; C2, estimates from the first and last 70% of the range window agree within
0.03 degrees; C3, between-drive spread below 0.02 degrees; C4, per-laser spread below 0.03 degrees. Table I and Table II against the December 21
briefing's Blanco-Claraco values: KITTI host values 0.2022 (KISS-ICP) and 0.1997 (GenZ-ICP)
against +0.202 ± 0.014; Odyssey sensor value 0.1039, host values 0.1260 and 0.1251, against +0.101.
The two papers use opposite symbols for the displacement but both corrections raise the beams.
On the HDL-64E the estimator fails its own checks: the inferred per-laser offsets have a standard
deviation of about 0.06 degrees. The pattern repeats across ten sequences, but the ground data
cannot distinguish elevation error from range error. C4 also fails for the mostly stationary
Odyssey Tunnel1 sequence. Ring-dependent effects and road curvature contribute uncertainty beyond
the bootstrap error.

**What the sensor can and cannot observe.** The estimator's conditions, stated in its limitations
section, are "several kilometres of varied roads, a view of the ground both ahead of and behind the
vehicle, and enough lasers that reach the ground; ... on a sensor with fewer than 20 lasers on the
ground within 60 m it is not applicable." A fixed Pandar40P fails three of them.

- No route averaging: one site is one road geometry, so the crown, camber and vertical curvature
  that the paper says are "nearly collinear with the cone" do not average out, and C3 cannot be
  run.
- The standstill rule discards scans whose voxels overlap by more than 70%, so as not to weight
  one patch of road many times. Repeated observations of settled ground at one fixed site do not
  supply new road geometry.
- The laser count: from the repository's Pandar40P angle correction file
  (`internal/lidar/l1packets/parse/sensor_configs/Pandar40P_Angle Correction File.csv`), 28 of the 40 lasers point below horizontal. At h = 2.3 m (the road height at the deployed mount
  per [CONFIG.md](../../../../config/CONFIG.md)), equation 4 puts their flat-ground ranges between
  5.0 and 64.7 m, eight of them within 5 to 15 m. Over the paper's window starts of 5 to 20 m, no
  window [r, 3r) holds more than 12 (at r = 19 m), against Nmin = 20. The same holds at 3.0 m.
  This uses the nominal table and flat ground, not a unit's factory export.

The strip model also assumes a sensor above the travelled road. A kerbside unit sees the road at a
lateral offset, where the cone grows with ρ, not |x|. The December 21 briefing's screening form,
plane terms plus δρ over a settled background, is the radial generalisation and remains a screen.
LEVEL's C4 motivates a descriptive per-ring residual screen. A fixed sensor samples different
road patches and ranges with different rings; heterogeneous residuals do not identify per-ring
calibration errors, and uniform residuals do not establish a common offset. The HDL-64E result
used varied routes. Repeating a fixed capture cannot remove this geometry ambiguity.

**Where it lands.** Grep finds no prior mention of LEVEL or its arXiv number. The
[ground-plane design](../../architecture/ground-plane-extraction.md), "Sensor mount calibration",
now distinguishes a possible intrinsic beam-elevation bias from rigid mount orientation.
The proposed screening experiment remains open; no angle correction or tuning default is adopted.

| Claim or recommendation                                                  | Verdict                                                                                               |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| A uniform elevation offset turns level ground into a cone of slope δ0    | Already raised: December 21 briefing, Q1; independently reproduced on KITTI and Odyssey               |
| The offset can be estimated from raw scans without poses or ground truth | New; holds for moving platforms only. Not applicable to the Pandar40P by the paper's own laser rule   |
| C4 uses a per-laser offset spread check                                  | Motivates a descriptive screen only; a single fixed capture does not transfer the paper's attribution |
| Apply the correction in the sensor frame before motion compensation      | Not adopted; no correction is proposed, and a fixed sensor has no motion compensation of this kind    |
| Report pitch drift per kilometre as an evaluation metric                 | Not applicable; a fixed sensor has no trajectory                                                      |

**Rights.** arXiv non-exclusive distribution licence; the equations and figures above are cited
with credit, not reproduced. No code repository was found in the text read.

**What a survey could give back.** On a source-bound, settled kirk0 background, fit a plane plus a
radial term to road cells, then report per-ring residuals, ring/range/azimuth coverage and
uncertainty. Large spread flags an unexplained discrepancy, not a hardware diagnosis; small
spread is not evidence of a common offset. Where support is inadequate, report insufficient
evidence. Physical attribution requires independently positioned geometry across rings, ranges
and azimuths, a constrained sensor pose and a withheld check. The result is a research note about
apparent ground shape, not a calibration; the paper's C4 tolerance is not adopted.

## Adjei Owusu et al., roadside LiDAR digital shadows, arXiv 2612.32613, December 22, 2026

**What it measures and what it is not.** Six 30-minute recordings on June 25 and 26, 2026, from two
pole-mounted 128-channel Ouster units with the vendor's tracker at a signalised intersection in
Greensboro, North Carolina, fused with signal phase and timing messages and replayed in SUMO. The
outputs are 3,032 junction-passing trajectories after ghost and through-movement filters, replay
position offsets, track continuity and counts on two approaches against manual camera counts in
three windows. The replay offset "is not a measure of LiDAR accuracy, since it includes the normal
lateral movement of vehicles within a lane", as the authors say. It is continuous roadside
observation at one site, with camera ground truth.

**The maths.** Table 4 reproduces. Accuracy is 1 − |LiDAR − ground truth| / ground truth: 97.6,
97.9, 86.5, 98.5, 81.8 and 100.0%, whose mean is 93.7%. Pooled, the absolute differences are 25
against 600 vehicles, 95.8%, and the net totals are 593 against 600. Each ratio compares totals, not
matched vehicles, so a window with equal misses and spurious tracks scores 100%. Two of the six
windows hold 11 and 10 vehicles and carry the same weight as one of 204. The continuity figures are
reported as measured: 91.2% of 1,597 tracks within 10 m of the junction keep one identity without
a gap of 2 s or a jump of 5 m, and two identities lie within 3 m of each other in 2.9% of
one-second intervals.

**What the sensor can and cannot observe.** The paper's count check rests on a camera. A
velocity.report site has none by Tenet 1, and its labels come from annotation of the LiDAR itself,
which is not independent physical truth.

**Where it lands.** The [annotation-scored tuning](../annotation-scored-tuning.md) metrics match
tracks to labelled objects and report fragmentation (`frag`, clusters per matched object-frame)
separately. The
[benchmark validation plan](../../../plans/lidar-driving-behaviour-benchmark-validation-plan.md)
lists detection loss, splits and identity switches as their own error classes. The paper's cited
counting benchmark, Zhang and Jin's range and intensity background subtraction, is not in
references.bib; it is a counting comparison, not a method the project uses.

| Claim                                                        | Verdict                                                                                                                      |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| 93.7% count accuracy against camera counts                   | Reproduces; not adopted, a net count ratio hides offsetting errors that matched scoring separates                            |
| 91.2% of junction tracks keep one identity                   | Already holds as a kind of measure: fragmentation and identity switches are scored against labels                            |
| Stop bar and lane geometry extracted from vehicle detections | Recorded; inferred from passages, as the [lane proposals plan](../../../plans/lidar-lane-proposals-from-tracks-plan.md) does |
| Fixed roadside sensing can anchor a simulation network       | Not adopted; simulation is outside the project's measurement                                                                 |

**Rights.** CC BY 4.0: figures may be reproduced with credit. Nothing is reproduced here beyond the
quoted numbers.

**What a survey could give back.** Nothing new: matched-track scoring on labelled captures already
reports what a net count ratio would.

## What changes

No definition, threshold, benchmark kind, registered metric or reference list changes. The
ground-plane design records the limits of an apparent elevation-offset screen, not a correction.
The proposed screening experiment remains open. This briefing is linked from the behaviour plan.

## Open questions

**Q1 (addendum to the December 21 briefing's Q1). The conditions an elevation-offset term would
carry.** The ground-plane design now records the diagnostic and qualification boundary, not an
adopted correction. The published pose-free estimator is not applicable to the Pandar40P by its
laser-count rule. A single site cannot separate the cone from road crown, camber and vertical
curvature without an independent height reference. A future screening note can report descriptive
per-ring residuals beside the radial fit, with ring/range/azimuth support and uncertainty.
Neither heterogeneous nor uniform residuals identify a calibration error in one fixed capture.
The paper's 0.03-degree C4 criterion is not an adopted threshold. No correction follows without
independent geometry and withheld validation. The screening experiment remains open, with the
same reopening trigger: ground-surface or published-height work comparing heights across
ranges beyond 30 m.

## Sources checked

| Source                                                                                   | Status                                                                                                  |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Zhong, arXiv 2612.34621v1                                                                | Read in part (abstract, Sections III and IV, V-C and V-D, Table I, Section V-L limitations, Conclusion) |
| Adjei Owusu et al., arXiv 2612.32613v1                                                   | Read in part (abstract, Sections 3, 5.1, 5.2, 6.1 to 6.3, Tables 4 and 5)                               |
| arXiv 2612.39400, 2612.31463, 2612.33147, 2612.32457, 2612.37560                         | Read in part (abstract pages)                                                                           |
| Arnob, Shang and Li, roadside LiDAR length estimation poster                             | **Confirm** (faedarnob.github.io refused; search summary only)                                          |
| Low-channel roadside LiDAR trajectory extraction, ResearchGate 395359146                 | **Confirm** (search summary only)                                                                       |
| MITRE PR-25-1823, ADAS crash rate assessment                                             | **Confirm** (search summary only)                                                                       |
| arXiv past-week listings, cs.RO, cs.CV, eess.SP                                          | Read (1,499 unique titles, December 22 to 25)                                                           |
| Waymo safety research page                                                               | Read (first ten entries; none new since December 21)                                                    |
| Valgo news page                                                                          | Read (one post, June 19, 2026)                                                                          |
| IIHS news index                                                                          | Read (ten most recent items, to December 17; none in scope)                                             |
| AAA Foundation home page                                                                 | Read (latest research December 2026, the alcohol countermeasures report)                                |
| AAA alcohol countermeasures report; Gaithersburg stop study; Optix motorway analysis     | Superseded (recorded in earlier briefings)                                                              |
| ERSO speed thematic report; PRISA; Where ADS Crashes Differ; MR-LiDAR; Sensors s26123755 | Superseded (held in references.bib or the behaviour and crash-data plans)                               |

## Provenance

Searched December 28, 2026, extended mode: roadside LiDAR tracking infrastructure paper December
2026; AAA Foundation for Traffic Safety new report December 2026; Waymo safety research fatal
outcomes methodology paper December 2026; IIHS study speeding following distance December 2026;
NHTSA FHWA FMCSA research report speeding headway released December 2026; human crash baseline
automated driving sober benchmark study December 2026; following distance headway tailgating study
published December 2026; pedestrian impact speed fatality risk curve new study December 2026;
speeding aggressive driving national survey results released December 2026; 85th percentile speed
limit setting research 2026 NCHRP report; post-encroachment time surrogate safety LiDAR
intersection 2026 preprint; crash involvement rate per vehicle mile exposure study December 2026;
speed change crash risk power model study 2026 Accident Analysis and Prevention; stop sign
compliance observational study 2026 full stop rate; new vehicle trajectory dataset released
December 2026 drone LiDAR intersection; SWOV ITF OECD road safety speed report December 2026;
infrastructure LiDAR vehicle length extent estimation occlusion 2026 preprint; LiDAR headway
measurement following distance enforcement 2026. As in earlier weeks, the `preprint` variants of
the topics were folded into the arXiv listing route rather than run as separate web queries. One
search result pointed back at this repository's own pull request; it was not used as a source.

arXiv: the past-week listings for cs.RO, cs.CV and eess.SP were fetched from arxiv.org with `curl`
on December 28 and filtered by title for LiDAR, roadside, infrastructure, headway, following,
crash, surrogate, V2X, intersection, traffic, pedestrian, occlusion, background, point cloud,
vehicle speed, tracking, road safety, driver, calibration and trajectory terms. The December 21
announcements, covered last week, were excluded. Abstracts, dates and licences came from the
abstract pages; the PDFs of 2612.34621v1 and 2612.32613v1 were read with `curl` and `pdftotext`.
`WebFetch` read the Waymo research page, the IIHS news index, the Valgo news page and the AAA
Foundation home page; faedarnob.github.io was refused by the session's network settings. The
Pandar40P ground ranges were computed from the repository's angle correction file with equation 4
of the LEVEL paper. No PDF is committed.

## To fetch

- Arnob, Shang and Li, roadside LiDAR bumper-to-bumper length estimation, https://faedarnob.github.io/:
  the paper or preprint, its ground truth and its occlusion method, for the extent work.
- _Optimizing the long-range consistent extraction of vehicle trajectory using low-channel roadside
  LiDAR data_,
  https://www.researchgate.net/publication/395359146_Optimizing_the_long-range_consistent_extraction_of_vehicle_trajectory_using_low-channel_roadside_LiDAR_data:
  its venue, date and length and width figures.
- MITRE, ADAS crash rate assessment,
  https://www.mitre.org/sites/default/files/2025-07/PR-25-1823-adas-crash-rate-assessment-2025-2.pdf:
  its mileage source and denominator, if the crash-data plan ever compares fleet rates.
- A factory angle correction export from a deployed Pandar40P unit, for the addendum to Q1: the
  nominal table above is not a unit's calibration.

Carried from December 21 and still unread: the Waymo fatal-outcome methodology paper (not yet
public), the Safety Impact Data Hub research terms, IRCOBI 2026 IRC-26-75, the Optix analysis, the
IIHS fleet speed assistance report, and the Blanco-Claraco tool and Zenodo licences; and from
earlier weeks, the items listed in those briefings' To fetch sections.
