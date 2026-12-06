# Research briefing, November 23 to 30, 2026

- **Status:** Complete. No definition, benchmark kind, threshold or registered metric changed.
  Nothing adopted as a reference. Two papers read in full: a roadside LiDAR placement study (Ma
  et al., arXiv 2611.29294) whose detector-free box labels support the behaviour plan's extent
  rule, and a spinning LiDAR codec (Caesar, arXiv 2611.37689) whose bounded-error copies the
  capture export plan's "bytes as captured" rule already excludes from the raw tier. One open
  question, on degraded-sensor replay inputs, from a sensor-fault taxonomy read in part.
- **Scope:** Roadside and infrastructure LiDAR perception, and the safety and behaviour literature
  the analytics cite, first listed or newly surfaced November 23 to 30, 2026. No third-party
  briefing was supplied. Nothing the October 10, 12, 19 and 26 or November 2, 9, 16 and 23
  briefings evaluated is repeated here.
- **Related:**
  [behaviour analytics plan](../../../plans/lidar-behaviour-analytics-plan.md),
  [survey capture export plan](../../../plans/platform-survey-capture-export-plan.md),
  [L7 scene plan](../../../plans/lidar-l7-scene-plan.md),
  [previous briefing](research-briefing-2026-11-23.md)

Paper and research-report citation keys are mapped in the [reference audit](reference-audit.md);
full entries are in [references.bib](../../../../data/maths/references.bib).

All three discovery routes were run. The arXiv past-week listings answered (cs.RO, cs.CV and
eess.SP, 2,306 unique entries announced November 23 to 30, of which 2,053 were announced after
the November 23 listing the previous briefing filtered) and were filtered by title. Two papers
bear on the project: a roadside LiDAR study that labels box quality without a detector, and a
codec for spinning LiDAR sweeps. The organisation watchlist found no change: Waymo's research
page still lists 60 entries, Valgo one post, the IIHS news index nothing after October 27, and
the AAA Foundation home page nothing after October. The topic queries found one journal paper in
the window, a _Scientific Reports_ study of camera and LiDAR detection delay at Warsaw
intersections, whose host was unreachable. This was a quiet week for the safety literature.

## Answer

Nothing changes a definition, threshold, benchmark kind or registered metric.

Ma et al. study roadside LiDARs that adjust their pose every few minutes. Their benchmark labels
each window without a detector: for each simulated vehicle they fit a box to that vehicle's own
points and compare it with the true envelope. With segmentation perfect by construction, the
static configurations reach a mean 3D IoU of 0.33 to 0.41 per site and a median bottom-centre
error of 0.31 to 0.45 m. That is the size of the error a single-window box carries from geometry
alone, and it is why the behaviour plan (Section 8.3) already forbids cluster extrema or an
unqualified OBB centre as a vehicle's end and asks for a temporal extent belief. The study's
sensors are simulated VLP-16 and HDL-32 units, not a Pandar40P, and its pose adaptation needs a
motorised mount and a second sensor the project does not have. Nothing is adopted.

Caesar's Spindle codec unrolls a spinning sweep into a firings-by-beams grid and codes each range
from the previous firing of the same beam, keeping every point and its order within a 2 cm bound.
On nuScenes it reaches about 30 times compression. For the project, two facts set the verdict.
The Pandar40P packet already is a firing grid at a 4 mm range quantum, about 27 bits per return
slot as captured, so the gain against packets would be nearer two or three times than thirty.
And a 2 cm bound is five range quanta, enough to move background-model thresholds and so the
replay output; the capture export plan's rule 6 ("bytes as captured") and the label sets' join on
`raw_sha256` already keep any bounded-error copy out of the raw tier.

Possenti et al. publish a taxonomy of camera, LiDAR and radar faults with 27 LiDAR injection
routines. The project has no replay input that simulates a degraded sensor (a dead channel, a
blocked sector, a soiled window), and the L7 plan's only answer to blockage is redundancy across
sensors that a single-sensor deployment does not have. Q1 asks whether a degraded-input replay
belongs in a plan.

