# Checking station coverage at Fulton and south of Ortega

Could the [approximate route](route-sunset.md) recover a stationary match missed by
the earlier [city-wide search](route-station-checks.md)? **No placed station covered
either section.** None of 6,840 sweep and reference comparisons reached the existing
point support threshold. The 13 controls and 25 withheld crossings therefore stand.

A separate fit using four provisional matches to building outlines reduced the miss
at Santiago from 21.38 to 13.05 m. Using only the first two increased it to 24.12 m.
Neither trial supplies a station or establishes the vehicle's geographic position.

## Where the stationary scans are

Read the current Gerardus registration heads and the scan table in the active local
cells. The closest placed sensor to any of the 11,732 fitted poses was on California
between Leon and Baker, 719.92 m from the beginning of leg three. Legs one and two
remain unplaced across clock breaks. No station was within the 250 m search radius.

| Target                                   | Nearest placed station | Distance |
| ---------------------------------------- | ---------------------- | -------: |
| Fitted route at 720–765 s                | Kirkham at 9th Avenue  |  1,446 m |
| Mapped Park Presidio and Fulton crossing | Kirkham at 9th Avenue  |  1,494 m |
| Fitted route from Ortega to the end      | Kirkham at 9th Avenue  |  2,708 m |
| Mapped Sunset and Rivera crossing        | Kirkham at 9th Avenue  |  2,961 m |
| Mapped Sunset and Santiago crossing      | Kirkham at 9th Avenue  |  3,068 m |

The Fulton station is at Divisadero, 3,001 m from the proposed crossing. The Kirkham
station is in cell `8085875ef`. The map distances use local east and north at the
[intersection study](route-intersections-2026-12.md) origin. Section minima use
the fitted path, including the turn west at Fulton. The separate junction distances
use the map nodes for interpretation only. Sharing a street name gives no evidence
of overlapping views. These counts describe the attached catalogue at the time of
the search. A recording absent from that catalogue could still exist.

## Searching despite the distance

We screened every fitted pose for proximity. We also searched both target intervals
regardless of proximity, in case a station had a wrong position or lacked one.

- The 62 scan rows included 39 covered by the point blocks of the 36 current
  registrations across 28 cells. The registrations represented 32 distinct blocks.
  We verified block hashes and point counts. A later rejection still retires a pose.
- We added 19 other distinct blocks as unplaced competitors. Three Apple ARKit scans
  and one synthetic test fell outside the stationary scanner set. The two earlier
  unplaced endpoint recordings remained competitors. This gave 57 reference entries
  with 53 distinct sets of points. A competitor cannot inherit another scan's pose.
- We used the complete saved rotations every 20 accepted turns. Both searches
  recomputed peaks and refined **every reference** for each selected rotation,
  removing the previous shortlist. The original and fresh replays agreed on capture
  hashes, levelling normal, both clocks and all forward samples.
