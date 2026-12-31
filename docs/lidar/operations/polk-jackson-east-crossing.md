# The east crossing at Polk and Jackson

**Seven stripes cross Jackson east of Polk.** Arrow holds one new historical
display surface. Leave the public scene as it stands. Its registration differs,
four timed lanes are absent from the current Arrow layer and two low frontages
remain unresolved. This check on 31 December 2026 changed no pose, lane,
classification, speed or scoring input.

## Which approaches have support?

I opened the 7 December recording in VelocityVisualiser and compared all four
marking groups with the kerbs, the parked scan and moving first-party LiDAR.
The public-domain 25 cm [NOAA image](https://www.fisheries.noaa.gov/inport/item/75476)
from 5–8 February 2025
also shows seven eastern bars. The image checks the count at an earlier date.
All saved coordinates come from the December measurements. Google scenery
was used only for a visual check after fitting.

| Approach     | Decision    | Evidence and next check                                                                                                                                                                                                                                   |
| ------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| East Jackson | Saved seven | The eight-bar 3DEP outline crosses the corner. Extending the measured step by one would put 1.375 m of that centre line inside the polygon of DataSF kerb 5169. The seven-bar footprint clears it by 0.502 m and the nearest building outline by 4.925 m. |
| North Polk   | Open        | The first two profiles split in both groups. Neither yields a reliable third centre. Check the western stations against the bare road before deciding which gaps to preserve.                                                                             |
| South Polk   | Open        | The ninth proposed position has fragments in A and no reliable line in B. Several other bars split in B. Recheck the outer ends and count from a clear view across Polk.                                                                                  |
| West Jackson | Open        | Both groups end the sixth profile near 2.36–2.39 m and the fourth near 3.37–3.40 m along the proposed axis. Neighbouring profiles reach roughly 3.7–3.8 m. Check the short ends and the first station before drawing a common boundary.                   |

Profiles use the station order and origin of each proposal. A missing return
does not establish a break in paint. The saved row supersedes no other mark.

## Where does the height error occur?

The [frozen registration tests](survey-crosswalk-inventory.md#californiasteiner-and-polkjackson-placement-differences)
still fail the site-wide ground threshold. The Arrow ground p95 was 0.207 and
0.299 m. Both snapshots contain returns well above the street. I applied the
[repeated surface test](survey-crosswalk-inventory.md#which-placement-fits-the-same-surfaces)
to the two 140,000-point snapshots together, then repeated it on the two
quarter-second raw samples from the earlier comparison. Neither calculation
refits the pose. The pairs below are offsets in seconds from the parked clip.
The p95 columns measure absolute height differences from the 1 m Arrow grid
with bilinear interpolation. Distances are horizontal from the fitted outline.

| Pair       | Continuous patches | All p95 (m) | Inside | Inside p95 (m) | Inside and within 8 m | Largest error there (m) | Over 0.20 m anywhere | Nearest such error (m) |
| ---------- | -----------------: | ----------: | -----: | -------------: | --------------------: | ----------------------: | -------------------: | ---------------------: |
| 120, 560   |                491 |      0.1561 |     41 |         0.0571 |                   174 |                  0.0662 |                   21 |                  16.83 |
| 363, 1,091 |                320 |      0.1349 |     47 |         0.0559 |                   146 |                  0.0630 |                    9 |                  16.45 |

The matched patches only cover the northern part of this crossing. For an
additional test I kept the moving window at 303–309 s out of the stripe fit.
All 7,893 returns inside the footprint gave absolute ground p95 of 0.126 m.
Each of the 14 endpoint discs of radius 0.45 m had 10–534 returns. The
largest disc p95 was 0.169 m. This uses the whole retained crop (2.5–38 m range, −0.9 to +11 m from
the initial terrain), before the 0.14 m paint filter. The window has sparse paint
profiles, so it can check the road level without
locating every paint edge.

In the parked crop, 33 of 73 windows passed the [Laguna end and surface
check](survey-crosswalk-inventory.md#where-did-the-paint-end), including
70 and 1,430 s. Across the two moving groups, footprint p95 before the paint filter
was 0.961 and 1.368 m. Those groups contain elevated objects. Only the
near-ground returns below were used for the paint measurement. The
largest difference between a fitted stripe and reference terrain at
25 positions along each centre line was 0.092 m.

The larger patch errors cluster by the frontage. For example, all nine in
the second comparison are within 1 m of both kerb polygon 5169 and footprint
`201006.0048546`. This cannot determine whether the outline projects over
open space. Retain both [assigned-return checks](survey-crosswalk-inventory.md#which-beams-reached-the-frontage)
for `2nb` and `hi`. Verify the low openings, kerb levels and direct lines
of sight before clearing a change of placement.

## How did the moving samples agree?

I used the existing forward trajectories and endpoint links for `to-polk`
and `polk-tail`. Offset zero is 00:57:26 UTC on 8 December, the evening
of 7 December in San Francisco. A and B are disjoint samples from the
same scanner and session. They share a reference and cannot establish
absolute survey accuracy. Match azimuth wraps to the trajectory clock
and exclude sweeps with no previous pose within 0.15 s. Interpolate the
transformed return between consecutive poses by its firing time.

The parked reference uses 0.17 m voxels seen in at least five 20 s bins.
Use normal estimates from 14 neighbours, as in the
[Laguna comparison](survey-crosswalk-inventory.md#where-did-the-paint-end).
Separate almost horizontal surfaces (absolute up component above 0.965)
and vertical ones (below 0.20). Split the latter at an absolute east
component of 0.65. Hold out 6 m squares where the east index plus twice
the north index is divisible by three. Exclude the four marking outlines
and 0.75 m around each from mobile and reference inputs before fitting.
The three groups have 2,289, 1,766 and 1,129 training centres and
654, 812 and 622 held-out centres.

Use a point-to-plane fit about (48, −44, 58) m in site axes. Test the
initial placement, ±1.5 m on either horizontal axis, 0.65 m north and
±2.5° yaw. Rank by mean training support across the three groups. For
each centre use the reciprocal of
`(1 + (distance / 0.25)⁴) × (1 + (normal residual / 0.065)²)` in metres.
Refine the winner before scoring the held-out centres. For validation use
the nearest mobile point within 0.36 m of each held-out centre. The last
three columns give matched centres and absolute normal residual p95 in
metres. Rotations count complete deskewed sweeps used over matched sweeps.

| Window (s)  | Group       | Rotations | Fit / held support | East-facing | North-facing |  Horizontal |
| ----------- | ----------- | --------: | -----------------: | ----------: | -----------: | ----------: |
| 288–293     | A           |     42/46 |      0.448 / 0.445 | 508 / 0.078 |  521 / 0.081 | 408 / 0.126 |
| 293–299     | A           |     52/56 |      0.675 / 0.634 | 639 / 0.079 |  578 / 0.116 | 580 / 0.105 |
| 303–309     | Height only |     50/55 |      0.360 / 0.468 | 501 / 0.059 |  499 / 0.092 | 312 / 0.141 |
| 309–317     | B           |     72/76 |      0.586 / 0.617 | 508 / 0.042 |  499 / 0.042 | 517 / 0.128 |
| 1,817–1,824 | B           |     58/64 |      0.526 / 0.559 | 528 / 0.072 |  499 / 0.091 | 547 / 0.112 |

Only the first window retained a competing fit more than 0.75 m from the
winner. The best such trial scored 0.268 before final refinement. This
compares the moving scans with the fixed recording. It cannot choose
between the Arrow and published placements of that recording.

### Why seven bars?

Start with proposal `gms:01M9DYGH87MT74A68S0YGSZA8B`. Use the first
corner as origin, the fourth for the across direction and the second for
the along direction. Take points within 0.14 m of terrain. Use an intensity
threshold of 80/255, 25 mm bins, 50 mm Gaussian smoothing and a half-bright
edge with more than one smoothed return. Ignore runs shorter than 0.15 m.
Starting 0.25 m along each stripe, measure 0.34 m sections every 0.30 m.
Keep a single transverse run between 0.35 and 0.90 m wide and require four
sections. Fit a Theil–Sen centre line and measure ends within 0.215 m of it.

Each of the first seven lines has one continuous run in each pooled group.
The eighth is fragmented in A and has only three usable sections in B.
Average the paired ends and widths, fit the shared skew and median limits,
then apply the [regular display rules](survey-crosswalk-display.md).
The width is 0.6581 m, perpendicular pitch 1.5129 m and length 3.8381 m.
The largest difference between corresponding ends was 0.0928 m. The largest
errors from the common fit were 0.1787 and 0.1810 m.

The fourth bar starts about 0.18 m short at the west end. Divide each fitted
centre strip into 38 equal bins. Both groups have samples in every bin.
Only the first two on bar four have fewer than half bright returns in
either group. This is an end discrepancy within the 0.20 m display tolerance.
The stored review note records it. There is no supported interior blank.

The result is sensitive to brightness. At 68 the far end of the seventh
bar merges with brighter paving in B and the largest difference from the
80 fit is 0.472 m. At 76, 84 and 90 the corresponding maxima are 0.181,
0.194 and 0.203 m. The parked scan at that end changes from median 177
in the 3.9–4.0 m band to 69 at 4.0–4.1 m and 64 at 4.1–4.2 m. Treat this
as a regular display array. It is unsuitable for scoring edge contacts.

### Are the short ends simply missing returns?

**The west sixth stripe has a well sampled dark end.** The parked scanner
recorded 1,855 near-ground returns there across 60 of the 73 windows. None
reached intensity 80. The two moving groups found the same contrast with
the fifth stripe. A further 34 returns in the 303–309 s height window were
also below 80. This additional check did not enter the fit. Leave the west
array open. Extending both short stripes to a common end would cover
observed dark pavement.

The table counts returns of intensity at least 80 over all returns within
0.14 m of terrain. A dash means no sample. The groups and positions follow
the [moving comparison](#how-did-the-moving-samples-agree) and the axes
defined above. For each test strip, let `v` run along it in the half-open
interval shown and `u` across it. In metres, keep
`abs(u − c − k × v) < 0.20`, with `k` equal to 0.010 on the north and west
and 0.015 on the south. These bands sample the profiles. They do not set
the stripe edges.

| Approach and station | c (m) | v (m)     |           A |         B |      Parked |
| -------------------- | ----: | --------- | ----------: | --------: | ----------: |
| North 1              |  0.30 | 2.70–3.30 |        4/56 |    11/250 |         7/8 |
| North 2              |  1.85 | 1.55–3.75 |      29/179 | 149/1,047 |           — |
| North 3              |  3.40 | 0.15–1.10 |     244/323 |   134/172 | 2,129/3,776 |
| North 3              |  3.40 | 1.60–3.60 |      55/431 |    32/858 |           — |
| North 4              |  5.05 | 1.60–3.60 | 1,089/1,198 |   791/880 | 3,604/3,612 |
| West 4               |  4.85 | 3.50–3.70 |        0/32 |      0/48 |           — |
| West 5               |  6.40 | 2.55–3.65 |     445/491 |   304/310 |         5/5 |
| West 6               |  7.90 | 2.55–3.65 |       0/368 |     0/279 |     0/1,855 |
| South 8              | 11.34 | 0.20–1.60 |     476/487 |     32/33 |         3/3 |
| South 9              | 13.05 | 0.20–1.60 |     103/711 |    29/118 |         0/1 |
| South 9              | 13.05 | 3.50–4.45 |     597/600 |      9/29 |     605/764 |

All eight parked samples in the north first band came from one window.
The third station has a bright start, so omitting a whole stripe would lose
observed paint. The middle needs a dated close view to distinguish wear,
patching and a deliberate break.

On the south, the bright fragment near the far end alone cannot establish
a ninth bar. A 0.60 m wide rectangle centred on that test line from 0 to
4.65 m along the proposed axis intersects 0.944 m of DataSF kerb line `5152`.
Confirm the eastern kerb and whether this is paint on the road or a
return from its edge. This is a conflict in the reference frame. Leave
the accepted pose and all three proposals unchanged.

The north, west and south proposal IDs respectively are
`gms:01M9DYGH87TA4V48Y4J0Z443A9`, `gms:01M9DYGH8781JQKV8FKPHG88YN`
and `gms:01M9DYGH87TQ23KBK621ERVG0S`.

## What did Arrow and the player return?

An offline Gerardus trial used a copy of the prepared reference. The ground
grid and all four corner distances to kerbs, street lines and box walls
matched Arrow. On Arrow-worker I checked the model, decision, fixed layers,
empty street-use layer and nine proposals immediately before adding a single
new surface through `EditStreetUse`. The trial and Arrow paint arrays
matched. Both `ListStreetUse` and site-frame GeoJSON returned the same
revision and tags. The largest coordinate changes at readback were below
0.004 mm horizontally and 0.20 mm vertically. A fresh check found the
reference, registration history and proposals unchanged.

| Record                           | Value                                                                 |
| -------------------------------- | --------------------------------------------------------------------- |
| Cell and node                    | `808580ea3` and DataSF CNN `25304000`                                 |
| Accepted and published decisions | `gms:01M9DYG129VWF6GDPQEZ92VP7X` and `gms:01M9HB2GCTYN2MW2FRFJ2DTG9P` |
| Request                          | `2eede436-bebd-5bbd-a4db-e1eca3c5441b`                                |
| Feature                          | `gms:01MB5PSNBR282V5BADR6V845A2`                                      |
| Revision                         | `gms:01MB5PSNC2M74GZBWFSS2Y6NFK`                                      |
| Paired measurements SHA-256      | `3201a20bea2be67aea18406a9cc9dc852d4e459484702b75279c506ead2d006e`    |
| Submitted feature SHA-256        | `b4f773f100bee82a5ac39e00c67aba32a1c8090b9caea9f61f6cf9369b5e0093`    |
| Exported crossing array SHA-256  | `574d58bc6c9ceac4c23a64f4043a0a69721b9a7ea1ed0ad0426b04bed8059824`    |

For these JSON hashes use compact key-sorted Python JSON with ASCII escapes.
Each group of measurements contains seven rows in station order, each with
both site east/north pairs followed by the width, all in metres.

### Reopen in VelocityVisualiser

Use **Runs** and select `replay-33ff2804-3436-420f-9289-d044ad1db565-cff5fe48`.
In **Align**, refresh Records, select decision `EZ92VP7X` and open **Paint streets**.
A direct VRLOG alone gave a saved-pose comparison. For the bound review
I copied the original clip, six capture references, site, run, configuration,
parameter set and 5,848 track records to an isolated database. I compared the
copied columns and checked the foreign keys, resolved replay path, times and
fingerprint. The source database stayed read-only.

VV showed **Pose accepted**, **Run open** and **1,010 tracks** for this run.
I inspected the scene at 02:01, 09:22 and near the frontage events at 03:27
and 17:06. After the save I reopened the same decision. The editor showed
one mark, four vertices and seven 0.66 m stripes at 01:10. The stripes were
also visible at 23:50. All nine medium lane proposals remain open.

### What would a fresh export do?

The standard `scene-vectors.py polk-jackson --crosswalks-only` result and
the full 10,176-feature in-memory build matched on the saved crossing.
The placement check scored 0.060 on 8,000 samples against 0.035 at the best
of six displacements. It cannot resolve the small difference between the
two actual decisions. The standard preview correctly refused the published
placement. No public files were replaced.

I used the [published-frame comparison procedure](survey-crosswalk-display.md#comparing-the-two-california-placements)
with the Polk inputs below. Across 18 projected points the largest change
was 0.0472 m. The comparison applies only to this tab and preserves both
decisions. Run the [triangle check](survey-crosswalk-inventory.md#does-any-paint-go-under-the-survey-surface)
with `createCrosswalkHeight` in sensor axes before levelling the two meshes.

| Surface and pose  | Supported vertices | Paint triangles | Intersections | Clearance (mm) |
| ----------------- | -----------------: | --------------: | ------------: | -------------: |
| Arrow full build  |              70/70 |              56 |           282 |    52.83–67.14 |
| Public comparison |              70/70 |              56 |           282 |    53.50–67.69 |

At [985.902472 s](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=985.902472&scenery-height=geoid18#evidence)
I inspected the saved row at 90° and 42°, 14.9 m away, with Google imagery
enabled and GEOID18 showing −32.513 m. The link opens the unmodified scene.
Before the viewer change, a fresh load hid the overlay at both angles. **Show paint
through scenery** revealed the seven bars in the trial. With the saved
row, cycling only **Google 3D imagery** also revealed the bars at 42°
while the show-through control stayed off. Reloading the page and reapplying
the comparison restored the obstruction. These were in-session views.
I did not archive the imagery or use it to set the ground height.

### Did the close-up still hide the stripes?

I repeated the comparison after the [viewer change](https://github.com/banshee-data/velocity.report/pull/1606)
[went live](https://github.com/banshee-data/velocity.report/actions/runs/52944756309)
on 31 December. The served scenery module in `aaffd023df` matched the build
at `eb9ab4ebfd974e93f8ad9944d46d8281918fe631`. Its SHA-256 was
`3c602e4f7f09a5e48d30188105d718fb392d525094f70d13c117ff9de12853a8`.

The wide view matched 28 of 28 road controls. With the same saved row,
time and camera settings as above, the close-up matched 27 of 28. All
seven bars were visible on first opening the comparison at 90° and then
at 42°. I switched Google imagery off and back on at 42°. All seven
remained visible after the tiles loaded again. **Show paint through
scenery** stayed off throughout. The scene still reported an occluded
road control. That warning covers the whole scene.

This checks the local comparison in the deployed viewer. The public vectors
still contain no east crossing. Resolve the four lane windows, both
frontages and the registration before changing them.

## Frozen inputs

Use velocity.report `59e93fb1b044deac1d29115c77566eb8e0486dfe` for
VV, the pattern fitter, exporter and mesh checks. The isolated replay
server was `2568f8ac67227d41d468ef09fc135a04a7fa769b`. Arrow reported
Gerardus `0.2.0+8ba93b3a3425`. The packet reader was
`tools/route-slam/stream.py` at `e9cf46f43ca8991982768a5741231f85d1a953e7`.
The parked clip ID is
`33ff2804-3436-420f-9289-d044ad1db565`. The original recording starts at
`1796691806914261300` ns. The web part starts at `1796691846913245330` ns.
The native index has 14,598 entries including 49 background frames.

The moving source is session `fac5d8ef-7099-4693-9aeb-b32769b42256`.
Use the existing [route parameter sets](../../../config/experiments/README.md),
`route-slam/december.json` and `route-slam/polk-tail.json`. The table
lists SHA-256 digests. Raw scans and images remain on the attached LiDAR
volume. The parked inputs are under `work/survey-registration-review-20261214`
in `polk-jackson` and `native-three-placements-20261230`. The mobile links
are in `evidence/route-intersections-20261222/links` and the trajectories
in `evidence/route-facade-20261222/raw`.

| Input                                | SHA-256                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| Parked clip                          | `ac0160d5ea35c3c9b95f3f2a078dfd58ccbafd804962720d16718e8458f78558` |
| VRLOG header then index              | `504d5bf68987a9419cce47d74523cd0721f7b054ec5032f352f7f027769a86c4` |
| Accepted scan                        | `90fce43b9d581e2ef327a3d70d3434decd8fbd33d774658564c6ee7f7b88a121` |
| Arrow model                          | `a2d3a4a8f283b7a72928f34d47138f4f521e5581620454b970c119b763571b45` |
| Shared reference bundle              | `330551a3bc510c00b206c7b6a069f43be37b07cd62aacb9f7d461992735b8bb9` |
| Ground grid                          | `aa6b2d0fe597763db64fbdc6b36e43c21aae14e0c67d5d0b508cdcaa30a0fbfa` |
| Snapshot at 120 s, ASC               | `6f21894b7dfb365a43ea9285362e8baa430054a3d7ceda7b047db8a66a7ea408` |
| Snapshot at 560 s, ASC               | `6e6d2d2e0512ebc21122bb8edf4272146b07bd755f5e89a668f6dade1aa896e8` |
| Parked 73-window crop                | `2503a173af9c63d5a32313858c52acee9a659418e87a09262c89b626a672f896` |
| 3DEP proposal list                   | `ff740f973cf9b6dd252a2f7f0afe756ef746c46d426209edd853e553f6b9cc3b` |
| NOAA NGS 10318 crop PNG              | `9a0bc009106a278ff53fe47f133fc8cd4b6304d20c91ddd9558a4c2f69798350` |
| Mobile part 1                        | `57abb9b183315226dfdd3191a0aa9ab65bd1de2d9986587cb31e08739d3275b6` |
| Mobile part 2                        | `43502bc49e0d2723da7b82bf9c7878e0a125e07e807e66e7135f5cb46ce23d19` |
| Mobile part 7                        | `4a75142ff90f03654bd1065550ae445e739b12faf6243473f2e7ad1740df6bd6` |
| December configuration               | `4edd6e73d192afb6744e1a0eafb743ddad0a09331fcb361d9336fac754bb72fa` |
| Tail configuration                   | `f40f037d6fb6f6daba72c80f25163c75d6bbf94b0736db7647e48f0ec71e5048` |
| Route stream reader                  | `cdb2ea59bce1663dc12982ca932205a5e4f8d95472c52bd1d823bcf6b86bd784` |
| To Polk trajectory                   | `962370a17ff081e7dfe2aaebcdfb7747e7cc30d5c4150aef0bd6e007b2317162` |
| To Polk end link                     | `e8917dc12e1dd3335e84c34d756efd59d1a52126cfb1b38f903a67f95a07d4c4` |
| Polk tail trajectory                 | `584d0069aa3cd1d9e1e1a411a5c54120242861d7c01ff3bfc14eac1712a2884e` |
| Polk tail start link                 | `1ce0be50203379148f43c7be8c97758403e95fb64a4aa9f0ebf930a46397d2be` |
| Public placement                     | `7dc7e6bf892c8d9c506785285083eae7eafc3e38930774f8f555c2060f2cea6a` |
| Public vectors, uncompressed         | `361473e117eb7a29f1a3977dea2139a2eec22c9a2cf043ec8108b8954e5179f8` |
| Comparison crossing, including label | `ee05e8ec8fa673f1acf9c6a0420ddd86cb6e52d4a7d62b10e3a6b75666cd0be2` |