## Genuinely new this week

| Source                                                                                                                                                                                          | First listed | Status       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ |
| Ma, Sun, Zheng, Feng, Cheng and Easa, _RSLaA: Self-Reconfiguring Roadside LiDARs as Agents for 3D Traffic Perception_, arXiv 2611.29294                                                         | November 24  | Read         |
| Caesar, _The Spindle Lidar Codec: Point Cloud Compression for Spinning Lidars_, arXiv 2611.37689                                                                                                | November 30  | Read         |
| Possenti, Cianca, Arrigoni and Braghini, _Exteroceptive Sensor Faults in Autonomous Vehicles: A Cross-Modal Taxonomy and Fault Injection Toolkit_                                               | November 25  | Read in part |
| PIMOT (Łukasiewicz Automotive Industry Institute), _Evaluation of autonomous vehicle perception systems for detecting suddenly appearing obstacles at road intersections_, _Scientific Reports_ | November 24  | **Confirm**  |
| Rashid et al., _HESTIA: Temporally Consistent 3D Annotation of Dense Urban Traffic with Vision Language Verification_, arXiv 2611.35146                                                         | November 30  | Read in part |
| Saif et al., _DhakaSense: A Multimodal Driving Dataset and Benchmark for Dense, Heterogeneous Traffic in Dhaka_, arXiv 2611.35184                                                               | November 30  | Read in part |
| Salehi, Lusvarghi, Sepulcre and Gozalvez, _Robust Trajectory Prediction Under Sensing and V2X Noise_, arXiv 2611.28128                                                                          | November 24  | Read in part |
| Jia et al., _PI-MOT: Prior-Informed Interaction Regularization for Multi-Object Tracking_, arXiv 2611.35479                                                                                     | November 30  | Read in part |

Possenti et al. is arXiv 2611.31667. Read: abstract, Section I and the contribution list. The
toolkit has 94 symptom-level routines (41 camera, 27 LiDAR, 26 radar) at four severity levels,
with per-frame labels of fault category, subsystem and severity, demonstrated on the Boreas
dataset. Its LiDAR routines were not read one by one, so whether they act on points or on
packets, and whether any suits a fixed sensor, is **Confirm**. It feeds Q1.

The PIMOT paper (DOI 10.1038/s41598-026-79073-1) measures, by search summary only, how long
camera and LiDAR perception systems take to detect an obstacle that appears suddenly at an
intersection, on a dataset recorded at Warsaw intersections by day and night, and reports that
the time a sensor needs to form a detectable frame, not inference time, dominates the delay. Its
figures, sensors and frame rates are **Confirm**; nature.com did not resolve from this session.
For the project, the closest quantity is the lag between a road user entering the field of view
and its first confirmed track, which the tracker's confirmation rule sets; the paper's vehicle
reaction framing does not apply to a fixed counter.

HESTIA and DhakaSense come from one Dhaka group. HESTIA labels 3D boxes by detecting objects in
camera images and placing them with LiDAR; DhakaSense is a vehicle-mounted Livox Mid-360 and
camera dataset of 175 scenes with eight classes including cycle and auto rickshaws. Both depend
on cameras for existence and class, which Tenet 1 rules out for a deployment, and neither is
roadside. Read: abstracts. Not adopted.

Salehi et al. find that five transformer trajectory predictors lose up to six times their
accuracy when fed realistically noisy positions, headings and speeds instead of curated tracks,
and that retraining on noise-augmented data limits the loss to 1.5 times. It is consistent with
the behaviour plan's insistence on per-observation covariance, and the project does not predict
trajectories. Read: abstract. Not adopted.

PI-MOT is a learned tracking-by-query method scored on DanceTrack, SportsMOT and MOT20. It has
no LiDAR or traffic content. Read: abstract. Not adopted.

## Newly surfaced older work

