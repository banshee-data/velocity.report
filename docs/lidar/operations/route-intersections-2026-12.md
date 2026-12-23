# Registering intersections on the Pandar40P drives

The [first drive study](route-facade-passes-2026-12.md) found repeatable wall returns but
could not close any complete drive. This follow-up asks whether the endpoints belong to the
right intersections, which crossings constrain position, and how much the grid and motion
model change the answer. The observations come from the September and December 2026 captures.
Everything remains private review evidence. No operator decision, site label, ground model or
Gerardus building has changed.

**No complete drive has two verified ends.** Moving the Lombard start back to the
actual stop recovered a local match. One Marina start trial and eight Broadway end
trials closed against the aerial reference. Steiner's best forward and reverse paths
differed by 0.81 m at the end. The longest angled leg improved from 5,513.97 to 88.59 m,
still too far apart to assign buildings. The street search could not establish its location.

## What the crossings support

**101 visits, 87 distinct street nodes, 61 agreeing wall fits and 11 that also beat the
shifted kerbs.** Start inspection at 50 cm and check the same place at 25 cm. A single small
residual often identifies a wall without identifying the street. The 25 cm search found
three more qualifying fits than the 50 cm search. The agreement test retained none of
those three extra fits.

The first four rows cover every named cross-street node reached within 22 m of a sampled
position in the four frozen Gerardus reviews. The next four rows cover every such encounter
on a continuous December leg tied to a repeatable stationary aerial candidate. They add
26 visits. The last 18 depend on a separate test of the Union and Fillmore hypothesis.
Without those, 47 of 83 visits at 74 nodes passed both grids and seven beat the kerb controls.
Count a return after leaving the radius as a separate visit. Two nodes can share
one observation. The two Taylor entries around 504 s on Lombard are one example. A node
can be an alley or a named endpoint. These are candidate encounters conditional on the
trajectory. A misplaced trace can miss real crossings and include others.

| Source                              | Visits | Nodes | 1 m | 50 cm | 25 cm | Wide | Both | With kerbs |
| ----------------------------------- | -----: | ----: | --: | ----: | ----: | ---: | ---: | ---------: |
| Steiner                             |      5 |     5 |   1 |     1 |     2 |    0 |    1 |          0 |
| Marina                              |     13 |    12 |   9 |     8 |     9 |    6 |    8 |          2 |
| Broadway                            |     17 |    14 |   8 |     8 |     8 |    8 |    8 |          1 |
| Lombard                             |     22 |    20 |  12 |    12 |    12 |   14 |   12 |          2 |
| To Polk                             |     12 |    12 |   6 |     8 |     9 |    7 |    8 |          1 |
| Polk tail                           |      2 |     2 |   1 |     1 |     1 |    1 |    1 |          0 |
| Scott to California, last leg       |      2 |     2 |   1 |     1 |     1 |    1 |    1 |          0 |
| After California                    |     10 |    10 |   8 |     8 |     8 |    7 |    8 |          1 |
| Preceding tilted drive, conditional |     18 |    18 |  14 |    14 |    14 |   11 |   14 |          4 |
| Combined                            |    101 |    87 |  60 |    61 |    64 |   55 |   61 |         11 |

The eleven stronger leads, in elapsed seconds on each source clock, are as follows.

- Marina reached Laguna and Lombard at 257 s and Buchanan and Lombard at 360 s.
- Broadway reached Laguna at Earl Gage Jr and Willow at 682 s.
- Lombard reached Bay and Jones at 459 s and Columbus and Jones at 612 s.
- The December approach to Polk reached Pine and Polk at 155 s. The leg after California
  reached California and Orben Place at 3,369 s.
- With the alternative start, the tilted drive before the last reached Broadway at Fillmore
  at 95 s, Buchanan at 158 s and Gough at 225 s, then Pine and Gough at 507 s.

**How the screen works.** Use the 12 frozen DataSF street, kerb and footprint tiles named
in the recipe, in an east and north frame about 37.795°, −122.43°. Follow the original
sample and odometry receipts to express returns relative to the scanner. Keep approximately
vertical planar patches from 4–42 m away and 0.25–15 m above the scanner. Split alternating
sweeps for fitting and scoring. Use ±16 m of travel for the reviewed exports. For raw
December trajectories the cache holds every twentieth accepted sweep. Use ±36 m, interpolate
between adjacent poses and exclude boundaries without a contiguous previous sweep. The
December pose seed uses the stationary yaw and position, the linked sensor orientation and
the road-relative path. It neglects the small horizontal lever arm between the two sensors.

Correlate occupied cells with a smoothed distance field of finite exterior edges over
±10 m and ±6°. Use grid pitches of 1, 0.5 and 0.25 m, smoothing widths of 1, 0.65 and 0.35 m
and yaw steps of 2°, 1° and 1°. The wide arm uses 0.5 m, 0.65 m smoothing, 2° steps and
±22 m. Refine up to five distinct peaks by robust point-to-line fitting. Treat peaks
over 2 m or 6° apart as competitors. The median share of scoring points within 50 cm of an
edge rose from 21.0% before fitting to 44.6%, 46.5%, 45.6% and 48.4% in arm order. The wide
search had the highest median and the fewest qualifying visits.

