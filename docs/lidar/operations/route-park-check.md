# Does the angled drive fit JFK Drive and Sunset Boulevard?

**Yes, locally.** The bends and distances fit westbound John F Kennedy Drive, south
on Chain of Lakes Drive, east on Martin Luther King Jr Drive and south on Sunset
Boulevard. Neither the far end of JFK nor the last position on Sunset is fixed well
enough to place a building.

## Three distances between turns

The operator recalled JFK and Sunset. We used that clue to inspect changes in heading
on the third continuous leg of the [six-part angled replay](route-map-anchors-2026-12.md).
The times below are approximate minutes and seconds from the first packet, rounded to
the nearest second. We measured horizontal travel along each LiDAR path before fitting
it to the map. Both directions use the same packets.

| Session time | Proposed section                      | Map (m) | Forward (m) | Reverse (m) |
| ------------ | ------------------------------------- | ------: | ----------: | ----------: |
| 14:17–18:40  | JFK from Transverse to Chain of Lakes | 1,929.8 |     1,914.4 |     1,919.7 |
| 18:40–19:41  | Chain of Lakes to MLK                 |   400.5 |       400.5 |       401.1 |
| 19:41–20:46  | MLK to Sunset                         |   434.9 |       429.3 |       430.1 |
| 20:46–25:05  | Straight to the end of the recording  | Unknown |     2,371.0 |     2,381.8 |

The last section has no known destination against which to measure its length.
A turn time describes a bend over several metres. Even close agreement on length does
not identify an individual lane or the sensor's position at the junction.

## Predicting the two remembered roads

Fit one translation and rotation per direction using only Chain of Lakes and MLK.
Pair points at equal fractions of each connecting road every 8 m of travel, leaving
25 m clear at both ends. Keep metric scale fixed. Compare the approach to Chain of
Lakes and the departure from MLK with the two omitted roads. Sample every 8 m from
25 m out to 250 m along the track. Use centrelines sampled at most 0.5 m apart.

| Road   | Processing | Median separation | Within 10 m | Closest road by name | Median to nearest other name |
| ------ | ---------- | ----------------: | ----------: | -------------------: | ---------------------------: |
| JFK    | Forward    |             6.3 m |    29 of 29 |             29 of 29 |                      138.0 m |
| JFK    | Reverse    |             8.3 m |    28 of 29 |             29 of 29 |                      137.6 m |
| Sunset | Forward    |             2.7 m |    29 of 29 |             27 of 29 |                       40.9 m |
| Sunset | Reverse    |             4.1 m |    29 of 29 |             27 of 29 |                       42.9 m |

These checks support the sequence locally. The operator's recollection and the shape of
the path informed both the road selection and the timing. The samples are correlated.
They cannot provide an independent estimate of geographic accuracy.

Extending the same fit over the full trimmed sections increases the median separation to
16.9 / 25.7 m along JFK and 75.7 / 7.6 m along Sunset (forward / reverse). The predicted
Transverse turn misses the proposed junction by 247 / 149 m. A nearly straight run through parallel
avenues gives little protection against a small heading error. Leave the ends unplaced.

## Searching without a starting position