| Source                                                                                                                                      | Surfaced because                                            | Status      |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------- |
| Kocaeli University camera headway paper, _Sensors_ 26(21), 6815 (carried To fetch since November 2)                                         | A PubMed Central mirror, PMC13765599, now indexed           | **Confirm** |
| AAA Foundation, _American Driving Survey: 2025_                                                                                             | Listed on the AAA Foundation home page (September 2026)     | **Confirm** |
| Xu et al., car-following and speed in highway tunnels, _Traffic Injury Prevention_, DOI 10.1080/15389588.2026.2738022                       | Online November 4; first found by this week's headway query | **Confirm** |
| Dual-threshold filtering of false PET conflicts at uncontrolled intersections (DTC-FM), _Applied Sciences_ 16(23), 11750                    | November 2026 issue; found by the PET query                 | **Confirm** |
| Fatality risk and change in velocity in head-on crashes, systematic review and meta-analysis, _Traffic Injury Prevention_ (PubMed 42641060) | Found by the speed-change query                             | **Confirm** |
| Waymo Safety Impact Data Hub release notes, October 2, 2026                                                                                 | Surfaced by the Waymo query                                 | **Confirm** |

The PMC mirror of the _Sensors_ camera headway paper answered with a reCAPTCHA challenge page, so
the carried item stays unread. The _American Driving Survey: 2025_ is a trip and mileage
questionnaire; the November 23 briefing noted it only as the last AAA newsroom item. It is a
candidate exposure source for the crash-data plan, but its denominators are self-reported trips
by drivers, not observed passages, and it was not read. Xu et al. report, by search summary,
that time headway falls steadily when following a car and first rises then falls when following
a large vehicle; a tunnel is not a site type the project surveys. The DTC-FM paper treats
interactions with PET at or below 1.0 s as conflicts and filters the rest with a second
threshold; the behaviour plan's PET gates (Section 5.1) are unchanged by a secondary summary. The
head-on meta-analysis reports roughly a 6% rise in fatality odds per 1 km/h of change in velocity
in head-on crashes; the project observes travel speed, not crash delta-V, and the result is not
a pedestrian harm curve. The Waymo release notes describe a dynamic benchmark 18% to 29% above
the overall human benchmark because the service drives more in higher-crash areas; the
crash-data plan already cites the dynamic-benchmark method (Chen et al., read in the
[January to October briefing](research-briefing-2025-01-to-2026-10.md)), and the release notes
add no method.

## Ma et al.: RSLaA, roadside LiDARs as agents (arXiv 2611.29294, November 22, 2026)

Hefei University of Technology and Toronto Metropolitan University. Read in full from the arXiv
PDF, except the supplementary material (surrogate definitions, co-simulation platform and SHAP
analysis), which is not in the PDF.

### 1. What it measures and what it is not

A simulation study. Microscopic traffic simulation produces vehicle trajectories for six-hour
scenarios at real sites reconstructed from point clouds, and a LiDAR simulator renders two to
four sensors (VLP-16, HDL-32, OS1-64, RS-128). Each sensor may change its position by up to 0.2
or 0.5 m and its angles by up to 5°, 10° or 15° at the end of each 5, 15 or 30 minute window.
Five candidate scores computed from a probabilistic occupancy grid of past windows predict which
pose will perceive best in the next window; the multi-view coverage score, which rewards columns
seen by two sensors at near-orthogonal angles, correlates best (Pearson 0.571).

The perception labels are "detector-agnostic": "for each vehicle we fit its BBox directly from
the simulated points belonging to that target and compare the fitted box against the GT
envelope". A detection is valid when association succeeds and 3D IoU exceeds 0.15. IoU is the
mean over valid detections, Dev the median bottom-centre XY error, and IvR the share of boxes
that fail. The experiments use 10 sites disjoint from the 17 benchmark sites, 89 scenarios and
890 runs. It is not a field measurement and not a detector benchmark.

### 2. The maths

