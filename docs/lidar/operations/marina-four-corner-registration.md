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

## Does the west kerb distinguish the placements?

**The west kerb favours the published placement when we compare the same stretch
of street.** It runs across the direction of the waterfront. It also changes
height along Broderick. Using the same reference slice for both placements can
reverse the result.

On 30 December we checked a separate area south of the four corners. The airborne
step lies around x = −6.4 m, about 0.3 m west of the mapped line. We used the
measured heights.

We checked the current site and model on Arrow immediately before and after
streaming the aerial layer at (29.67542, 17.60098) m ENU with radius 8.5 m
and voxel setting 0.12 m. Both reads matched the frozen bundle and model above.
Excluding 15 class 7 points from the archive left the same 26,318 classifications
in order, with at most 0.002 mm difference on any coordinate. The streamed XYZ
triples in order as little-endian float32 have SHA-256
`2644daaa5276fc36fd3dd2da9069850bab6eaff6cd10967b4161eb4fff9271e1`.

### How we measured the step

Take six more quarter seconds starting 55, 255, 455, 655, 855 and 1,055 s after
the same first packet. These contain 730,107 returns in the 2–62 m range. Keep
these windows separate from the original 60 and from the four corner checks.

- Split y from −28 to −16 m into six 2 m slices. Select once at the mean position
  under the two transforms. Require x within 0.70 m of −6.40 m and height within
  0.35 m of the ground under both. Use the mean of the two transformed elevations.
- Take the median elevation of each occupied 0.05 m bin across the kerb.
  Try every split leaving six occupied bins each side. Choose the split with
  the smallest mean absolute deviation from the two side medians, taking the
  first minimum. Locate it halfway between the adjacent occupied bin centres.
- For each pose, add that slice's mean horizontal displacement from the midpoint
  to the measured x and the y limits of the reference slice. Measure the step on
  the 2023 airborne returns in those y limits with the same bin rule and height
  tolerance. Compare x. Score the two recording halves separately and the scan once.

| Sample              | Kerb points | Comparisons | Arrow median / max (m) | Published median / max (m) |
| ------------------- | ----------: | ----------: | ---------------------- | -------------------------- |
| Six extra windows   |       4,252 |          12 | 0.103 / 0.168          | 0.033 / 0.102              |
| Original 60 windows |      39,186 |          12 | 0.095 / 0.136          | 0.058 / 0.102              |
| Registration scan   |         219 |           6 | 0.073 / 0.185          | 0.033 / 0.118              |

The fixed midpoint slices put both candidates against the same y limits even
though their returns are about 1.2 m apart along the kerb. This gives median
errors of 0.069 m on Arrow and 0.092 m on the published pose for the 60 windows.
The two southerly reference steps are only 73–75 mm high, against 140–165 mm on
the next four. With the reference slices at the corresponding street positions,
the published median stayed smaller for all three samples when we varied bin
width to 0.04 or 0.06 m, shifted the centre by ±0.025 m or varied the half-width
to 0.60 or 0.80 m, one change at a time. The largest published error reached
0.258 m in those checks.

This is a local cross-check. We explored the strip using both placements, and
the original registration may have used the same kerb. The east rail, full
bundle and independent registration gates still matter.

### What was above the height cut?

The original extract stops at 5 m above Arrow's surface. Direct reads of the six
extra windows recovered 349 points in the west frontage patch, all higher than
that. The registration scan contains 19 there. At the mean of both horizontal
positions require x within 0.85 m of −11.18 m and y from −27 to −23 m. Use
2.5–7.5 m above ground under both poses.

We checked the aerial layer again at (25.42942, 13.88346) m with radius 5 m.
The site and model stayed fixed. After excluding 16 class 7 archive points, all
9,443 classes agreed in order within the same 0.002 mm coordinate tolerance.
The streamed XYZ digest was
`ce8abdf9c9a7b4a21f45e9c862cdf4b64e740f5957cb78be96c7ceff32084237`.

Measure distance to the nearest airborne point in 3D. The reference patch
within 1.65 m of the same x, from −29 to −21 m in y and 4–9 m above the ground
contains 1,002 points in 2023 and 183 in 2025. Pairs below are median / p95
in metres for the same sensor points.

| Reference | Extra windows, Arrow | Extra windows, published | Scan, Arrow   | Scan, published |
| --------- | -------------------- | ------------------------ | ------------- | --------------- |
| 2023      | 0.227 / 0.492        | 0.154 / 0.384            | 0.192 / 0.460 | 0.177 / 0.372   |
| 2025      | 1.545 / 1.790        | 0.683 / 1.302            | 1.487 / 1.764 | 0.657 / 1.249   |