Require 60 training and 60 scoring points, at least 30% scoring support, at least 10% of the
matched normal energy on the weaker axis and a best-to-next training score ratio of at
least 1.20. A missing rival fails this local screen. Both means the 50 and 25 cm fits passed
and agreed within 1 m and 2°. For the kerb check, keep at least 20 returns 7–20 cm above a
local road plane at 3–15 m range. In each fit the fraction within 50 cm of a mapped kerb
must beat **every** 5 m east, west, north and south shift. Some wins were narrow, including
roughly one percentage point at Pine and Polk. Parked vehicles, drainage, gradient and a
poorly observed road plane can all affect this check. The held sweeps share a trajectory,
and the earlier review already used map data. These controls do not measure absolute error.

## Testing the ends before moving a route

Compare each of the eight archived endpoints and 24 December samples against all ten
stationary captures. For December, take the first and last cached sweep of each interval
and both sides of the two resets in the last recording. Use no label to select a winner.
Fit a road plane through low cells, remove the ground and retain returns 0.6–12 m above it
at 3–40 m range. Use a 20 cm voxel, a 1 m correlation grid, ±32 m and a full turn in 5°
steps. Refine four competing seeds in six dimensions against local surface normals.
Use separate points from the same query sweep and a second stationary sweep to check the
fit. Count matches within 40 cm. Require 40% support, 1.5 times the best other site's
test share and 1.2 times the next distinct mode's training share. The scan comparison can
identify the same recording location even if its name or map pose is wrong. The cuts can
overlap in time and do not count as independent field passes.

| Export   | Start match                                                      | End match                         |
| -------- | ---------------------------------------------------------------- | --------------------------------- |
| Broadway | Broadway–Franklin 94.5%                                          | Laguna–Eddy 99.1%                 |
| Marina   | Marina–Webster–Beach 99.6%                                       | Lombard–Laguna 90.0%              |
| Lombard  | No qualifying station at 57 s. The best unrelated fit had 19.8%. | Columbus–North Point about 96%    |
| Steiner  | Broadway–Steiner 94.1%                                           | Clip labelled Union–Webster 98.8% |

Eleven of 24 December queries passed. Both ends of Steiner and of the short Union tail
matched, as did both ends of Scott to California. The approaches to Scott, Broadway and
Polk matched at arrival. The Polk tail and the preceding tilted drive matched at departure.
All six queries on the final tilted drive failed, with 13–19% support for the training
winner. This leaves the last drive outside the named crossing count.

Follow the point timing in the first Lombard LAS file back to frame zero. Compare every
30th frame through frame 570. **All 12 probes from 0 to 33 s matched Lombard–Laguna. All
eight from 36 to 57 s failed.** Through 27 s the fitted position was within about a
centimetre of the reference in plan. At 30 s it had moved about 16 cm and at 33 s about
6.5 m. The original 57–82 s interval starts after the departure. The recovery run uses
0–27 s for the parked start, 0–833 s for odometry and the original 820–833 s at the end.

## Aerial and parked checks

