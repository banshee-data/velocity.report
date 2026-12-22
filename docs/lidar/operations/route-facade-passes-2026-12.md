# What the moving Pandar40P saw on façades

**Use a 50 cm grid for review and open a 25 cm view where neighbouring cells agree.**
Keep 1 m for orientation and 12.5 cm for inspecting well-sampled patches. At 6.25 cm only
small, local patches survived a change of grid origin in the last angled recording. At 3.125 cm
none survived there. These pitches describe sampling support. They do not establish the smallest
object the sensor resolves, positional accuracy or a building's level of detail.

The [intersection follow-up](route-intersections-2026-12.md) revisits the initial alignment
failures below. It tests the time windows, competing street identities and odometry grids.
The numbers in this first study retain their original windows and settings.

This study follows the [IMU-free survey](../../research/backpack-lidar-traffic-landscape.md)
and [route plan](../../plans/lidar-route-slam-minimum-plan.md). It asks how much of the same
surface successive moving sweeps support, how sensitive that support is to sampling, and which
observations could eventually enrich Gerardus. It uses the Pandar40P alone for motion. There
is no IMU, GNSS, camera, external trajectory or surveyed façade truth in the solves.

## What Gerardus can use

The immediate addition is a **private evidence layer**. For each supported cell it records the
review face, height interval, signed horizontal offset from the edge, spread of sweep medians,
lower bound on view separation and source frames. Unobserved and inconsistent cells stay
unknown. Nothing here updates an accepted cell, supplies a height datum or authorises a map
publication.

| Gerardus target | What to review                                                                                                                                      | Evidence still needed                                                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LOD2            | Keep the existing inferred wall and roof. Show observed support at 1 m and 50 cm, split by height.                                                  | Independent placement, ground and exterior-side checks before changing a wall.                                                                                        |
| LOD2.2          | Use 25 cm to flag sustained steps for a separate search for substantial bays, recesses or extensions. Preserve different lower and upper intervals. | Positive returns on both planes and their joins, independently repeated. Check **both** the >2 m dimension and >2 m² projected area.                                  |
| LOD2.3          | Show where the observations end. Keep the roof edge separate.                                                                                       | A roof edge and an independently supported wall edge to measure overhangs >20 cm. Missing high returns say nothing about eaves.                                       |
| Local LOD3.1    | Inspect 12.5 cm patches for possible boundaries, returns and reveals. Treat 6.25 cm as a sampling diagnostic.                                       | Measure opening boundaries (>1 m and >1 m²) or balcony extent (>1 m) on independent passes. Require returns on the relevant surfaces and control the roof separately. |