- The [original scoring rules](route-station-checks.md#comparing-the-searches)
  stayed fixed. The 1 m grid searched from 0.6 m above the road. The 0.8 m grid
  searched from 2.4 m. Both scored alternate points within 40 cm after refinement.
  A match needs at least 35% scoring support, two useful wall directions, enough
  shared area, a distinct winning pose and site, and a repeat consistent with motion.

| Interval        |  Grid | Sweeps | Pairs tried | Fits returned | Highest support | Best reference by support         |
| --------------- | ----: | -----: | ----------: | ------------: | --------------: | --------------------------------- |
| Fulton          |   1 m |     21 |       1,197 |         1,114 |          20.63% | California between Leon and Baker |
| Fulton          | 0.8 m |     21 |       1,197 |         1,114 |          22.21% | Pierce at Haight                  |
| South of Ortega |   1 m |     39 |       2,223 |         1,930 |          18.83% | Pierce at Haight                  |
| South of Ortega | 0.8 m |     39 |       2,223 |         1,918 |          22.41% | Pierce at Haight                  |

These are maxima across all returned fits, including losing hypotheses. Neither
section produced even a first qualifying observation. On this route the search
is limited by reference coverage. Lowering the threshold could move the drive to
a similar-looking street kilometres away.

## Drift at the same withheld crossings

We reran the Captures graph with the accepted station set empty. All 11,732 fitted
positions and 25 withheld distances reproduced the baseline within one micrometre.
The change is zero by construction when no additional control qualifies. There
is no estimate of the improvement a genuine overlapping station might give.

The last two columns below are **wall sensitivity trials only**. In all three fits,
removing the withheld picks entirely reproduced every fitted pose. The misses are
horizontal distances from the predicted sensor position to the mapped junction at
the estimated crossing time. Lane position, timing and association errors count too.

| Check or statistic                   | Original and station retry | Two early walls | Four walls |
| ------------------------------------ | -------------------------: | --------------: | ---------: |
| Fulton                               |                    23.95 m |         23.95 m |    23.95 m |
| Judah                                |                     4.43 m |          4.29 m |     4.27 m |
| Lawton                               |                     2.75 m |          2.43 m |     2.38 m |
| Noriega                              |                     4.44 m |          3.77 m |     3.66 m |
| Rivera                               |                    13.34 m |         15.60 m |     8.94 m |
| Santiago                             |                    21.38 m |         24.12 m |    13.05 m |
| Median, 20 approach checks           |                     5.58 m |          5.58 m |     5.58 m |
| Median, five Sunset checks           |                     4.44 m |          4.29 m |     4.27 m |
| Root mean square, five Sunset checks |                    11.68 m |         13.14 m |     7.58 m |
| Root mean square, all 25 checks      |                     8.95 m |          9.35 m |     8.02 m |

Every [approach check](route-sunset.md#before-the-park) changed by less than 0.1 mm.
The Sunset median obscures the deterioration at the end in the two-wall trial.

## Separate comparison with building outlines

We replayed all six files for a different observation, using the city footprint
layer held by Gerardus. Nine tiles supplied the exterior rings, deduplicated by
building ID. Source credit goes to the City and County of San Francisco, DataSF
building footprints, PDDL. We used the existing fit to project the observations
and initialise each search. This limits their independence.

The eight time windows omit the withheld crossing times. Within each we processed
every third accepted turn, skipping steps over 150 ms. We levelled the points,
interpolated horizontal position and yaw over each sweep and selected locally
planar vertical surfaces out to 95 m. Minimum slant ranges were 25 m on Park
Presidio and 42 m on Sunset. Alternate sweeps supplied separate 35 cm samples.
We exchanged their roles and fitted both ways on 50 and 25 cm grids, searching
±32 m and ±6°. The ranges below cover all four fits per window.

| Road          | Session seconds | Sweeps | Test points within 50 cm | Winner / rival | Trial shift east, north |
| ------------- | --------------: | -----: | -----------------------: | -------------: | ----------------------: |
| Park Presidio |         680–697 |     50 |               16.2–18.7% |      1.01–1.05 |                       — |
| Park Presidio |         707–717 |     29 |                 7.2–9.7% |      1.05–1.14 |                       — |
| Park Presidio |         724–738 |     42 |               10.0–11.0% |      1.00–1.04 |                       — |
| Sunset        |     1,429–1,442 |     43 |               52.9–54.4% |      1.08–1.11 |          −3.72, −2.11 m |
| Sunset        |     1,443–1,456 |     43 |               34.4–35.4% |      1.05–1.16 |          −1.93, −2.61 m |
| Sunset        |     1,457–1,473 |     53 |               27.9–29.5% |      1.14–1.21 |                       — |
| Sunset        |     1,474–1,482 |     26 |               39.7–42.9% |      1.01–1.05 |          +2.06, −2.83 m |
| Sunset        |     1,490–1,498 |     25 |               62.0–64.8% |      1.05–1.08 |          +6.02, −2.42 m |

No window passed the existing 1.20 separation requirement together with every other
check. After inspecting those scores we tested what would happen if we waived the
winning margin for walls alone. Both grids and both sweep assignments still needed
30% support, 10% weaker-axis energy, agreement within 1 m and 2°, and a runner-up.
We used the median shift at the middle pose of each qualifying window as a soft
position with the usual 2 m weight. No heading was supplied. The early fit stopped
adding positions at 1,473 s. The full trial used all four qualifying windows.

These settings were explored on this drive. The same frontages can be visible at
several times and a street opening can affect both checks. The end improvement
depends on including the later observations. Keep both drafts separate from the
route and all accepted registrations. On another visit, place stationary scans on
Park Presidio between Cabrillo and Fulton and on Sunset near Pacheco and Quintara.
Look for views with returns on two distinct wall directions and overlap within the
32 m translation search. Locate the stationary sensors independently. Reserve Fulton,
Rivera and Santiago again and measure the sensor's lane offset at each.

## Reproduction

The baseline revision was `d29931c30`. Use the [station environment and Python
bindings](route-station-checks.md#reproduction), the [crossing replay](route-sunset.md#reproduction)
and this report's revision. The two original search receipts pin the registration
records, point blocks and recipes. The current catalogue must agree. The search
recomputes the peaks and fits. The wall receipt records all nine tile hashes.

```sh
set -eu
L=/Volumes/lidar
C=config/experiments/route-slam
T=tools/route-slam
P=$L/evidence/route-sunset-20261223
A=$L/evidence/route-stations-20261223
W=$(mktemp -d "$L/evidence/repeat-stations.XXXXXX")
python3 "$T/station_corridor.py" "$C/station-corridor.json" "$L" \
  "$L/evidence/route-intersections-20261222/grid-85/last.npz" \
  "$L/evidence/route-anchor-20261223/angled.motion.json" "$P/angled.fit.json" \
  "$W/checks.json" "$A/search.json" "$A-high/search.json"
python3 "$T/corridor_walls.py" "$C/corridor-walls.json" "$L" \
  "$L/lidar/pcaps/s2/Captures" "$P/angled.crossings.motion.json" \
  "$P/angled.fit.json" "$W/walls.json"
python3 "$T/wall_trial.py" "$C/wall-trial.json" "$P/angled.fit.json" \
  "$W/walls.json" > "$W/trial-picks.json"
```

The [Captures graph](route-map-anchors-2026-12.md#how-the-fit-is-checked) used the
whole session. Combine the original 38 picks from the fit with either the early
or the full set of trial positions. Keep the check flags unchanged. The retained
`route-revisit-20261223` directory contains both drafts. In a separate browser
profile open the original crossing review, choose **Show my draft**, then **Import**
one draft and **Export fitted route**. Import replaces the manual draft in that
profile. Both browser exports reproduced the trial distances within one micrometre.
No published station or capture changed.

| Recipe or local receipt                                                                | SHA-256                                                            |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [Station corridor](../../../config/experiments/route-slam/station-corridor.json)       | `a298e5b142c20f561bdb7826a7df2cfa0dc6e0ecb3c5936420d986d29ab30e20` |
| [Wall search](../../../config/experiments/route-slam/corridor-walls.json)              | `23dbaa4cb4cf0210d265ed1b034ed5cc26c81c4eb2af42dacb5148e4c440751c` |
| [Sensitivity trial](../../../config/experiments/route-slam/wall-trial.json)            | `85edafdfa02365ca5dfe81197bf008fe2ab6e4def2d0b8e2028cbe5dc91b52f0` |
| [Scoring and search limits](../../../config/experiments/route-slam/intersections.json) | `3bf0fdf6f86ab99a06205da0f4ea5dca754a2b531d5bd686c39ee1f73dfc6936` |
| [Point refinement](../../../config/experiments/route-slam/links.json)                  | `203ed06031ff1e6b3a1eb8fb3591f4adb1615fdf47526f909484338800acc68f` |
| [Pose graph](../../../config/experiments/route-slam/anchor-fit.json)                   | `17a1533f638f081966ab11d164d81263847a5ac709fea1ffdfedafafb9a6660e` |
| Station checks                                                                         | `7d51cd51e77d994672eeed19ec595126403173ec9bf7020f69b66af59a101509` |
| Wall checks                                                                            | `bb058cb650174802ff296c812d5586da3f340f7896e6d70822659dfffafe6e60` |
| Early trial draft                                                                      | `274b7126a90923bb69e9d7ce51183d39acc41dd776cf0967fc42f4b43ca5bf59` |
| Full trial draft                                                                       | `863f498f5ab037f82778bb210c8b038e6bc459ae6c4d5ec847f339771c54f896` |