The per-site table reproduces most of the text's claims. Mean static IoU over the ten sites is
3.753 / 10 = 0.375; the MPC column sums to 3.963, a ratio of 1.056, matching the 5.6% gain
stated. The MARL (matched) column sums to 4.006, a ratio of 1.067 against the 6.9% stated; the
text averages relative changes per scenario, not ratios of means, so a small difference is
expected. The site 4 and site 8 gains reproduce exactly (0.381 to 0.415, +0.034; 0.414 to 0.438,
+0.024), as do their IvR falls (32.07% to 24.38%, 7.7 points; 27.90% to 22.70%, 5.2 points). The
IvR range of 3.1 to 11.4 points reproduces (site 5 under MARL mismatched, 39.82% to 36.71%; site
7 under MARL matched, 44.12% to 32.73%).

One claim does not reproduce from the table as extracted. The text says Dev is worse at sites 1,
2, 7 and 10 by 0.01 to 0.03 m. Reading the four Dev columns in the order static, MPC, MARL
matched, MARL mismatched, sites 1 and 2 are worse under every controller (0.398 to 0.418, 0.436
and 0.428 m; 0.343 to 0.363, 0.394 and 0.409 m, so up to 0.066 m), site 7 is better under every
controller (0.427 to 0.382, 0.383 and 0.416 m), and site 10 is mixed. The PDF lost the column
headers in extraction, so the column order is this reading's; **Confirm** against the rendered
table.

The dominant uncertainty is the simulation itself: the IoU of a box fitted to a vehicle's own
simulated points depends on how faithfully the simulator reproduces dropout, beam divergence and
returns from glass and dark paint. The paper reports bootstrap standard errors over runs (400
resamples), which cover run-to-run spread but not simulator bias. Window length dominates the
gain: at 5 minutes both learned policies fall below the static baseline, at 30 minutes every
policy is above it.

### 3. What the sensor can and cannot observe of it

The project's deployment is one Pandar40P on a fixed mount. Pose adaptation is out of scope, and
the multi-view score needs two sensors. What carries over is the size of the geometric error: on
simulated sparse sensors, with perfect segmentation, one window's box reaches a mean IoU of 0.33
to 0.41 against the true envelope and a median bottom-centre error of 0.31 to 0.45 m. Those are
not Pandar40P figures, and a 40-beam sensor at the project's ranges will differ, but the
direction holds: a single frame shows the near faces of a vehicle, and a box fitted to them is
short and offset towards the sensor.

### 4. Where it lands in the repository

The behaviour plan, Section 8.3, already holds: "do not substitute cluster extrema, a medoid, or
an unqualified OBB centre. Use temporal extent and orientation beliefs, with class priors where
justified, and propagate joint pose/extent uncertainty into the endpoint gap." Section 2 records
that clearance and bumper-to-bumper gap "inherit extent uncertainty directly", and the reason
`extent_not_converged` suppresses a following record. The paper's occupancy grid with an "ever in
view" mask resembles the L3 background grid's per-cell history, but it is used to choose a pose,
not to separate foreground. No plan sets sensor placement by a coverage score.

### 5. Verdicts

| Claim or recommendation                                                                                    | Verdict                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| A box fitted to one window's points has substantial extent and centre error even with perfect segmentation | Already holds: [behaviour plan, Section 8.3](../../../plans/lidar-behaviour-analytics-plan.md#83-following-behaviour) and Section 2 |
| Adaptive pose improves IoU about 6% and IvR about 15% to 22% over static                                   | Not adopted: needs a motorised mount and two or more sensors; out of scope for a single fixed sensor                                |
| Multi-view coverage as a placement score                                                                   | Not adopted: no multi-sensor deployment; the L7 plan's multi-sensor fusion is parked                                                |
| Windows under 15 minutes give unstable occupancy estimates                                                 | Not adopted: the project does not adapt; noted as context for any future grid-based siting tool                                     |

### 6. Rights

The arXiv listing carries CC BY-NC-SA 4.0. Figures and short quotations may be reproduced with
credit for non-commercial use under the same licence; this briefing quotes only text and derives
its own sums from the table. Code is linked at github.com/yangma93/RSLaA; its licence was not
checked.

### 7. What a velocity.report survey could give back