Each extra window favoured the published placement against 2023. Its medians
were 0.148–0.161 m against 0.199–0.231 m on Arrow. The absolute distances still
matter. Of 349 points, the 71 below 6 m in mean height had a 0.329 m median
even on the published placement. The 2025 reference is sparse here. Neither
test identifies a surveyed wall plane or verifies ground-level clearance.

## What did the other two approaches show?

**Treat the west approach as provisionally unmarked. Leave the northern access
unresolved.** We found no repeated west pattern like the two known crossings.
A separate transverse line or a change outside the visible strips remains possible.

The [August 2022](https://www.fisheries.noaa.gov/inport/item/69582) and
[February 2025](https://www.fisheries.noaa.gov/inport/item/75476) NOAA mosaics
are public domain in the US. NOAA dates the imagery to 4–7 August and 5–8 February
respectively. Use the 484 × 482 pixel crops at city node 27014000. The upper left
corner is (548738.513775, 4184425.536004) m in EPSG:6339. Use the centre of each
0.25 m pixel and the mean of the three colour bands. The crop SHA-256 values are
`023704ab186fb9a28891f347ef71bdd0f8cac4856fe6b82ad6c4c2a7b434959c` and
`c9c9dd71dc09c0fd104cd560c13b9c03f8de1c5365a96aee6a10820f6687eeec`.
Use the imagery for visibility only.

Use the same local axes as the corner check. Read 0.25 m bins along y from
−9 to 10 m on Marina and along x from −7 to 7 m on Broderick and the northern
access. Each strip spans 3.25 m across the bins. For LiDAR require points within
0.15 m of ground. Form medians in floating point from at least three samples.
A bright band has at least two adjacent bins at or above the threshold.
Missing bins break a band. Count the longest sequence
of band centres spaced 1.25–1.75 m apart, allowing intervening bands. This checks
whether we could see repeated paint. It cannot establish a stripe count.

The table uses the lowest thresholds and the published placement. Each figure
for the west or north is the largest over three adjacent strips.

| Approach              | Strip starts (m)         | 2022 image | 2025 image | 2023 airborne | 2025 airborne | 2026 first / second half |
| --------------------- | ------------------------ | ---------: | ---------: | ------------: | ------------: | -----------------------: |
| East, known crossing  | x 5.90                   |          6 |          7 |             7 |             6 |                    5 / 5 |
| South, known crossing | y −14.50                 |          5 |          6 |             5 |             5 |                    4 / 4 |
| West                  | x −16.50, −13.25, −10.00 |          1 |          1 |             2 |             2 |                    0 / 1 |
| North                 | y 6.75, 10.00, 13.25     |          1 |          1 |             1 |             1 |                    1 / 1 |

Repeat at thresholds 130/140/150 and 210/220/230 for the two images, 29/30/31
and 44/45/46 thousand for the airborne intensities, and 70/85/100 and 80/95/110
for the two halves of the original 60 windows. Also use 75/90/105 for the six
extra windows pooled together. Check both sensor poses. Shift the sampling box
by −0.50, 0 or +0.50 m on each axis in all nine combinations. At high thresholds
even the known east pattern disappears in some recording samples.

No west strip produced three regularly spaced bands. Only one north test did.
The middle strip, shifted +0.50 m in x and −0.50 m in y, gave centres at 4.50,
5.875 and 7.25 m at the 2023 threshold of 29,000. The last band touches the
sampling boundary. At 30,000 the sequence disappears. Both images and the 2025
airborne source show one broad band there at their lower thresholds. The recording
does not confirm three stripes. Inspect this area from the waterfront side.

## Which Marina stripes can the recording distinguish?

Use the existing east crossing's axes. Along the span take 0–4.381 m. Along
the step, test the saved centres and the two airborne progressions above. Their
intercepts and pitches in metres are (−0.085781, 1.536002) and (−0.057178,
1.539899). Keep the published pose fixed. Use returns within 0.15 m of ground
under both placements. In each packet window and laser channel take intensity
medians within 0.20 m of a centre and of two flanks 0.73 m either side of it. Require at least
three returns in each band. Subtract the brighter side from the centre. Compare
only channel and window pairs supported at every position being compared.

| Stripe | Channel | Windows shared by all three | Saved brighter | 2023 fit brighter | 2025 fit brighter |
| ------ | ------: | --------------------------: | -------------: | ----------------: | ----------------: |
| 9      |      37 |                          55 |              3 |                55 |                55 |
| 10     |      36 |                           1 |              0 |                 1 |                 1 |
| 11     |      36 |                          52 |              0 |                33 |                 3 |
| 12     |       — |                           0 |              — |                 — |                 — |

At stripe nine, median differences were −3.5, +77.5 and +75.0. Five of the six
extra windows supported all three positions. In those five, the centre was
brighter than both sides every time for each airborne fit and never for the
saved spacing. Stripe ten has only one three-way comparison.
Comparing the two airborne fits alone gives a brighter centre for both in
56 of 56 windows at stripe ten. At eleven their results diverge. At twelve
the median differences fall to +4.75 and +3.25 over 50 shared windows, then
+1.25 and −0.75 in the four additional shared windows.

Channel 38 crosses the **western edge of stripe six**, outside the earlier
interior sample. Keep −0.30 to +0.35 m along the span. Take the three bands
−0.30 to 0, +0.10 to +0.50 and +0.70 to +0.90 m from the saved centre along
the step. In the two recording halves the middle band had 863 and 829 returns
over 29 and 28 windows. Raw medians across the three bands were 32/82/35 and
38/86/44. In the two sets of three extra windows they were 32/83.5/35 and
37.5/82/41.5. This locates a bright edge. The beam samples different positions
along the span as it moves across the paint. It cannot establish the far end.

## Why do some Marina stripes disappear in the viewer?

The public viewer still has all 19 stripes. On 30 December 2026 I paused
the published recording at 65 s in a 1,265 × 712 window. I checked each
crossing at 90° and 42° with Google 3D scenery. I switched **Show paint
through scenery** on and off at each angle, then repeated all four views
with the [local height conversion](../../ui/google-3d-scenery.md#comparing-local-geoid18-with-the-city-height).
The camera showed GEOID18 −32.530 m.

- [Broderick](https://velocity.report/surveys/marina-broderick/?debug=true&replay-source=published&replay-paused=1&replay-time=65&crosswalk=gms%3A01M927R3XJ9RK6H63Q7T3PA38Q&crosswalk-view=overhead#evidence)
  showed all seven stripes at both angles with ordinary occlusion.
- [Marina Boulevard](https://velocity.report/surveys/marina-broderick/?debug=true&replay-source=published&replay-paused=1&replay-time=65&crosswalk=gms%3A01M927R3XKD8DFQQ61NCV95WRT&crosswalk-view=oblique#evidence)
  lost several stripes towards the waterfront at both angles. Drawing through
  the scenery revealed all twelve. The local height conversion left the
  obstruction in place.

In viewer `4d042fa71f`, the served copies of `scene-player.js`,
`scene-vectors.js`, `scene-horizon.js`, `scene-coords.js` and
`marina-review-geometry.js` matched `67fab1b3e79bde4ad75fe4384497306125bc8fa9`
byte for byte. The live placement and compressed vectors also matched.
The historical module supplied the paint. Both stroke arrays matched the
[historical projection](survey-crosswalk-inventory.md#saved-revisions-and-public-paint)
of the two saved rows. Use the displayed feature IDs in the links above.

I repeated the [triangle check](survey-crosswalk-inventory.md#does-any-paint-go-under-the-survey-surface)
one stripe at a time with this viewer's `createCrosswalkHeight` in sensor
axes. All vertices had terrain support. The largest area discrepancy per
triangle was below 2 × 10⁻¹⁵ m².

| Crossing         | Stripes | Vertices | Paint triangles | Intersections | Clearance (mm) |
| ---------------- | ------: | -------: | --------------: | ------------: | -------------: |
| Broderick        |       7 |      112 |              98 |           410 |          52–75 |
| Marina Boulevard |      12 |      144 |             120 |           597 |          54–69 |

The exported road surface clears every stripe. The scenery comparison
cannot distinguish an obstruction from a difference in the two surfaces.
Keep the measured heights and the ordinary depth check. I retained no
Google imagery and took no measurements from it.

## What would change the decision?

1. Use a disposable copy of the exact current bundle and the verified scan.
   Include the west kerb and a further independent spatial hold-out when
   comparing the frozen transforms. Test ground,
   façades, rank, separation and agreement from independent starting poses.
   The six matching patches cover only a small part of the bundle.
2. After placement review, verify the western Broderick boundary and both Marina
   kerb ends against a dated marking survey or a second view that resolves the
   missing bands. Include the northern access and the west stop line.
   If the archive cannot supply those views, prioritise them on a field visit.
3. After those checks, use the latest accepted revision as the expected
   revision for any change. Reopen it in Street Painter, repeat the building and
   lane checks and compare the exported and saved strokes overhead and obliquely.
   Keep the existing 19 strokes reproducible in the meantime.