The [earlier road search](route-intersections-2026-12.md#street-identity-without-an-endpoint)
read the active `STREETS` layer. In the 344 local City and County of San Francisco tiles
via Gerardus, all 25 JFK records, eight Chain of Lakes records and 19 MLK records are in
`PARKS`. All 42 Sunset records are in `STREETS`. Including both layers increased the usable
line segments from 29,145 to 30,408. Keep the original 4 m grid, 9 m smoothing, 60
proposals and alternating 8 m samples for fitting and scoring. Require two turns, 85%
of scoring samples within 10 m of any street, a 15 percentage point lead over a distinct
rival in each direction and agreement within 20 m at both ends.

None of the 15 angled windows or the Steiner control passed all these checks. The
table gives forward / reverse values. The final column is the larger of the differences
at the two ends. It compares map placements, so it includes changes of street identity.

| Interval                                                 |  Within 10 m | Lead (percentage points) | End difference |
| -------------------------------------------------------- | -----------: | -----------------------: | -------------: |
| Whole third leg                                          | 53.9 / 62.1% |                2.6 / 3.2 |      2,355.4 m |
| 1,500 m around Transverse, starting at rotation 7,155    |   100 / 100% |              18.1 / 10.6 |          3.8 m |
| 1,500 m across the western turns, starting at 10,772     |   100 / 100% |               9.6 / 11.7 |         26.5 m |
| Additional interval chosen around the bends, 16:58–22:10 | 91.5 / 92.3% |               9.9 / 10.6 |         44.4 m |

In the additional interval, neither direction received a coordinate or street name.
The best fits put the three successive turns within 5.4 / 6.9 m of the proposed Chain of
Lakes junction, 2.1 / 5.2 m of MLK and 17.9 / 21.0 m of Sunset. Their median distances
to any street were 2.3 / 3.2 m. Selecting the interval after inspecting the bends makes
this a check on plausibility. The competing fits still matter.

## Where a stationary scan would help

Of the [36 placed records at 28 sites](route-station-checks.md), the nearest mapped
station positions were 1.63 km from the proposed JFK section, 3.03 km from Chain of Lakes,
2.67 km from MLK and 2.57 km from the full Sunset centreline. The existing stations
cannot confirm this section by overlapping scans. This says nothing about earlier legs.

For a repeat visit, measure the crossing at Transverse and a recognisable junction well
down Sunset. Reserve the western park junctions to check the predicted positions. Record
the offset from each stationary sensor to the moving sensor. No map picks, station records
or accepted anchors changed in this check.

## Repeating the comparison

Use the 85 cm replay with the 30 s wall estimate from the intersection study and the
10 December 2026 angled review. The run used Python 3.12.13, NumPy 2.4.6 and SciPy 1.17.1.
The optional figure used Matplotlib 3.11.0. The original local evidence directory is
`route-park-20261223`. Use a fresh directory each time.

```bash
L=/Volumes/lidar
I=$L/evidence/route-intersections-20261222
C=config/experiments/route-slam
T=tools/route-slam
O=$L/evidence/route-anchor-20261223/angled.motion.json
S=$L/evidence/route-stations-20261223/search.json
P=$(mktemp -d "$L/evidence/route-park-repeat.XXXXXX")
python3 "$T/corridors.py" "$C/park-corridors.json" "$L" "$I/grid-85" \
  "$I/vertical/grid-85" "$P/search" --vertical walls-30
python3 "$T/park_check.py" "$C/park-check.json" "$L" "$O" "$P"
MPLBACKEND=Agg python3 "$T/park_plot.py" "$C/park-check.json" "$O" "$P" "$S" "$P/route.png"
```

| Input or receipt                                                                          | SHA-256                                                            |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [Park search](../../../config/experiments/route-slam/park-corridors.json)                 | `512a1d0455e5a312620598cd2bf22093d7a47582c0efbbca448a01c9ea8aad14` |
| [Turn times and ordered segments](../../../config/experiments/route-slam/park-check.json) | `f61a6dbe75ae25ce237b3686dadfa59fec057874f635b6417c5c7499b7d732d5` |
| [Local origin and tile root](../../../config/experiments/route-slam/intersections.json)   | `3bf0fdf6f86ab99a06205da0f4ea5dca754a2b531d5bd686c39ee1f73dfc6936` |
| Angled motion review                                                                      | `1835c0e33ba82cf7a87b1bbeb0b6d4ee4cd024cbae7bc7e23d6f36bb74db000b` |
| Station search inventory                                                                  | `0898e93c2b012592889568dd813d3227101e5ce60cc2d3525191fccf45aef087` |
| Angled search including tile and trajectory hashes                                        | `a5cdd8102201ee61ac0927bff45bbc09d3fb598825c789445ce181f8ac32fa7e` |
| Connector comparison                                                                      | `adae971d5fd9bae3a35cacf680e77a1f82513fc3258bf4d61e130c223906840d` |