A research-note hypothesis the project's data can test: on a Pandar40P at a fixed mount, the
single-frame extent of a vehicle class falls short of its converged temporal extent by an amount
that grows with range and with the angle between the sensor's sight line and the vehicle's
heading. A labelled reference set would give the converged extent; the per-frame shortfall
distribution could then be compared, by class, with the simulated figures above. It needs the
annotated references the behaviour plan already waits on.

## Caesar: The Spindle Lidar Codec (arXiv 2611.37689, November 27, 2026)

TU Delft, Intelligent Vehicles. Read in full from the arXiv PDF.

### 1. What it measures and what it is not

A codec for stored driving datasets. It states requirements for a compressed copy: every point
kept, in its original order, every decoded point within τ of the original (τ = 2 cm, a maximum,
not an average), integer auxiliary channels lossless, intensity ranking kept to a Spearman
correlation of at least 0.98 per sweep, decode within 100 ms per sweep on one CPU core. The
paper first lets coding agents search for codecs against these requirements, then derives
Spindle from the structure their codecs share: "Each beam fires at a fixed elevation while the
sensor rotates, so a sweep can be unrolled into a range image whose rows are the beams and whose
columns are the firing times", and each range is predicted from the previous firing of the same
beam. It is tested on thirteen lidars across ten datasets. It is not a streaming or packet codec,
and not lossless.

### 2. The maths

The headline ratio reproduces: nuScenes is stored at 160 bits per point and Spindle needs 5.04,
a ratio of 31.7, "about 30 times". The choice of τ rests on the single-beam range noise the paper
measures on flat ground 5 to 10 m away, 5 to 13 mm across the thirteen lidars; a bound well below
that "would only preserve noise and cost bits".

The ratio depends on the starting format. nuScenes stores float coordinates, which is why its
original costs 160 bits per point. The project stores Pandar40P packets as captured: a 1262-byte
UDP payload holds 10 blocks of 40 channels at 3 bytes each (2 bytes of range at 4 mm per count,
1 byte of reflectivity), per `internal/lidar/l1packets/parse/extract.go`. With about 74 bytes of
Ethernet, IP, UDP and pcapng record framing, that is about 1336 bytes per 400 return slots, or
about 27 bits per slot, empty returns included. The check against the export plan's figure: at
10 Hz and about 1800 firings per turn the sensor sends about 1800 packets per second, 2.4 MB/s
or 8.7 GB per hour, matching the "roughly 9 GB per hour single return" the plan cites. Against
27 bits, Spindle's 5 to 11 bits per point on other lidars would give two to five times, before
counting empty slots, which Spindle does not store. That ratio is an estimate, not a measurement
on project data.

The Pandar40P is not among the thirteen lidars; the nearest is a side-mounted Hesai Pandar64 in
TruckScenes, at about 9.6 bits per point in total as read from Table 2, whose columns lost their
alignment in extraction (**Confirm**).

### 3. What the sensor can and cannot observe of it

Nothing about road users; the codec is storage. What matters is that the 2 cm bound equals five
Pandar40P range counts. The L3 background model thresholds a return's range against an EMA
baseline and deviation, so a copy shifted by up to 2 cm can classify a different set of returns
as foreground than the original did, and every derived count, track and speed could move.

### 4. Where it lands in the repository

The survey capture export plan's rubric already holds the line. Rule 6, "Bytes as captured":
"Packet bytes and their capture timestamps are copied as they are. The cutter never re-times,
re-orders or drops a packet". The Hugging Face layout joins a label set to a capture only through
`raw_sha256`, which a bounded-error copy cannot satisfy, and replay provenance (`raw_sha256`,
`source_vrlog_sha256`, the tuning fingerprint) assumes the bytes replayed are the bytes captured.
Evidence databases in the experiment reports are already compressed losslessly with their
decompressed SHA-256 verified. The plan is parked (D-32); nothing in it changes.

### 5. Verdicts