Use Gerardus's own scan preparation, six-axis registration, gate evaluation and handover
closure against the local 3DEP bundles. Read accepted records and scan blobs without opening
a writable registration store. A **candidate** passes the automatic checks and still needs
operator review. Manual placements remain manual. A **handover** also needs a site fit of
rank six, separation at least 1.25, matched residual p75 at most 10 cm and a direct
aerial candidate within 20 cm in translation. Even two local successes need the independent
[bridge tests](../../plans/lidar-route-slam-phase1-bridge-ego-plan.md#gate-1).

For the ten stationary recordings, take the first intact last-return revolution near 36%
of the file by byte position. Use each named intersection as a position hint with no yaw
constraint. Search 30 m and a full turn. Base, coarse and fine use both scan and reference
voxels of 15, 25 and 10 cm and largest correspondences of 1, 1.5 and 0.75 m respectively.
The grid and correspondence change together. Retain all 20 agreement seeds, ±5 m and ±30°
perturbations, random seed 1 and the library's gates. The separate full-turn footprint
search over ±28 m failed to separate alternatives at all ten sites on both finer grids.

| Fixed sweep          | Base | Coarse | Fine | Interpretation                                           |
| -------------------- | ---- | ------ | ---- | -------------------------------------------------------- |
| California–Steiner   | Pass | Pass   | Pass | Stable across settings                                   |
| Polk–Jackson         | Pass | Pass   | Pass | Stable across settings                                   |
| Laguna–Eddy          | Pass | Pass   | Pass | Stable across settings                                   |
| Broadway–Franklin    | Pass | Fail   | Fail | Base seed agreement exactly 0.80. Coarse fell to 0.35.   |
| Marina–Webster–Beach | Fail | Fail   | Fail | Base separation 1.124, seed agreement 0.25               |
| Lombard–Laguna       | Fail | Fail   | Fail | Separation 1.192, 1.222 and 1.146                        |
| Columbus–North Point | Fail | Fail   | Fail | Separation 1.240, 1.241 and 1.237                        |
| Scott–Clay           | Fail | Fail   | Fail | Façade p75 0.54–0.66 m. Source spelling is `scott-caly`. |
| Broadway–Steiner     | Fail | Fail   | Fail | Weak separation, base ground p95 0.261 m                 |
| Union–Webster label  | Fail | Fail   | Fail | Weak separation, base ground p95 0.27 m                  |

The new December visit search required three candidate poses agreeing within 50 cm and
1°. Both sides of Polk–Jackson, the arrival at California–Steiner and the departure
from California–Steiner qualified. Stay inside the continuous leg containing the matched
sweep. Do not transfer an anchor across an unobserved gap.

**Steiner.** The final stationary sweep matches the recording called Union–Webster, while
the earlier trajectory turns east on Union and ends near Fillmore. Test both possible
one-block shifts. Seeding Broadway at Fillmore instead of Steiner produced no candidate
and façade p75 of 0.56–0.67 m. Seeding the last clip at **Union and Fillmore** gave a
25 cm candidate with rank six, separation 1.364, seed agreement 1.00, ground p95 0.135 m
and façade p75 0.128 m. The other two fits were within 2 cm in 3D but missed separation
at 1.222 and 1.205. The shift is a location hypothesis. Preserve the original capture name.

Repeat the 25 cm test at 55% and 72% of the same file. At Fillmore the three
separations were 1.364, 1.372 and 1.271. The positions spanned less than 7 mm and yaw
about 0.02°. At Webster all three failed. The preceding angled drive (10 December,
02:17:06 UTC) started with a 63.8% match to this clip, 3.46 times the next site's share.
For the 18 extra visits require three distinct passing sweeps under the one coarse setting
with the same 50 cm and 1° limits. They share the same map, mount and stop.

The initial 25 cm Lombard–Laguna sweep failed. Both later sweeps passed at 1.283 and
1.269 separation, close to the accepted scan position. Columbus–North Point still failed
at 1.210 and 1.200. The two new Broadway–Steiner base checks also failed. A better
stationary sweep cannot stand in for a direct fit of the moving sensor's parked cloud.

For the six parked ends, reuse the full-route centred poses at registered rotations and the
original timed LAS. The adapter filters for a saved pose within the interval before
subsampling at a stride of the expected rotation count divided by 50, rounded up. This
can change the accumulated cloud from the original full solver, which samples by
rotation midpoint on the clock-filtered stream. The adapter uses the local ground
estimate about the scanner. Treat the base as a settings control. Test the original
10 cm, ±4 m, 1 m, 5°, five-seed handover against three
alternatives. Extend to ±12 m and eight seeds, try an 8 cm voxel with ±6 m, 50 cm, 2.5° and
eight seeds, and try 20 cm with ±6 m, 1 m, 5° and eight seeds. For each passing site fit
try all three direct aerial settings. Search the two short starts against the original
manual records at 27–28.2 s on Broadway and 38–40 s on Marina. Select these windows from
the first measured motion. They are retrospective tests with little still time.

**Marina start.** The short manual start gave four local passes (p75 3.71–4.50 cm).
One of twelve combinations closed. The 8 cm site fit and 10 cm direct fit gave **1.78 cm
and 0.112° closure**, with ground p95 9.07 cm, façade p75 8.86 cm, rank six and all
20 seeds agreeing. Separation of 1.254 barely cleared 1.25. The other eleven gave
1.103–1.208. Retain this as a retrospective lead only. It depends on a manual starting
record, a very short interval and selection among multiple trials.

**Marina end.** All four site fits passed, with p75 from 2.76 to 3.22 cm. All twelve direct
checks failed separation, ranging from 1.162 to 1.194. A second check used the exact stored
33,514-point block from the earlier direct registration. Keep the 15 cm voxels and search
radius fixed. At maximum ranges of 30, 45, 60 and 80 m, separation was 1.111, 1.007,
1.172 and 1.162. Tightening the largest correspondence from 1 m to 40 cm at 60 m yielded
1.144. Repeated convergence near the same position does not eliminate its competitors.

**Broadway start.** The manual placement produced four passing local fits at p75
3.58–3.94 cm. All twelve aerial tests failed. Agreement over perturbed seeds never
exceeded 0.55 against 0.80 required. The first single stationary sweep passed the base
setting exactly at 0.80 but its two repeats gave 0.70 and 0.50.

**Broadway end.** The four local fits passed at p75 5.3–6.2 mm. Eight of twelve
direct comparisons passed, with closures of 6.59–8.12 cm. All three direct settings
passed for the 8 and 20 cm site fits. Only the coarse direct setting passed for the base
and extended site fits. The original full solve closed at 6.51 cm on 36,952 accumulated
points. The adapter base cloud had 36,463 points and its base direct test failed at
1.010 separation and 0.45 seed agreement. A similar local residual can accompany a
different direct decision.

There is also a distance check that needs no heading estimate. Express the base stationary
candidates in Earth-centred coordinates using their GRS80 origins at ellipsoid height zero
and local east, north and up translations. Their chord is 1,493.842 m. The first and last
registered centred poses are 1,474.450 m apart. A rigid transform preserves length, so the
**19.392 m discrepancy** cannot be fixed by changing yaw or translating the whole trace.
The matched endpoint sweeps suggest scanner offsets of 4 and 6 mm. They sample nearby
times, and neither their small offsets nor the 6.5 cm end closure validates the start.
Odometry drift, timing, the reference poses and the origin convention remain possible
sources of error.

**Lombard start.** At the original 57 s cut the base, extended, fine and coarse p75
values were 25.51, 19.47, 20.61 and 22.74 cm. Separations of 1.000–1.003 failed across
the board. Increasing the search area could not bring the departed sensor back to the stop.

**Lombard end.** All four found a tight local solution at p75 3.11–3.88 cm, but
separation was only 1.183–1.191. The direct checks are conditional on a passing site fit.

### Starting Lombard before departure

The new native replay (`01MAF5GMA67SXGK85T861S2WBE`) read 8,330 rotations from
0.074 to 832.973 s on the same export. All passed the clock and 99.95% registered
on the centred pass. The full replay used a 45 m handover range, 10 cm voxels and
eight candidates. Its 2,654.40 m path included the approach omitted from the original
2,518.98 m. Endpoint disagreement rose from 11.72 to 12.47 m (0.47% of the new path)
and yaw disagreement was 1.96°. The maximum difference along the new route was 22.24 m.

Both sites had rank six. At the start the p75 fell from **25.51 to 2.58 cm**, with
9,740 of 55,563 points matched. At the end it fell from 3.31 to 2.56 cm with 8,874 of
44,153 matched. Separation of 1.139 at each end left both ambiguous. No anchored arm
was solved. This comparison changes both the interval and handover settings.

For a settings control, run the same four 80 m range site searches used on the late
start against the corrected interval and new centred poses. The base p75 fell from
25.51 to **3.49 cm** and this time the local registration passed. The extended, fine
and coarse fits also improved to 3.49, 3.38 and 4.16 cm, but separation remained
1.170, 1.156 and 1.171 respectively. The base fit failed all three direct checks,
with ground p95 27.2–28.4 cm against 20 cm allowed and separation 1.018–1.028.
The timing error explains a poor local fit. It cannot explain away the ambiguity
in the aerial comparison.

## Does another observation agree?

### Separate dates on Gough

Three proposed nodes on Gough occurred in both the 8 December drive after California
and the tilted drive before the last on 10 December (UTC). Take the nearest usable full
sweep within three seconds of each visit. Look for the 8 December view amongst all 18
views on the other route and vice versa amongst ten. Use the same endpoint solver.
For each side split the 20 cm voxel samples into disjoint halves, one to fit and one
to score. Rank by training support without using names or a pose prior. Ask afterwards
whether the top match has the expected name and clears the same support and margin tests.

| Cross street on Gough | 8 to 10 Dec              | 10 to 8 Dec               |
| --------------------- | ------------------------ | ------------------------- |
| Austin                | 7.6 / 22.8 / 33.9 / 38.8 | 8.5 / 23.5 / 36.2 / 43.1  |
| Pine                  | 4.5 / 13.0 / 20.6 / 24.3 | 7.1 / 19.0 / 28.9 / 34.1  |
| California            | 5.5 / 18.7 / 30.7 / 36.5 | 12.7 / 32.6 / 49.3 / 57.2 |

The entries are percentages of scoring points within 12.5, 25, 40 and 50 cm of a scoring
point on the other day. **All six searches ranked the expected location first. Only
California from 10 to 8 December passed.** None passed in both directions. Different
aspects, range, occlusion and density matter. Proximity here includes any above-road
surface and cannot confirm that a particular façade detail repeated.

### Predict a crossing from its neighbours

Use the 25 cm fit's horizontal correction where both wall grids agree. Omit a target and
every other visit to its node. Also exclude views within 72 m along the polyline of visit
centres, twice the largest half-window. Take the nearest eligible visit on each side.
Reject pairs with identical nodes. Interpolate the two corrections by distance. Compare
the prediction with the omitted fit, using zero correction as the baseline. This tests
agreement between fitted corrections on a shared trajectory. Even a perfect prediction
could reproduce a common map error.

| Maximum span | Cases | Median before → after (m) | p90 before → after (m) | Better / worse by over 25 cm |
| ------------ | ----: | ------------------------: | ---------------------: | ---------------------------: |
| 180 m        |     2 |             1.523 → 0.457 |          2.194 → 0.617 |                        1 / 0 |
| 300 m        |    26 |             2.106 → 0.782 |          7.615 → 2.061 |                       14 / 5 |
| 500 m        |    36 |             1.672 → 0.782 |          7.615 → 2.631 |                       18 / 7 |

At 300 m, medians improved on the approach to Polk (four checks, 2.821 to 0.365 m),
after California (three, 6.389 to 0.489 m) and before the last run (eight, 6.678 to
0.782 m). They worsened on Marina (three, 0.623 to 0.977 m) and Lombard (eight,
0.480 to 0.884 m). Broadway needed the 500 m allowance for its three checks and went
from 0.194 to 0.297 m. A uniform correction would make some of the best fits worse.
Keep these predictions out of the map.

## Motion on grades and with a tilted mount

Compare forward and reverse at common rotation boundaries. Forward pose i ends the
rotation at which reverse pose i + 1 starts. Require less than 150 ms between adjacent
starts for comparison. Split at gaps over 350 ms. Align at the first usable boundary,
then report separation at the last one. The same captures and shared vertical observations
can bias both estimates the same way. This is an internal consistency check.

### What flattening the path loses

Keep the original 60 cm KISS-ICP trajectories from the first study. Estimate a typical
road normal from plane fits within 2.5–12 m on every eighth stored full sweep. Take
the median normal by component and normalise. Compare projecting the original 3D
disagreement into this tangent plane with integrating horizontal steps after rotating
to that normal and taking the closest planar rotation at every step. Also try taking
only the component along the median travel direction inferred from moving steps.
Use the longest continuous time interval per recording. Entries are horizontal metres.

| Recording           | Original in plane |   Road | Road, suppress lateral motion |
| ------------------- | ----------------: | -----: | ----------------------------: |
| After California    |              8.33 |   6.41 |                          5.75 |
| Union tail          |              0.02 |   0.03 |                          0.03 |
| To Polk             |              4.41 |   4.59 |                          5.03 |
| Polk tail           |              0.74 |   0.74 |                          0.75 |
| To Scott            |             16.70 |  15.95 |                         14.64 |
| Scott to California |              1.82 |   1.86 |                          1.31 |
| To Broadway         |              7.87 |  10.63 |                         12.13 |
| Steiner             |              2.55 |   2.48 |                          2.21 |
| Preceding           |             98.00 |  83.55 |                         84.46 |
| Last                |          1,416.11 | 629.89 |                        629.18 |

On the long final leg, the original 5,513.97 m disagreement included −5,329.03 m on the
vertical axis of this starting frame. Dropping that coordinate alone gives a misleading
improvement. At 115 cm on Steiner, suppressing lateral motion gives a tempting 0.40 m
in plan. Neither road model measures the descent.

### Retaining height

Replay the same Steiner cut (1,859 rotations) and all six parts of the final tilted
recording (14,509 rotations from 10 December 02:32:25 UTC). Vary only the mapping
voxel from 60 cm to 40, 85 or 115 cm. Keep timed deskew, every fifth firing block,
2.5–60 m range and the same calibration and clock cuts. The four runs have identical
capture hashes and rotation counts. These are odometry voxels, separate from the
wall search and the façade sampling pitches.

Every twentieth accepted sweep, look for approximately vertical surfaces at 6–32 m.
Fit 22-neighbour patches, require at least 80 normals and support in two directions.
Use their robust common vertical where available. Otherwise use the road axis with
weight 0.12. Steiner supplied 79 of 93 vertical estimates. The three final legs supplied
18 of 21, 80 of 118 and 159 of 587. In each direction transform these observations to
the corresponding odometry frame, smooth with a Gaussian of width 3, 10 or 30 s and
express the increments in locally level frames. Reintegrate heading and all three
displacement components. The 10 s road-only control uses no wall normals.

The table gives **3D endpoint disagreement in metres**. Legs 1, 2 and 3 of the tilted
recording begin at accepted indices 0, 411 and 2,777. Leg 3 covers about 9.13 km.

| Recording | Voxel (cm) | Original | Road 10 s | Walls 3 s | Walls 10 s | Walls 30 s |
| --------- | ---------: | -------: | --------: | --------: | ---------: | ---------: |
| Steiner   |         40 |     3.59 |      3.31 |      3.23 |       3.11 |       3.16 |
| Steiner   |         60 |     2.96 |      2.52 |      2.46 |       2.32 |       2.38 |
| Steiner   |         85 |     2.23 |      1.90 |      1.88 |       1.74 |       1.80 |
| Steiner   |        115 |     0.96 |      0.90 |      0.93 |   **0.81** |       0.88 |
| Leg 1     |         40 |    39.75 |      7.24 |      6.78 |       7.22 |       8.89 |
| Leg 1     |         60 |    50.93 |      7.32 |  **6.27** |       7.22 |       9.98 |
| Leg 1     |         85 |    61.20 |      8.74 |      7.24 |       8.53 |      12.05 |
| Leg 1     |        115 |    73.65 |     10.88 |      8.93 |      10.55 |      15.00 |
| Leg 2     |         40 |   942.92 |    265.83 |    262.24 |     264.41 |     270.64 |
| Leg 2     |         60 | 1,383.46 |     60.11 | **54.37** |      58.88 |      68.49 |
| Leg 2     |         85 | 1,675.19 |     73.38 |     66.45 |      73.42 |      86.96 |
| Leg 2     |        115 | 1,934.32 |    130.95 |    126.13 |     132.47 |     145.51 |
| Leg 3     |         40 | 4,630.05 |    455.45 |    364.12 |     350.21 |     314.96 |
| Leg 3     |         60 | 5,513.97 |    682.60 |    567.05 |     549.04 |     505.80 |
| Leg 3     |         85 | 5,521.36 |    240.70 |    124.10 |     110.37 |  **88.59** |
| Leg 3     |        115 | 5,913.74 |    200.45 |     91.64 |      88.71 |      95.14 |

The earlier **2.77 m** on Steiner used the Gerardus LAS replay. The comparable raw
KISS-ICP baseline is **2.96 m**. At 115 cm with 10 s wall smoothing the path p95
difference is 1.01 m and the inferred descent is 31.05 m. The road-only 10 s control
suggests a descent of just 2.39 m despite nearly the same internal agreement. No
independent height check settles the matter.

On leg 3, 85 cm with 30 s smoothing gives 61.53 m horizontal disagreement, −63.75 m
vertical, p95 82.51 m and an inferred 47.89 m descent. At 115 cm with 10 s smoothing
the corresponding numbers are 79.01, −40.32, 88.56 and 57.18 m. A difference of 12 cm
between the two endpoint norms is poor grounds for preferring one when the components
differ by tens of metres. Both settings lose to 60 cm and 3 s on the shorter legs.
These minima were selected on the same recordings.

### Does the improved Steiner path land on the same streets?

Use the three-sweep Fillmore candidate and the end link at index 1,840. Place each
forward path from that end. Hold the cached observations and within-sweep deskew fixed
at 60 cm, vary the between-sweep trajectory and repeat the four wall searches at the
five nodes with the December window. These revisit the same observations as the
Steiner cut. They add no visits to the headline count.

All five alternatives passed both wall grids at Broadway, Vallejo and Union on Steiner.
Green and the Union–Fillmore end failed. No fit also beat all shifted kerbs.
The table gives the magnitude of the remaining 25 cm grid translation in metres.

| Path from the candidate end | Broadway | Vallejo | Union |
| --------------------------- | -------: | ------: | ----: |
| Road, 60 cm                 |     4.04 |    1.47 |  1.52 |
| Walls 10 s, 40 cm           |     2.95 |    1.20 |  1.08 |
| Walls 10 s, 60 cm           |     2.78 |    1.17 |  1.33 |
| Walls 10 s, 85 cm           |     2.57 |    0.96 |  1.12 |
| Walls 10 s, 115 cm          |     2.79 |    0.75 |  1.14 |

The 115 cm setting has good forward and reverse consistency but still wants a 2.79 m
shift at Broadway. Changes of window and source limit direct comparison with the original
five LAS visits. Keep the street identity provisional.

### Across the two clock gaps

The [sensor clock follow-up](route-sensor-clock.md) recovered the intervening
rotations in both cases. The trials below retain the original arrival clock.

Return to the six original files. Both resets span 0.40 s, after indices 410 and 2,776.
Use three disjoint pairs of nearby rotations, from nearest to furthest, with an adjacent
previous rotation for deskew within each leg. Compute each relative transform in both
directions using the scan matcher. Each search must pick the correct gap against the
other gap and pass the endpoint thresholds. Express the estimates at the two rotation
ends bracketing the gap using the 85 cm forward poses. Require all six to pass and the
maximum pairwise spreads to be at most 25 cm and 1°. Neither speed nor a presumed
displacement enters the search.

| Search              | Moving gap near 42 s                 | Stopped gap near 304 s                    |
| ------------------- | ------------------------------------ | ----------------------------------------- |
| Original four seeds | 6/6, spreads 60.9 cm and 1.43°, fail | 3/6, three without a distinct rival, fail |
| Twelve seeds        | 5/6, lowest mode ratio 1.199, fail   | 6/6, spreads 1.80 cm and 0.098°, pass     |
| Denser search       | 5/6, lowest mode ratio 1.178, fail   | 6/6, spreads 0.39 cm and 0.029°, pass     |

The denser search used twelve seeds, 50 cm cells, 65 cm smoothing, 2° steps, 10 cm
voxels, up to 4,500 training points and eight iterations per width down to 25 cm.
At the stopped gap 96.8–98.6% of scoring points were within 40 cm. The six inferred
displacements were only 5–8 mm. This supports continuity of the stop. At the moving
gap the nearest pair suggests about 4.4 m of travel, but the furthest pair gives about
4 m. Do not force a join. The original three trajectories and scores remain separate.

### Street identity without an endpoint

Try the local street network without the narrow position hint. Use 29,145 street
segments from 344 local tiles, a 4 m grid and 9 m smoothing. For tracks of at least
80 m, use up to three turns of at least 40° as pivots. Align a straight section to
directed streets with offsets up to 6°. Keep 60 candidates. Refine on alternate
8 m samples, score the rest and compare distinct placements. Require two turns, 85%
within 10 m of streets in each direction, a margin of 15 percentage points and
forward and reverse placements within 20 m at both ends. Include overlapping 1,500 m
windows at 750 m spacing on legs longer than 3 km.

Of 58 windows across the ten original road trajectories, 21 returned proposals both
ways and **none qualified**. Even perfect centreline proximity occurred on competing
street grids. On the long tilted leg the two best placements disagreed by up to
4,388.83 m at the ends, with 52.3% and 50.9% support. Repeating on Steiner and the
angled drive with the 85 cm, 30 s wall estimate gave 12 paired proposals in 16 windows.
Again none qualified. On the long leg the difference fell to 75.92 m, but support
was 54.0% and 62.1% and the margins were zero and 3.15 points. Without a unique
location we cannot enumerate the actual streets crossed on that recording.

## What to carry forward

- Retain the corrected Lombard time window, subject to a check of the field log. Review
  the Union and Fillmore candidate and both sides of the block before changing any label.
  Confirm the two Marina settings on a fresh parked interval. Preserve the original
  site records and all competing poses.
- Start with 50 cm wall searches and require 25 cm confirmation. Use the eleven kerb
  leads to select checks for a field visit. Do not convert the wall or kerb scores into
  anchor covariances or promote them to accepted geometry.
- Freeze 60 cm as a control, 85 cm with 30 s wall smoothing on the tilted drive and
  115 cm with 10 s on Steiner for a separate test. Obtain independent closed-end
  controls and at least one withheld crossing per short section. Record approach,
  stationary, lift and departure times at each end. Include surveyed heights.
- Follow the [four-pass acquisition target](../../plans/lidar-route-capture-plan.md)
  with both directions, level and tilted mounts and an independent day. Apply the
  existing bridge requirements before testing façade pitches on withheld buildings.
  None of the present results changes the earlier local façade limits.

## Reproduction and provenance

The starting revision was `6a7bab620f750e02906f1a9b07f23751403418ed`. Use the code
in this report's commit. All products of this follow-up are local to
`/Volumes/lidar/evidence/route-intersections-20261222`. The inputs include the
[original study's pinned exports and replays](route-facade-passes-2026-12.md#reproduction-and-provenance)
in `route-facade-20261222`, including the terrain-only handover inputs. Use the exact
recorded odometry files. A fresh run with a different identifier or file digest needs
its own explicitly reviewed parameter set. No online map service is involved.

The scripts record input and output fingerprints in local receipts. The ten-site tests
identify scan slices and terrain bundles, the street checks identify source tiles and
the original station names remain intact. The new Lombard run used the original export
manifest `789762ca88327a36c4352fe8cf691166fc0e84290b8bfe7a303a108cd5379c8f` and
produced centred odometry `ab68a87dbc4554349c8215c7e9d57bcd4471c2627c826496d2d3fc7b662ce126`.
The native driver records its executable per run. It gained manual-start and recovery
modes during the study. The common library fingerprint below identifies the binary
input. Its build revision was not independently established. The site-only result
reports `registration_passed`. Read the individual `direct_checks` handovers for closure.
The standalone site result is recorded without a direct candidate.

The offline [recipes](../../../config/experiments/route-slam/) use SHA-256 on file bytes.
The unchanged `december.json`, `facade-passes.json` and `terrain.json` are pinned in the
original study. The server tuning file is outside these experiments.

| Recipe               | SHA-256                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `corridors.json`     | `5fe4005c01e8e630c9580d7764850328c222f012df05379f24bc287e338dc04e` |
| `fillmore.json`      | `d24ede6ecb056b944434f9b59ac31bd4ffe025ebc8e9df5d9be1b54a68acba75` |
| `gap-grids.json`     | `ea8fac76ce928079cf7d8c2dfadf5cbf26428c2c89884782d0b5dd88c2de1a75` |
| `gaps.json`          | `b8c34b8b641df1e56d6e91232bcee2a805fb95030a2a0fd8a6baa7eb88471868` |
| `grid-115.json`      | `d08bd87acc3ed911700d9f1372928b510dfaef0613ca821bf731158eec09c1b2` |
| `grid-40.json`       | `81f2b127bcc5e030f2f5ad860ef14d6a003731826e9dddfe3f279e7a75d2915e` |
| `grid-85.json`       | `4af7e708a1ce38d82fee4fc90fb46be7d24070f894b39f9c6368f7044ed2b3a0` |
| `interpolation.json` | `f900b2714bb2e112eea826bba7de71fd2a5655239a84ffb701f65ba771d7e64a` |
| `intersections.json` | `3bf0fdf6f86ab99a06205da0f4ea5dca754a2b531d5bd686c39ee1f73dfc6936` |
| `links.json`         | `203ed06031ff1e6b3a1eb8fb3591f4adb1615fdf47526f909484338800acc68f` |
| `located.json`       | `0dba1a5910fd302ed55852bc24a3bbddf579a7ecd5b832e2fe80cc8fddf7911b` |
| `lombard-start.json` | `c97a32e31439495e9279666101e52f5f248b300f34ec78abfa083f9146793eb9` |
| `native.json`        | `e9578a1859fab72b830b14d304fcf6b91bc5cee34d781a7ed6013dcb8ef632a8` |
| `recheck.json`       | `3fc46145be41948c51161738589b00e721525327483953381c167452cf76f130` |
| `recovery.json`      | `9017088dab15dde3ef16749441ff759e297de6189c2267482b031e2c8c1e84e4` |
| `road-motion.json`   | `2d28af22f01305d4ee311d98fab4c3d263902ad732f4e90eef1ebcb51f8a904e` |
| `shared.json`        | `8de2f72a22160dfe6c78f874e6f56125f7286ed00a515109acde35a13296bb37` |
| `starts.json`        | `c7544aeebba6c9c71d7951d991a5fe92d0eecd0101e3544dbe311525731f3594` |
| `steiner-tie.json`   | `9b71f65f872dd44fa24b34d23d84dd389a97d67cac27501b95c31100d64af382` |
| `vertical.json`      | `2b9a8f4816d4790e7addcae36f75578e7f3565d5b2eb40b5a34a310b889fa61e` |

The measured environment was Python 3.12.13 with NumPy 2.4.6, SciPy 1.17.1,
KISS-ICP 1.3.0, pydantic-settings 2.16.4 and Matplotlib 3.11.0. Use a Python
interpreter with these packages and a new directory on the directly attached disk.
The Rust adapter uses the existing Gerardus release library and its matching dependencies
on Apple silicon. The following command records the exact local build inputs. A different
library or toolchain constitutes a new run.

```sh
set -eu
L=/Volumes/lidar
P="$L/lidar/pcaps/s2/Captures"
O="$L/evidence/route-facade-20261222"
I=$(mktemp -d "$L/evidence/route-intersections-repeat.XXXXXX")
C=config/experiments/route-slam
T=tools/route-slam
B="$HOME/code/Gerardus/target/release"
RC="$HOME/.rustup/toolchains/1.90.0-aarch64-apple-darwin/bin/rustc"
bin="$I/register"
python3 -c 'import hashlib,json,sys
with open(sys.argv[1],"rb") as f:
    if hashlib.file_digest(f,"sha256").hexdigest()!=json.load(open(sys.argv[2]))["library_sha256"]:
        raise SystemExit("Different Gerardus library")' "$B/libgerardus.rlib" "$C/native.json"
"$RC" --edition 2021 -L "dependency=$B/deps" --extern "gerardus=$B/libgerardus.rlib" \
  -C opt-level=3 -C lto=thin -C codegen-units=8 \
  --extern "prost=$B/deps/libprost-4adebd686477821c.rlib" \
  --extern "anyhow=$B/deps/libanyhow-447fe8db7868db4e.rlib" \
  --extern "nalgebra=$B/deps/libnalgebra-c4a438294c54694b.rlib" \
  --extern "serde_json=$B/deps/libserde_json-42bacccea369af62.rlib" \
  "$T/register.rs" -o "$bin"

python3 "$T/junctions.py" "$C/intersections.json" "$L" "$I/crossings"
python3 "$T/links.py" "$C/links.json" "$L" "$O/raw" "$I/links"
python3 "$T/approach.py" "$C/lombard-start.json" "$L" "$I/approach.json"
python3 "$T/native.py" "$C/native.json" "$bin" "$L" "$O/terrain" "$I/native"
python3 "$T/native.py" "$C/native.json" "$bin" "$L" "$O/terrain" "$I/native" \
  broadway-start marina-start
for site in marina lombard compare-start
do
  python3 "$T/recovery.py" "$C/recovery.json" "$bin" "$L" "$O/terrain" "$I/recovery" "$site"
done

python3 "$T/road_motion.py" "$C/road-motion.json" "$O/raw" "$I/road-check"
python3 "$T/vertical.py" "$C/vertical.json" "$O/raw" "$I" raw
for grid in 40 85 115
do
  python3 "$T/stream.py" "$C/grid-$grid.json" "$P" "$I/grid-$grid"
  python3 "$T/road_motion.py" "$C/road-motion.json" "$I/grid-$grid" "$I/road-$grid" steiner last
  python3 "$T/vertical.py" "$C/vertical.json" "$O/raw" "$I" "grid-$grid"
done
python3 "$T/gaps.py" "$C/gaps.json" "$P" "$I"
python3 "$T/gaps.py" "$C/gaps.json" "$P" "$I" --alternatives "$C/gap-grids.json"
python3 "$T/corridors.py" "$C/corridors.json" "$L" "$O/raw" "$I/road-check" "$I/corridors"
python3 "$T/corridors.py" "$C/corridors.json" "$L" "$I/grid-85" \
  "$I/vertical/grid-85" "$I/corridors-85" --vertical walls-30

python3 "$T/located.py" "$C/located.json" "$L" "$O/raw" "$I" --alternate "$bin"
python3 "$T/recheck.py" "$C/recheck.json" "$bin" "$I"
for recipe in located fillmore steiner-tie
do
  python3 "$T/located.py" "$C/$recipe.json" "$L" "$O/raw" "$I"
done
python3 "$T/shared.py" "$C/shared.json" "$O/raw" "$I"
python3 "$T/interpolate.py" "$C/interpolation.json" "$I"
MPLBACKEND=Agg python3 "$T/audit.py" "$C/intersections.json" "$I" \
  --terrain "$O/terrain" --chart "$I/all-visits.png" --table "$I/all-visits.csv"
```

The audit prints the per-source counts and Broadway distance comparison. Match the chart
to the local CSV by source and visit number. The held shares are fractions. East, north
and yaw are proposed corrections relative to the seed at that visit. Keep the plot,
per-visit scores, registration requests, pose arrays and solver logs on the attached volume.
A small discrepancy is evidence to investigate a site. Only a separately controlled
field visit can establish absolute positional accuracy.
