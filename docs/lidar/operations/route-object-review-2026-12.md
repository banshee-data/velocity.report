# Reviewing motion passes against Gerardus vectors

17 December 2026 · [Route SLAM phase 1](../../plans/lidar-route-slam-phase1-bridge-ego-plan.md) · [Motion capture](motion-capture.md)

The December Pandar40P drive looks rotated. Does that explain why its ends disagree?
There are two measurable angles. One describes the direction of travel in the sensor
frame. The other places a trajectory against the city map. Neither identifies an
intersection on its own.

## Open the evidence

In the Svelte app go to `/app/lidar/slam`, choose **Review motion passes** and
select the four JSON files in the local Gerardus review directory. The picker
reads them in the browser. It accepts up to 128 MiB per selection. Include the
three files in `alternates` in the same selection to compare trial placements.
For a quick check start with Marina, then compare the two December files around
53 and 59 seconds.

- The pass selector reports the end seed's state, body course, fitted route yaw,
  endpoint discrepancies, wall-return score and any bracketed ground checks.
  A separation over 25 m draws attention to a discrepancy. The value is a display
  warning only. The first and last sampled poses may differ from the parked positions.
- Use the slider to move between submaps. White lines are supported footprint
  edges, blue dots are an excerpt of the audit returns and grey dots show the
  sampled route. The north-up grid has 10 m spacing. **Wall points before local
  fit** undoes only the final local adjustment on the displayed wall points.
  The numerical before score starts earlier, before the joint map fit.
- Choose **Poles**, **Trees** or **Parked cars**. Select an item to inspect its
  footprint, sweep count, observation span and centre movement. The inventory
  filter shows nearby records. Species, support type and sign codes describe
  those records. Compare the count with the four 8 m translations before
  inferring identity. The matcher considers only each candidate's nearest
  inventory record, assigning each record at most once. When nearby candidates
  compete for one record, an unlinked candidate may still have another record
  within range. Counts are screening evidence, not estimates of recall.
  Parked-car candidates have no inventory match.

## Inputs and measurements

Velocity Go exported the new December interval from capture part 000010, beginning
at 01:46:00 UTC on 10 December, SHA-256
`beb68a14b81b3011deefe86126d1ba011743f7a2053a154760d5f9acfdd8b203`.
The existing September stride-4 exports and Gerardus odometry supplied the other
three trajectories. The December export contained 1,890 rotations. Gerardus
registered 1,865 of 1,867 timing-valid rotations and Go derived 1,863 valid
kinematic samples. The forward and reverse runs disagreed by 2.82 m over 458 m.

Run `lidar-ego-track -trajectory RUN/odometry.json -out-dir EGO` for each
trajectory. The optional `straight_body_course` in `summary.json` projects 3D
velocity into sensor axes using the pose quaternion. It reports the circular
mean angle from +X towards +Y and median absolute angular distance from that mean.
Use valid heading samples at 2.5 m/s or more, with absolute yaw rate at most
0.08 rad/s and horizontal projection at least 1 m/s. Fewer than ten observations
or a mean resultant length below 0.9 leave this field absent. The observation
cannot distinguish sustained reversing from a reversed installation.

| Drive                | Samples used | Body course | Map yaw | Within 0.5 m before / after | Pole / tree / vehicle candidates |
| -------------------- | -----------: | ----------: | ------: | --------------------------- | -------------------------------- |
| Broadway             |        3,554 |     +88.98° |  −0.64° | 14.4% / 39.3%               | 345 / 353 / 127                  |
| Lombard              |        3,141 |     −85.94° |  +0.72° | 12.8% / 46.3%               | 270 / 226 / 140                  |
| Marina               |        1,781 |     −85.89° |  +1.93° | 20.7% / 57.1%               | 156 / 68 / 87                    |
| December via Steiner |          666 |     −89.50° |  +2.49° | 6.7% / 53.5%                | 49 / 44 / 25                     |

The December travel direction differs from Marina and Lombard by about 3.6°.
Wall-derived tilt varies from 1.4° to 10.7°. We left the recorded calibration alone.

Gerardus fitted walls to finite footprint edges, with separate sweeps for the
fit, local decision and audit. Each percentage counts candidate wall returns
within 0.5 m horizontally on the same audit sweeps before and after fitting.
The pooled count rose from 42,117 to 143,622 of 310,822. Multiple points can
describe the same sliver of wall. Façade area and absolute localisation require
separate tests. The runs were inspected during development and share odometry.

## Why the placements remain provisional

The unshifted December seed put the drive on Fillmore. It scored 45.6% against
53.5% for the western trial on Steiner. On 50 common sweeps, median absolute
road discrepancy before height correction fell from 7.04 m to 1.31 m. The
Steiner trial starts within 1.9 m of the start hint used to initialise its
translation but finishes 148.7 m from the Union–Webster hint, near Fillmore.
Both site fits failed. Check the stopped clouds at the two possible ends before
changing either location.

Shifting Broadway and Lombard towards the labelled starts reduced their scores
to 35.4% and 23.9%. The preferred Lombard placement still begins 139.8 m from
the static start reference. The best early inspection is Marina. Its ground
check covers only 93 sweeps on the same terrain grid used for local corrections.

There were 36 nearby sign supports and 66 tree records within 1.5 m. The shifted
tree control on Lombard exceeded the unshifted match count. No vehicle identity
was verified. Label both missed and misclassified objects before estimating
precision and recall. Keep all candidates out of permanent geometry.

## Reproduction

The run used velocity.report `6ac40bb85` and Gerardus `57634e7` with the motion
review changes. The attached working set is under
`/Volumes/lidar/gerardus-local/slam-dev/evidence/20261217-motion`.
The final `gerardus-route-reviews` directory carries a `SHA256SUMS` file, four
`gerardus/route-objects/v1` files and three alternatives. The source hashes and
epochs travel with each report. The [Gerardus experiment](https://github.com/banshee-data/gerardus/blob/codex/motion-object-registration/docs/reviews/2026-12-17-motion-object-registration.md)
records the vector snapshot, input locations, translations, controls and
reproduction commands. No accepted registration or published map changed.