| Claim or recommendation                                                    | Verdict                                                                                                                                                                    |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A stored lidar dataset may be replaced by a copy with a 2 cm maximum error | Not adopted for the raw tier: [capture export plan, rule 6](../../../plans/platform-survey-capture-export-plan.md#the-rubric-version-1) already requires bytes as captured |
| Bound the maximum error per point, not the average                         | Already holds in spirit: the raw tier is lossless; no derived tier is proposed                                                                                             |
| Unroll a sweep into a firings-by-beams grid                                | Already holds: the Pandar40P packet is that grid, and L1 decodes it as one                                                                                                 |
| About 30 times compression                                                 | Not applicable as stated: measured against float storage; against Pandar40P packets the estimate is two to five times                                                      |

### 6. Rights

The arXiv listing carries the arXiv non-exclusive distribution licence only; the text may be
cited and briefly quoted, not reproduced. The code "will be released"; no licence is stated yet.

### 7. What a velocity.report survey could give back

The paper's flat-ground single-beam noise measure (scatter of one beam's range along its scan
line, 5 to 10 m away) can be computed on any static capture the project holds. A Pandar40P figure
would say whether its noise sits inside the 5 to 13 mm band, and would give the L3 deviation
floor an independent check. It is a measurement on existing captures, not a change.

## What changes

Nothing in a definition, threshold, benchmark kind, registered metric or reference list. This
briefing is linked from the behaviour plan's list of research briefings. One open question is
logged below and in no plan, because the plan it would land in is not yet chosen.

## Open questions

**Q1. Degraded-sensor replay inputs.** The project has no replay input that simulates a degraded
single sensor: a dead channel, a blocked azimuth sector, a soiled window that shortens range, or
packet loss. The L7 plan's answer to blockage is redundancy across sensors, which a single-sensor
deployment lacks. Possenti et al. release 27 LiDAR fault routines with severity levels and
per-frame labels (licence and the point-or-packet question both **Confirm**). Should a plan name
a degraded-input replay, generated from an existing capture, that checks what L3 to L6 and the
survey's coverage reporting do under each fault, and whether a survey page states the fault? If
yes, the owner chooses the plan (the perf gate's profiles, the schema robustness plan or a new
one); if no, nothing changes. Reopened by a field capture with a known fault.

## Sources checked

| Source                                                                         | Status                                                                   |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Ma et al., arXiv 2611.29294                                                    | Read (arXiv PDF; supplementary material not in the PDF)                  |
| Caesar, arXiv 2611.37689                                                       | Read (arXiv PDF)                                                         |
| Possenti et al., arXiv 2611.31667                                              | Read in part (abstract, Section I, contributions)                        |
| arXiv 2611.35146, 2611.35184, 2611.28128, 2611.35479                           | Read in part (abstracts)                                                 |
| PIMOT, _Scientific Reports_, DOI 10.1038/s41598-026-79073-1                    | **Confirm** (nature.com refused by the proxy and unresolved by WebFetch) |
| _Sensors_ 26(21), 6815, via PMC13765599                                        | **Confirm** (PMC returned a reCAPTCHA page)                              |
| AAA Foundation, _American Driving Survey: 2025_                                | **Confirm** (title and month from the AAA Foundation home page)          |
| Xu et al., _Traffic Injury Prevention_, 10.1080/15389588.2026.2738022          | **Confirm** (search summary only)                                        |
| DTC-FM, _Applied Sciences_ 16(23), 11750                                       | **Confirm** (search summary only)                                        |
| Head-on delta-V meta-analysis, PubMed 42641060                                 | **Confirm** (PubMed returned no record body; search summary only)        |
| Waymo Safety Impact Data Hub release notes, October 2, 2026                    | **Confirm** (search summary only)                                        |
| arXiv past-week listings, cs.RO, cs.CV, eess.SP                                | Read (2,306 unique titles; 2,053 after the November 23 listing filtered) |
| Waymo safety research page                                                     | Read (60 entries; none new since November 23)                            |
| Valgo news page                                                                | Read (one post, June 19, 2026)                                           |
| IIHS news index                                                                | Read (ten most recent items, to October 27)                              |
| AAA Foundation home page                                                       | Read (latest research listed October 2026)                               |
| Waymo sober baseline, fatal-rate benchmarks, `2610.42121`, `2611.04988`, PRISA | Superseded (held or recorded in earlier briefings)                       |
| Howell et al. NSW novice headway study; Federal Register 2026-21054            | Superseded (recorded November 23)                                        |

