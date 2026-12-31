# What the drive past Beach and Buchanan adds

The 2 September 2026 drive saw two groups of three stripes on either side of
the small island west of Buchanan. Gerardus proposed only one of them as a
crosswalk. Neither group is ready to publish.

## What changes on the checklist?

This review on 31 December covers **26758000**, the Beach, Buchanan, Marina
and Lower Fort Mason junction in the Marina–Webster–Beach survey. The drive
passes the node at 73.275 s. It supplies the missing view of seven kerb
sections. It does not place the stationary sensor anew. Keep **26795000**,
the Webster junction, separate.

| Approach                                              | Evidence from the drive                                                                              | Decision and next check                                                                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Between the north-west kerb and the triangular island | Three long bars. The westernmost bar has weak patches.                                               | Keep the candidate. Check continuity and both ends of that bar at close range.                                                |
| Between the island and the south kerb of Beach        | Three short bars visible in two windows. This span is missing from the crosswalk proposals.          | Add to the review list. Measure the end nearest the change of surface and check whether there is any further bar at the kerb. |
| Buchanan south                                        | Two narrow transverse bands. Little bright paint between them.                                       | Hold the eight-bar proposal. Check the marking type and date, particularly after any resurfacing.                             |
| East of the bend                                      | A long proposal and a shorter one meet the same returns. Several bands also meet longitudinal lines. | Inspect the entire width from the opposite side, including both terminals. Do not count the two proposals as separate spans.  |
| Marina north                                          | A row of bright bands, with poor agreement through its middle.                                       | Inspect the middle, both ends and the island. Thirteen proposed slots remain unverified.                                      |
| Lower Fort Mason access                               | The drive does not isolate a further span on this access.                                            | Check the limit of public access and both kerbs. Leave presence unknown.                                                      |

