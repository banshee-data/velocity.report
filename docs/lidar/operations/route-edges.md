# Kerbs, islands and inferred road edges on the angled drive

Can road edges fill the gap between the strongest building matches on either side of
Golden Gate Park? **Keep the [outline fit](route-outlines.md) for review.** Mapped kerbs
and islands changed the root mean square (RMS) miss by about a centimetre. Eleven
positions inferred from street widths made it worse by 45 cm. Fulton accounts for most
of the deterioration. There is no independent check inside the park.

## What moved

[Captures](motion-capture.md#road-edges) compares the horizontal distance in metres
from the sensor to each mapped junction at the original estimated crossing time. This
combines trajectory error, lane offset, crossing identification and timing. We held
the same 20 approach and five Sunset crossings out of every solve. The other two legs
have no such checks. Each row below adds observations to the previous fit, except
the strict variant which adds none.

| Fit                          | Added positions | All 25 RMS | Approach RMS | Sunset RMS | All median | Maximum |
| ---------------------------- | --------------: | ---------: | -----------: | ---------: | ---------: | ------: |
| Turns and selected openings  |              13 |      8.953 |        8.131 |     11.677 |      5.577 |  23.951 |
| Strongest outlines           |              24 |      8.013 |        7.887 |      8.501 |      5.538 |  24.119 |
| Strict road edges            |               0 |      8.013 |        7.887 |      8.501 |      5.538 |  24.119 |
| Mapped road edges            |               3 |      8.024 |        7.900 |      8.501 |      5.573 |  24.120 |
| Mapped edges plus park model |              11 |      8.463 |        8.452 |      8.506 |      5.601 |  28.161 |

Against outlines, measured steps matched to mapped edges improved two checks and
worsened ten. Thirteen changed by at most 5 mm. With the park model six improved,
thirteen worsened and six changed by at most 5 mm. This threshold matches the
centimetre display. The precision here distinguishes similar fits and says nothing
about survey accuracy.

| Crossing                 | Crossings only | Outlines | Mapped edges | Plus park model |
| ------------------------ | -------------: | -------: | -----------: | --------------: |
| Geary × Blake            |          11.53 |     7.22 |         6.60 |            6.60 |
| Geary × Cook             |           4.42 |     3.35 |         4.18 |            4.18 |
| Geary × Spruce           |           4.25 |     5.25 |         5.65 |            5.65 |
| Geary × Parker           |           5.54 |     5.01 |         5.03 |            5.03 |
| Geary × Jordan           |           5.81 |     2.35 |         2.52 |            2.52 |
| Geary × Arguello         |           5.39 |     7.25 |         7.30 |            7.30 |
| Geary × 2nd              |           5.47 |     5.28 |         5.27 |            5.28 |
| Geary × 3rd              |           5.88 |     5.84 |         5.85 |            5.85 |
| Geary × 4th              |           5.58 |     6.35 |         6.38 |            6.39 |
| Geary × 5th              |           8.56 |     6.39 |         6.35 |            6.34 |
| Geary × 6th              |           5.59 |     5.27 |         5.27 |            5.27 |
| Geary × 7th              |           5.93 |     5.68 |         5.68 |            5.68 |
| Geary × 8th              |           3.05 |     4.40 |         4.42 |            4.43 |
| Geary × 9th              |           1.74 |     3.76 |         3.78 |            3.80 |
| Geary × 10th             |           1.98 |     4.00 |         4.01 |            4.02 |
| Anza × 12th              |           6.51 |     5.17 |         5.16 |            4.92 |
| Anza × Funston           |           2.45 |     3.51 |         3.51 |            2.80 |
| Park Presidio × Balboa   |          11.06 |    11.36 |        11.36 |            8.86 |
| Park Presidio × Cabrillo |           7.89 |     8.21 |         8.21 |            9.68 |
| Park Presidio × Fulton   |          23.95 |    24.12 |        24.12 |           28.16 |
| Sunset × Judah           |           4.43 |     5.57 |         5.57 |            5.60 |
| Sunset × Lawton          |           2.75 |     4.67 |         4.67 |            4.67 |
| Sunset × Noriega         |           4.44 |     5.54 |         5.54 |            5.54 |
| Sunset × Rivera          |          13.34 |     9.18 |         9.18 |            9.18 |
| Sunset × Santiago        |          21.38 |    13.91 |        13.91 |           13.91 |

At 742.579 s the inferred fit missed Fulton by 4.04 m more than outlines.
Between 720 and 765 s it moved the path by a median 4.80 m and at most 6.42 m.
From 765 to 1,246 s the median shift was 3.75 m and the maximum 7.85 m. These
are distances **between routes**, measured at matching poses. Mapped edges alone
moved the route by under 2 mm throughout both intervals. The change at Balboa and
the nearly unchanged Sunset checks cannot settle which park path was closer.

## How the trials worked

We replayed all six parts of the Pandar40P capture starting at 02:32:25 UTC on
10 December 2026. All recording hashes and 14,509 accepted rotations matched the
original review. We reused the 0.85 m KISS-ICP odometry and reran the Captures
pose graph on each of three separate legs. The 13 original controls and 24
strongest outline matches stayed fixed as inputs. New matches supplied soft
positions with 2 m uncertainty and no heading constraint. The reference solve
reproduced all stored outline poses to within 0.00000000001° in latitude and
longitude. Removing the withheld rows entirely produced identical fitted poses
in each road trial.

### Observed steps and mapped lines

We took every third rotation, skipping starts, gaps over 150 ms and sweeps
within two seconds of a withheld crossing. That left 4,346 sweeps. We retained
the original 22.3° levelling correction and fitted a local plane within 11 m
to accommodate changes of grade. The 10th, 50th and 90th percentiles of the
estimated sensor height were 2.08, 2.24 and 2.31 m. We searched 2.5–24 m from
the sensor for rises of 6.5–23.5 cm within 35 cm of two lower road cells. We
interpolated horizontal motion at the return time and thinned steps to 12 cm
cells. Low vegetation, parked vehicles and camber can all produce similar steps.

Nineteen of the 30 Gerardus tiles from the outline search had local kerb data.
The City and County of San Francisco layers supplied 517,862 line segments. The
map shows 141 kerb lines, eight alternative lines and 32 island lines close to
the path. The island layer includes medians. A nearby return does not identify
a particular median. Gaps in the layer do not establish an absence of kerbs.

We searched 110 m windows every 55 m, six on leg one, 35 on leg two and 166
on leg three. Of 207 windows, 141 reached registration. Each used alternating
sweeps for fitting and scoring, then swapped them. Both 50 and 25 cm grids searched
up to 32 m and 6° either way. We required agreement within 1.25 m and 2° across
all four fits, at most 28 m translation, at least 25% support within 55 cm, a 4%
lead over a distinct alternative and at least 3.5% of normal variation along
the weaker axis. We ranked by minimum support times the peak ratio capped at
1.2, spacing positions at least 110 m apart. Strict selection raised the last
three thresholds to 35%, 12% and 6%.

Three positions passed, one per leg. At 9.371, 87.072 and 321.575 s the minimum
support was 25.2%, 25.8% and 30.7% and the translations were 7.46, 3.24 and
6.44 m. Only the last could affect the checks. It included 715 cells closest
to island lines. None passed near Fulton. Between 723 and 740 s even a window
with 38% support could be ambiguous along parallel edges. Farther into the park
there was no usable kerb line along much of JFK Drive.

### Inferred park boundaries

We tested a separate assumption after finding this gap. We searched 1,776 sweeps
between 672 and 1,246 s against 80 active street records on seven named roads.
We offset their centrelines by 5, 7, 9, 11 or 13 m in both directions.
The 53 overlapping windows were 180 m long and 90 m apart. We tried 65 and
40 cm grids with 35 cm cells for observations and a 30 m translation search.
Selection required 18% support within 75 cm, at least 12% of matches on each
offset set, a 1.5% lead, 0.6% variation on the weaker axis, 1.5 m agreement
and 180 m spacing. Adjacent road records can reverse direction. Support on both
offset sets alone cannot confirm two physical edges of one road.

Two positions at 738.280 and 752.879 s favoured 7 m offsets with 37.7% and
39.2% support. Nine more qualified from 782.480 to 1,186.286 s. Widths varied
across the full tested range. These positions depend on the road model, weaker
selection thresholds and the same seed trajectory. Forks and split carriageways
give competing explanations for an apparent edge. We did not select by check
error. These repeatedly inspected map checks are exploratory and share map data
with the fit.

## Road height and display checks

The [browser correction](motion-capture.md#road-level-and-height) is independent of
the pose graph. It fits a plane to returns 2.5–12 m away and at least 0.5 m below
the sensor, trying 256 triples and trimming the fit down to 5.5 cm. It requires
spread on two axes and at least 100 inliers covering 16% of the sample.
A detected or recorded inclination over 12° locks additional tilt. The existing
angled correction applies once. A saved offset for a near-level recording
replaces the preview normal and height in both panes.

We checked 93 saved Steiner sweeps and every eighth saved sweep of the angled run
(91 samples) from the original grid review, rounding coordinates to centimetres.
The initial search that included points up to 1.5 m above the sensor returned only
25 Steiner estimates. Restricting it to low returns gave the following results.

| Recording | Planes | Locked estimates | Median roll | Median pitch | Height p10 / median / p90 (m) | Median inlier RMS |
| --------- | -----: | ---------------: | ----------: | -----------: | ----------------------------- | ----------------: |
| Steiner   |  85/93 |                0 |      −1.01° |       −3.49° | 2.10 / 2.19 / 2.28            |            2.8 cm |
| Angled    |  91/91 |               91 |      22.13° |       −0.46° | 2.06 / 2.24 / 2.31            |            2.6 cm |

A road slope and the mount can produce the same apparent tilt. Scatter about a
plane cannot verify mount height. Measure the sensor centre above a level surface
and repeat in opposite directions. For global placement, collect independently
located, timed observations at the Fulton turn, a distinctive island tip and
both sides of the park. Record the vehicle's lane and sensor offset. Reserve
several additional checks along JFK and on the earlier legs before testing
further widths or assigning global positions to façades.

## Repeating the trial

The starting revision was `3f77dfa76d0651a20f22e285814644c9a473d54d`. Use the
[route tools](../../../tools/route-slam/) and Captures from the change containing
this report. The inputs are the original [outline review](route-outlines.md#repeating-the-comparison)
and its strongest full-route export. The outputs are under
`evidence/route-edges-20261223` on the attached disk. Choose a fresh output directory.
The review retains the six PCAP hashes. The two scoring files identify map tiles
by hash. The park trial checks the intermediate file byte for byte.

```sh
L=/Volumes/lidar
C=config/experiments/route-slam
T=tools/route-slam
B="$L/evidence/route-outlines-20261223"
E="$L/evidence/route-edges-repeat"
mkdir "$E"
python3 "$T/edge_extract.py" "$C/edge-extraction.json" "$B" "$L/lidar/pcaps/s2/Captures" "$E/steps.npz"
python3 "$T/edge_fit.py" "$C/edge-fit.json" "$L" "$B" "$E/steps.npz" "$E/scores.json" "$E/angled.edges.motion.json"
python3 "$T/park_edges.py" "$C/park-edges.json" "$L" "$B" "$E" "$E/park-scores.json" "$E/angled.park-edges.motion.json"
```

Load `angled.park-edges.motion.json` for the full session. Export each fit and
compare the 25 paired rows in `crossingReview.comparison`. The following SHA-256
fingerprints identify the [settings](../../../config/experiments/route-slam/) and evidence.

| File                            | SHA-256                                                            |
| ------------------------------- | ------------------------------------------------------------------ |
| `grid-85.json`                  | `4af7e708a1ce38d82fee4fc90fb46be7d24070f894b39f9c6368f7044ed2b3a0` |
| `intersections.json`            | `3bf0fdf6f86ab99a06205da0f4ea5dca754a2b531d5bd686c39ee1f73dfc6936` |
| `anchor-fit.json`               | `17a1533f638f081966ab11d164d81263847a5ac709fea1ffdfedafafb9a6660e` |
| `edge-extraction.json`          | `a32104bee468c928829b90ee7670b7d6b39b5df0784adcc2c5035e8382602582` |
| `edge-fit.json`                 | `956f5a47ef32bdef813eaa1b7b947201a76278c34790b6a7b1b72301918f9faf` |
| `park-edges.json`               | `464a18df502fbc1af6abc2a1a11e8601b58d9ea137a5c1afd7ebd8af7ba7f834` |
| `angled.outlines.motion.json`   | `64b210cfdbc5ca329d1606bd8e4ae2285e5b7c6aa8d01ea94588ea1ca4df06ca` |
| `strong.json` (input)           | `a076eddf37b241cf7769ec283e02517b362936779df08bd90c469be02a895b05` |
| `steps.npz`                     | `df1dcc76fa430c7adf1892b3e42bf69bbb6e4090483fe86aa5d08df760fedca2` |
| `scores.json`                   | `463d0b9a5f9e2eb6129cbb02204a3c1b22eec3e8d51699a50a6a042133dbadeb` |
| `angled.edges.motion.json`      | `d0a0109e041f2552f3e487e63eedfe74d5b005f2c61c59d74ef95666538fb808` |
| `park-scores.json`              | `1ababeb6606352b546333901046b5d1675d8f04cb9d5c262bec4d2d3829eca75` |
| `angled.park-edges.motion.json` | `775b1d782a1b3532772c284e961aee84b94f205b099b44a0d3288f89f918d6f2` |

## Reviewing the two clocks

Can the [Captures queue](motion-capture.md#clocks-and-review-queue) open the original
comparison without applying it to a different sweep sequence? We opened **Review route**
from Captures in a clean Chrome profile using the Svelte development server, the Go
capture handlers and a temporary index. The six recording hashes matched the original
85 cm control. The configured review matched the final SHA-256 above. This check reused
the saved LiDAR increments and repeated the map fits in the browser.

The default was the strongest outline set. Exports identified the same 25 withheld
times and names in all four fits, all on leg three. At 742.579 s on the receipt clock,
the 100 ms window contained 180 packets and 51,647 returns. The fitted distances from
Park Presidio to the mapped Fulton crossing remained large.

| Selected fit              | RMS over 25 (m) | Fulton miss (m) |
| ------------------------- | --------------: | --------------: |
| Strongest outlines        |           8.013 |          24.119 |
| Outlines and mapped edges |           8.024 |          24.120 |
| Outlines and strict edges |           8.013 |          24.119 |
| Also inferred park widths |           8.463 |          28.161 |

The [sensor clock study](route-sensor-clock.md) describes the input files and recipes.
The browser index found 2,708,485 consecutive packets at 551–561 µs over 1,504.713140 s
of sensor time. Eleven receipt intervals reached the display threshold of 40 ms. The
260.684 and 58.818 ms intervals flagged the receipt timeline at 41.977 and 303.310 s
from the first packet. Their sensor offsets were 41.758 and 303.290 s, to the preceding
millisecond. These offsets use a different origin from the whole-second study table.

Two temporary map controls and a third withheld position exercised the draft editor.
Adding that check between sweeps left every existing fitted pose unchanged. Reloading
reproduced the exported legs, controls and intervals. The sensor view had no matching
trajectory or saved draft and rejected the receipt file on import. Returning to receipt
time restored the draft. These were software checks with example coordinates.

The original sensor study measured 11,325.12 m of raw forward/reverse disagreement
on one continuous leg. The later [levelled replay](route-sensor-clock.md#levelled-replay)
reduced that separation to 318.88 m. There is no sensor-time value
for the 25-check comparison yet. Independent control on the early legs, in the park
and at the ends is still missing. Keep both clocks out of global placement until a
new fit has passed independent checks.
