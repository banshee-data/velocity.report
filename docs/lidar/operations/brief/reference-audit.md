# Paper reference audit

- **Scope:** Paper and research-report references in `docs/lidar/operations/brief/` and `data/`, including `docs/research/` and `docs/plans/`, proposals, experiment notes, source comments, author-and-year mentions, and named model repositories.
- **Status:** All identifiable works have BibTeX entries. Two generic post-encroachment-time study mentions remain unresolved.
- **Bibliography:** [data/maths/references.bib](../../../../data/maths/references.bib).

The [SRAC proposal](../../../research/srac-steering-demand-maths.md) adds `Westhofen2022`
(review and catalogue interpretation) and `Jansson2005` (Chapter 6, primary-source comparison).
Both are research context, not adopted algorithms or physical validation. The conflict-analysis
section cap rises from 50 to 52 to retain the source of the closest established measure and the
review used to assess applicability; neither entry duplicates an existing work.

The October 10, 2026 audit added 62 entries to the existing 94, bringing the bibliography to 156.
The tables below map the additions to the names used in the source documents. Published papers
and their preprints share one entry; a different report or paper receives its own key. Papers
recorded as unsuitable or not adopted remain part of the bibliography.

The [backpack LiDAR reading register](../../../research/backpack-lidar-traffic-reading-register.md)
originally mapped 92 primary works by DOI or preprint, with the methods and results consulted for each.
Its new section has an 85-entry soft cap for timed point encodings, geometry observability,
wearable and vehicle odometry, dynamic-object processing, and Doppler LiDAR. The register
includes seven works already in the bibliography.