## Provenance

Searched November 30, 2026, extended mode: Waymo safety research new paper November 2026 crash
rate human benchmark; AAA Foundation for Traffic Safety new report November 2026; IIHS study
speeding speed cameras late November 2026; NHTSA FHWA FMCSA research report speeding following
distance released November 2026; roadside LiDAR vehicle tracking infrastructure paper 2026
Transportation Research Part C; pedestrian impact speed fatality risk curve new study 2026; human
crash baseline automated driving sober driver benchmark study November 2026; following distance
headway tailgating study published November 2026; 85th percentile speed limit setting research
2026 NCHRP report released; post-encroachment time surrogate safety LiDAR intersection 2026
preprint; SWOV ITF OECD road safety speed report November 2026; stop sign compliance
observational study 2026 rolling stop full stop rate; Valgo humanbaselines new release November
2026; new vehicle trajectory dataset released November 2026 drone LiDAR intersection; speeding
aggressive driving national survey results released November 2026; speed change crash risk
model power model 2026 study Accident Analysis and Prevention; LiDAR headway measurement
following distance enforcement 2026; the PIMOT paper's title, twice; infrastructure LiDAR vehicle
extent estimation bounding box self-occlusion 2026; crash involvement rate per vehicle mile human
baseline paper November 2026 FARS police-reported. As in earlier weeks, the `preprint` variants
of the topics were folded into the arXiv listing route rather than run as separate web queries.
Two search results pointed back at this repository's own pull requests; they were not used as
sources.

arXiv: the past-week listings for cs.RO, cs.CV and eess.SP were fetched from arxiv.org with
`curl` on November 30 and filtered by title for LiDAR, roadside, infrastructure, headway,
car-following, crash, surrogate, V2X, intersection, traffic, pedestrian, occlusion, collision,
speed, trajectory, point cloud, driver, road, vehicle, tracking and safety terms. Metadata and
licences came from the abstract pages. The three PDFs were read with `curl` and `pdftotext`; the
sums in the RSLaA section are from its Table 1 and in the Spindle section from its Section 3 and
Table 2, with the Pandar40P packet layout from the repository's L1 parser. `WebFetch` read the
Waymo research page, the Valgo news page, the IIHS news index and the AAA Foundation home page;
nature.com was refused by the proxy, PMC answered with a reCAPTCHA page, and PubMed returned no
record body. The PDFs are not committed.

## To fetch

- PIMOT, _Evaluation of autonomous vehicle perception systems for detecting suddenly appearing
  obstacles at road intersections_, https://www.nature.com/articles/s41598-026-79073-1: the
  LiDAR model and frame rate, the definition of frame creation time and the delay figures.
- Possenti et al. toolkit, https://github.com/davidepossenti/AV-SensorFault-Toolkit: the licence
  and the 27 LiDAR routines, only if Q1 is answered yes.
- RSLaA supplementary material, https://arxiv.org/abs/2611.29294 and
  https://github.com/yangma93/RSLaA: the surrogate definitions and the rendered Table 1, to settle
  the Dev column order.
- _Sensors_ 26(21), 6815, https://pmc.ncbi.nlm.nih.gov/articles/PMC13765599/ (or
  https://www.mdpi.com/1424-8220/26/21/6815): carried since November 2.
- AAA Foundation, _American Driving Survey: 2025_, from aaafoundation.org: its exposure
  definitions, only if the crash-data plan considers a trip-based denominator.

Carried from November 23 and still unread: the ERSO _Speed and speeding_ cover date, the
GateTrace supplements, the journal version of Liu, Engström and Markkula, and the New South Wales
novice headway study; and from earlier weeks, the items listed in those briefings' To fetch
sections.
