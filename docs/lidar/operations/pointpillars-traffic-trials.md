# Would PointPillars improve roadside traffic measurements?

The native tracker matched 90.0% of reviewed Kirkham instants. A pretrained KITTI
PointPillars replacement matched 48.9% and increased speed changes on shared observations.
Keep native detections and test learned class evidence separately.

- **Status:** [Offline pilot measured](#pointpillars-result-on-kirkham). Production defaults are unchanged.
- **Experiments:** [Kirkham controls](../../../data/experiments/l4clus/l4clus0013.md) and [detector comparison](../../../data/experiments/l4clus/l4clus0014.md).
- **Scope:** Single fixed Pandar40P first. Motion and simultaneous sensors require separate evidence.

## PointPillars result on Kirkham

**Keep A for tracking.** On this capture, replacing native detections with the unadapted
KITTI model (D) lost 1,040 reviewed instants that A matched and gained 24 that A missed.
It also increased the size of speed changes on the same observations. The next useful
test is to hold A's tracks fixed and ask if class scores help on ambiguous slow cars.

### Tracking and recognition

Both branches processed 61 warm-up and 771 scored rotations. The same 19 reviewed
objects, ignore policy, footprint gate and clock apply throughout. A match requires
a confirmed **observed** track. A missed match includes detector, confirmation,
association and position failures. These figures measure the resulting tracks.

| Measure                                      |            A · Native |      D · PointPillars |
| -------------------------------------------- | --------------------: | --------------------: |
| Matched reviewed instants                    | 2,225 / 2,472 (90.0%) | 1,209 / 2,472 (48.9%) |
| Missed reviewed instants                     |                   247 |                 1,263 |
| HOTA                                         |                0.4362 |                0.2508 |
| IDF1                                         |                0.4827 |                0.1615 |
| Identity switches                            |                     6 |                     8 |
| Fragmentations                               |                    30 |                    37 |
| Mean matched XY distance (m)                 |                 1.077 |                 1.115 |
| Observed track IDs / rows                    |            81 / 6,616 |           63 / 11,936 |
| Ignored / unmatched rows                     |           408 / 3,983 |           771 / 9,956 |
| RMS heading change (degrees)                 |                 51.88 |                 36.44 |
| RMS speed step, all qualifying updates (m/s) |                0.1422 |                0.0898 |
| Qualifying speed steps                       |                 6,535 |                11,887 |

On selected foreground labels, the extra stationary objects visible to D are a major
confounder. The unmatched rows include unreviewed detections. Do not read them as
verified false positives or treat these HOTA and IDF1 values as full-scene scores.
The reviewed matches themselves show a substantial loss even without penalising extras.

| Reviewed class | Instants | A matched | D matched | Both | D top class on its matches |
| -------------- | -------: | --------: | --------: | ---: | -------------------------- |
| Car            |    1,145 |     1,068 |       956 |  945 | 955 car, 1 pedestrian      |
| Truck          |      990 |       922 |       167 |  167 | 167 car                    |
| Bus            |       52 |        37 |         0 |    0 | No matches                 |
| Pedestrian     |      285 |       198 |        86 |   73 | 86 pedestrian              |

Of the 24 additional matches, 11 were car instants and 13 pedestrian instants.
The 955 car labels on 956 matched car instants are **conditional agreement**.
Those rows can repeat the same car many times. The model also called every matched
truck a car and missed 189 car instants. This does not establish car precision or an
L6 improvement. Keep an explicit unknown class and review truck confusions before
trying any change to published labels.

### Why pooled jitter gives the wrong answer here

D reduced the all-update RMS speed step by 36.9%. The population changed substantially.
Of the observed rows, 9,225 of 11,936 (77.3%) in D were below 0.5 m/s, compared with
1,392 of 6,616 (21.0%) in A. These are filtered speeds. They cannot distinguish a
parked car from a stopped queue or slow clutter.

The [paired check](../../../cmd/tools/lidar-pillars/paired.go) uses the same scored
correspondences as the tracking metrics. Keep a step only when the same reviewed object
matched in both arms at two adjacent rotations and each tracker kept its own ID.
Take the magnitude of each velocity, difference successive speeds and report RMS and
the sorted absolute step at zero-based index floor(0.95 × count). All values are m/s.

| Common transitions | Steps |  A RMS |  D RMS |  A p95 |  D p95 |
| ------------------ | ----: | -----: | -----: | -----: | -----: |
| All                | 1,130 | 0.1247 | 0.1465 | 0.2159 | 0.2510 |
| Car                |   924 | 0.1309 | 0.1554 | 0.2218 | 0.2506 |
| Truck              |   146 | 0.1033 | 0.1093 | 0.1435 | 0.2714 |
| Pedestrian         |    60 | 0.0572 | 0.0568 | 0.2163 | 0.1085 |

D's RMS **increased 17.5%** on common transitions. There were no paired bus steps.
This comparison excludes many difficult instants and includes real acceleration.
It is a steadiness diagnostic, with no guarantee of accuracy or statistical independence.

### Speed against the three anchor spans

The [anchor rule](#independent-anchor-checks) requires a nearby track at half the
reviewed fits. A qualified at every fit. D qualified for just the car.

| Span          | Reference ± bound (m/s) | A mean |    D mean | D fits with nearby track | D rows in span |
| ------------- | ----------------------: | -----: | --------: | -----------------------: | -------------: |
| Truck 1 rear  |           6.476 ± 0.554 |  5.707 | Unmatched |                    0 / 9 |              — |
| Car centre    |           4.500 ± 0.426 |  4.211 |     4.604 |                    7 / 7 |        16 / 19 |
| Truck 2 front |           7.151 ± 0.402 |  6.285 | Unmatched |                    2 / 6 |              — |

Both car tracks reached both endpoints. Their displacement speeds were 4.277 and
4.606 m/s respectively. On the 16 shared rows the means were 4.223 and 4.604 m/s.
The 12 adjacent shared steps had RMS 0.0268 and 0.0878 m/s. The car's mean moved
closer to the reference, both means lay within its bound and its steps grew larger.
An average over only the surviving car would hide the loss of both truck checks.

### Processing cost and provenance

- The scored rotations held 53,177,583 returns. 46,136,919 fell inside the crops and
  33,065,618 entered the encoder. Of 7,034,936 occupied pillars across all views,
  185,974 exceeded 32 returns. The busiest single view occupied 6,718 pillars. The
  40,000-pillar cap never bound. Every scored rotation produced proposals, 12,694 in
  total, at most 23 in one rotation. Each box contained at least one return.
- On a shared Linux amd64 AMD EPYC 9V74 VM with a four-CPU quota, 16 GiB memory,
  three Torch threads and no GPU, the two views together took **2.063 s median,
  3.238 s p95** per scored rotation. Total worker time was 1,687.7 s for 77.0 s of
  capture. Timing includes sector preparation, encoding, inference, decoding,
  suppression and support counting. It excludes file I/O, PCAP decoding and tracking.
  Other tests shared the host. No rotation met 100 ms. This run cannot establish
  dedicated hardware throughput or Raspberry Pi cost.
- [Implementation](https://github.com/banshee-data/velocity.report/commit/1cc1c5b7ef28791caa88923ea608816342e0e900),
  build `0.5.1-pre53`, Python 3.12.14, PyTorch 2.9.1+cpu, torch-pointcloud 0.0.23,
  torch-geometric 2.8.0, safetensors 0.7.0 and NumPy 2.5.5. Recipe SHA-256
  `69d289b8baf0003181ec76ed400e343f9ffad1709a77d964cf15410e7c71e533`.
  Checkpoint SHA-256 `053113b0c99a36191f9eccc8ceade76856ec7b39d4e374bc3737d501c67debb6`.
  Local prediction file SHA-256
  `0493c8a1198aee3a6a89aa3f9f732ecbfd688f90446c334a7964468448081e79`
  identifies this run and includes wall timings.
- The first export used the working tree based on `80521541`. Re-exporting from the
  committed build reproduced all 832 XYZI payloads, index rows and native tracking
  baseline byte for byte. All 6,616 native frame and creation-sequence keys and
  float32 XY and velocity components matched the earlier control's SQLite estimates.
  A reproduced its original per-frame scores exactly.
- Scoring the same cache against both exports gave byte-identical track CSVs and
  anchor results. Only the export build stamp differed in the summaries. A second
  inference on rotations 0, 61, 333, 491 and 831 reproduced all boxes, scores, support
  counts and pillar statistics exactly. This spot check covers five rotations.
  The complete prediction pass ran once. No parameters were tuned on these measurements.

## Where the gains could come from

| Traffic problem                                                 | Expected leverage                                                                                                           | What would demonstrate it                                                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A slow car looks short from one side and ends as `dynamic`      | Highest priority. Shape and scene context can give L6 evidence independently of speed.                                      | More correctly classified slow vehicles at fixed precision, without relabelling people as cars.                      |
| A lorry produces several clusters, or two queued cars share one | A whole-object proposal may join parts or separate neighbours. Suppression of overlapping boxes can also erase a neighbour. | Fewer splits, duplicate tracks and shared IDs on reviewed passages at equal or better recall.                        |
| A changing visible face moves the mean of the returns           | A consistent estimated body centre could steady L5. Sparse scans can instead make the predicted centre jump.                | Lower along-path position residuals **and** speed jitter on the same passages, with accurate stops and acceleration. |
| A stationary queue disappears into the background               | A full rotation still contains stopped vehicles. It also contains parked vehicles.                                          | Longer observed queue coverage, no additional moving passages attributed to parked cars.                             |
| Shake, bad timing, long coasts or filter lag                    | Little direct leverage. One scan supplies neither sensor motion nor a velocity history.                                     | Diagnose the clock, pose, support and response of the filter separately.                                             |

The next step is to review the 24 additional matches and the losses on trucks.
Even an offline detector can nominate difficult frames for human review, or suggest an
explainable feature such as persistence of a long side. Keep proposals separate from reviewed
labels. A smaller class-only model on existing track features would cost less if recognition
is the sole gain.

## What the current pipeline actually measures

```mermaid
flowchart TD
    F["L1 and L2 · timed Pandar returns per rotation"] --> G["L3 · background and foreground mask"]
    G --> D["L4 · height band, XY DBSCAN, visible support"]
    F -. offline full scan .-> P["PointPillars · boxes and class scores"]
    D --> O["Frozen L4 observations"]
    O --> T["L5 · assignment, filter and box model"]
    T --> C["L6 · rules on track history"]
    T --> S["Velocity and support by capture time"]
    T -->|Track guard| G
    P -. compare proposals .-> O
    P -. compare labels on fixed tracks .-> C
    S --> R["L8 · passage and following measures"]
    C --> R
```

The [callback](../../../internal/lidar/pipeline/tracking_pipeline.go) transforms the
extracted foreground with identity pose for a fixed scanner. The
[current settings](../../../config/tuning.defaults.json) select the polar background model
with foreground refinement, the −2.8 to +1.5 m height band and XY DBSCAN with a 1 m
neighbourhood, eight-point core threshold and 8,000-point input cap. The
[cluster position](../../../internal/lidar/l4perception/cluster.go) is the XY mean of
the sampled cluster returns. It can move from the front towards the flank as a car passes.

L5 uses Student-t association costs, Hungarian assignment and a constant-velocity Kalman
filter. Its [update](../../../internal/lidar/l5tracks/tracking_update.go) computes speed as
the magnitude of the filtered velocity. The [published box](../../../internal/lidar/l5tracks/published_box.go)
can move relative to that state. A steadier drawing alone says little about speed.
The [L6 rules](../../../internal/lidar/l6objects/classification.go) use track features,
starting at five observations by default, with periodic reclassification. Truck and
motorcyclist branches are disabled. A car/pedestrian/cyclist checkpoint cannot resolve
those missing classes either.

Two earlier results set the priorities.

- In the [Marina audit](marina-grandma-track-defect-audit.md), 171 of 4,966 eligible triples
  crossed 0.25 m of published box jitter while only 11 crossed it in filter position.
  A box-only change deserves its own test.
- In a [23-site following study](following-class-release-corpus-2026-10.md), relaxing the
  car rule recovered little usable exposure. Of 1,367 vehicle-sized tracks ending as
  `dynamic`, 957 failed the mean size test. That size screen was a proxy. Counting every
  reclassified track as a recovered vehicle would reward false positives.

## Kirkham controls

The development replay asks how much speed and identity already move when we change just
one part of the existing system. The [experiment directory](../../../config/experiments/README.md)
contains all four complete parameter sets.

| Arm | Tuning file                                                                                    | Fingerprint    | Valid comparison                                            |
| --- | ---------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------- |
| A   | [association-student-t-only.json](../../../config/experiments/association-student-t-only.json) | `0cf5a46d7b9f` | Current defaults. Compare all future learned arms to A.     |
| P   | [weekend-following-baseline.json](../../../config/experiments/weekend-following-baseline.json) | `ab0c4035780d` | Mean, previous association cost. P to A isolates Student-t. |
| M   | [foreground-refine.json](../../../config/experiments/foreground-refine.json)                   | `42e3a582b803` | P with medoid in place of mean.                             |
| J   | [motion-fragment-join.json](../../../config/experiments/motion-fragment-join.json)             | `719d291ed197` | P with motion-supported fragment joining.                   |

The older M and J files also omit the current association block. Comparing either directly
to A would confound two changes. All contrasts include the closed-loop effects of the L5
track guard on later foreground. The [frozen-split study](d2-frozen-split-bias-baseline-2026-11.md)
saw observation counts diverge even when only the L5 position model changed.

### Tracking and jitter

Every arm processed 832 rotations, retained 61 for warm-up and recorded 771. All four
reported settled at the scoring boundary. The recorded frame IDs and nanosecond timestamps
matched exactly across arms. Each repeated its tracking baseline byte for byte. The
[default measurement mode](../../../internal/lidar/l5tracks/measurement.go) is named
`medoid_v0` in the replay manifest even when it passes the cluster's mean through.
`lidar_track_estimates.measurement_source` confirmed `cluster_mean_v1` for all A, P and J
estimates and `medoid_v0` for M.

| Arm |   HOTA |   IDF1 | ID switches | Fragmentations | Misses / 2,472 | Unmatched predictions | RMS speed step (m/s) | Step samples |
| --- | -----: | -----: | ----------: | -------------: | -------------: | --------------------: | -------------------: | -----------: |
| A   | 0.4362 | 0.4827 |           6 |             30 |            247 |                 3,983 |               0.1422 |        6,535 |
| P   | 0.4284 | 0.4728 |          90 |             46 |            265 |                 3,967 |               0.1398 |        6,507 |
| M   | 0.4103 | 0.4511 |         116 |             48 |            294 |                 3,991 |               0.1553 |        6,489 |
| J   | 0.4307 | 0.4804 |          89 |             42 |            262 |                 3,952 |               0.1378 |        6,501 |

The [per-frame evaluation](per-frame-evaluation.md) scored 2,472 reviewed object instants
over 19 objects in one episode, comprising 11 cars, three trucks, one bus and four
pedestrians. The labels cover selected objects in the original foreground. Unmatched
predictions are an upper bound on false positives. Full-scene recall remains unknown. The
[steadiness measure](../../../internal/lidar/l5tracks/steadiness.go) is the pooled root
mean square of successive filtered speed changes for tracks confirmed at update entry,
including tracks that later ended. It includes real acceleration and reacquisitions.
It spans a different population from the labelled instants.

P to A removed 84 switches on this clip but raised RMS speed step by 0.0024 m/s.
P to M made both figures worse. P to J gave the lowest step size while leaving 89
switches. Selecting the smallest jitter alone would pick J over A.

The [object bootstrap](../../../internal/lidar/perframeeval/bootstrap.go) estimates
sensitivity to which objects were reviewed. It assigns each hypothesis track to at
most one object, drops tracks attributed to none and resamples 19 objects with
replacement. Its scores therefore use a different population from the full table.
The intervals below give the 5th to 95th percentiles of paired changes relative to P.
Interactions within this one episode limit their interpretation.

| Change    | HOTA               | IDF1               | ID switches | Fragmentations |
| --------- | ------------------ | ------------------ | ----------- | -------------- |
| A minus P | +0.0022 to +0.0219 | +0.0032 to +0.0330 | −226 to −2  | −42 to −2      |
| M minus P | −0.0453 to +0.0073 | −0.0774 to +0.0149 | +6 to +53   | −6 to +12      |
| J minus P | −0.0011 to +0.0040 | +0.0004 to +0.0182 | −3 to 0     | −12 to 0       |

The identity improvements from P to A retained their sign across those intervals.
The gain is concentrated. Scoring truck 2 alone with its attributed tracks gave 77
switches in P and five in A. Review the remaining truck splits before spending the
inference budget on easy, isolated cars. These results cannot predict a PointPillars
effect or its transfer to another site.

### Independent anchor checks

Each row compares the speed between two fits of the same body anchor with the mean of
the matched track's instantaneous speeds over that span. All values are in m/s.
The last column instead uses the displacement of A's filtered positions between the
same endpoints divided by elapsed time.

| Reviewed anchor               | Duration | Fits / speed rows | Reference ± bound |     A |     P |     M |     J | A displacement |
| ----------------------------- | -------: | ----------------: | ----------------: | ----: | ----: | ----: | ----: | -------------: |
| Truck 1 rear, `obj_35c661db`  |   3.00 s |            9 / 31 |     6.476 ± 0.554 | 5.707 | 5.705 | 5.719 | 5.705 |          6.396 |
| Car centre, `obj_8c728991`    |   1.80 s |            7 / 19 |     4.500 ± 0.426 | 4.211 | 4.211 | 4.184 | 4.212 |          4.277 |
| Truck 2 front, `obj_8e829a06` |   1.80 s |            6 / 19 |     7.151 ± 0.402 | 6.285 | 6.286 | 6.369 | 6.286 |          6.739 |

For each arm and object, the same local track won the nearest-track vote at every
reviewed keyframe and both endpoint timestamps matched exactly. In each arm the
`lidar_tracks.object_class` saved for those local IDs was `car`, `dynamic`, `car` in
table order. These are stored track labels, potentially using observations outside
the span. They give three cases to inspect and no population estimate of recognition.

The same 69 frame times were present in each arm across the three spans. Each
`lidar_track_observations.speed_mps` matched the magnitude of its row velocity within
0.000001 m/s. The following check takes the square root of the mean squared difference
of consecutive row speeds within each span, ordered by `frame_unix_nanos`.

| RMS speed step (m/s) | Steps |      A |      P |      M |      J |
| -------------------- | ----: | -----: | -----: | -----: | -----: |
| Truck 1              |    30 | 0.1146 | 0.1136 | 0.1466 | 0.1138 |
| Car                  |    18 | 0.0279 | 0.0279 | 0.0723 | 0.0279 |
| Truck 2              |    18 | 0.0966 | 0.0946 | 0.1027 | 0.0950 |

Moving from the medoid to the mean reduced these steps on all three spans. For truck 2
the mean nevertheless moved the average speed further below the reference. Truck 1's
filtered speed in A rose from 3.83 to 6.74 m/s. Penalising every change as jitter could
reward a filter that takes too long to respond.

All four car means were inside the reference bound. Both truck means were low in
every arm. A's displacement is closer for both trucks, though truck 2 still misses
its bound by about 0.010 m/s. These short spans cannot separate a changing visible
face, filter response, acceleration and reference uncertainty. Test a better centre
against the same filter, and test filter response separately on fixed observations
before attributing the truck errors to detection.

## Reproducing the screen

- Build `make build-experiment-tools` at `65f9e60aa25436c248ab8bea174708fd12d1957c`.
  The stamped replay is `0.5.1-pre53`, Linux amd64, Go 1.27.4 with libpcap. Concurrent
  runs shared storage and CPU. These runs supply no deployment timing.
- Verify the [Kirk corpus](../../../data/experiments/corpora/kirk-labelled-corpus.json)
  and [index](../../../data/experiments/corpora/kirk-labelled-site-index.json) against
  `kirk0.pcapng` (200,657,872 bytes, SHA-256
  `2864ebde38e736b496d33361e9bcdc9246aa5147459ec48aee0f8f11f1f58b9a`).
  The [revision 4 manifest](../../../config/cohorts/cohort-manifest.json) assigns this
  capture to development. The [eligibility guard](labelling-workspace.md#development-eligibility)
  recorded all four uses in a local ledger. Keep the official manifest, annotation
  root and ledger configured for every replay.
- For each file above run the stamped `lidar-state-estimation-baseline` with
  `-corpus`, `-index`, `-pcap-root`, `-pcap-subdir`, `-case kirk0`, the arm's
  `-tuning`, and fresh `-source-manifest`, `-out` and `-evidence-dir` paths.
  Use the common Kirk window `-warmup 6 -duration 0 -require-settled=false -sample-points 1024`
  on UDP 2369. No optional replay experiments. Preserve warm-up state and score through EOF.
  Compare the ordered `FrameID` and `TimestampNs` fields of every recorded
  [index entry](../../../internal/lidar/l9endpoints/recorder/recorder.go). Each arm has
  its own parameter-bound source ID and track IDs.
- The [pinned label set and linked view](https://huggingface.co/datasets/banshee-data/sf-street-speeds/tree/8387192334bb53c5edeaf6b36dea155d503049df/labels/20251205T1417_80858-75c_kirkham-9th)
  passed size and Git blob or LFS digest checks on all 32 files. Pack `ds_67842cb1b22b70e7`,
  label revision 2233. Draft `kirk0-tuning` with
  [lidar-annotation-split-draft](../../../cmd/tools/lidar-annotation-split-draft/main.go)
  from six seconds, samples 61–831, file SHA-256
  `ff085f201203be5cd0bd24f11498cb21f690de7efed27c78cf8aac73ab5bc6d5`.
  This is a development selection. Use `lidar-ground-truth-eval perframe` with online
  estimates declared as baselines, tuning allowed, default footprint centre and footprint
  gate with 1 m slack, 10 ms tolerance. Exclude parked `obj_788622b5`. Pair P with A, M and J
  using 2,000 bootstrap draws over objects, seed 20261105.
- Use [lidar_reference_speed.py](../../../scripts/lidar_reference_speed.py) with
  `physical-references.json` revision 77 and each first-run evidence database.
  [figure0002](../../../data/experiments/figure/figure0002.md) specifies the anchor choice,
  6 m attribution gate, mean row speed, endpoint displacement and uncertainty bound.
  Each bound is the sum of the endpoint position bounds divided by elapsed time.
  The reference uses independent fits to the same returns. It cannot establish absolute
  accuracy against an external instrument.

## Running the offline detector

The [Go driver](../../../cmd/tools/lidar-pillars/main.go) has two phases around one
[Python worker](../../../scripts/lidar_pointpillars.py). The
[recipe](../../../config/experiments/pointpillars/kirk0.json) binds both arms to the same
capture, native tuning, window and development split. The server, Pi binary, database
schema and web export are unchanged.

1. **Export.** Run the native pipeline once through `replayeval`. Its frame tap reads
   every L2 return before any mask selection, including warm-up. Save ordered little-endian
   float32 XYZI and an index with ordinal, timestamp, payload SHA-256 and the native
   confirmed estimates with an accepted measurement. Keep the original capture for
   packet, channel and firing-time provenance. The local cache is disposable given the
   capture and the exact exporter.
2. **Detect.** The worker checks the checkpoint, model configuration and rotation bytes.
   It uses the [converted KITTI PointPillars weights](https://huggingface.co/torch-pointcloud/pointpillars.kitti.openpcdet/tree/749c705d349afa50037f1baa86a42236a437142d)
   and the [torch-pointcloud implementation](https://pypi.org/project/torch-pointcloud/0.0.23/).
   The card lists Apache 2.0. Acquire the weights separately and check the applicable
   terms before any distribution.
3. **Compare.** The [scorer](../../../cmd/tools/lidar-pillars/score.go) joins each
   prediction to its exact rotation, including the warm-up. Missing inference, a changed
   digest, an extra row or a timestamp mismatch invalidates the run. A successful empty
   array advances the tracker once with no detections. Score only the named tuning episode,
   requiring every scoring timestamp to equal its reviewed frame timestamp. The two
   arms share the repository's online observation rule and
   [per-frame evaluator](../../../internal/lidar/perframeeval/score.go).

### Transfer assumptions

Use sensor X as the forward direction of the first view. A half turn about Z maps
negative X into a second forward view. X equal to zero belongs to the first view.
Both views have a 69.12 m depth, a ±39.68 m lateral limit and a vertical interval
[−3, 1) m. These two crops can split a vehicle on the seam. They also omit distant
and high returns. No tilt, ground height, intensity calibration or deskew was fitted.
In particular, the first rotation's close negative-X road returns sit around −2.2 m
in sensor Z. KITTI's car anchor bottom is −1.78 m. This difference motivates testing
a measured road transform on separate development data.

Scale intensity by 1/255. Fill 0.16 × 0.16 × 4 m pillars in input order, with 32
returns per pillar and 40,000 pillars per view. Use the model's pillar encoder,
backbone, three-class head and box decoder in evaluation mode at float32 precision.
Keep scores ≥ 0.30. Rotate boxes back, wrap yaw to [−π, π) and suppress duplicates
jointly by rotated bird's-eye IoU above 0.01, across classes, up to 500 boxes.
The box has a centre XYZ, length, width, height and heading in radians. The count
of returns inside it measures geometric support and can include road points or
points inside another box. It provides no exclusive membership.

D sends these centres and extents to a fresh L5 tracker with A's tuning, including
Student-t association. It selects `obb_centre_v1` and uses rotation start as the
measurement time. A uses its native cluster mean and cluster acquisition time. Thus D
tests a whole replacement including timing and viewpoint effects. There is no DBSCAN
fallback or detector-class feedback to the filter. The class audit takes the highest
score of the proposal associated to the matched track on that frame. A truck or bus
has no exact KITTI class. This audit cannot establish an improvement over L6.

### Reproduction

Start at the repository root. Use a development machine with libpcap, the
[eligibility environment](labelling-workspace.md#development-eligibility) configured
and the same verified PCAP, pack, split and physical reference revision as the
[controls](#reproducing-the-screen). Set `PCAP`, `PACK`, `SPLIT` and `REFERENCES` to
those inputs. Set `MODEL` to a local directory and `RUN` to a fresh path on the evidence
volume. Keep all generated files outside Git. The two model files are `config.json`
and `model.safetensors` from the pinned revision above. The worker checks their hashes
before loading weights.

```bash
make build-lidar-pillars
driver=.tmp/experiment-tools/lidar-pillars
"$driver" -pcap "$PCAP" -run "$RUN" export

python3.12 -m venv "$RUN/env"
py="$RUN/env/bin/python"
"$py" -m pip install --index-url https://download.pytorch.org/whl/cpu 'torch==2.9.1+cpu'
"$py" -m pip install torch-pointcloud==0.0.23 torch-geometric==2.8.0 \
  numpy==2.5.5 safetensors==0.7.0 cloudpickle
"$py" scripts/lidar_pointpillars.py --model "$MODEL" --run "$RUN"
"$driver" -pcap "$PCAP" -run "$RUN" -pack "$PACK" -split "$SPLIT" score
for arm in native pillars
do
  "$py" scripts/lidar_reference_speed.py "$REFERENCES" "$RUN/comparison/$arm.csv"
done
```

Read `comparison/scores.json` for the match, identity, speed and timing summaries.
To check tracker repeatability, export to another fresh path and reuse the completed
`detections.jsonl` there after checking both rotation indexes. Compare both CSV files
and the summary with the first run. This repeats association and scoring. It leaves
neural inference repeatability as a separate check.

## Requirements for a broader detector trial

[Lang et al. (CVPR 2019)](https://arxiv.org/abs/1812.05784) group points into vertical
columns on an XY grid. A shared network encodes point coordinates, reflectance and offsets
from local means and pillar centres. Max pooling produces a vector per occupied pillar.
Scatter those vectors onto a bird's-eye grid and apply a 2D convolutional network with a
detection head and overlap suppression. The original detector predicts a class score, centre,
dimensions and yaw per box. It provides no persistent ID, vehicle velocity or per-return
ownership. A prediction about an unseen end of a truck is inferred geometry.

Use an offline worker to read a **complete rotation from L2** before the
[foreground extraction and early returns](../../../internal/lidar/pipeline/tracking_pipeline.go).
The foreground-only [VRLOG 1.x recording](../../../data/structures/VRLOG_FORMAT.md#vrlog-1x-observation-container)
is useful for repeating association on measured clusters. It omits background returns
and may omit stopped vehicles absorbed into the background. Feeding it to a detector
trained on full scans changes the question. Test a masked-input model separately if needed.

### Input checks before tracking

1. Reuse the [L2 conversion](../../../internal/lidar/l2frames/types.go). Test a level ray at
   0° (+Y) and 90° (+X) against the actual conversion. Record the rigid mounting transform,
   road height, tilt and model convention. Round-trip an asymmetric box, checking yaw sign,
   length/width order, bottom versus centre Z and whether headings wrap by π or 2π.
   Use metres and the checkpoint's expected intensity scaling on the 8-bit returns.
   Preserve firing times, ring, packet key, block and channel outside the model tensor.
2. Verify coverage on the site. This [OpenPCDet KITTI recipe](https://github.com/open-mmlab/OpenPCDet/blob/233f849829b6ac19afb8af8837a0246890908755/tools/cfgs/kitti_models/pointpillar.yaml)
   takes only X from 0 to 69.12 m, Y within ±39.68 m and Z from −3 to 1 m. A literal
   forward crop drops all returns behind the scanner. Score common coverage plus
   full-site losses. Choose a site-aligned model or validated overlapping sectors with
   deterministic duplicate removal. Report coverage at seams, truncation and cap hits.
3. Use the pretrained checkpoint only for an initial compatibility check. Its class set,
   mounting height, density, occlusions and vehicle viewpoints differ from a roadside
   Pandar40P. The [TUMTraf evaluation notes](https://github.com/tum-traffic-dataset/tum-traffic-dataset-dev-kit/blob/efa1963dd64277ac9de9251e449bdc1f47e765b1/README.md)
   describe training PointPillars on two registered LiDARs with at least five points per
   box. Their published fusion scores include camera input.
   Treat that as a separate domain. For local adaptation use eligible, reviewed **full-scan**
   boxes including stationary users, missed objects, hard negatives and transitions into
   occlusion. Keep unsupported geometry unknown. Split by site and capture before extracting
   windows. Never train on the evaluation passage or accept predictions as truth.

### One replay path

Cache an immutable detection file beside the local run once per source and model. Record
one entry per rotation with the ordered packet digest, native ordinal and acquisition
time. Bind the file to the capture, sensor, calibration, coordinate transform, clock and
pose revisions, preprocessing, checkpoint digest, runtime, precision and decoding policy.
Record box time, local proposal ID, class scores, dimensions, yaw, supporting return keys
where established and status. Check finite values, bounds, monotone time, uniqueness and
complete coverage before scoring. Refuse a mismatched file. A valid empty result advances
L5 with zero detections. An unavailable result advances it as a gap under the
[empty-frame policy](empty-frame-lifecycle-cloud-validation.md). Count both.

Propose **one** optional adapter in the offline replay composition root. Preserve original
observations and store proposals separately, linked by rotation and return evidence. Run
the selected policy before freezing the candidate observations and before the current
empty-foreground exit can bypass it. Retain one L5 update per rotation. Avoid filling
`WorldCluster` with invented intensity, point counts, member assignments or PCA axes.
A point inside overlapping boxes has ambiguous ownership. Allow that point to support
neither candidate until a tested rule resolves it.

Use the existing L5 estimate, support, class history and L8 reducers for SQLite, review
and [web export](../../plans/lidar-track-projection-plan.md). Keep the model file and
raw returns local. Export only the selected, versioned traffic measures with confidence
and provenance. Recompute neither speed nor identity from a decimated browser trail.

## Paired experiments to run next

The offline pilot covers the shadow export and D on one development capture. The strict
server tuning loader has no PointPillars engine.
Keep A fixed when testing the remaining interventions separately.

| Test against A    | One intervention                                                                                                                  | Primary comparison                                                                                     | What must hold                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| S · Shadow        | Read full scans alongside native L4 and record proposals.                                                                         | Misses, splits and joins each detector alone would correct or introduce, by reviewed object and range. | Identical baseline clocks, observations, states and classes. Include empty rotations.        |
| C · Class only    | On frozen A tracks, aggregate matched proposal scores causally at the same L6 decisions.                                          | Class confusion, macro-F1, precision and recall per class, calibration and `dynamic` rate.             | Identical IDs, speeds and boxes. Report abstentions and unmapped classes.                    |
| B · Box only      | Use matched length, width and axis for an offline box estimate after tracking.                                                    | Reviewed size and yaw error, box jitter, bumper and gap error.                                         | No feedback to association, the L3 guard or class. Filtered speed stays identical.           |
| X · Centre only   | Use matched XY at birth, gating and update. Hold noise, timing, extent and class policy fixed.                                    | Along-path error, speed jitter, speed bias and response at starts and stops.                           | No reduction purchased with more missed observations, switched IDs or delayed braking.       |
| H · Split or join | Partition one merged cluster or unite fragments only with exclusive return support. Recompute native features from those sets.    | Reviewed merges, splits, duplicates and missed users.                                                  | Unambiguous native observations pass through unchanged. One return contributes at most once. |
| D · Detector only | Replace L4 proposals including empty-mask cases. Keep L3 running for diagnostics and retain L5. Score detector labels separately. | Detection recall at matched precision, end-to-end identities, coverage and cost.                       | Include model misses, parked cars and spurious births. No silent DBSCAN rescue.              |

For C, B and X, match in the same rotation by a frozen one-to-one overlap and distance
rule, with an explicit ambiguity margin and independent recall accounting. Calibrate
thresholds and the class mapping on development data only. Start C with a running mean of
supported scores and retain the rule decision when evidence is weak. Compare against the
[transparent classifier candidates](../../plans/lidar-ml-classifier-training-plan.md) as well.
For X, first replay frozen associations on common support to isolate measurement noise.
Then allow reassignment and background feedback to measure the operational effect.
Use a consistent reference point per track. If centre support lapses, mark a missed
measurement or use a separately tested reference conversion. Switching between a visible
face and a body centre can itself create a speed spike. Keep covariance calibration as a
later experiment. A class score is no measure of XY uncertainty.

### Configuration and checks

Use the existing [experiment workflow](../../../config/CONFIG.md#experiment-parameter-sets)
and pair every candidate with the exact control fingerprint. The proposed file names
below are a design for the adapter. No current server accepts these options.

1. Register the detector input contract and immutable model digest once. Bind the
   checkpoint, licence, class map, point order, ROI, pillar size and caps, intensity scale,
   score thresholds, suppression settings, model output convention and numeric precision
   to its digest. Treat edits as a new model revision. Resolve large local inputs by hash.
2. Add a strict, optional replay policy selector with mutually exclusive values for S, C,
   B, X, H and D. Validate support, matching and fallback parameters. An absent selector
   must reproduce A byte for byte. Keep this offline and refuse live use, unknown values,
   insufficient pipeline depth and incompatible evidence. Include the policy and model
   in run provenance even when the native tuning fingerprint is unchanged.
3. Before each trial copy the then-current control into `config/experiments/`, change
   only the declared keys and register every changed key and report. For example, the
   proposed `pillars-class.json` and `pillars-centre.json` would share the detector
   digest and differ by policy. Add the arms to the spec, run
   `go run ./cmd/tools/experiments pin l4clus0014`, `make experiments-graph`,
   `go test ./internal/config -run Experiment` and `make check-experiments`.
   Pin the model and detection file separately from tuning. Never change a model and
   its association policy in one contrast.
4. Repeat A and S twice and compare ordered clocks, accepted measurements, states,
   labels and counts on every native rotation. Add fixture cases for duplicate or
   missing frames, a valid empty result, failed inference, axis inversion, tied matches,
   overlapping proposals, an unrecognised class and a stop across the foreground threshold.
   Replay each treatment twice from the same frozen predictions. Separately check inference
   repeatability before claiming reproducibility from PCAP.

### What earns a second site

The following are suggested development thresholds, open to revision **before** reading
the next site. They express useful effect sizes, with no predicted percentage gain.

| Decision                    | Proposed test on independent passages                                                                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Investigate C further       | At least 5 percentage points higher macro-F1 over the frozen vocabulary. Count misses separately. No loss of pedestrian or cyclist recall or increase in false vehicle labels on those users.                          |
| Investigate X further       | At least 10% lower RMS speed change on matched, steady passages, with lower or equal p95 absolute step. No worse speed MAE, absolute bias, false motion at rest or onset/braking delay against independent references. |
| Investigate H or D further  | At least 20% fewer reviewed split or shared-ID passages per 100 passages, with no fall in HOTA, IDF1 or observed recall. Require an actual baseline defect.                                                            |
| Keep B as a separate result | Lower reviewed bumper and yaw error at the same coverage. Test the effect on following gap and leader assignment before using it for traffic metrics.                                                                  |

Report per site, class, range, occlusion, heading and motion regime. Include slow queues,
crossing traffic, tailgating, cyclists beside cars, parked vehicles, empty roads and sparse
far returns. Count misses, false positives per minute, time to first confirmation, gap
length and unsupported seconds. Include oriented box precision and recall at fixed IoU
thresholds where full boxes are reviewed. Compare the same matched intervals **and** all
eligible traffic. Record how many tracks, objects, frames and reference seconds each measure
lost. Test jitter only across consecutive accepted rotations with comparable time steps.
Keep the all-update RMS from the controls for continuity, and report reacquisitions separately.
A 0.20 m reference-point jump in 0.10 s implies 2 m/s of raw differenced speed before
filtering. Smoothing that jump can also hide real acceleration.

Use paired resampling of sites and whole passages, with 95% intervals on deltas, and keep
validation and qualification data out of tuning. An interval crossing a required benefit
or safety limit leaves the decision open. Follow the
[class coverage requirements](pcl-classification-corpus-requirements.md) for the scorecard.
The existing [per-frame class measure](../../../internal/lidar/perframeeval/class.go)
requires solid-body evidence for both arms and evaluates following eligibility. Retain
the full confusion matrix and unmatched/abstained cases separately. For traffic impact
compare passage counts, valid following seconds, headway and platoon membership at the
same observation times. Compute p85 and p98 over one maximum speed per eligible vehicle
passage, and audit missing or duplicated passages first.

## Processing cost and field limits

- **Offline first.** Encoding replaces density searches with point binning, a learned
  pillar encoder, dense 2D convolutions, box decoding and suppression. S and H pay for
  both paths. D can save the DBSCAN and native box fitting work when supported. In the
  cited KITTI configuration, a 432 × 496 × 64 float32 feature map alone takes 52.3 MiB.
  Halving both XY cell sizes quadruples that map at fixed coverage. Sparse streets still
  pay for dense convolutions. Benchmark crop and resolution changes with compatible
  weights and identical scored coverage.
- **On the device.** The paper's 62 Hz KITTI result gives no Raspberry Pi throughput
  guarantee. Record CPU model, cores, RAM, accelerator and runtime. Measure end-to-end
  p50/p95/p99 wall time, preprocessing, transfer, inference, suppression, tracking and
  writes, peak memory, dropped frames, queue growth, power and thermal throttling for a
  sustained busy capture. Compare against A on the same hardware. The configured 98 ms
  budget nearly fills a 10 Hz rotation. At 20 Hz the interval is 50 ms. Require bounded
  queues, no additional dropped frames and p99 within the smaller budget before considering
  live deployment. Keep the Pi path unchanged if only an offline workstation passes.
- **Moving scanner.** Run a separate [motion replay](offline-motion-tracking.md).
  Deskew returns at acquisition time with qualified LiDAR-only poses, level the cloud,
  infer in the trained local frame and transform the timestamped boxes into the tracking
  frame. Hold poses and [clock solution](route-sensor-clock.md) fixed between arms.
  Mask failed intervals in both. Check static-landmark drift and separate parked,
  walking, shaking and turning periods. A better detector cannot recover world speed
  from unobserved ego-motion.
- **Multiple scanners.** Establish each single-stream baseline first. For concurrent fixed
  sensors compare independent detections with late fusion only in verified overlapping
  space and time. Add a moving stream only after checking clock offset, drift and pose
  residuals on independent static features. Suppress duplicate passages before counts.
  Without a validated common frame, retain separate tracks and report coverage per sensor.
  Agreement between two fitted streams is a consistency check.