The [sensor comparisons](../../../research/lidar-traffic-sensor-comparisons.md) directly link
27 primary works. The new 22-entry section covers independent views, clock and pose calibration,
single-stream consistency tests, shared uncertainty, sensor placement, and cooperative tracking.
Five entries already existed, including two from the original review. They are `Iglesias2025`,
`Schafer2026`, `Hong2026`, `Cui2026` and `Baumann2026`. The companion
[search record](../../../research/backpack-lidar-traffic-reading-register.md#follow-up-search-for-sensor-comparisons)
separates these additions from the original search.

Titles, authors, publication years, and identifiers were checked against arXiv, publisher-supplied
Crossref records, official proceedings, author-maintained model repositories, and institutional
report pages or cover sheets. This establishes bibliographic identity. It does not validate a
paper's numerical claims, reproduce its experiments, or establish suitability for the deployed
sensor. The briefings' reading and **Confirm** statuses remain the record of those limits.

Each bibliography section has a soft cap, and a change that takes a section over it records
here whether it pruned, merged or raised the cap. The rules are in the
[citation rubric](../../../../data/maths/citation-rubric.md); `make check-bibliography` reports
the counts.

## Corrected source context

The October 11, 2026 follow-up traced all six sources corrected in PR #739 through the
tracked repository, searching citation keys, authors, titles, and source names. No executable
source file cites these six entries directly. Their uses are architectural references and
future L7 design context; the links below identify the affected documents.

| BibTeX key              | Corrected source and evidence                                                                                                                                                        | Context after review                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Dames2017`             | [Dames's MRS 2017 paper](https://sites.temple.edu/pdames/files/2017/10/DamesMRS2017.pdf), abstract and §§ II–III                                                                     | [L7 plan](../../../plans/lidar-l7-scene-plan.md#multi-sensor-tracking-and-fusion) and [architecture index](../../architecture/LIDAR_ARCHITECTURE.md#multi-sensor-fusion): distributed target-count/position estimation and mobile-robot control. Estimator research for fixed-sensor fusion; does not establish canonical track identity or the proposed handoff scheme.                                                                                                                                                          |
| `Parker1997Cooperative` | [Parker and Emmons (1997), original DOE manuscript record](https://digital.library.unt.edu/ark:/67531/metadc679987/), description                                                    | Same L7 plan and architecture index: distributed mobile-robot placement to maintain observation coverage. Removed the claim that it supplies decentralised track fusion. The citation key matches the corrected author and year.                                                                                                                                                                                                                                                                                                  |
| `Bao2022HDMap`          | [Bao et al. (2022), arXiv preprint 2206.05400](https://arxiv.org/abs/2206.05400), abstract and map-generation review                                                                 | [L7 mapping references](../../../plans/lidar-l7-scene-plan.md#scene-and-map-construction), [architecture index](../../architecture/LIDAR_ARCHITECTURE.md#scene-understanding-and-mapping), and [gap-analysis inventory](../../../../data/maths/paper-implementation-gap-analysis.md#source-inventory): mapping survey context. Corrected authors/year and distinguished Li's HDMapNet framework from the survey. September reading-status history retained.                                                                       |
| `VelodyneHDL64E`        | [HDL-64E S2/S2.1 manual](https://www.termocam.it/pdf/manuale-HDL-64E.pdf), firmware 4.07, Rev H NOV12, “Develop Your Own Application-specific Point-cloud Viewer” and Appendix E     | [L1 literature context](../../architecture/LIDAR_ARCHITECTURE.md#l1-packets-sensor-transport): comparative UDP layout. Corrected the date to 2012 and removed the unsupported protocol-origin claim. It is not the Pandar40P parser specification.                                                                                                                                                                                                                                                                                |
| `HesaiLidarROS20`       | [Official README at commit `3ef8180`](https://github.com/HesaiTechnology/HesaiLidar_ROS_2.0/blob/3ef8180ac836027012bd6553761dc96a827af6dd/README.md), introduction and configuration | Same L1 context: separate packet and point-cloud topics illustrate the L1/L2 distinction. Corrected the year to 2023 and identified support for ROS 1 and ROS 2. Reference software, not a Go runtime dependency.                                                                                                                                                                                                                                                                                                                 |
| `OSMSimple3DBuildings`  | [S3DB specification revision `3071724`](https://wiki.openstreetmap.org/w/index.php?title=Simple_3D_Buildings&oldid=3071724), building parts, relations, and height tags              | [Vector-scene import design](../../architecture/vector-scene-map.md#osm-simple-3d-buildings-as-the-preferred-structure-prior), L7 plan, [pipeline review](../../../../data/maths/pipeline-review-open-questions.md), and [spatial-priors review](../../../plans/spatial-priors-service-review.md#georeferencing-sources-and-fusion): proposed outline/part/roof priors. Heights are relative to local ground, not absolute altitude; corrected the Z-placement interpretation. The historical changelog mention remains accurate. |

The implementation trace checked:

- [L1 packet ownership](../../../../internal/lidar/l1packets/doc.go),
  [Pandar40P decoding](../../../../internal/lidar/l1packets/parse/extract.go), and
  [L2 frame assembly](../../../../internal/lidar/l2frames/frame_builder.go).
  The Pandar40P decoder has its own packet constants; the Velodyne manual is comparison material.
- [L5 prediction and association](../../../../internal/lidar/l5tracks/tracking_association.go):
  constant-velocity Kalman prediction, Mahalanobis gating, and Hungarian assignment. The
  distributed PHD estimator and mobile-robot control methods are not implemented here.
- The [canonical layer status](../../../../ARCHITECTURE.md#segmented-concept-status-chart):
  L7 scene fusion remains planned. No S3DB building-prior importer was found in executable
  source; the proposed tag mapping is a design contract.

These are source-content and implementation-context checks. No replay, physical sensor,
multi-sensor identity, or mapping-accuracy validation is claimed. The bibliography still has
156 entries. Citation keys, author/year labels, and software names use the corrected
source identities throughout the repository. The two unidentified PET mentions below
remain unresolved.

### Citation-name audit

A second October 11 pass checked all 156 entries for first-author and year consistency,
then reviewed descriptive key suffixes and the notes that cite renamed sources.
The final identifiers below replace misleading names throughout the tracked repository;
obsolete citation aliases are not retained.

| Current key                | Source identity and context                                                                                                                                                                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Bao2022HDMap`             | Bao et al.’s 2022 HD-map generation survey; proposed L7 mapping context.                                                                                                                                                                                                                                                             |
| `Parker1997Cooperative`    | Parker and Emmons’s 1997 cooperative-observation paper; mobile-robot coverage context.                                                                                                                                                                                                                                               |
| `HesaiLidarROS20`          | The pinned `HesaiLidar_ROS_2.0` repository supports ROS 1 and ROS 2; “2.0” identifies the driver version.                                                                                                                                                                                                                            |
| `Li2005IMMSurvey`          | Li and Jilkov’s Part V survey was published in October 2005, as recorded in the [publisher-supplied metadata](https://api.crossref.org/works/10.1109/TAES.2005.1561886); the gap analysis now uses that year.                                                                                                                        |
| `Chiu2021ProbabilisticMOT` | [Chiu et al.’s ICRA 2021 tracking paper](https://arxiv.org/abs/2012.13755), abstract and § III: standard Kalman filtering with learned image/LiDAR features, association distances, and track initiation. The gap-analysis row now names this method, and the bibliography no longer describes an EKF or a direct AB3DMOT extension. |

The note for `Vo2006GMPHD` now cites the existing `Mahler2003PHD` key. The source inventory
uses `Milan2016MOTBenchmark` for MOT16 and the full `Fong2021PanopticNuScenes` key,
without cache aliases or truncated identifiers. Historical reading statuses remain as
recorded; the name audit does not establish new implementation or field-validation results.

## References added from data

| Source mention                                                          | BibTeX key      | Source document                          |
| ----------------------------------------------------------------------- | --------------- | ---------------------------------------- |
| MinkowskiEngine: 4D spatio-temporal ConvNets                            | `Choy2019`      | [Unified scene semantics, R1][semantics] |
| On Calibration of Modern Neural Networks                                | `Guo2017`       | [Unified scene semantics, R5][semantics] |
| Unsupervised 4D LiDAR moving-object segmentation in stationary settings | `Kreutz2023`    | [Unified scene semantics, R6][semantics] |
| ERASOR: static-map construction by dynamic-object removal               | `Lim2021ERASOR` | [Paper implementation gap analysis][gap] |
| 4DMOS: receding moving-object segmentation using sparse 4D convolutions | `Mersch2022`    | [Unified scene semantics, R4][semantics] |
| Point Transformer V3                                                    | `Wu2024`        | [Unified scene semantics, R3][semantics] |
| AB3DMOT: full IROS paper, arXiv 1907.03961                              | `Weng2020b`     | [Paper implementation gap analysis][gap] |
| KISS-ICP: LiDAR-only odometry baseline                                  | `Vizzo2023`     | [Survey walk geometry gain][survey]      |

SemanticKITTI's model-label mapping already has its dataset paper, `Behley2019`. The proposal
now names that key alongside the mapping repository.

## References added from the briefings

The [January 2025 to October 2026 briefing][long-brief] is the source for the following rows
unless the source column says otherwise. The [October 10 weekly briefing][weekly] repeats some
of the same works; its duplicate mentions use the same keys.

### Roadside perception and datasets

| Source mention                                                         | BibTeX key     | Source                                               |
| ---------------------------------------------------------------------- | -------------- | ---------------------------------------------------- |
| CLIFE: camera-LiDAR fusion                                             | `Bang2026a`    | Not adopted list                                     |
| PRISA: intersection safety assessment                                  | `Bang2026b`    | PRISA section; also weekly briefing                  |
| Beam-wise statistical background subtraction; HighwayScene             | `Baumann2026`  | Background subtraction section; also weekly briefing |
| HetroD                                                                 | `Chen2026`     | Roadside and drone datasets                          |
| MR-LiDAR                                                               | `Cui2026`      | Roadside and drone datasets                          |
| RESOLVE                                                                | `Ding2026`     | Roadside and drone datasets                          |
| Occlusion-aware trajectory discontinuity correction                    | `Dong2026`     | Fragment stitching                                   |
| Spatial geometry analysis for vehicle clustering                       | `Fontalvo2026` | Fontalvo section                                     |
| IMM vehicle trajectory extraction, ESWA 262:125662                     | `Gong2025`     | Not adopted list                                     |
| Rectangle edge matching, Applied Sciences 16(5):2513                   | `Hong2026`     | Rectangle edge matching; also weekly briefing        |
| Fully interpretable statistical background subtraction                 | `Iglesias2025` | Background subtraction section; also weekly briefing |
| Training-free vision-language vehicle classification, arXiv 2602.09425 | `Li2026a`      | Not adopted list                                     |
| Trajectory repair under full occlusion and limited datapoints          | `Luo2025`      | Fragment stitching                                   |
| R-LiViT                                                                | `Mirlach2025`  | Roadside and drone datasets                          |
| Lidar-based object tracking with urban sensor nodes                    | `Schafer2026`  | Schäfer section; also weekly briefing                |
| UrbanTwin                                                              | `Shahbaz2026`  | Roadside and drone datasets                          |
| Cooperative safety auditing at urban intersections                     | `Shang2026`    | PRISA and New York auditing                          |
| Multi-target tracking with collaborative roadside units under fog      | `Shi2026`      | Not adopted list; Sensors 26(3):998                  |
| GSV2X                                                                  | `Xu2026`       | Not adopted list                                     |
| Roadside lidar-based scene understanding review                        | `Zhang2026b`   | Sources checked; ISPRS Journal 233:69–88             |

### Speed, injury, conflicts, and crash benchmarks

| Source mention                                                            | BibTeX key         | Source                                            |
| ------------------------------------------------------------------------- | ------------------ | ------------------------------------------------- |
| How the TGSIM trajectory datasets were collected                          | `Ammourah2025`     | [October 19 briefing][oct19], follow-up reading   |
| Are the speed-crash models applicable for low speeds?                     | `Ambros2025`       | Low-speed speed-change model                      |
| Heterogeneity of 30 km/h speed interventions                              | `Ambros2026`       | Low-speed speed-change model                      |
| Crowdsourced enforcement alerts and spot speeds at the alert site         | `Anderson2026`     | [October 26 briefing][oct26], Anderson section    |
| Speed-limit compliance in San Francisco and Phoenix                       | `Campolettano2025` | Campolettano section                              |
| Dynamic benchmarks: spatial and temporal alignment                        | `Chen2025`         | Benchmark-alignment family                        |
| Human followers behind automated leaders                                  | `Chu2026`          | [October 19 briefing][oct19], Chu section         |
| Visual distraction and speeding                                           | `Chun2026`         | Not adopted list                                  |
| Updated aggregate and individual speed-safety estimates                   | `Elvik2019`        | Low-speed speed-change model                      |
| Residential speeding from connected-vehicle data                          | `Feng2026`         | Feng section                                      |
| Young novice driver speed and headway at signalised intersections         | `Howell2026`       | Not adopted list                                  |
| Medium and tall hood leading edges and pedestrian torso injuries          | `Hu2026`           | Sources checked, IIHS pedestrians row             |
| Impact speed and pedestrian fatality: systematic review and meta-analysis | `Hussain2019`      | Monfort and Mueller section                       |
| ADS crash-type composition against police-reported human crashes          | `Jang2026`         | [November 2 briefing][nov02], Jang section        |
| Alternative explanations for shorter headways behind automated vehicles   | `Jiao2024`         | [October 19 briefing][oct19], follow-up reading   |
| Injury severity and mean travel speed at the crash site                   | `Kroyer2015`       | [October 19 briefing][oct19], follow-up reading   |
| Waymo crash types at 56.7 million miles                                   | `Kusano2025`       | Benchmark-alignment family; sources checked       |
| Time of day and day of week in Waymo and human crash rates                | `Kusano2026`       | Benchmark-alignment family; sources checked       |
| Micro-level behavioural conflict framework                                | `Laureshyn2010`    | Older work; PRISA angle convention                |
| Lower urban speed limits and pedestrian accident patients                 | `Lee2025`          | Not adopted list                                  |
| Observed headway on urban streets                                         | `Michael2000`      | [October 19 briefing][oct19], follow-up reading   |
| Modern US pedestrian injury curve with front-end height                   | `Monfort2025`      | Monfort and Mueller section; also weekly briefing |
| Checking vehicle trajectory accuracy (NGSIM)                              | `Punzo2011`        | [October 19 briefing][oct19], follow-up reading   |
| Pedestrian fatality risk as a function of car impact speed                | `Rosen2009`        | Monfort and Mueller section                       |
| Review of pedestrian fatality-risk curves and their sampling bias         | `Rosen2011`        | [October 19 briefing][oct19], follow-up reading   |
| Surrogate safety measures from roadside sensing, structured review        | `Salah2026`        | [November 9 briefing][nov09], Salah section       |
| From Stoplights to On-Ramps                                               | `Scanlon2026a`     | Benchmark-alignment family; sources checked       |
| High-resolution urban fatal crash-rate benchmarks                         | `Scanlon2026b`     | Previously reviewed work; weekly sources checked  |
| Impact speed and a pedestrian's risk of severe injury or death            | `Tefft2013`        | Monfort and Mueller section; also weekly briefing |
| Probe (floating-car) speeds against fixed radar                           | `Torrisi2026`      | [October 19 briefing][oct19], follow-up reading   |
| Review of city-wide 30 km/h speed-limit benefits                          | `Yannis2024`       | Sources checked; superseded synthesis             |
| Percentile travel speeds in pedestrian injury curves, Palermo             | `Yasir2026`        | [October 19 briefing][oct19], Palermo section     |

### Reports and benchmark studies

| Source mention                                                       | BibTeX key          | Source                                           |
| -------------------------------------------------------------------- | ------------------- | ------------------------------------------------ |
| Economic and societal impact of motor-vehicle crashes, 2019, revised | `Blincoe2023`       | Valgo's white paper section                      |
| LiDAR vulnerable-road-user detection TechBrief, FHWA-HRT-25-007      | `Calvo2024`         | Sources checked; To fetch                        |
| Advanced infrastructure detection, FHWA-HRT-24-175                   | `Calvo2025`         | Sources checked; To fetch                        |
| Safe System fatal-case attribution, IRC-26-75                        | `Campolettano2026`  | Not adopted list                                 |
| National Survey of Speeding Attitudes and Behaviors, DOT HS 813 594  | `Cosby2024`         | Questionnaires section; sources checked          |
| ERSO speed and speeding thematic report                              | `ERSOSpeed2025`     | Low-speed speed-change model                     |
| Trendline report on KPI Speed                                        | `Folla2025`         | To fetch; previously named without a URL         |
| Human Crash Baselines for Robotaxis and Robotrucks                   | `Katz2026`          | Valgo's white paper section                      |
| CCNY sensing and AI/ML final report                                  | `Li2026b`           | PRISA and New York auditing; ROSA P 91974        |
| Speeding: 2024 Data, DOT HS 813 823                                  | `NHTSASpeeding2026` | Questionnaires section; sources checked          |
| Reconstructing Sober Driving Baselines                               | `Scanlon2026c`      | Previously reviewed work; weekly sources checked |
| San Francisco speed safety camera 18-month report                    | `SFMTA2026`         | [October 26 briefing][oct26], SFMTA section      |
| AAA Foundation attitudes toward speeding                             | `Steinbach2026`     | Previously reviewed work; weekly sources checked |
| Rise of the machines: automated vehicles and human drivers           | `Teoh2026`          | Teoh section                                     |
| 2025 Traffic Safety Culture Index                                    | `Zhang2026a`        | Questionnaires section; also weekly briefing     |

## References added from source reviews

The [LiDAR-Processing-V2 review][lpv2] names the published methods that repository implements,
read from its code; the papers' texts were not read for the review and the entries say so.
After these five, "LiDAR processing and detection" stands at its cap of 10 (not over, so no
prune or raise), "Geometry and shape fitting" at 27 of 30, and "Foundational algorithms" at 11
of 15.

| Source mention                                              | BibTeX key        | Source document                    |
| ----------------------------------------------------------- | ----------------- | ---------------------------------- |
| Jump-convolution-process ground segmentation (RECM and JCP) | `Shen2021JCP`     | [LiDAR-Processing-V2 review][lpv2] |
| Curved-voxel clustering                                     | `Park2019CVC`     | [LiDAR-Processing-V2 review][lpv2] |
| Rotating calipers over antipodal pairs                      | `Toussaint1983`   | [LiDAR-Processing-V2 review][lpv2] |
| Andrew's monotone chain convex hull                         | `Andrew1979`      | [LiDAR-Processing-V2 review][lpv2] |
| Dynamic radius outlier removal (DROR)                       | `Charron2018DROR` | [LiDAR-Processing-V2 review][lpv2] |

## Existing entries checked

Every explicit BibTeX key in the data documents resolves in the bibliography. This includes the
active background, ground-plane, clustering, classification, and tracking maths; the
velocity-coherent and ground-plane proposals; the facet-registration review; and the paper
implementation gap analysis. The two narrative citations in the visibility-aware review map to
`Bonnabel2016` and `Hatleskog2024`, and its single-object tracker maps to `Pang2021`.

The geometry-coherent tracking proposal now names `BarShalom1988a`, `Jolliffe2002`,
`Fischler1981`, `Zhang2017`, and `Held2016`. Its L-shape citation used a different title;
the reference now gives Zhang, Xu, Dong, and Dolan's _Efficient L-Shape Fitting for Vehicle
Detection Using Laser Scanners_. The gap analysis uses `Milan2016MOTBenchmark` for
the MOT16 benchmark paper.

The gap analysis read the full IROS AB3DMOT paper, arXiv 1907.03961, now held as `Weng2020b`.
The existing `Weng2020` key remains the distinct ECCV workshop extended abstract, arXiv
2008.08063. The existing `Lim2021` entry now gives Patchwork's published title and arXiv
identifier; its earlier title ended with "with Tilted LiDAR", which is not the title of the
paper at its DOI. Six existing entries also gained explicit arXiv fields so the downloader
can resolve the preprints already cited in the source documents.

The weekly briefing calls the fatal-rate work a Kusano paper. The identified title has Scanlon
as its first author, so its key is `Scanlon2026b`. The SOBER preprint remains `Scanlon2026c`;
acceptance alone does not supply a journal volume, page range, or DOI. Publication dates in the
bibliography follow the primary records: for example, FHWA-HRT-25-007 was published in December
2024 even though it surfaced in the later briefing. These corrections do not change the
briefings' historical findings.

## Research and plan citation follow-up

The follow-up audits all eight research notes and 160 non-symlink plan documents, including
identifier links, reference lists, and author-and-year mentions. The 36 graduated plan aliases also
pass identifier coverage at their canonical targets. It adds 34 missing works, bringing
the bibliography to 207 entries. Existing entries cover the remaining identifiable paper mentions;
for example the human–AV note's related primary study is `Chu2026`, not another entry for its
review. The two generic PET mentions in the scope-boundary section remain unresolved.

Bibliographic identities were checked against the linked publisher, arXiv, proceedings, author,
or institutional records. This is an identity audit, not a full-methods review or validation of
reported effect sizes. The research notes retain their full-text verification questions and
research-only status. Fu and Sayed's DRAC threshold paper was incorrectly attributed to Zheng and
Sayed in the behaviour plan; its publisher record supplies the corrected authors. The inD entry
uses the published 2020 paper and retains its 2019 arXiv identifier in the same entry. Finley2023
is the March 2023 Task 1 literature review cited by the AAA report, not the separate 2024 final
report with a fourth author.

The November 5, 2026 update adds `Wu2026` (208 total entries). The speed/conflict/crash benchmark section grows from 47 to 48 entries, within its cap of 50; no budget change is needed. Its online publication is in October 2026, despite assignment to the January 2027 journal volume. The indexed abstract supports the causal-validation framework but does not establish a numeric hard-braking threshold or a successful causal-surrogacy verdict.

The November 12 synthesis adds `Shangguan2026` (212 bibliography entries at this revision). The speed/conflict/crash section is now 50/50 against its existing cap; `Salah2026`, `Concas2026`, `Taheri2026`, `Wu2026` and `Nasri2026` were already registered. The Shangguan abstract supports a simulator-specific state-transition experiment, not a roadside accuracy benchmark or a change to shipping metric thresholds.

The weekend oracle response adds `Fazekas2017` for the constant-leader-speed and reaction-time
assumptions behind longitudinal required deceleration. The speed/conflict/crash cap increases
from 50 to 51 to retain this primary modelling source alongside the existing empirical and
threshold studies; it is not a duplicate or a replacement for them. The publisher's full text
was consulted for those assumptions. No threshold, reported performance or field-validation
claim from the paper is adopted. Integrating the separate SRAC bibliography update retains
its two additional sources and this source, so the combined section cap is 53 rather than
choosing either branch's earlier cap of 51 or 52.

| BibTeX key               | Mention that requires the entry                                                                                                 | Identity record                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Fazekas2017`            | [Weekend oracle response](../../../research/lidar-weekend-facets-headway-drac-oracle-response.md#q2-drac-can-use-cv-velocities) | [Primary record](https://onlinelibrary.wiley.com/doi/10.1155/2017/8376572)                                                                           |
| `Wu2026`                 | [Causal-surrogate validation](../../../research/2026-11-05-causal-surrogate-validation.md)                                      | [Primary record](https://pubmed.ncbi.nlm.nih.gov/42858486/)                                                                                          |
| `Shangguan2026`          | [Driving-state/distribution synthesis](../../../research/2026-11-12-driving-behaviour-distributions.md)                         | [Primary record](https://pubmed.ncbi.nlm.nih.gov/42962436/)                                                                                          |
| `Concas2026`             | [Approach stability](../../../research/2026-10-29-approach-stability-and-ttc.md)                                                | [Primary record](https://doi.org/10.1016/j.trf.2026.103812)                                                                                          |
| `Taheri2026`             | [Approach stability](../../../research/2026-10-29-approach-stability-and-ttc.md)                                                | [Primary record](https://doi.org/10.1016/j.aap.2026.108835)                                                                                          |
| `Nasri2026`              | [DRAC/TTC/PET note](../../../research/2026-10-22/drac-and-conflict-metrics.md)                                                  | [Primary record](https://pubmed.ncbi.nlm.nih.gov/42297506/)                                                                                          |
| `Luo2026`                | [FutureRisk note](../../../research/2026-10-22/futurerisk.md)                                                                   | [Primary record](https://arxiv.org/abs/2610.17806)                                                                                                   |
| `Mironenko2026`          | [Human–AV note](../../../research/2026-10-22/human-av-interactions.md)                                                          | [Primary record](https://doi.org/10.1186/s12544-026-00851-z)                                                                                         |
| `Jin2026`                | [Korean event note](../../../research/2026-10-22/korean-event-taxonomy.md)                                                      | [Primary record](https://www.jkst.or.kr/articles/article/v7xW/)                                                                                      |
| `Ali2026`                | [Lane-keeping note](../../../research/2026-10-22/lane-keeping-naturalistic.md)                                                  | [Primary record](https://doi.org/10.4271/09-14-01-0022)                                                                                              |
| `Shaer2026`              | [Minnesota note](../../../research/2026-10-22/minnesota-roadside-thresholds.md)                                                 | [Primary record](https://doi.org/10.1080/19439962.2025.2608002)                                                                                      |
| `Verster2011`            | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://pmc.ncbi.nlm.nih.gov/articles/PMC3100218/)                                                                                  |
| `Verster2014`            | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://doi.org/10.1002/hup.2406)                                                                                                   |
| `Fu2021`                 | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.sciencedirect.com/science/article/pii/S0001457521000828)                                                                |
| `Richard2020`            | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://pubmed.ncbi.nlm.nih.gov/32563403/)                                                                                          |
| `Claros2024`             | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.sciencedirect.com/science/article/pii/S1369847824000512)                                                                |
| `Herrera2020`            | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.sciencedirect.com/science/article/pii/S2590198220300841)                                                                |
| `Moll2021`               | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.sciencedirect.com/science/article/pii/S0001457521003481)                                                                |
| `Dingus2016`             | [Crash-data plan](../../../plans/platform-crash-data-integration-plan.md#sources-checked)                                       | [Primary record](https://doi.org/10.1073/pnas.1513271113)                                                                                            |
| `Krajewski2018`          | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://arxiv.org/abs/1810.05642)                                                                                                   |
| `Bock2020`               | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://arxiv.org/abs/1911.07602)                                                                                                   |
| `Krajewski2020`          | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://doi.org/10.1109/ITSC45102.2020.9294728)                                                                                     |
| `Breuer2020`             | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://arxiv.org/abs/2007.08463)                                                                                                   |
| `Farahmand2011`          | [Observation-log plan](../../../plans/lidar-cluster-observation-log-and-async-tracking-plan.md)                                 | [Primary record](https://arxiv.org/abs/1104.5286)                                                                                                    |
| `Cellina2026`            | [Physical-reference plan](../../../plans/lidar-physical-reference-review-plan.md#proposed-external-reference-rtk-probe-vehicle) | [Primary record](https://arxiv.org/abs/2608.26669)                                                                                                   |
| `Mildenhall2020`         | [Radiance-field review](../../../plans/lidar-radiance-field-scene-model-review.md#external-references)                          | [Primary record](https://www.matthewtancik.com/nerf)                                                                                                 |
| `Kerbl2023`              | [Radiance-field review](../../../plans/lidar-radiance-field-scene-model-review.md#external-references)                          | [Primary record](https://doi.org/10.1145/3592433)                                                                                                    |
| `Newcombe2011`           | [Radiance-field review](../../../plans/lidar-radiance-field-scene-model-review.md#external-references)                          | [Primary record](https://www.microsoft.com/en-us/research/publication/kinectfusion-real-time-dense-surface-mapping-tracking/)                        |
| `Tao2023`                | [Radiance-field review](../../../plans/lidar-radiance-field-scene-model-review.md#external-references)                          | [Primary record](https://arxiv.org/abs/2304.10406)                                                                                                   |
| `Pumarola2021`           | [Radiance-field review](../../../plans/lidar-radiance-field-scene-model-review.md#external-references)                          | [Primary record](https://openaccess.thecvf.com/content/CVPR2021/html/Pumarola_D-NeRF_Neural_Radiance_Fields_for_Dynamic_Scenes_CVPR_2021_paper.html) |
| `Behley2018`             | [Radiance-field review](../../../plans/lidar-radiance-field-scene-model-review.md#external-references)                          | [Primary record](https://jbehley.github.io/projects/surfel_mapping/index.html)                                                                       |
| `FHWASSAM2008Brief`      | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.fhwa.dot.gov/publications/research/safety/08049/)                                                                       |
| `FHWASSAM2008Manual`     | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.fhwa.dot.gov/publications/research/safety/08050/)                                                                       |
| `FHWASSAM2008Validation` | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.fhwa.dot.gov/publications/research/safety/08051/)                                                                       |
| `Dingus2006`             | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://www.nhtsa.gov/sites/nhtsa.gov/files/100carmain.pdf)                                                                         |
| `NHTSASpeeding2020`      | [Behaviour plan](../../../plans/lidar-behaviour-analytics-plan.md#16-references)                                                | [Primary record](https://rosap.ntl.bts.gov/view/dot/44242/dot_44242_DS1.pdf)                                                                         |
| `Finley2023`             | [Attitudes plan](../../../plans/platform-speeding-attitudes-and-aggressive-driving-plan.md)                                     | [Primary record](https://www.mdt.mt.gov/other/webdata/external/research/docs/research_proj/tsc/AGGRESSIVE-DRIVING/Task-1.pdf)                        |

**Budget disposition:** raise the speed/conflict section cap from 35 to 50 because the audit
registers 16 already-cited behaviour, threshold, and intervention works (46 entries total).
Raise research reports from 20 to 25 to register the distinct SSAM documents, naturalistic-driving
reports, and cited Finley task report (22 total). No cited work is pruned. The other additions fit
the existing caps: scene understanding reaches 15/15, standards/datasets 10/10, motion models 5/10,
and roadside perception 21/25.

`make check-citation-coverage` now checks DOI/arXiv mentions across these directories and their
explicit References keys. It recognises published/preprint aliases and versioned arXiv URLs;
author-only identity still requires this audit. The bibliography budget remains advisory by
default, with its existing strict mode available for this audit.

## Unresolved mentions and scope boundary

The weekly briefing's sources table names only "Post-encroachment time threshold studies
(Springer 2026, ScienceDirect midblock)". Neither mention supplies an author, title, DOI, or URL.
They remain **unresolved**: no BibTeX entry is invented for either. A title or stable link is
needed to close those two references.

The [fixed-sensor briefing][fixed] cites an active FMCSA project, a vendor announcement, and a
sponsored trade article, and records that no findings or final report were published. Those
are not papers. News releases, product pages, software release notices, general guidance pages,
performance specifications, and ongoing project listings elsewhere in the briefings are also
outside this paper-and-report inventory. Their links remain in the original documents.
References inside the external papers themselves are outside the audit's scope.

[semantics]: ../../../../data/maths/proposals/20260905-unified-scene-semantic-classification-maths.md#references
[gap]: ../../../../data/maths/paper-implementation-gap-analysis.md
[survey]: ../../../../data/experiments/try/survey-walk-geometry-gain.md
[long-brief]: research-briefing-2025-01-to-2026-10.md
[weekly]: research-briefing-2026-10-10.md
[oct19]: research-briefing-2026-10-19.md
[oct26]: research-briefing-2026-10-26.md
[nov02]: research-briefing-2026-11-02.md
[nov09]: research-briefing-2026-11-09.md
[fixed]: fixed-sensor-research-briefing-2026-10-09.md
[lpv2]: ../lidar-processing-v2-segmentation-review.md
