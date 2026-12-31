# Which road surface does an accumulated scan select?

**Keep the five placements unchanged.** At Fulton–Divisadero the usual ground
test changes from a fail to a pass merely by changing which points define the
plane. The same 273 returns common to both tests have identical errors. At
Lombard–Broderick the tests have **no** matches in common. Both fail. A lower
number on a different set of points cannot establish that a car, a kerb or a
crossing is in the right place.

On 31 December 2026 I reopened all five Arrow scans with a saved frame interval
in VelocityVisualiser (VV). I tested how the ground selection affects the
[site checks](survey-crosswalk-inventory.md#current-coverage), and checked
the proposed paint at Fulton separately. This is a retrospective comparison
on existing recordings. I left the recordings, poses, paint, scoring rules and exports unchanged.

## What did VV reopen?

In Runs I opened each original short recording, selected the decision under
Align → Records, checked both ends of the interval and opened Street Painter.
These are manual placements. VV shows one-based frame numbers. The stored
capture references below use inclusive zero-based indices. The point count in
the view describes what VV displayed. I requested the full registered layer
separately for the numerical comparison.

| Junction              | VV frames / total | In view | Full scan centres | Registered points served | Largest distance (mm) | Marks in Street Painter |
| --------------------- | ----------------- | ------: | ----------------: | -----------------------: | --------------------: | ----------------------- |
| Pierce–Haight         | 2–101 / 905       |  70,483 |           168,047 |                   70,568 |               0.01183 | None                    |
| Fulton–Divisadero     | 142–241 / 905     |  92,790 |           197,749 |                   93,740 |               0.01475 | None                    |
| California–Lyon–Baker | 145–244 / 904     |  71,085 |           162,240 |                   71,208 |               0.01509 | None                    |
| Laguna–Eddy           | 25–124 / 904      |  67,414 |           166,044 |                   67,495 |               0.01232 | Four groups of seven    |
| Lombard–Broderick     | 10–109 / 904      | 118,118 |           301,840 |                  119,967 |               0.02592 | Eight on the north side |

For each frame, match its ID and nanosecond timestamp to the VRLOG index.
Keep finite points in classes 0 and 2 at native cadence. Follow VV's
`FrameAccumulation.thinned` using 5 cm cubes. Multiply XYZ in double precision
by the reciprocal of the single-precision cell size and floor each axis.
Accumulate in frame and point order. Round the means to single precision and
sort by cube key in XYZ order. Each count agrees with Arrow's stored scan size.

Apply the saved sensor-to-site rotation and translation in metres. For the
registered scans layer of `StreamReference`, request 65,536 points per message
and read to layer completion. All 422,978 served points had unique nearest
centres, in increasing order, within 0.03 mm in 3D. That checks the recording,
interval and transform on the returned subset. It says nothing about absolute
geographic accuracy or the individual centres the service omitted.

## Which points determine the height?

Compare four plane fits at each fixed pose. Use all 100 frames, the first
50 alone, the last 50 alone, then just those original 5 cm centres whose
cube contains a return in **each** half. Keep each such centre's original
coordinates. Also fit each of the hundred frames individually. Height here
is the perpendicular distance from the sensor origin to the fitted plane.
Agreement counts single frames within 0.15 m of the all-frame distance.

| Junction   | All (m) | First (m) | Last (m) | Both halves represented (m) | Single-frame median (m) | Agree / 100 | Centres present in both halves |
| ---------- | ------: | --------: | -------: | --------------------------: | ----------------------: | ----------: | -----------------------------: |
| Pierce     |   2.476 |     2.380 |    2.473 |                       2.474 |                   2.413 |          97 |                        126,234 |
| Fulton     |   1.553 |     2.417 |    1.414 |                       2.269 |                   2.214 |           0 |                        126,240 |
| California |   2.107 |     2.096 |    2.092 |                       2.171 |                   2.135 |         100 |                        124,482 |
| Laguna     |   2.469 |     2.530 |    2.456 |                       2.524 |                   2.522 |          84 |                        111,541 |
| Lombard    |   1.387 |     2.000 |    2.223 |                       2.189 |                   2.194 |           0 |                         99,590 |

At Lombard, 8,124 of the 9,981 candidate centres within 8 cm of the
all-frame plane occur in just one frame. At Fulton the count is 1,812 of
3,513. For comparison, Pierce has 457 of 4,731, California 742 of 5,775
and Laguna 458 of 4,688. Count support after refitting on the original
candidate list. A point seen once can be a real surface, and a stationary
vehicle can recur in both halves. These counts do not identify the objects.

## Does a different plane improve the placement?

Only the plane used to select ground changed. Always score the same prepared
100-frame sample before that selection. Distances are absolute point-to-plane
residuals in metres. The first two counts show all matches and those within
20 m of the sensor. The façade p75 comes from Arrow at the saved pose.

| Junction   |    All, near | Both halves represented, near | Ground p95 all → both (m) | Single-frame fits with p95 ≤ 0.20 m | Façade p75 (m) |
| ---------- | -----------: | ----------------------------: | ------------------------: | ----------------------------------: | -------------: |
| Pierce     |     639, 562 |                      676, 617 |           0.2842 → 0.2852 |                               0/100 |          0.140 |
| Fulton     |     746, 296 |                    1,207, 950 |           0.2676 → 0.1376 |                              99/100 |          0.117 |
| California | 2,146, 1,399 |                  2,037, 1,338 |           0.1041 → 0.1155 |                             100/100 |          0.245 |
| Laguna     | 2,177, 1,650 |                  2,178, 1,653 |           0.0801 → 0.0842 |                             100/100 |          0.158 |
| Lombard    |       306, 0 |                    2,439, 970 |           0.2987 → 0.2765 |                               0/100 |          0.198 |

Count each sample once across the two selections. The last column measures
the union as a diagnostic. It includes ambiguous returns from both selections.

| Junction   | Common | All only | Recurring only | Union | Over 0.20 m | Union p95 (m) |
| ---------- | -----: | -------: | -------------: | ----: | ----------: | ------------: |
| Pierce     |    607 |       32 |             69 |   708 |         219 |        0.2856 |
| Fulton     |    273 |      473 |            934 | 1,680 |         119 |        0.2286 |
| California |  1,948 |      198 |             89 | 2,235 |          41 |        0.1228 |
| Laguna     |  2,089 |       88 |             89 | 2,266 |          17 |        0.0860 |
| Lombard    |      0 |      306 |          2,439 | 2,745 |         868 |        0.2832 |

At Fulton the common points score 0.1428 m under either selection.
Of the 473 points dropped, 93 exceed 0.20 m. Of the 934 added, 21 do.
Even choosing the first 50 or the last 50 changes the result from 0.1120
to 0.2151 m. Show both subsets in VV and check the disputed returns against
independent road patches before considering any change to the evaluator.
Keep the standard score visible throughout.

### Do the results repeat later?

Freeze both initial planes. Apply each to two further disjoint 100-frame
intervals, indices 401–500 and 701–800, in each short recording. Require
strictly increasing timestamps and build a fresh sample from each interval.
Each pair gives the ground p95 in metres using the original all-frame
plane, then the original recurring plane. The last two columns give the p95
after refitting the recurring plane within each later interval.

| Junction   |         401–500 |         701–800 | Fresh recurring fit 401–500 | Fresh recurring fit 701–800 |
| ---------- | --------------: | --------------: | --------------------------: | --------------------------: |
| Pierce     | 0.2851 → 0.2842 | 0.2822 → 0.2819 |                      0.2842 |                      0.2820 |
| Fulton     | 0.2679 → 0.1127 | 0.2625 → 0.1199 |                      0.1096 |                      0.1299 |
| California | 0.1234 → 0.1769 | 0.1041 → 0.1219 |                      0.1123 |                      0.0963 |
| Laguna     | 0.0882 → 0.0912 | 0.0929 → 0.1099 |                      0.0861 |                      0.1090 |
| Lombard    | 0.3057 → 0.2726 | 0.2969 → 0.2751 |                      0.2683 |                      0.2756 |

Two previous rotation trials give useful controls. Left-multiply the saved
rotation by the rotation vector in site axes (radians) and add the vertical
offset in metres, leaving east and north fixed.

- **Pierce**, (0.12734023, 0.02618018, 0), +1.56530 m. The recurring
  selection gives 0.0533, 0.1403 and 0.0513 m over the three intervals.
  The [kerb disagreement and movement near the end](survey-crosswalk-inventory.md#how-far-does-the-pierce-correction-get)
  still need separate checks.
- **Lombard**, (−0.014117064, −0.003642157, 0), +0.098834905 m.
  The corresponding results of 0.2122, 0.2146 and 0.2082 m all miss
  the limit. Keep the northern mark as saved and leave the southern
  extent and the [frontage](survey-crosswalk-inventory.md#assigned-returns-at-the-north-point-and-lombard-frontages)
  open.

California still fails the façade check. At Laguna the ground and façade
checks pass. Retain the gap in stripe six of south row
`gms:01MB4D5SVSZVCHV60XB3ZY91QK`. That span has seven stripes drawn in
eight pieces. A split in a stripe does not add a stripe to the count.

## How many groups are there at Fulton?

The [SFMTA signal plan, printed sheet E-9.0 revision 2](https://safitwebapps.blob.core.windows.net/$web/Signal_Inventory/Current_PDF/DIVISADERO_FULTON.PDF#page=1)
has signal notes dated 23 July 2025. It depicts two separate groups of five
on each of the north and south approaches, plus nine bars on each of the
east and west approaches. This is design context only. No coordinates came
from the drawing. The [May 2024 NAIP image](survey-crosswalk-inventory.md#sources-and-review-method)
partly obscures the south side.

I checked public-domain [April 2023 USGS 3DEP B23 returns](https://www.fisheries.noaa.gov/inport/item/73386/full-list)
independently of the drawing. For site `808580b03`, subtract (−57.63, 22.14)
metres from east and north, then project on the unit vectors parallel to
(1, 0.16) and (−0.16, 1). Use positive intensity from ground class 2 with
flag mask 12 clear at all available depths. Bin along the first axis for
north and south and the second for west and east. Split each transverse band
at its midpoint and count peaks again on each half.

| Group     | Along (m)    | Across (m)      | Whole / low / high | What remains open                                                    |
| --------- | ------------ | --------------- | ------------------ | -------------------------------------------------------------------- |
| Northwest | −9.8 to −1.1 | 9.2 to 11.1     | 5 / 5 / 5          | Check kerb and island ends                                           |
| Northeast | 1.1 to 9.3   | 9.2 to 11.1     | 5 / 4 / 4          | Different outer peaks drop out. Proposal `1DR139D` covers just three |
| Southwest | −9.8 to −1.1 | −8.8 to −7.0    | 5 / 5 / 5          | No local proposal. Keep separate from the eastern group              |
| Southeast | 1.1 to 9.3   | −8.8 to −7.0    | 6 / 6 / 6          | Irregular spacing. Do not infer a sixth bar                          |
| West      | −6.0 to 8.3  | −12.65 to −10.1 | 9 / 9 / 9          | Check both ends of `YC2WHMS`                                         |
| East      | −6.0 to 8.3  | 9.9 to 12.45    | 9 / 9 / 9          | Recheck the eight proposed in `81X3FVW`                              |

Average intensity in 0.10 m bins, interpolate empty bins linearly with
constant ends, then smooth with a Gaussian of σ 0.11 m. Require eight bins
between peaks and prominence of at least 30% of the smoothed 90th minus
10th percentile range. Southeast peaks fall at 2.25, 3.75, 4.65, 5.55,
6.35 and 8.35 m. The intervals range from 0.80 to 2.00 m. They do not
establish a regular group.

### Can the recording locate both ends?

Use the [original Fulton packet sample](survey-crosswalk-inventory.md#inputs-for-the-three-comparisons)
separately from the short VRLOG. Use the 60 quarter-second windows starting
at 10 s and every 20 s thereafter. Project each east and west peak onto
the proposal's fourth-corner axis at half the length of its first edge.
Fit a straight line to projected distance against stripe index to impose
equal pitch. Keep the proposed first edge, parallel ends and widths fixed.
These test rectangles can extend beyond a proposed corner. None is a saved
boundary.

Inside each end, look for returns in the terminal 0.35 m at intensity
at least 80 within 0.15 m of mapped ground in at least three windows in
each half of the recording. Count the bars that qualify by end.

| Group | Width (m) | Fitted pitch (m) | First end | Other end | Both ends |
| ----- | --------: | ---------------: | --------: | --------: | --------: |
| East  |      0.65 |             1.60 |       2/9 |       0/9 |       0/9 |
| West  |      0.64 |             1.59 |       1/9 |       1/9 |       0/9 |

Using the individual peaks gives the same counts. Even removing the intensity
threshold gives both ends on just one east bar and no west bars. Seek a dated
view showing the road-to-paint transitions, kerbs and both islands together.
Keep the six groups open. Check the southeast pattern directly before fitting
a regular group there.

## What reached the web?

I compared the served placement and compressed vectors for all 27 public
surveys byte for byte with main at the revision below. All 54 files matched.
I also compared the crossing arrays with the saved export readbacks and
checked their source row IDs against a fresh `ListStreetUse`. The standard
vectors carry 22 spans with 179 stripes in 180 pieces. The separately
[verified Marina overlay](survey-crosswalk-inventory.md#saved-revisions-and-public-paint)
accounts for two more spans and 19 stripes. This file comparison does not
retest rendering, occlusion or Marina's historical alignment.

At the time of this check, before the east Jackson save at Polk, Arrow
held 28 spans and 234 stripes across eleven surveys. See the
[current inventory](survey-crosswalk-inventory.md#current-coverage) for later
saves. Keep these four spans out of the standard release until the
placement checks close.

| Junction             | Spans / stripes held | Evidence still needed                                                                                                                                                                                   |
| -------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Columbus–North Point | 2 / 21               | Locate the ground-level wall or opening at 1255–1275 Columbus against the [assigned returns](bryant-lanes-and-frontage-review.md#what-hid-the-north-point-track). Preserve the blank in the east group. |
| Lombard–Broderick    | 1 / 8                | Check the surface at 2525 Lombard and the local road level independently. The rotation trial still fails.                                                                                               |
| California–Steiner   | 1 / 7                | Resolve the public transform, stable interval and [station frontages](survey-crosswalk-inventory.md#do-the-two-station-footprints-contain-solid-walls).                                                 |

Bryant's three public spans match the saved revisions. Check the
[inland ends](survey-crosswalk-inventory.md#further-checks) and waterfront
access separately. Neither December recording has an accepted scan
or public survey. Keep the [Union–Fillmore lead and Broadway alternatives](bryant-lanes-and-frontage-review.md#does-the-side-view-settle-the-union-frontage)
open. The accumulation test cannot locate either recording.

## Repeating the comparison

VV used main `59e93fb1b044deac1d29115c77566eb8e0486dfe` on Hydra,
the isolated playback server used `2568f8ac67227d41d468ef09fc135a04a7fa769b`
and Arrow reported Gerardus `8ba93b3a3425`. I used `GetSiteModel` across all
29 survey sites and the five capture references below. Do not apply this
selection to Scott–Clay's separate pre-bump packet windows. Two sites have
two scans each and two sites have none. The other scans have no comparable
saved frame interval.

1. Keep sensor ranges from 1 to 60 m inclusive and take the first centre
   in each 0.15 m cube in input order. Reserve every fifth point starting at
   index four for scoring. The plane fit sees all prepared points including
   these, so this split alone is insufficient as independent validation.
2. For the plane, keep sensor Z below −0.3 m and horizontal range from 1.5 m
   up to but excluding 40 m. Use the Gerardus ground fit, seed `0x5ca1ab1e`,
   stride the larger of one and the integer quotient of candidate count by
   4,000, and 500 triples. Skip degenerate triples and normals more than 35°
   from vertical. Keep the first best count within 0.08 m and refit by least
   squares on the full candidate list within that band.
3. Use the 3DEP prefix through depths with spacing at least 0.15 m. Centre
   the 125 m radius on sensor east and north rounded to the nearest 25 m.
   Exclude points with flag mask 4 set or class 7 or 18. Keep the first return per 0.15 m
   cube, then ground class 2. Use the saved pose to map the scoring points.
   Require distances below 0.15 m to the sensor plane and below 0.30 m
   vertically to the bilinear ground grid.
4. Find the nearest reference within 1 m and estimate its upward normal
   from the nearest 12 reference points. In ascending order of covariance
   eigenvalues require the middle value at least 2% of the largest,
   the smallest at most 4.5% of the sum, a nonzero sum and normal Z above
   0.9. Sort absolute projected distances and take the nearest rank to
   0.95 times the last zero-based index, rounding ties up.
5. Check the original result with `EvaluatePose` at the saved transform,
   refinement off and residuals included. All five ground match counts
   agree. The local p50 and p95 agree with the service within 0.000001 m.
   All alternative selections and rotation trials ran offline.

### Frozen inputs

These are the 90-second recordings. The
[longer replays](survey-crosswalk-inventory.md#matching-the-eleven-archived-replays-to-the-web)
can share a capture reference. Verify the byte digests before using an index.
All five short recordings identify build `ab787541c3cd9bfb2ac08422f88867caea3d1fed`,
tuning `d948a67f4943536228026af276fac107f60497be7a4f8e2c98962c1717721755`
and configuration `ba9d319f60138b520b4eace9bc1eef26e7c45589c5781f2b7a1bbcf92e1c2d56`.
No tuning parameters were changed. Times are Unix nanoseconds from the
recording header. The record identifies the sensor-to-site pose in metres.

| Junction   | Site        | Capture and interval                            | Decision                         |
| ---------- | ----------- | ----------------------------------------------- | -------------------------------- |
| Pierce     | `808580a67` | `e305c080-21b5-40d0-bcea-eb944112ca21#f1-100`   | `gms:01M64QWTNPJC43T8PTB8HJ4XZJ` |
| Fulton     | `808580b03` | `a8e10ca8-51a2-4d80-9c51-3f974e84466e#f141-240` | `gms:01M64SA0EFBKQK6ZB9Q5B8C0HS` |
| California | `808580cb7` | `d10fba15-aeab-445b-88b6-5e8d9fb6e895#f144-243` | `gms:01M64Y5S3BNZTY2CTTQJW155PV` |
| Laguna     | `808580bc5` | `faab8236-a0c6-42cd-a027-e82e4604ee95#f24-123`  | `gms:01M65714J5XHHJPWBYM3WPZ3D1` |
| Lombard    | `808580d49` | `d6f820e9-6f9f-43e9-8b7d-8fac67fc2b18#f9-108`   | `gms:01M65C8GPFW8M1PEW4F9M54TZY` |

| Junction   | Start                 | End                   |
| ---------- | --------------------- | --------------------- |
| Pierce     | `1788294505196494330` | `1788294595191243330` |
| Fulton     | `1788296433731354330` | `1788296523725764330` |
| California | `1788298461213807330` | `1788298551115439330` |
| Laguna     | `1788302856580685330` | `1788302946479978330` |
| Lombard    | `1788367162219551330` | `1788367252126602330` |

The following identifiers use SHA-256. Hash the original header bytes
followed by the binary index. Separately concatenate the 300 length-prefixed
protobuf frame records in interval order, including each four-byte
little-endian length. The intervals are the saved range followed by 401–500
and 701–800.

| Junction   | Header and index                                                   | Selected frames                                                    |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pierce     | `1e4ddc8256bad74d378ad84036822531b3ec5b0b4ddba33b0bc5527a3f9af854` | `28e7632566f878cbf4754b30c59d728d24d2a38b04cb5d965fbfac7abc4e8d54` |
| Fulton     | `987e9fe864249c946a01a183e0bd49b0818bd6f52c6b46339ae856bda036a9e5` | `76363bd063667278d1e89c72fa5921dc87d5202a70f31605e108d128183d9720` |
| California | `1f327957fcbd87007ca2e7f1202a211cb2da64d291237daf53c4cb3281b36167` | `7936adc964508c9b6bc16dafb3989345d39d77bf3a0d7bb51839ff38d18b2e06` |
| Laguna     | `55c080570fb7fd372c4e05e197f47d0ebb76db9962a49cf3f5b067edf7439ac3` | `58c5cdac9f498ce5291b28fc8d76900c10fd0de173b5818e188ac42e7532d692` |
| Lombard    | `8384321a9db7dc2c568053c363c8c6301b6ee859b663e5066bb285252041894e` | `ab93028b66164680788e33b79f33c88d71792a4af24add6a31167b6aae5f3722` |

| Junction   | Arrow scan                                                         | Served bundle                                                      |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pierce     | `87a699cae10d2b6b155f46813b47d69a6d7750b7edad6998273cc9f0032f5200` | `59843093312d9783b6ca03d174fd29712e2855daa859ac4cde5ebbdd98aa0079` |
| Fulton     | `c5ca38bd8f7b8610c4409646e74b647a6b07b828130d94bf7468fe9e396b0678` | `65dfbd48436b8931868cca806cb886f0f0b5f97c65480453f7de269ff754ce33` |
| California | `a8560c0a1e31456ad1ddf97d993fad03df10db3dac67ba2e67c8664e6ffcf1fa` | `9f1aa920ed57a23b1803fac10f15f907e27aa01977c3f96bebfe4d73c2f803aa` |
| Laguna     | `a4aad02822db80869081b3e028f22c74bd90d83dbaee9deb7f0203ff2fa33402` | `0afe920a0dca4e48c378c49399e668891525cb71361ccdc0ef3008456fb72084` |
| Lombard    | `6eadd4c836b4237950a794158206dc6621709e1d6d6e8e5ddbbd39240a5a553d` | `104f88c95df19da2400567ee124de766644057da1eca173930b0f9a63425ec6e` |

| Junction   | 3DEP aerial array identifier                                       | Ground binary                                                      |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Pierce     | `a502b38992bb8883728cdf1a5c175b2e2eafd1a569e029416ca75e289d39b496` | `6cf6841451c73ffe4e72407bc48c272126eb30906aaa033cd198ffeabbcca79b` |
| Fulton     | `808ab7e9aa68a33a8e93644abd4189b19731243e8d4c9551d0c86a7056e8dcdd` | `65e894f8207e1e4042b0bfe871c903233828f338b0178f3dfbe4c84e7fbbd63a` |
| California | `d50eccefc2f9b9702a6b10457d033f2fad227efa7f746101b67cb32ed4e1150a` | `c6a274b72b49c8163b417bcd1ee33719171e076251b7fc644856c56c6c02b04c` |
| Laguna     | `2f2bfe836566a32331af6f1c1d5fc95209db5296e435326e6c2b66dabbda4ab6` | `a19b1eaeb5b66c3ec48f2ae45a2a3ca09ce959ef26480177cae4938ec0ba7b4f` |
| Lombard    | `0a5ff35000443f5d731b958f4c2900064e5cd1b61580251a522175c51c02d0bb` | `5ce22efc053b83a41141235445859ded196f578f85c2d8e6ea7bd24150d3a678` |

For the Fulton end check, the original packet file has digest
`ae6c6f0660c7755801100949e2dfec2143c9ae3c67790db2ee2d3d3fe27e2e00`.
The sampled returns have digest
`387eb51b6aaadfa52e85f8920da3e0ebb5487de7c6f9b95550a9bc9a63642623`,
the proposal set
`89f28162e53b431e4e4ccd80677c8af8790ed7c3c05f42526f4343b975512225`
and the SFMTA drawing
`d11a4faa2445f2525333831272e6713ed1146f8d81950364fb487da53d80b7f2`.
