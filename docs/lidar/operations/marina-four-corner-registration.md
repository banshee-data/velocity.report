# Which Marina placement fits the four corners?

On 30 December 2026 the **published placement** was the only one of seven tested
placements that put all four groups of elevated returns within 0.08 m of their
airborne centres in four extra recording windows. On the exact 55,303-point scan
used for registration, its largest discrepancy was 0.101 m. Arrow's smallest
discrepancy on that scan was 0.978 m.

Retain the published placement for display and test it first in a fresh registration
review. Leave the accepted Arrow revision and the two historical crossing patterns
in place. The east waterfront still gives mixed evidence. The northern end of the
twelve-stripe pattern also needs a separate check, even on the preferred placement.

## Which records did we compare?

The [earlier fixed controls](survey-crosswalk-inventory.md#marina-offline-fixed-control-follow-up)
tie both placements to capture `02bd9343-7522-4131-8232-dfaba91f93ad` at `8085812b3`.
Arrow's registration `gms:01M65D1E071V2N3F69NYNXYWYQ` supplied hypotheses h1 to h6.
The manually placed revision `gms:01M65DBDRR9KA9B2RNHDF5KTJB` uses h1. The original
registration had ground p95 of 0.1243 m, rank six and seed agreement of 1.00.
Separation was 1.0436 against a required 1.25. The published revision
`gms:01M8W5Y49HY92RYPMT2V2EE57R` came from a separate local review.
Freeze all seven transforms from sensor metres to site east, north and up (ENU).
Neither vehicle trails nor paint entered the placement comparison.

Velocity Visualiser opened the 12,021-frame foreground replay at 02:54 and 12:44.
In Align we selected the site manually and inspected Arrow's accepted decision.
Opening the replay directly in an empty run database leaves it unlinked. The decision
in Align belongs to the site scan. The replay identity below comes from the files.
Street Painter reopened both saved patterns, seven stripes across Broderick and
twelve across Marina. Neither the replay nor the visible patterns establish the
physical position of the stripe ends.

### Frozen inputs

All digests below are SHA-256. The [packet and replay comparison](survey-crosswalk-display.md#can-the-original-returns-locate-both-ends)
uses the same recording. The first complete packet came 54,670 ns after the first
replay frame.

| Input                                                                                            | Identity                                                           |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| 2 September 2026 capture                                                                         | `1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58` |
| VRLOG `b3639a51-9d39-4b89-bdc8-1e56dbb69e24`, header and index                                   | `a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4` |
| Scan                                                                                             | `faa926c078c96289ed256070a574d5a453176fafd99c150ea0ce74b080c97fbd` |
| Packed scan points                                                                               | `993a2f7737f9fb790277da6ddad5a0f66d1a54b5d80d7f39dafe2630de97d9d0` |
| Original registration bundle                                                                     | `d7b1216d8e95df5a72c880a9731f29011f0798f9c5a5ab72f2addc298cf4d3e1` |
| Current Arrow bundle                                                                             | `c1c083fcfcb2f8bfa9c93cdc5768d551c3c8fd41212f6faa63b0ab7d2fef8de6` |
| Current Arrow site model                                                                         | `300adf0bf182d44cf18eb8df1260ef1fe561eb89d3085888b93ec2dfae7068b8` |
| Current aerial source                                                                            | `b89c8c0880ce31cf9ab2a4c10ccb08f0316d49efa95ca3ce04f93004d3dfe84c` |
| Archived USGS 3DEP 2023 cut                                                                      | `4881cf62f0b0d8259e3816f4e5f2b19ac3a7904189c9f384a848359913e7b728` |
| Ground grid response                                                                             | `3127b5846e80a6d017eeba781b903c289e5838bf27026068ced137897b12de26` |
| NOAA CC0 crop, tile `20250927_99931208`                                                          | `d4f025624dcdfe5e75343d6bc900ce27dbfaf8b84d5b97397cbcb95547abe565` |
| Pandar40P angle correction                                                                       | `d0f15c636fa70ebe5217e7f8ff96e75eefc0ff7b9b4e8f41f3cb085ec6c3084f` |
| Pandar40P firing time correction                                                                 | `72e01a3fa27fef59e237d3717f167d822700045d957976860123d8531e91fa1d` |
| Published `marina-broderick/assets/placement.json` at `bab49d947b7b65cbcb4d79d6bc20b3411a5ce385` | `3eb6ef8224ef363ae47e3036d71fba6e46522abda18997c5299cf645184840d5` |

The archived point block matched its digest. Hashing the eight-byte little-endian
header length, header and point block in order reproduced the scan ID. Each of
the 38,570 retained points in the 10 cm registered view had a transformed scan
point within 0.011 mm. Use the original scan for the comparison.

The native build at `a2d4594436a196a639a09d1918988520a3df2df1` had identical Visualiser
and protocol sources to the published placement baseline above. Arrow reported
`0.2.0+8ba93b3a3425`. The offline calculations used Python 3.12.13, NumPy 2.4.6
and SciPy 1.17.1. They read existing points and packets without running the tracker.

## Four corners in two directions

Use the 2023 returns, excluding noise classes 7 and 18. For indexing, take
(32.51924568, 40.33581282) m ENU as the origin and normalise the horizontal axes
(1, 0.16) and (−0.16, 1). Use a 0.30 m grid over (−44, −38) to (44, 30) m.
Select returns between 2.10 and 3.65 m above bilinearly sampled ground. Index
the 1 m ground grid from its supplied origin. Join occupied cells sharing a side or
corner. Require at least three cells, ten returns and at most ten cells along either
axis. Four groups have the midpoint of their bounds 8 to 12 m from **both** axes.

| Corner | Midpoint in local axes (m) | Airborne returns | Mean site east, north (m) | Current patch centre (m) | Points per source |
| ------ | -------------------------- | ---------------: | ------------------------- | ------------------------ | ----------------: |
| SW     | −10.66, −9.91              |              127 | 23.49111, 28.82924        | 23.55881, 28.86610       |             3,139 |
| SE     | 8.83, −10.50               |              114 | 42.90051, 31.36447        | 42.89725, 31.36274       |             3,244 |
| NW     | −10.75, 9.81               |               72 | 20.37002, 48.26972        | 20.35437, 48.32421       |             3,109 |
| NE     | 11.53, 10.21               |              115 | 42.30730, 52.26020        | 42.29135, 52.23921       |             3,199 |

The aerial source digests differ. To check these particular corners we requested
the aerial point layer from Arrow's `StreamReference` at each patch centre,
radius 3 m and voxel setting 0.12 m. The archived cut gave the same counts.
Across 12,691 ordered XYZ triples the largest absolute coordinate difference
was 0.004 mm after rounding. This establishes local agreement only.

For the roadside returns take quarter seconds starting 10, 30, …, 1,190 s
after packet time `1788368604602585000` ns. Use packet timestamps, the recorded
RPM, beam corrections and slant ranges strictly between 2 and 62 m. The initial sample
contains 7,102,658 points from 0.75 m below to 5 m above the Arrow surface.
Use the same points for both placements. Require height in [2.10, 3.65) m under
both and a mean horizontal position within 1.75 m of the tabulated local midpoint.
Keep 0.12 m horizontal cells at that mean position seen in at least five windows.

Subtract each airborne mean from the roadside mean per window. Take the median
of each horizontal component across each half, then the length of that vector.
The final three columns repeat the check on the original scan using points within
0.15 m in 3D of a recurring return. Use the same sensor indices for both poses.

| Corner | Windows per half | Arrow by half (m) | Published by half (m) | Scan points | Scan Arrow (m) | Scan published (m) |
| ------ | ---------------- | ----------------- | --------------------- | ----------: | -------------: | -----------------: |
| SW     | 30 / 30          | 1.236 / 1.238     | 0.019 / 0.018         |          84 |          1.203 |              0.044 |
| SE     | 30 / 30          | 0.994 / 0.987     | 0.064 / 0.057         |         137 |          0.978 |              0.049 |
| NW     | 30 / 29          | 1.317 / 1.318     | 0.028 / 0.027         |          49 |          1.262 |              0.042 |
| NE     | 30 / 30          | 0.986 / 0.983     | 0.024 / 0.025         |          42 |          1.061 |              0.101 |

With one change at a time the largest published half discrepancy was 0.139 m
and the smallest Arrow discrepancy was 0.952 m. Try the median, midrange or
midpoint of the 5th and 95th percentiles for the centres, radii 1.50 or 2.00 m,
ten windows, 0.18 m cells, or height bands 2.30–3.50 and 2.00–3.80 m. Separately,
indexing the ground grid with a half-cell subtraction gave a largest published
discrepancy of 0.064 m and a smallest Arrow discrepancy of 0.987 m.

### Separate recording windows

Freeze the four sets of recurring sensor points. In four further 250 ms windows
at 175, 375, 765 and 975 s, retain points within 0.12 m in 3D of the corresponding
sensor set. Of 486,124 returns, 3,839 met this condition. Counts by window were
254/256/252/254 SW, 409/417/411/402 SE, 158/157/153/155 NW and 129/145/151/136 NE.
Compute one horizontal mean per corner and window under each transform. The table
gives median distances to the airborne means and the range over all 16 comparisons.

| Placement | SW (m) | SE (m) | NW (m) | NE (m) |    Range (m) |
| --------- | -----: | -----: | -----: | -----: | -----------: |
| Published |  0.017 |  0.059 |  0.030 |  0.027 |  0.016–0.071 |
| Arrow h1  |  1.240 |  0.989 |  1.318 |  0.976 |  0.953–1.327 |
| h2        |  1.058 |  1.181 |  1.033 |  1.258 |  1.023–1.281 |
| h3        |  5.715 |  5.704 |  5.744 |  5.759 |  5.704–5.761 |
| h4        |  4.825 |  6.850 |  5.506 |  7.700 |  4.824–7.718 |
| h5        |  7.311 |  7.970 |  6.492 |  7.379 |  6.486–7.975 |
| h6        |  5.301 |  8.425 |  6.996 | 10.084 | 5.300–10.099 |

These windows were held out in time for this comparison. The corner search used
the archived scene and both principal placements. The earlier local fit may have
seen the same objects. The groups appear stationary, but their identity and
surveyed centres are unknown. They give useful evidence on both axes without
providing a blind spatial hold-out.

## Why keep the waterfront check open?

The [east rail line test](survey-crosswalk-inventory.md#marinabroderick-and-lombardbroderick)
favoured Arrow in 2025. The central 80% of elevated returns in this strip spans
0.683 m laterally in 2023 and 0.675 m in 2025. A single fitted line can select
different parts of that width.

Use the line from (51.16054, 64.64762) to (83.20297, 69.70975) m ENU, measuring
distance from its first end. Count the lateral spread over 1–31 m, within 1.20 m
of the line, at 0.65–2.25 m above ground. For the sensor comparison narrow the
half-width to 0.92 m and select once at the mean 3D position under both placements.
For each position separately, measure distance in 3D to the nearest airborne
point within 2.60 m of the line and −1 to 33 m along it. Exclude noise and
withheld NOAA returns. For the [2025 NOAA survey](https://www.fisheries.noaa.gov/inport/item/80225)
use the local linear conversion from EPSG:6339 to site ENU and subtract the
2010–2025 motion (−0.286 m east, +0.443 m north). Keep NAVD88 heights unchanged.

| Sensor sample                    | Airborne year | Arrow median / p95 (m) | Published median / p95 (m) |
| -------------------------------- | ------------- | ---------------------- | -------------------------- |
| Four extra windows, 1,820 points | 2023          | 0.134 / 0.681          | 0.091 / 0.174              |
| Same windows                     | 2025          | 0.184 / 0.656          | 0.207 / 0.362              |
| Registration scan, 214 points    | 2023          | 0.123 / 0.664          | 0.103 / 0.214              |
| Same scan                        | 2025          | 0.183 / 0.650          | 0.222 / 0.399              |

Under the half-cell convention the window sample drops to 1,098 points. The
2025 medians remain lower for Arrow (0.193 against 0.235 m) and p95 remains lower
for the published placement (0.404 against 0.797 m). Different sampling densities
and visible faces affect these distances. Keep the disagreement in the review.

## Do the two regular patterns follow the paint?

Use the [two saved revisions](survey-crosswalk-inventory.md#saved-revisions-and-public-paint)
and the published placement only. Number stripes from one in saved step order.
Resolve coordinates along the unit step and the unit span, preserving their skew.
Use returns within 0.15 m of ground and trim 0.60 m from each end for this test.
Sample median raw intensity every 0.05 m along the step, starting 1 m before
stripe one. Require at least three points within 0.12 m. Keep contiguous bright
runs at least 0.20 m wide at thresholds 30,000 in 2023 and 45,000 in 2025.
Match a run midpoint only when it is the sole candidate within half a pitch.

**Broderick.** All seven have a match in both years. The largest absolute offsets
are 0.131 and 0.149 m. To check the ends within 0.20 m of each centre line, take
0.05 m steps along the span with a 0.16 m sampling radius along that axis.
Within 0.75 m of each end require three consecutive dark bins followed by three
bright bins moving inwards. The 2023 source supports 13 of 14 transitions, missing
the north end of stripe six. Varying the threshold by 1,000 gives 12 to 14.
The 2025 source supports zero at all three thresholds. Sparse samples can fail
this test. The [original roadside check](survey-crosswalk-display.md#can-the-original-returns-locate-both-ends)
supports both ends on four stripes.

**Marina Boulevard.** The saved pitch is 1.475 m. Both airborne profiles show a
growing displacement towards the north. Stripe three lacks a unique match in
both years and stripe eleven lacks one in 2025.

| Stripe | Offset along step in 2023 (m) | Offset along step in 2025 (m) |
| ------ | ----------------------------: | ----------------------------: |
| 8      |                         0.350 |                         0.450 |
| 9      |                         0.424 |                         0.474 |
| 10     |                         0.499 |                         0.574 |
| 11     |                         0.624 |                    Unresolved |
| 12     |                         0.074 |                         0.624 |

Moving the thresholds by 1,000 leaves stripe ten at 0.499 m in 2023 and
0.549–0.574 m in 2025. At stripe twelve the range across both years grows to
0.049–0.624 m. Fitting a straight progression by least squares to the nine
shared matches through stripe ten gives pitches of 1.536 and 1.540 m. The
largest residuals are 0.097 and 0.082 m. Extrapolating would put stripe twelve
at 16.810 or 16.882 m from the first saved centre instead of 16.226 m. Neither
fit verifies the far end.

The recording provides a separate contrast check. In a strip extending 0.22 m
each side of stripe ten's saved centre, raw intensity medians in the first and
second halves were 42 and 54 (29 windows each). Move the strip 0.38 m along the step towards the
north and the medians rise to 91 and 99 (30 each). At 0.60 m along the step they are 80 and
85 (30 each). Stripe six had no returns in its central strip in either half.
This supports checking the spacing. It leaves the full count and outer bounds
unresolved.

## What would change the decision?

1. Use a disposable copy of the exact current bundle and the verified scan.
   Compare the frozen transforms with a new spatial hold-out across Broderick,
   including a measured edge perpendicular to the waterfront. Test ground,
   façades, rank, separation and agreement from independent starting poses.
   The four matching patches cover only a small part of the bundle.
2. After placement review, verify the western Broderick boundary and both Marina
   kerb ends against a dated marking survey or a second view that resolves the
   missing bands. Check the west approach for a change since the 2024–25 imagery.
   If the archive cannot supply those views, prioritise them on a field visit.
3. After those checks, use the latest accepted revision as the expected
   revision for any change. Reopen it in Street Painter, repeat the building and
   lane checks and compare the exported and saved strokes overhead and obliquely.
   Keep the existing 19 strokes reproducible in the meantime.