These are the content rules in Gerardus
[`ROOF-CONES-AND-FACADES`](https://github.com/banshee-data/gerardus/blob/b01c7bbe36b29e882faa3ca2e08920fa3514f2f9/docs/plans/ROOF-CONES-AND-FACADES.md).
None of the study's area counts identifies a bay, window, door, material or component.
The ±50 cm association corridor itself misses deep recesses and large projections. An offset
can also come from the pose or the footprint. Street objects, vegetation and glass can produce
both false support and holes. Do not infer a surface behind an occluder or assign an entire
building a higher level from one strip. See [geometry data purpose](../../geometry-priors-data-purpose.md).

## Three different comparisons

1. Fresh Gerardus solves over four timed LAS exports test scan-to-map odometry, a centred
   second deskew, a reverse run and the available parked handovers. These measure internal
   agreement. [Gate 1](../../plans/lidar-route-slam-phase1-bridge-ego-plan.md#gate-1) stays open.
2. The four **frozen** Gerardus object reviews connect sampled sweeps to candidate building
   edges. Use their original poses to keep the attribution reproducible. They do not confer a
   city position on the fresh solves. No pair shares an eligible face ID. These are separate
   route samples, with no demonstrated cross-drive wall repeatability.
3. New KISS-ICP forward and reverse runs cover December motion intervals, including the
   last six-part angled recording. Test vertical surfaces locally without assigning a building.
   The raw Steiner cut overlaps the LAS case. Do not count it as another traversal.

The two solvers differ in filtering, clock treatment, sampling, initialisation and map
representation. Their path lengths are diagnostics. Neither a low local residual nor running
the same data backwards gives independent physical validation.

## Gerardus replay

The September exports use every fourth azimuth block. Keep the original bridge windows
and parked intervals. The first Marina handover could not load a required offline tree tile.
Stop the redundant full-layer batch and repeat the three anchored routes with the six vector
endpoints disabled as in the original terrain preflight. No missing layer was fetched.
The numbers below use these retries and the original unanchored Steiner replay. They exclude
the incomplete first Broadway attempt.

| Drive    | Clock accepted / read | Registered %, first / centred | Turning RMS mm, first / centred | Centred path m | Reverse difference m / yaw ° | Keyframes |
| -------- | --------------------: | ----------------------------: | ------------------------------: | -------------: | ---------------------------: | --------: |
| Steiner  |         1,867 / 1,890 |                   100 / 99.79 |                   41.62 / 41.27 |         457.96 |                  2.77 / 1.02 |       145 |
| Marina   |         4,150 / 4,150 |                 99.83 / 99.93 |                   40.60 / 40.21 |       1,274.49 |                  4.87 / 1.14 |       341 |
| Broadway |         8,060 / 8,060 |                 99.64 / 99.55 |                   39.98 / 39.65 |       2,638.62 |                 15.38 / 0.99 |       706 |
| Lombard  |         7,760 / 7,760 |                 99.77 / 99.81 |                   42.21 / 41.47 |       2,518.98 |                 11.72 / 1.86 |       680 |

The registration shares describe rotations passed to each solve. The reverse comparison
uses the first pass. The centred pass lowered the turning residual by 0.33–0.73 mm, a
small change next to the endpoint differences.

| Drive    | Local bridge run             | Outcome                                                                                                                                               |
| -------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Steiner  | `01MAE4TPEM3A7EWCHE2R0REZ0K` | No accepted anchor supplied. Keep local.                                                                                                              |
| Marina   | `01MAE6HDTCCY4Y324KH5GFCV1J` | Parked end fit passed (p75 0.029 m). Direct 3DEP registration failed, leaving no triangle closure.                                                    |
| Broadway | `01MAE7T3RKFGFXW48BJ52FEH39` | End fit passed (p75 0.006 m). Closure 0.065 m and 0.051°. Only `b_only` solved, with no independent end held out.                                     |
| Lombard  | `01MAE8MPG5867RY6VPES6NY9ET` | Start and end separation scores of 1.00 and 1.18 both missed 1.25. Start p75 was 0.255 m against a 0.100 m limit. End p75 was 0.033 m. Both rejected. |

High registration shares do not clear the gate. Steiner's 23 clock rejections alone put it
below 99%. The [December registration review](https://github.com/banshee-data/gerardus/blob/efffe4ad1873dfbe9fc2c642d41a9c25078441b3/docs/reviews/2026-12-17-motion-object-registration.md)
favoured Steiner over Fillmore, with ambiguous street identity. The
[earlier Broadway controls](https://github.com/banshee-data/gerardus/blob/05e2f6fd4dd2b915ef5801c440f36707b949636a/docs/reviews/2026-12-10-broadway-map-controls.md)
found a 96.31 m road-height discrepancy at 90 s and rejected ten of ten aerial checks. Those
are previous results. Neither an end handover nor substituting terrain height at a sample
independently verifies the route between stops. No route has the required two-end closure,
held-out end tests, still-interval and uncertainty checks together.

## Mapped support

For each of the four original `gerardus/route-objects/v1` reviews, verify the sample cache,
original odometry, frame list, review receipt and source footprint tiles. Use the reviewed
horizontal pose and orientation and the terrain-adjusted scanner height only when available.
The sampled clouds have already been deskewed. Undo the source pose before applying the
review pose. The samples use every fourth azimuth block, a 2.5–38 m range and approximately
4 m or 4 s between samples. The poses and candidate faces were selected using these data.
Apparent agreement can therefore be optimistic.

Measure the 3–6 m band above each footprint's recorded ground on finite edges of nominal
height at least 6 m. The denominator includes occluded and unseen portions of these edges.
It excludes lower and higher storeys, faces outside the reviews and missing ground or height.
Assign a return to the nearest eligible edge within ±0.5 m only if its perpendicular projection
falls on that edge. Exclude equal distances within 0.1 micrometres. This removed 4,990 ambiguous
assignments on overlapping edges in the initial comparison.

| Review   | Grounded / sampled sweeps | Eligible edges |   Band m² | Assigned returns |        1 m |       50 cm |       25 cm |    12.5 cm |
| -------- | ------------------------: | -------------: | --------: | ---------------: | ---------: | ----------: | ----------: | ---------: |
| Steiner  |                 104 / 126 |            129 |  2,662.77 |          100,880 |   533 (46) | 313.75 (53) | 123.88 (48) | 29.97 (27) |
| Marina   |                 187 / 331 |            223 |  5,312.76 |           86,286 | 1,235 (94) |    545 (82) | 105.25 (54) |  3.67 (12) |
| Broadway |                 439 / 678 |            311 |  9,728.29 |          348,204 |  985 (101) | 525.75 (95) | 208.19 (80) | 29.38 (44) |
| Lombard  |                 255 / 653 |            432 | 11,322.43 |          175,128 | 1,111 (77) |    676 (89) | 198.38 (68) | 33.83 (24) |

The last four columns give square metres in supported patches, with the number of edges
contributing at least one patch in brackets. Totals below use unrounded values. Within each
cell take the median signed normal depth for each sweep, giving each sweep one vote.

- **Occupied** means a return falls in the cell. **Repeated** requires at least three sweeps.
- **Separated** also requires at least 2 m of scanner span on either horizontal axis. This is
  conservative on a diagonal. Three stationary sweeps alone cannot pass.
- **Stable** requires the range of the sweep medians to be at most half a cell.
- **Patch** counts the union of complete 2 × 2 squares of stable cells. Overlapping squares
  count once. Earlier columns clip partial cells at edge ends. A smaller pitch tightens the
  depth tolerance and reduces the physical area of the smallest square.

| Pitch   | Occupied m² | Repeated m² | Separated m² | Stable m² | Patch m² | Share of 29,026.25 m² | Edges of 1,095 |
| ------- | ----------: | ----------: | -----------: | --------: | -------: | --------------------: | -------------: |
| 1 m     |    9,824.79 |    7,795.52 |     7,754.73 |  5,959.84 | 3,864.00 |                13.31% |            318 |
| 50 cm   |    7,960.12 |    5,605.13 |     5,548.90 |  3,251.43 | 2,060.50 |                 7.10% |            319 |
| 25 cm   |    5,931.16 |    3,141.48 |     3,079.61 |  1,435.30 |   635.69 |                 2.19% |            250 |
| 12.5 cm |    3,615.18 |    1,174.84 |     1,117.10 |    387.41 |    96.84 |                 0.33% |            107 |

At 50 cm about as many edges show support as at 1 m. At 25 cm only 31% of the half-metre
patch area remains in aggregate. Individual patches need not nest. The strongest 25 cm edge
in each review contributed 10.81, 10.50, 13.06 and 27.81 m² respectively in table order.
The last contributed 12.72 m² at 12.5 cm. These are deliberately selected examples. Wider
coverage at coarse pitch comes partly from counting more area per hit.

### Where depth changes with height

This exploratory check selects the highest 25 cm patch area in each route, then keeps that
same edge at all three pitches. Pair supported cells in the same column separated vertically
by 1.5 m, requiring at least three common source frames. Subtract the lower cell's median
offset from the upper cell's. Each median still uses all of that cell's contributing sweeps.
Cell pairs overlap in time and space and are not independent trials.

| Selected edge | Length (m) | 25 cm cell offsets, p05 / median / p95 (m) | 50 cm difference (pairs) | 25 cm difference (pairs) | 12.5 cm difference (pairs) |
| ------------- | ---------: | ------------------------------------------ | -----------------------: | -----------------------: | -------------------------: |
| Steiner       |       7.73 | −0.183 / −0.063 / +0.015                   |              +0.018 (14) |              +0.016 (37) |                 +0.008 (8) |
| Marina        |       8.52 | −0.462 / −0.439 / −0.406                   |              +0.017 (31) |              +0.014 (10) |                   No pairs |
| Broadway      |       8.78 | −0.200 / −0.182 / −0.155                   |              +0.012 (29) |              +0.013 (43) |                 +0.008 (1) |
| Lombard       |      37.01 | −0.307 / +0.213 / +0.400                   |              +0.451 (60) |             +0.280 (101) |                +0.265 (88) |

Differences are medians in metres. On **Lombard**, the middle 80% of differences at 25 cm
are +0.263 to +0.513 m. A band at about 4.5–5.5 m above mapped ground has a different depth
from the lower returns along part of the same edge. The cells that qualify change with pitch.
Keep both height bands and check the transition on a second pass. The data cannot distinguish
an architectural projection from other surfaces or a height-dependent registration error.
**Marina** illustrates the opposite problem. The returns cluster near the association limit
yet have little median difference with height. Check the pose and the reference edge first.
The study offers no basis for moving the whole wall by 44 cm.

## December packet replay

The local December capture directory contained 45 parts across five sessions. Use the five
indexed stationary clips to split out the intervals in between, including short overlaps at
their ends. The Polk tail adds part seven after the first clip. The two final recordings
have no such cuts. These are candidate motion intervals and include some stops. Times in
the recipes are seconds from the UTC session name, clipped to actual file bounds. All six
parts of the last run and all three of its predecessor are included.

Read complete Pandar40P revolutions in firing order across file seams, accepting only the
observed little-endian Ethernet layout, port 2369, last-return mode and near-600 rpm.
Reject discontinuous sequence numbers or azimuth, incomplete spans and sparse scans.
Fit packet time against unwrapped angle, iterating a median-based outlier cut. Require a
settled fit, at least 75% retained, 98–102 ms period and ≤0.5 ms retained RMS. Apply the
repository angle and firetime corrections. This is an independent diagnostic reader with
stricter continuity tests than the LAS export. It neither repairs packets nor fills poses.
Subsequent raw-sample readers require the cached pose/sample file and both decoder calibration
file hashes to match the review receipt; a changed table requires regeneration instead of mixing
points decoded with different calibrations.

KISS-ICP uses a 2.5–60 m range, 60 cm map voxels, every fifth block for pose estimation and
per-return deskew. Repeat backwards with reversed firing phase. Reset the local map after
gaps over 0.35 s. Forward poses refer to revolution ends, reverse poses to starts. Compare
forward index `i` to reverse `i+1` at contiguous boundaries, using the start-relative pose
from each solve. Distances sum forward translations within legs. Large endpoint disagreement
invalidates a whole-route placement. The local windows below have their own rejection test.

Of 51,202 candidate revolutions, 48,144 passed, 2,989 failed the clock and 69 failed
continuity. These counts cannot include wholly missing revolutions. The following table
uses the recipe names and reports the **longest leg by travelled distance** for the reverse
comparison. Shorter legs remain in the distance total. Each leg starts in its own frame.

| Interval         | Accepted | Clock / continuity rejects | Legs | Total path m | Longest leg m | Reverse difference m |
| ---------------- | -------: | -------------------------: | ---: | -----------: | ------------: | -------------------: |
| to-polk          |    3,456 |                    238 / 0 |    8 |      1,031.0 |         980.3 |                 7.69 |
| polk-tail        |      279 |                     27 / 0 |    1 |         64.8 |          64.8 |                 0.79 |
| to-scott         |    4,962 |                    530 / 0 |    2 |      1,933.8 |       1,722.1 |                44.52 |
| scott-california |    2,125 |                    225 / 0 |    2 |        508.6 |         381.8 |                 3.26 |
| after-california |    3,032 |                     79 / 0 |    1 |      1,127.3 |       1,127.3 |                13.05 |
| to-broadway      |   11,439 |                 1,120 / 47 |   28 |      3,207.7 |       1,435.4 |                 8.13 |
| steiner          |    1,859 |                     27 / 4 |    1 |        463.5 |         463.5 |                 2.96 |
| after-union      |      352 |                      6 / 0 |    1 |          3.3 |           3.3 |                 0.03 |
| preceding        |    6,131 |                   199 / 18 |    1 |      1,950.2 |       1,950.2 |               789.56 |
| last             |   14,509 |                    538 / 0 |    3 |     11,430.2 |       9,137.4 |             5,513.97 |

The Steiner comparison offers a check on scale. Its 463.5 m path and 2.96 m disagreement
are close to the export's 458 m and 2.77 m. The short Union tail has almost no motion.
The two last sessions show why a small step between consecutive poses cannot certify a long
route. There is no verified loop closure. Keep the 48 local legs separate.

## The last recording at two sweep intervals

The owner identified the last run as angled. The last session starts at **2026-12-10
02:32:25 UTC** (9 December local evening), parts 1–6. The fitted road normal gives a median
angle of 22.25° to the scanner axis (5th–95th percentiles 21.41–23.16°, 110 short windows
with a road fit). Road slope, suspension motion and fitting error are included. This is not
a mount calibration. The preceding run also has substantial tilt, so treating it as a level
control would be misleading.

Use a discovery sweep every 100 accepted rotations, starting at index 40. Fit a nearby road
plane at 2.5–12 m and a near-vertical plane within 35 m in the 3–6 m band. Use seeded
three-point proposals, then orthogonal fits on progressively narrower support. Require
100 inliers, at least 4 m along the plane and 2 m in height. The candidate is a 6 × 3 m
strip centred along the support. Also test the same plane extended to 6–9 m. Its continuation
is a hypothesis. Height is relative to the local road plane, distinct from mapped ground.

Leave the discovery sweep out of scoring. Use four views at offsets ±20 and ±40 accepted
rotations (wide), or ±4 and ±8 (close). Compare predicted strip centres in each scanner
frame against the reverse solve. Reject a window if any difference exceeds 25 cm, it crosses
a reset, or an adjacent pose required for deskew or comparison is missing. Interpolate each
sampled point between the adjacent forward poses by firing phase. The four views helped
estimate motion and are independent only of plane selection. Apply the same cell rules as
above, with baseline measured along and across the local road. Hold the poses fixed when
subsampling blocks.

| Run and spacing  | Windows | Timing gaps | No road or plane | Pose disagreement | Scored | 1 m |  50 cm |  25 cm | 12.5 cm | 6.25 cm | 3.125 cm |
| ---------------- | ------: | ----------: | ---------------: | ----------------: | -----: | --: | -----: | -----: | ------: | ------: | -------: |
| Last, wide       |     145 |          50 |               18 |                55 |     22 |  26 |     15 |      3 |   0.063 |       0 |        0 |
| Last, close      |     145 |          35 |               21 |                32 |     57 | 448 | 255.75 | 76.375 |  10.938 |   0.504 |        0 |
| Preceding, wide  |      61 |          21 |                1 |                15 |     24 | 101 |   68.5 | 27.563 |   6.047 |   0.688 |        0 |
| Preceding, close |      61 |          17 |                1 |                 9 |     34 | 208 |    156 | 91.375 |  34.891 |   4.281 |        0 |
| Steiner, wide    |      18 |           4 |                3 |                 2 |      9 |  66 |     29 |  7.875 |   2.984 |   0.359 |        0 |
| Steiner, close   |      18 |           1 |                6 |                 0 |     11 |  67 |  42.25 | 13.188 |   5.859 |   2.355 |        0 |

The six right-hand columns sum supported square metres at full block density in the lower
band. Each scored window contributes 18 m² to its denominator. Strips can overlap, so these
totals describe opportunities for observation. They cannot be added to city coverage.
All 22 wide windows on the last run also passed at close spacing with identical targets.
On just those 22 the 25 cm sum rose from 3.00 to 24.94 m² and the 12.5 cm sum from 0.063
to 3.766 m². Keeping neighbouring sweeps recovers observations even with discovery held fixed.
A preliminary sequential seed gave 23 wide windows. Seeding by discovery index keeps the
target independent of earlier rejections and gives the 22 used throughout.

Across all ten intervals, 85 of 477 windows passed the wide test and 141 passed the close
test. The first wide group starts at pose zero and lacks the preceding pose for deskew.
The table completes the comparison for the other seven intervals. Areas are m² in the
3–6 m band at full block density. A zero with no scored window means no opportunity to
measure. A scored window can also have no separated, stable patch.

| Interval         | Total windows | Wide / close scored | Wide 25 cm | Close 1 m | Close 50 cm | Close 25 cm | Close 12.5 cm | Close 6.25 cm |
| ---------------- | ------------: | ------------------: | ---------: | --------: | ----------: | ----------: | ------------: | ------------: |
| to-polk          |            34 |               5 / 6 |      8.063 |        53 |        26.5 |       8.813 |         3.656 |         0.031 |
| polk-tail        |             2 |               0 / 0 |          0 |         0 |           0 |           0 |             0 |             0 |
| to-scott         |            49 |               0 / 3 |          0 |        16 |           3 |         2.5 |         1.516 |         0.242 |
| scott-california |            21 |               0 / 1 |          0 |         0 |           0 |           0 |             0 |             0 |
| after-california |            30 |               8 / 9 |      9.313 |        80 |        38.5 |      20.438 |         11.75 |         0.453 |
| to-broadway      |           114 |             16 / 19 |     23.875 |       133 |        79.5 |      29.063 |        13.906 |         4.797 |
| after-union      |             3 |               1 / 1 |          0 |         0 |           0 |           0 |             0 |             0 |

On the 66 targets scored at both spacings, total 25 cm support increased from 66.31 to
89.94 m². It fell from 8.06 to 3.19 m² on the four shared Polk targets and from 12.75 to
9.63 m² on the seven shared Broadway approach targets. The angled run accounts for most
of the overall gain. Keep both spacings available. No December window produced a supported
3.125 cm patch in either band or at either block density.

### Density and grid placement on the last drive

| Last run, close                            |    1 m |   50 cm |  25 cm | 12.5 cm | 6.25 cm | 3.125 cm |
| ------------------------------------------ | -----: | ------: | -----: | ------: | ------: | -------: |
| 3–6 m, occupied m²                         |    804 |     680 | 569.50 |  451.81 |  268.14 |   105.20 |
| 3–6 m, patch m²                            |    448 |  255.75 | 76.375 |  10.938 |   0.504 |        0 |
| Windows with a patch                       |     39 |      39 |     28 |      11 |       4 |        0 |
| 3–6 m, every fourth block, patch m²        |    399 |  196.75 | 27.125 |   1.516 |       0 |        0 |
| 6–9 m, patch m²                            |    125 |      38 |      5 |   0.938 |       0 |        0 |
| 6–9 m, every fourth block, patch m²        |    111 |   20.25 |   0.75 |       0 |       0 |        0 |
| 3–6 m, common to all four grid origins, m² | 207.75 | 140.125 | 33.219 |   4.434 |   0.146 |        0 |
| Windows with common support                |     32 |      32 |     22 |       8 |       3 |        0 |

For the last two rows shift the origin along, up, both or neither by half a cell and intersect
the patch masks on a half-pitch lattice. Boundary losses count against support. At 6.25 cm,
one window supplies 0.128 of 0.146 m². The four original fine patches were at centre ranges
10.1–11.7 m. Local forward/reverse differences there were 4.4–12.2 cm, already larger than
the 3.125 cm depth spread allowed at that pitch. The two quantities measure different things.
The finest repeated sampling is not a claim of centimetre placement. Even 105 m² of isolated
3.125 cm occupancy produced zero supported patches in the last run.

### Does better prediction across missed spins help?

The last recording has 538 clock rejections. The second solve kept identical times,
periods, sampled returns and pose indices. On gaps from 0.15 to 0.35 s it advanced the
initial pose by the last relative transform once per missed nominal 10 Hz revolution,
retaining one revolution of deskew. Longer gaps still reset the map. Both directions used
this change. The three baseline legs measured 351, 1,942 and 9,137 m with endpoint
disagreements of 50.93, 1,383.46 and 5,513.97 m. With the prediction change they measured
351, 1,945 and 9,135 m with disagreements of 47.42, 1,240.21 and 5,572.16 m.
Both trajectories fail as whole-route placements.

Repeating the close test left 60 scored windows, 35 gaps, 27 without a plane and 23
rejected by the local pose comparison. At 25, 12.5, 6.25 and 3.125 cm the areas shared
across grid origins were 52.36, 6.97, 0.067 and 0 m². Both solves had some common-origin
support in 21, 8, 2 and 0 of the same time windows respectively. A new solve can change
the fitted plane or the windows that qualify. Even the two shared fine windows do not
guarantee identical physical patches. Retain the baseline for comparison and investigate
drift separately before selecting a motion model.

## Field goal

Run the [four-traversal test](../../plans/lidar-route-capture-plan.md#repeat-passes-on-the-same-walls)
on the same marked frontage, then revisit on another day. Use both directions, level and
surveyed tilt, reserve an entire pass and whole buildings, and record independent reference
edges and depths. Start with native-density sweeps about 0.4 s apart. Adjust spacing by speed
so the exposure includes at least 2 m of viewpoint change without losing the wall.

The proposed decision is the finest pitch with independently corroborated patches over 90%
or more of the known exposed test area and 95th percentile absolute error in each axis no
greater than half the pitch, capped at 25 cm. Test a feature against measured controls before
assigning a detail level. Report the union and the separately corroborated area after each
pass. This target has not been met. The controls must distinguish pose error from footprint
error and a real change of surface. An occluded façade remains unknown.

## Reproduction and provenance

The base checkout was `6ac40bb8558e2df95802c9dba684cb3df559031d`. Use the tools in this
report's commit. Gerardus checkout `b01c7bbe36b29e882faa3ca2e08920fa3514f2f9` supplied the
local offline executable. The executable hash in the recipe is authoritative. The analysis
used Python 3.12.13, NumPy 2.4.6, KISS-ICP 1.3.0 with pydantic-settings 2.16.4, and
Matplotlib 3.11.0 for optional charts. KISS-ICP is needed only for the packet solves.
The repository's Go tuning does not enter these offline tools.

Every recipe below is under [config/experiments/route-slam](../../../config/experiments/route-slam/).
Each digest is SHA-256 over file bytes.

| Recipe               | SHA-256                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `facade-passes.json` | `5b246503f641f90a6ba0392fa5d9d52c8523887b23a16291f5e9e774174a12c3` |
| `profiles.json`      | `3645631f91b05736094eee11f4c725571cdd23d1a167bc118ab69a1e9a8a727d` |
| `terrain.json`       | `8b5e9387b870cd2f699950266b6b757fb3dc60d359e1ae92e9ef7bb1570b2d3a` |
| `december.json`      | `4edd6e73d192afb6744e1a0eafb743ddad0a09331fcb361d9336fac754bb72fa` |
| `polk-tail.json`     | `f40f037d6fb6f6daba72c80f25163c75d6bbf94b0736db7647e48f0ec71e5048` |
| `prediction.json`    | `4da699413cde196d9522f259775ba393f4d88181363890e650dd299d3db9b076` |
| `local-walls.json`   | `91b412052205514be163b8efa52b8896e807f87f830f202bbc3b2b44a15c3585` |
| `close.json`         | `5077b97a62810f6322d6288aa1ed761e8c528349e5dccd44407149ae65385f45` |
| `phase.json`         | `6dba98d5e48d62a9ffe7bfb4a59e7ac883b64fa45e72fb321a3e4f412c42af07` |

All evidence stays on the directly attached LiDAR volume. The study directory is
`evidence/route-facade-20261222`. Keep the PCAPs, complete LAS export trees, local
`gerardus-local/slam-dev/evidence` snapshots `20261130-facades` and `20261217-motion`
and the footprint cache in `evidence/gerardus/focus-offline-20261114`. The four review names
and sample hashes are pinned in the recipe, individual review hashes in the snapshot's
`gerardus-route-reviews/SHA256SUMS`, and terrain endpoints and anchor hashes in the handover
recipe. The mapped summary hash is
`c2feb5efc3710be898c3a5ec84be225fde9d806a927cb753f265dd8ce3d8b975`.
The optional overlay and chart runs agreed byte for byte on this summary.

Use an empty local destination with room for the whole run. The tools refuse an existing
output file. Run from the repository root with the dependencies available to the same Python
interpreter. The initial full-layer Marina attempt is unnecessary to reproduce the terrain test.

```sh
set -eu
volume=/Volumes/lidar
pcaps="$volume/lidar/pcaps/s2/Captures"
out=$(mktemp -d "$volume/evidence/route-facade-repeat.XXXXXX")
gerardus="$HOME/code/Gerardus/target/release/gerardus"
c=config/experiments/route-slam
t=tools/route-slam
python3 "$t/replay.py" "$c/facade-passes.json" "$gerardus" "$volume" "$out" steiner
python3 "$t/replay.py" "$c/facade-passes.json" "$gerardus" "$volume" "$out/terrain" \
  marina broadway lombard --terrain "$c/terrain.json"
MPLBACKEND=Agg python3 "$t/facades.py" "$c/facade-passes.json" "$volume" "$out/mapped.json" \
  --chart "$out/plots" --overlay "$out/overlay"
MPLBACKEND=Agg python3 "$t/profiles.py" "$c/profiles.json" "$c/facade-passes.json" "$out"
for arm in december polk-tail; do
  python3 "$t/stream.py" "$c/$arm.json" "$pcaps" "$out/raw"
  python3 "$t/probe.py" "$c/local-walls.json" "$c/$arm.json" "$out/raw" "$out/wide"
done
for arm in close phase; do
  python3 "$t/probe.py" "$c/local-walls.json" "$c/december.json" "$out/raw" "$out/$arm" \
    --close "$c/$arm.json" "$pcaps"
done
python3 "$t/probe.py" "$c/local-walls.json" "$c/december.json" "$out/raw" "$out/close" \
  to-polk to-scott scott-california to-broadway after-california after-union \
  --close "$c/close.json" "$pcaps"
python3 "$t/probe.py" "$c/local-walls.json" "$c/polk-tail.json" "$out/raw" "$out/close" \
  polk-tail --close "$c/close.json" "$pcaps"
MPLBACKEND=Agg python3 "$t/compare.py" "$out/wide/last.json" "$out/phase/last.json" \
  "$out/plots/angled.png"
python3 "$t/stream.py" "$c/prediction.json" "$pcaps" "$out/prediction"
python3 "$t/probe.py" "$c/local-walls.json" "$c/prediction.json" "$out/prediction" \
  "$out/phase-prediction" --close "$c/phase.json" "$pcaps"
```

The packet receipts record per-part hashes, angle and firetime correction hashes, counts and
pose archive hashes. The 25 unique source parts used by the ten motion cuts have aggregate
SHA-256 `cbe66d7a028af29f87c467deff3b9d7ae96ab85bad71453a823083734fe1288c`.
Hash the concatenation, in basename order, of each lowercase hex digest, two spaces,
the basename and a line feed. The remaining 20 files fall outside the selected intervals.
Timing and sweep selection are rechecked when reading closer views.
Use the `legs` in the **probe** reports for directional comparisons. The initial long-running
packet job wrote a provisional timing comparison into its receipts before the end/start
alignment correction. It is excluded here and the current reader omits it. To reproduce
the totals, group scored windows by session, height band and block stride. Sum `patch_m2`
at each pitch, counting an empty cell summary as zero. For paired results join on discovery
sweep and require both scores. Count rejected windows separately. Never join legs at a reset.

The local `overlay` files use `velocity.report/route-facade-review/v1` with frame lists
keyed to the source review. The first endpoint fixes the along-edge origin. The bottom
of the band fixes the vertical origin. Offsets are positive to the left when looking from
the first endpoint towards the second. This sign need not point outside a building.
The working layers include only supported cells. Retain the denominators and negatives
in the study alongside them.
