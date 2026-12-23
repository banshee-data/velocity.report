# Building outline matches along the angled drive

Does adding the strongest building matches to the [Sunset crossing fit](route-sunset.md)
reduce drift at the same 25 withheld intersections? **The root mean square (RMS) miss fell
by 0.94 m, or 10.5%.** Only 12 crossings improved. The biggest gains came at the end of
Sunset Boulevard. Fulton remained the largest miss at 24.12 m.

## Reading the comparison

In [Captures](motion-capture.md#building-outlines), compare **Crossings only** with
**Crossings + strongest outlines** over the full recording. The latter adds 24 soft
positions across three legs. Only the 17 on leg three can affect these checks. A miss
is the horizontal distance in metres from the fitted sensor to the mapped junction at
the estimated crossing time. RMS gives a large miss more weight than the median does.

| Withheld checks     | RMS before | RMS with outlines | Median before | Median with outlines | Smaller miss |
| ------------------- | ---------: | ----------------: | ------------: | -------------------: | -----------: |
| All 25              |       8.95 |              8.01 |          5.58 |                 5.54 |           12 |
| Before the park, 20 |       8.13 |              7.89 |          5.58 |                 5.27 |           10 |
| Sunset, five        |      11.68 |              8.50 |          4.44 |                 5.57 |            2 |

Rivera and Santiago improved by 4.15 and 7.46 m. Those two improvements lowered the
Sunset RMS by 27.2% even though the other three checks deteriorated. The last strong
match before the park was at 641.179 s. The next was on Sunset at 1,287.387 s. The
scan search covered the intervening stretch, including Fulton. No strong position
qualified there. For comparison, the [earlier four-wall trial](route-station-corridor.md)
gave 8.02 m overall and 7.58 m on Sunset alone. Extending the search gave us more of
the route to inspect, with little further gain in the overall score.

## Holding the checks apart

We reused the angled Pandar40P recording that began at 02:32:25 UTC on 10 December 2026. All six PCAP hashes and the count of 14,509 accepted rotations matched. The
0.85 m KISS-ICP odometry and original 13 controls stayed fixed as inputs. We replayed
the packets for the outline observations and reran the Captures pose graph for each
selection. The odometry itself stayed the same.

- We kept the original 20 approach and five Sunset check times and map locations.
  The outline search excluded any sweep touching the two seconds on either side of
  a check. We excluded all original crossing timestamps from candidate positions.
  We used no check coordinates or errors to score, rank or place a match.
- All check times were existing poses. Removing the 25 checks altogether left
  **every fitted pose unchanged** for each outline selection. The crossings-only
  solve reproduced the original 38 control and check distances within a micrometre.
- The original crossing names used approximate travel and street spacing. The
  outline search also used the previous fit for its starting positions. Alternate
  sweeps can see the same building and adjacent windows can share returns. These
  checks therefore measure consistency with the proposed route. They include lane
  offset, timing, map error and possible misidentification. We have no surveyed
  trajectory or independent validation for the first two legs.

## Searching all three legs

We searched the exterior rings in 30 Gerardus level 13 footprint tiles within a
420 m margin of the search path, deduplicating by building ID. The footprint source
is the City and County of San Francisco, DataSF, PDDL 1.0. The review carries 1,803
nearby rings with a vertex within 105 m of a selected position in any arm. These
are map context. An outline on screen need not have contributed to the fit.

For retrieval only, we projected the last leg's starting pose backwards across each
399 ms break, retaining heading and estimating speed from the first step on the
following leg. We applied that transform to the preceding local odometry. Each leg
then had its own fit. No graph edge crossed a break. The closest ends in time of
successive legs in the strongest fit were 8.68 and 12.58 m apart. This includes
travel during the breaks, so neither separation measures drift alone.

| Leg | Forward travel | Accepted rotations | Sweeps used | Windows | Strong candidates |                        Selected |
| --- | -------------: | -----------------: | ----------: | ------: | ----------------: | ------------------------------: |
| 1   |          349 m |                411 |         136 |       4 |                 1 | 2 from the separate strict pair |
| 2   |        1,934 m |              2,366 |         710 |      27 |                13 |                               5 |
| 3   |        9,126 m |             11,732 |       3,500 |     130 |                44 |                              17 |

We sampled every third accepted rotation, skipping each leg's first sweep, steps
over 150 ms and the reserved intervals. We levelled each sweep with the median road
normal and interpolated translation and yaw within the sweep. The minimum slant range
was 12 m initially, 25 m from 672 s, 16 m from 750 s and 42 m from 1,246 s. We kept
locally planar vertical patches between 0.25 and 15 m above the levelled sensor
origin, with horizontal range up to 95 m.

The 140 m windows advanced by 70 m. A window needed eight sweeps. We split alternating
sweeps onto two 35 cm grids of wall samples and swapped the fitting and scoring sets.
The [intersection matcher](route-intersections-2026-12.md) needed 60 samples on each
side. Four park windows had samples but no nearby footprint edges, leaving 157 windows
with all four trials.

| Legs    | Search radius | Yaw range, 1° steps | Coarse grid and smoothing | Fine grid and smoothing |
| ------- | ------------: | ------------------: | ------------------------: | ----------------------: |
| 1 and 2 |         145 m |                ±10° |             1 m and 0.8 m |         0.5 m and 0.5 m |
| 3       |          32 m |                 ±6° |          0.5 m and 0.65 m |       0.25 m and 0.35 m |

## Selecting observations

Support is the fraction of scoring samples within 0.5 m of a footprint edge.
Separation is the winning fit score divided by the next distinct score, using up
to five refined proposals. A lone proposal fails. Both grids and both sweep
assignments had to meet the thresholds, with at least 10% of the matched normal
energy on the weaker axis. Translations had to agree within 1 m and yaw within 2°.
We accepted a median yaw correction up to 6° in magnitude.

| Fit            | Minimum support | Minimum ratio | Candidates on legs 1 / 2 / 3 | Positions on legs 1 / 2 / 3 | All-check RMS | All-check median |
| -------------- | --------------: | ------------: | ---------------------------- | --------------------------- | ------------: | ---------------: |
| Crossings only |               — |             — | —                            | 0 / 0 / 0                   |        8.95 m |           5.58 m |
| Strongest      |             40% |          1.03 | 1 / 13 / 44                  | 2 / 5 / 17                  |        8.01 m |           5.54 m |
| Strict         |             30% |          1.20 | 3 / 19 / 36                  | 2 / 7 / 14                  |        8.54 m |           5.27 m |
| Broader        |             30% |          1.00 | 4 / 20 / 57                  | 2 / 7 / 20                  |        8.00 m |           5.50 m |

We ranked by minimum support times minimum ratio capped at 1.20, breaking ties
by earlier time, and kept positions at least 160 m apart. On the two unplaced legs
we required at least two mutually consistent corrections. Their difference could
be at most 5 m plus 8% of the travel between them. Each accepted position had the
same 2 m weight scale as a crossing. We gave the graph no heading observations.

**Short first leg.** The initial spacing rule left no usable pair on leg one.
We ran a second selection for unplaced legs without two compatible positions,
choosing the strict pair with the greatest combined support at least one window
length apart. This changed only leg one. The matches at 12.371 and 28.471 s were
140.81 m apart with 37.3% and 35.1% support and ratios of 1.436 and 1.260. Captures
marks these exceptions with asterisks. Neither meets the 40% support threshold.
This is a tentative placement and contributes nothing to the measured improvement.

On leg three, nine strong anchors preceded the park and eight lay on Sunset.
The strict option favours separation over support and can pick different positions.
The broader set permits ties. Its RMS advantage over the strongest set was about
one centimetre. That difference gives little reason to accept ambiguous matches.

## Which intersections changed

Distances below are metres. Changes use the unrounded distances, with a minus
sign for a smaller miss. The three outline choices agreed to the displayed
precision at all 20 checks before the park.

| Before the park          | Crossings only | With outlines | Change with strongest |
| ------------------------ | -------------: | ------------: | --------------------: |
| Geary × Blake            |          11.53 |          7.22 |                 −4.31 |
| Geary × Cook             |           4.42 |          3.35 |                 −1.07 |
| Geary × Spruce           |           4.25 |          5.25 |                 +1.00 |
| Geary × Parker           |           5.54 |          5.01 |                 −0.53 |
| Geary × Jordan           |           5.81 |          2.35 |                 −3.46 |
| Geary × Arguello         |           5.39 |          7.25 |                 +1.86 |
| Geary × 2nd              |           5.47 |          5.28 |                 −0.20 |
| Geary × 3rd              |           5.88 |          5.84 |                 −0.05 |
| Geary × 4th              |           5.58 |          6.35 |                 +0.78 |
| Geary × 5th              |           8.56 |          6.39 |                 −2.17 |
| Geary × 6th              |           5.59 |          5.27 |                 −0.33 |
| Geary × 7th              |           5.93 |          5.68 |                 −0.25 |
| Geary × 8th              |           3.05 |          4.40 |                 +1.36 |
| Geary × 9th              |           1.74 |          3.76 |                 +2.02 |
| Geary × 10th             |           1.98 |          4.00 |                 +2.02 |
| Anza × 12th              |           6.51 |          5.17 |                 −1.35 |
| Anza × Funston           |           2.45 |          3.51 |                 +1.06 |
| Park Presidio × Balboa   |          11.06 |         11.36 |                 +0.30 |
| Park Presidio × Cabrillo |           7.89 |          8.21 |                 +0.32 |
| Park Presidio × Fulton   |          23.95 |         24.12 |                 +0.17 |

| Sunset Boulevard | Crossings only | Strongest | Change with strongest | Strict | Broader |
| ---------------- | -------------: | --------: | --------------------: | -----: | ------: |
| Judah            |           4.43 |      5.57 |                 +1.14 |   5.06 |    5.88 |
| Lawton           |           2.75 |      4.67 |                 +1.91 |   3.81 |    4.68 |
| Noriega          |           4.44 |      5.54 |                 +1.09 |   4.30 |    5.50 |
| Rivera           |          13.34 |      9.18 |                 −4.15 |  11.74 |    9.03 |
| Santiago         |          21.38 |     13.91 |                 −7.46 |  19.57 |   13.75 |

Keep the strongest fit for visual review. It cannot establish global building
positions. Prioritise a timed, independently located observation near Fulton,
a second on the far side of the park and a separate check on each short leg.
Record the offset between the sensor and the measured reference at each time.
Repeat in the opposite direction, reserving whole frontages and crossings before
fitting. This would help separate lane offset and timing from accumulated drift.

## Repeating the comparison

Use the [route tools](../../../tools/route-slam/) and the six original files on the
attached disk. The source revision before this extension was
`051aa9d34e7daa3e729b1716265a3e63b5121b88`. Use the two scripts and Captures
changes accompanying this report. The original outputs live in
`evidence/route-outlines-20261223`. Choose a fresh output directory on each rerun.

```sh
L=/Volumes/lidar
C=config/experiments/route-slam
T=tools/route-slam
P="$L/evidence/route-sunset-20261223"
B="$L/evidence/route-outlines-repeat"
mkdir "$B"
python3 "$T/outline_drive.py" "$C/outline-drive.json" "$L" "$L/lidar/pcaps/s2/Captures" \
  "$P/angled.crossings.motion.json" "$P/angled.fit.json" "$B/outline-scores.json"
python3 "$T/outline_anchors.py" "$C/outline-anchors.json" "$L" \
  "$P/angled.crossings.motion.json" "$B/outline-scores.json" "$B/spaced.motion.json"
python3 "$T/outline_anchors.py" "$C/outline-short-leg.json" "$L" \
  "$P/angled.crossings.motion.json" "$B/outline-scores.json" "$B/angled.outlines.motion.json"
```

Load `angled.outlines.motion.json` into Captures for the complete recording.
Select each fit and **Export fitted route**. The comparison uses the paired
`before` and `after` distances in `crossingReview.comparison`. Group by approach
and Sunset before computing each section's RMS. The scoring file records the
hash of each map tile. The review carries the six recording hashes.

The following SHA-256 fingerprints identify the [parameter sets](../../../config/experiments/route-slam/)
and local evidence used here.

| File                           | SHA-256                                                            |
| ------------------------------ | ------------------------------------------------------------------ |
| `grid-85.json`                 | `4af7e708a1ce38d82fee4fc90fb46be7d24070f894b39f9c6368f7044ed2b3a0` |
| `intersections.json`           | `3bf0fdf6f86ab99a06205da0f4ea5dca754a2b531d5bd686c39ee1f73dfc6936` |
| `corridor-walls.json`          | `23dbaa4cb4cf0210d265ed1b034ed5cc26c81c4eb2af42dacb5148e4c440751c` |
| `station-corridor.json`        | `a298e5b142c20f561bdb7826a7df2cfa0dc6e0ecb3c5936420d986d29ab30e20` |
| `anchor-fit.json`              | `17a1533f638f081966ab11d164d81263847a5ac709fea1ffdfedafafb9a6660e` |
| `outline-drive.json`           | `afff21592b1658f2d6a84e92ef2e6f2aeac9c9c358e6543ed7163da940dc2028` |
| `outline-anchors.json`         | `490884a1439b0b770de53bc5717bbcb3b7c2a8eb13d188ed570bf45cac00d5cb` |
| `outline-short-leg.json`       | `7f078ac30cf2b451676d6c599d6d7b5f0b73ec65edecc3ada13e2b07c8041c25` |
| `angled.crossings.motion.json` | `04022e791a61fc4269c540d0908ff0eef35682758c7400215fefde1d70f01a3d` |
| `angled.fit.json`              | `c9bd156b008e0241dc50c552f649529d25c39bff7c7fbc25c49cda74ebd548f3` |
| `outline-scores.json`          | `f7b47a36cf9b62149857f77c139a62201e175990e6dab46097d44d6ce2eff54f` |
| `spaced.motion.json`           | `e99c31d9228372a159820364b9a68185bab2f30e5e7a7b383800e4f3a002b28b` |
| `angled.outlines.motion.json`  | `64b210cfdbc5ca329d1606bd8e4ae2285e5b7c6aa8d01ea94588ea1ca4df06ca` |