The [city drawings](survey-crosswalk-inventory.md#marina-paint-and-surveyed-control-leads)
distinguish the divided spans. I rechecked STR-6619 and STR-6273 against their
recorded hashes. They help identify the approaches. All dimensions below
come from returns. The drawing dates and the date of the drive differ.

**No new Arrow revision, export or approval.** Keep the existing placement,
lane windows and empty crossing layer. The next useful evidence would be a
second, independently placed view across the island and Buchanan. Look for
the original survey controls from field survey 2011-82, a dated marking
record and an opposing low-level pass. The retained route index contains
one visit to this node. If these checks still lack support, collect the
two island faces and the inside and outside of the disputed paint ends
together with the kerbs and fixed building faces. A new visit establishes
conditions on its own date.

## Can the drive be placed without using paint?

The [stationary review](survey-crosswalk-inventory.md#marina-paint-and-surveyed-control-leads)
could confirm none of seven kerb sections seen from the air. I linked the
drive to the start of that route, fitted the ground and upright surfaces,
then tested the kerbs separately. All seven agree within 0.14 m in the
middle window. Every section repeats in at least two windows. These are
different views on one journey, with shared calibration and reference errors.

The [route bridge](route-intersections-2026-12.md) starts at mobile frame
380, session time 38.07590504054 s. The retained start match has 99.648%
held support and median distance 0.06279 m. Apply the fitted start link and
undo the levelling at both ends before applying the saved site pose.
The resulting map from local odometry to site east, north, up in metres,
acting on a column vector, is as follows.

```text
 0.66801137497  -0.74183225647  -0.05870013775  -33.51317903407
 0.74022199657   0.67050906347  -0.04988979465  -40.52023693300
 0.07636883333  -0.01012418285   0.99702823542    5.65941576255
```

Use half-open packet arrival windows in seconds from 2026-09-02 17:47:59 UTC.
Decode the ten Pandar40P blocks with the recorded angle and firing tables.
For zero-based block i subtract 28.58 + 55.56 × (9 − i) microseconds from
arrival and add the channel firing offset in microseconds. Advance azimuth
by the spindle motion during that offset. Interpolate the transformed point
between bracketing odometry samples at firing time. No retained interval
exceeded 0.15 s. Keep ranges strictly between 2.5 and 50 m, heights between
3.3 and 15.5 m and both horizontal coordinates within 45 m of (85, −118).

| Window         | Seconds | Packets | Longest packet gap (µs) |    Points | East (m) | North (m) | Yaw (°) |
| -------------- | ------: | ------: | ----------------------: | --------: | -------: | --------: | ------: |
| A, approaching |   66–71 |   9,001 |                   7,551 | 2,402,594 |  −0.3843 |   −0.5288 | −0.3997 |
| B, passing     |   71–76 |   9,000 |                   4,947 | 2,609,971 |  −0.3702 |   −0.5062 | −0.3643 |
| C, leaving     |   76–82 |  10,799 |                   5,222 | 2,573,657 |  −0.3652 |   −0.5069 | −0.3481 |

### Ground and walls

Reserve 6 m squares where floor(E/6) + 2 × floor(N/6) is divisible by
three. For ground take means of 0.5 m cells with at least 12 points,
height standard deviation below 0.04 m and mean within 2 m of the 1 m
bilinear terrain. Exclude all 20 proposed rectangles with a further 2 m
on each side. Also exclude the rectangle from −2 to 5.7 m along and
−2.4 to 5.6 m across in the short-span frame defined below.

Use the 8,712 remaining training centres from A and C together. Relative
to (85, −118, 5.2), fit the excess height as a × east + b × north + c.
Start at the median with zero slopes. Multiply design and target by
1/(1 + (residual/scale)²) at scales 1, 0.5, 0.2, 0.1 and five rounds
of 0.05 m. The slopes are 0.01103746334 and −0.01108509495.
The intercept is 0.99946029342 m. Rotate about the stated centre by
rotation vector (−b, a, 0) radians, then lower by c. Including the
previously unproposed area changed the intercept by only 1 mm.

For horizontal alignment, use surfaces 2.25–8.5 m above terrain. Take
the 2023 airborne classes 1 and 2 within 50 m on each axis of that centre,
excluding flag bits selected by mask 12. Keep one point per 9 cm voxel.
Use every third mobile point and 10 cm voxels. Take the first point per
40 cm voxel as a seed and project it onto the local plane within 0.72 m.
Require eight neighbours, normal spread at most 55 mm, second principal
spread at least 110 mm and absolute vertical normal component at most 0.24.

Use the same spatial split for plane centres. Of 1,575 airborne centres,
574 were held out. For each window fit east, north and yaw on the training
centres. From the five nearest airborne neighbours choose the nearest with
absolute normal dot product above 0.96. Minimise squared point-to-plane
error with Cauchy weights. Starting at iteration zero, use a distance
limit of 1.5 × 0.90^i m, floored at 0.38 m, and scale 0.39 × 0.81^i m,
floored at 0.047 m. Divide weights within each 30° normal bin modulo 180°
by the larger of 35 and their sum. Use up to 18 iterations. From iteration 12 stop if the norm of the
least-squares update falls below 0.00005. Use the fitted angles in radians
for the wall check and the rounded table values for kerbs and paint.

Start at zero, 0.65 m south, that same south shift with ±0.70 m east and
corresponding ±0.01 rad yaw, and zero shift with ±0.02 rad yaw. All six
starts per window gave one solution within 0.005 in the combined numerical
norm of metres and radians. Apply the table yaw about the same centre
after levelling, then the horizontal translation. These corrections belong
only to the mobile windows.

| Window | Held ground within 0.20 m | Ground p95 before → after (m) | Matched wall centres before → after | Common centres | Common within 0.10 m before → after | Common p95 before → after (m) |
| ------ | ------------------------: | ----------------------------: | ----------------------------------: | -------------: | ----------------------------------: | ----------------------------: |
| A      |               1,704/1,716 |                 1.128 → 0.152 |                           109 → 121 |            106 |                             3 → 105 |                 0.176 → 0.043 |
| B      |               1,499/1,499 |                 1.394 → 0.080 |                            93 → 135 |             91 |                              1 → 91 |                 0.178 → 0.042 |
| C      |               2,920/2,924 |                 1.859 → 0.139 |                             34 → 94 |             33 |                              0 → 33 |                 0.157 → 0.048 |

Ground compares the initial bridge with the corrected drive. Walls compare
the levelled drive before and after the horizontal fit. Query the nearest
mobile plane centre within 0.36 m with the same normal test, starting from
each held airborne centre. Common centres qualify both times, though the
nearest mobile centre may change. Neighbourhoods can straddle the split.
The after-fit p95 over all matches was 0.044, 0.067 and 0.087 m. These
local checks cannot exclude a shared displacement of the reference.

### Kerbs independent of the fit

Repeat the [NOAA check](survey-crosswalk-inventory.md#september-2025-airborne-reference-check)
on the 27 September 2025 CC0 crop. Convert EPSG:6339 to EPSG:6318, then to
the site's GRS80 axes, retaining the source heights. Subtract the horizontal
HTDP displacement (−0.284, +0.438) m. Use non-withheld class 2. For mobile
points keep absolute terrain differences below 0.32 m.

Use the original seven DataSF `emxt-b6yg` sections, with offsets positive
to the left of the stored line. Include 0.10 m beyond each segment and
1 m to each side. Start with 55 or more points. Fit a plane, reject median
absolute deviation above 0.30 m and trim residuals about their median
beyond the larger of 0.10 m and three such deviations. Require at least
52 points and plane mean squared error of at least 0.0012 m². Add a step
at 35 mm intervals from −0.70 to +0.70 m. Require at least 18 points and
23% on each side, at least 20% error reduction, a 65–280 mm rise or fall
and absolute offset below 0.68 m.

| Feature and segment | NOAA (m) |                 A (m) |  B (m) |  C (m) |
| ------------------- | -------: | --------------------: | -----: | -----: |
| 2061 / 0            |   +0.385 |                +0.420 | +0.490 | +0.490 |
| 2061 / 3            |   +0.385 | −0.350, opposite rise | +0.525 | +0.525 |
| 2062 / 0            |   −0.420 |                −0.315 | −0.350 | −0.315 |
| 2062 / 3            |   −0.455 |                −0.490 | −0.350 | −0.350 |
| 5562 / 15           |   +0.245 |                +0.175 | +0.175 |      — |
| 5562 / 18           |   +0.245 |                +0.175 | +0.210 | +0.175 |
| 5562 / 36           |   −0.420 |                     — | −0.490 | −0.490 |

The columns give the fitted offsets from the map line. A dash means the
step failed the test. With matching rise direction, five, seven and six
sections respectively agree with NOAA within 0.14 m. Some sections
overlap. They sample three kerbs and share the same map.

## Do the two island spans survive the checks?

Use corrected returns within 0.14 m of the terrain. For the longer span
use the first corner and normalised edges to the second and fourth corners
of proposal `gms:01M65EFRFFMZJBHER2H7CJ6555`. For the shorter span start at
site (71.75, −129.60) m and use an along axis 9° anticlockwise from east,
with the across axis 90° clockwise from it. All following distances are
metres. The search windows came from inspecting the drive.

- For the long bars, take sections every 0.30 from 0.65 to 4.55 along
  their length. Look across at 0.22, 1.72 and 3.18, each adjusted by
  −0.04 times the along distance from 2.50. Use windows A and B.
- For the short bars take sections every 0.30 from 0.49 to 2.89.
  Look across at 0.10, 1.60 and 3.12. Use B and C.
- In each section take points within 0.17 along and 0.80 across.
  Bin at 25 mm and smooth total and bright counts separately with a
  50 mm Gaussian. At a brightness threshold of 95 use the half-share
  edges where smoothed support exceeds one. Ignore runs under 0.15.
  Require one bar between 0.35 and 0.90 wide in at least four sections.
  Fit the section centres with a Theil–Sen line and joint intercept.
- Search within 0.215 across that line for the two ends, from −2 to 7
  along the long bars and −1.25 to 4.50 along the short ones. Use the
  first and last edges for a sensitivity test only. Record internal breaks
  separately. Average corresponding endpoints between windows. Use the
  mean direction, median width, a linear fit of along-centres against
  across-centres and median end positions after removing this slope.
  Extend sideways by half the width. Drape the four corners and use
  [the shared pattern fitter](../../../tools/s2-archive/crosswalk_pattern.py)
  and its footprint check.

| Span  | Usable sections per bar | Width | Pitch | Length | Largest end difference between windows | Worst fitted end error per window | Nearest mapped kerb |
| ----- | ----------------------- | ----: | ----: | -----: | -------------------------------------: | --------------------------------: | ------------------: |
| Long  | 14/14/7 and 14/14/9     | 0.618 | 1.476 |  5.155 |                                  0.139 |                     0.087 / 0.120 |               0.309 |
| Short | 9/9/9 in both           | 0.631 | 1.504 |  2.913 |                                  0.147 |                     0.115 / 0.055 |               0.644 |

In 0.33 m bands centred 0.20 m inside and outside the ends, long bars
gave at least 58 inside and 60 outside returns per end and window.
Inside medians were 139–186 against 54–66 outside. Short bars gave at
least 54 and 17 returns respectively, with medians 115–150 against 56–79.
At 25 positions per fitted bar, the largest height discrepancies against
terrain were 0.028 and 0.014 m respectively. The apparent precision
describes the fit. The physical limits are less certain.

**Changing the intensity threshold changes the decision.** At 95 the
westernmost long bar breaks at 2.534–2.659 in A and at 1.638–1.974 and
2.636–2.831 in B. There is no consistent gap to encode. Relative to 95,
thresholds 100, 105, 110 and 115 move the worst long-bar end by 0.039,
0.121, 0.127 and 0.880 m. For short bars the corresponding shifts are
0.044, 0.086, 0.099 and 0.155 m. At 115 the middle short bar breaks in
C and the worst difference between B and C reaches 0.220 m. Retain both
spans as observations. Do not fill the gaps or move the sensor to help.

### Why the other proposals remain open

For the following diagnostics use the same local axes from each proposal
and intensity of at least 70. These counts test alternative explanations
for the markings. They do not select endpoints.

- On south Buchanan (`AS3PZZ5`, last seven characters), take the interior
  2–5 along and 1–10 across. Only 0/1,321, 1/15,948 and 22/21,887 returns
  qualified in A, B and C. In C two 0.28 m bands centred at along distances
  1.29 − 0.084 × across and 6.04 + 0.04 × across gave 192/2,392 and
  294/2,067. That is weak evidence for an eight-bar array.
- In the east proposal `B450499`, the smaller `6RNBSED` occupies 3.59–5.77
  along and 12.71–16.35 across. Within 0.19 of 13.08 across, the bright
  interval ran from 1.20 to 4.81 in B and from 1.22 to 5.00 in C.
  Use 75 mm smoothing here with the same half-share rule. Both intervals bridge the two outlines.
- Across the north proposal `B23VFH8`, pool the windows and compare three
  strips at 0.30–1.35, 1.35–2.45 and 2.45–3.50 along. Bin at 50 mm from
  −2 across and apply 75 mm smoothing. Divide by at least five counts.
  Near 7.9 across the peak bright shares were 0.76, 0.74 and 0.81.
  The next peaks near 9.5–9.9 gave 0.33, 0.26 and 0.15.
  The change warrants a second look under different cover.

## What could the operator verify?

I reopened the [archived recording](survey-crosswalk-inventory.md#inputs-for-the-eight-recordings)
in the separate VelocityVisualiser Debug build from
`59e93fb1b044deac1d29115c77566eb8e0486dfe`. The native source was unchanged
at main `b3bf147298a0c49821f5ba581bc5c99ac225134f`. With the isolated
replay server at `2568f8ac67227d41d468ef09fc135a04a7fa769b`, choose the
site in Align, refresh Records and draw decision BD4QVMW3. Street Painter
showed zero marks at 14:24 and 05:30. It identified the saved decision as
a comparison. A direct archive load has no matching open run in this
database. The site field cannot authorise a lane upload for that recording.

The 60 stationary quarter-seconds from 10 through 1,190 s at 20 s intervals
contain **zero retained points inside either fitted footprint**. The sample
covers ranges 2–170 m and terrain residuals from −0.75 to +5 m. Neither
end can meet the four-return check in a 0.45 m band. The nearest returns
within 0.20 m of ground to the four long-span corners were 7.46–14.38 m
away. For the short span the distances were 11.09–14.44 m. A missed beam
cannot establish absence. The [earlier building check](survey-crosswalk-inventory.md#how-much-traffic-overlaps-the-reference-buildings)
found no penetration among 12,796 tested motor samples. The export lacks
a support flag to distinguish observed from coasted samples. This screen
cannot validate the distant junction.

I opened the [published player at 864.5 s](https://velocity.report/surveys/marina-webster-beach/?debug=true&replay-source=published&replay-paused=1&replay-time=864.5&scenery-height=geoid18#evidence)
with Google 3D at 25° and 90°. It showed mid-block traffic, four vehicles
and two people walking. No Google geometry or imagery was retained.
The live vectors matched the retained file, with two travel lanes and no
crosswalks. There is no saved paint to preview or assess for occlusion.

The public pose agrees with Arrow to rounding. Project a 51 × 101 uniform
grid including the corners of each candidate parallelogram from the
bilinear terrain through the inverse published pose into sensor coordinates.
Interpolate on the published triangles by horizontal barycentric coordinates.
All 5,151 samples per span hit the mesh. At radii 123.37–128.19 and
137.84–142.68 m, the largest height differences were 0.013 and 0.005 m.
The mesh extends to 180 m. This checks surface consistency. Kerb accuracy
and visibility remain open. The overlay still needs a verified save, independent
readback, export comparison and both views at the junction.

## Which inputs identify the comparison?

Use the [stationary source and replay table](survey-crosswalk-inventory.md#matching-the-eleven-archived-replays-to-the-web)
for the distinct archived and published recordings. Both start at
1788370107366603300 ns. The drive uses session seconds and its own
packet clock. No replay tuning changed. Numerical work used NumPy 2.4.6
and SciPy 1.17.1. The hashes below are SHA-256. They identify the actual
inputs, including the frozen local extracts required for repeatability.

| Input                                                                      | Identifier                                                         |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Site and capture                                                           | `80858127f` · `082d1e03-f418-4a0c-9d2f-3083bafcf923`               |
| Decision                                                                   | `gms:01M65EDPR2VPGFPSRBBD4QVMW3`                                   |
| Scan                                                                       | `c433a45711ae4990c665297a4d27a04e6cebebd8b8e07ab7a422cc9b2b4a977d` |
| Reference bundle                                                           | `17ce98402a803696cf343e68a6b74f6994b0ba479ddedfc897e99124e424ff97` |
| Site model                                                                 | `9591b4e2f0f57aaa58dddc098ec7e7a466fc274400d66b30e15259a259fade4c` |
| Drive, `s2_sf_2_20260902104829_00017.pcap`                                 | `5afe6dec4da36aded6c3d796898f2674888a1ab62f0f25f26d2b984364bc86a5` |
| Bridge `01MAE6HDTCCY4Y324KH5GFCV1J`, stride four, version two, run receipt | `df6410bd8005b3b34b193dceeb98bcce5870d1b5b75c0b364556a6a3c4420816` |
| Bridge frames                                                              | `5bff343622ef1dcbcb023dcc16b56ef1823be69ddec05a485274137d1d07fa32` |
| Marina start link                                                          | `6a661857c3e05faada3d7b742e9af24e609597eeb0fdf45ebdb103b1dc2a4a8b` |
| Marina terrain odometry                                                    | `56a26378b6352c101f18b440930c48768589f915870187b9f219c10c42063924` |
| Pandar40P angle table                                                      | `d0f15c636fa70ebe5217e7f8ff96e75eefc0ff7b9b4e8f41f3cb085ec6c3084f` |
| Pandar40P firing table                                                     | `72e01a3fa27fef59e237d3717f167d822700045d957976860123d8531e91fa1d` |
| Airborne binary                                                            | `503e6d565c2dc0e4293957a4ab305c02715525031151e1bcf6920bbae7dc4d8d` |
| NOAA crop `20250927_00131208`                                              | `69ead79104202bf8cea85d9a70719499d7393124b4243baa989fb15d0f492b57` |
| Terrain grid                                                               | `728c7f2175d5db9560a9fe1a62e3932cfab99c37c14d85cf0f08d373a5cacfe5` |
| Fixed features                                                             | `e7ae2c56c06629ff37cb3a1aad4d765fc95a539cec3028626d4de48a09247e24` |
| Proposal collection                                                        | `3c83bba7dc825517e1b1966c232dfa0fa79da4b9dad34e8eff00bf077d3c46dc` |
| Stationary point sample                                                    | `a5011a6e5490983a505e9d697106612a1f8920fd033eb428a2eb05bfb157e272` |
| Published placement file                                                   | `3ba4fdeea8ca07f09e7c938ff3513670369341b258cc1308c8fea1f9f9e43d38` |
| Uncompressed public vectors                                                | `60bd5164c78eb05d7ffcfa77155fb454cd96cb47fb41b3ad6866f5b37ddb63c9` |
