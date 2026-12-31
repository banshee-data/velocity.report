# Broadway and Franklin before the scanner moved

**The drive and two kerbs support a better placement for the stationary
part of the recording.** Applying it to the whole recording would put
more boxes over buildings. Three new IDs account for all the late overlaps.
All three appeared after the scanner moved.

This 31 December 2026 review covers node `26555000` in `site/808580c27`.
It changes no Arrow record, lane, crossing, tracker setting or web asset.
Keep all four approaches open. Check the east one first. A short, bright
band extends beyond the eight proposed stripes.

## How well does the parked sensor fit?

The public placement and the saved manual decision have the same rotation
within 4 × 10⁻¹³ per matrix entry. Their translations differ by at most 0.044 mm
per axis. The public check found a nearby settled point for just 3.7% of
8,000 sampled edge positions. It passed because moving the sensor two
metres or turning it five degrees did worse. That comparison missed a
large error in tilt.

I used the [earlier ground fit](survey-crosswalk-inventory.md#which-of-the-eight-placements-hold-up)
at 279 and 838 s, then fitted horizontal position and yaw against high
vertical surfaces. The fit used no paint, kerbs or vehicles as controls.
The held ground p95 of 0.055 m in that earlier comparison describes
**tilt alone**.

| Placement          | Sensor height above grid (m) | Points used | Inliers (%) | Ground p95 (m) | Façade p75 (m) | Façade p95 (m) |
| ------------------ | ---------------------------: | ----------: | ----------: | -------------: | -------------: | -------------: |
| Saved              |                        1.020 |       2,521 |       43.12 |          0.288 |          0.290 |          0.751 |
| Tilt and height    |                        2.339 |       3,056 |       62.79 |          0.056 |          0.332 |          0.554 |
| Add horizontal fit |                        2.326 |       3,077 |       72.77 |          0.064 |          0.132 |          0.463 |

These are Arrow-worker `EvaluatePose` results for the same 52,652-point
background scan with refinement off. All three had rank six. The candidate
improves the typical wall distance at a small cost to ground agreement.
The tail of the wall errors still matters.

Apply rotation vector (−0.00672614, 0.09752088, 0) radians about the saved
sensor, then add 1.31913328 m up. About (−24, −59, 51) m turn −0.00359166 rad
around up, then shift (−0.27002870, 0.06289886, 0) m. The resulting candidate
takes sensor coordinates to site east, north, up in metres. Rotate with
quaternion (x, y, z, w) = (−0.06025299480, 0.04048389682, −0.64772404536,
0.75840898714), then add (−10.76582226, −63.70057754, 52.71253823).

### Which controls constrain the horizontal fit?

Take 0.25 s of packets at 10 s and every 80 s through 1,050 s. Repeat
40 s later for validation. Time starts 54,670 ns after the first replay
timestamp. Use the [Pandar40P corrections](survey-crosswalk-inventory.md#repeating-the-placement-and-stripe-checks)
and ranges strictly between 2 and 62 m. The two samples contain 6,304
and 6,307 packets, yielding 2,332,721 and 2,334,197 returns.

Use the [Beach and Buchanan wall method](beach-buchanan-drive.md#ground-and-walls)
with a 68 m half-width on each airborne horizontal axis around the stated
centre. Use 2023 USGS 3DEP `sf-b23` classes 1 and 2, excluding flags
matching mask 12. Use every third parked point and every mobile point
before selecting one per 0.10 m voxel. Of 5,329 airborne plane centres,
reserve the 1,649
where floor(east / 6) + 2 × floor(north / 6) is divisible by three.
Fit 1,952 of the first 2,830 street centres to the other 3,680 airborne
centres. All six starting poses in that method and four extra starts
shifted one metre in the cardinal directions reached the same solution
within 5 mm in translation and 0.005 rad in yaw.

For each reserved airborne centre find the closest of the 2,813 validation
centres within 0.36 m. Require absolute normal dot product above 0.96.
Of 57 matches after levelling, 15 agreed within 0.10 m along the normal.
After the horizontal correction **85 of 85** did. Restricting both
comparisons to the same 55 airborne centres, the count rose from 14 to
55 and absolute p95 fell from 0.336 to 0.059 m. Neighbourhoods can overlap
across the boundaries of the reserved squares.

Of those 85 directions, 77 lie within 15° of east or west. Moving the
candidate 0.25 m south gave 77 of 83 within 0.10 m, moving north gave
80 of 81. At 0.50 m the counts were 50 of 73 and 67 of 75. A high match
rate alone leaves northing uncertain.

The [kerb step check](beach-buchanan-drive.md#kerbs-independent-of-the-fit)
independently tested 20 DataSF `emxt-b6yg` sections against class 2
airborne points and returns within 0.32 m of terrain. Start within 29 m of
the node, take segments at least 1 m long and extend along the original
direction to a length below 11 m while lateral departure stays within
0.17 m. Require at least 4 m. On closely spaced vertices under 2 m apart
use every third start. Nine sections had an airborne step. Two at right
angles agreed in both parked samples. Offsets are metres to the left of
the stored line. Each pair gives offset and signed step height.

| Feature and start vertex | Airborne        | Tilt alone, validation | Candidate, first | Candidate, validation | Drive A         | Drive B         |
| ------------------------ | --------------- | ---------------------- | ---------------- | --------------------- | --------------- | --------------- |
| 5078, 45                 | −0.385 / −0.120 | −0.070 / −0.084        | −0.385 / −0.108  | −0.385 / −0.100       | −0.385 / −0.066 | —               |
| 5087, 186                | −0.350 / −0.102 | —                      | −0.350 / −0.066  | −0.350 / −0.067       | −0.350 / −0.071 | −0.315 / −0.066 |

The second section barely clears the 65 mm step threshold. At 5078
vertex 51 the first parked step faces the other way, although A agrees
with the airborne step. At 5073 vertex 300 A faces the other way. At
5073 vertices 249, 252 and 303, 5077 vertex 270 and 5087 vertex 183,
neither parked sample corroborates the airborne step at the candidate
pose. No section repeated in C. A missing step cannot prove a missing kerb.

## What does the departure add?

Use the [drive timing and interpolation method](beach-buchanan-drive.md#can-the-drive-be-placed-without-using-paint)
from 1 September 2026 at 22:28:39 UTC. The start link at frame 269,
27.013179044 s, had 94.54% held support and a median distance of 0.056 m.
This matrix maps local odometry to the original site frame, operating on a
column vector with translation in metres. Apply the tilt and height change
above before testing the fixed horizontal correction.

```text
 0.15851904160   0.98644838611   0.04232369297  -10.47528559576
-0.98702391334   0.15720854352   0.03269966865  -63.71580847935
 0.02560288924  -0.04695801719   0.99856869402   51.39418153325
```

Keep points with heights between 43 and 65 m and horizontal components
within 45 m of the stated centre. The three half-open windows had 7,200
packets each, with maximum arrival gaps of 6,969, 5,279 and 6,734 µs.
No interpolation crossed a gap over 0.15 s. The drive shares calibration,
reference surfaces and a link to the parked scanner. It offers a changing
viewpoint, with correlated errors.

I used the fixed correction for all three windows. For comparison I
also refitted each window from that solution. The last column lists the
separate fits in metres and degrees. None went into the paint check.

| Window (s) |   Returns | Held wall centres within 0.10 m | Wall p95 (m) | Low-spread cells within 0.20 m | Cell p95 (m) | Separate east, north, yaw |
| ---------- | --------: | ------------------------------: | -----------: | -----------------------------: | -----------: | ------------------------- |
| A, 28–32   | 2,497,894 |                           56/56 |        0.066 |                    1,428/1,463 |        0.097 | −0.2781, +0.0444, −0.1860 |
| B, 32–36   | 2,442,765 |                           74/75 |        0.064 |                    1,322/1,336 |        0.088 | −0.2920, +0.0447, −0.2193 |
| C, 36–40   | 1,455,629 |                           22/23 |        0.067 |                        745/747 |        0.079 | −0.2937, +0.0622, −0.2477 |

For the last ground comparison use the same reserved squares before
horizontal adjustment. Take 0.5 m cells with at least 12 returns, height
standard deviation below 0.04 m and mean within 2 m of the bilinear terrain.
Include the proposed crossings. Compare the adjusted cell centres to terrain.

**Flat surfaces can sit well above the road.** In the parked validation
sample, limited to 49 m on each horizontal axis, only 638 of 734 of these
cells were within 0.20 m of terrain. Absolute p95 was 1.069 m. All 96
misses lay above the grid. For each raw return in the other parked sample
and A, B and C find the nearest reserved centre within 0.25 m in plan.
Of the 96, 91 had five or more returns within 0.08 m of their height in
the first parked sample. At 33, at least one sample had five or more
returns over 0.15 m lower. That leaves 63 without this lower evidence.
Check which surfaces are road, including the elevated patches west of
the junction. Do not use all flat patches as ground controls.

With local refinement enabled and a 3 m search radius, Arrow returned
positions within 1 mm of (−10.7686, −63.7517, 52.7216) m and yaw near
−80.956° from nine starts. I tested the candidate, four translations of
1 m, two shifts of 2 m north or south, and two turns of 3° either way.
This checks a local minimum. The retained independent registration of
the drive start at 27–28.2 s had seed agreement 0.35 against a required
0.80 on its base settings. None of its twelve combinations exceeded
0.55. Keep that failure separate from refinement of the parked scan.

## Which paint is missing?

The [dated imagery screen](survey-crosswalk-inventory.md#approach-screen) flagged paint to
the north, east and west and partial visibility in shadow to the south.
I tested the four 3DEP proposals with street returns. Use the first
polygon vertex as origin, the first edge as x along a bar, and the
direction towards the fourth vertex as y across successive bars.
These are distances in metres. The shared proposal prefix is `gms:01M69M1Y5P`.

| Approach and ID suffix   | Proposed bars | Evidence to check before fitting a uniform pattern                                                                                                           |
| ------------------------ | ------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| South `VGFXHE7KNK85KJG6` |             5 | A finds four bands from y 1.71 to 6.93. The parked sample also shows two beyond the 7.04 m proposal. Check the intervening gap and the shadowed end.         |
| West `4XGBC1KNSGAY81GP`  |             9 | Two bands before the start, from −3.07 to −2.43 and −1.74 to −1.04, recur in A. The middle lacks a continuous sequence. Identify both limits.                |
| East `ZQ9WRRWFYAVRW5QN`  |             8 | A short band beyond the 11.72 m proposal repeats in both moving views. Check its northern end and the southern start.                                        |
| North `CHQ3F00MC1Z8ZGR3` |             8 | The band near 11.1 repeats. At lower contrast more appear before the start and beyond 14 m. Check their orientation and the junction with the east markings. |

Pool 56 parked windows of 0.25 s starting at 10 s every 20 s through
1,110 s. Start with absolute height residual at most 0.40 m after tilt,
restore the height and apply the horizontal correction. For both parked
and mobile points require absolute terrain residual below 0.15 m.
Sample 0.15 m inside both x edges. In 25 mm bins smooth counts and
bright counts separately with a Gaussian of standard deviation 50 mm.
Require more than one smoothed return and a bright share over half.
Interpolate the half-share edges and keep runs at least 0.25 m wide.
Use raw intensity at least 80, then repeat at 65 and 95.

At 80, the extra eastern band runs from y 12.84 to 13.40 parked,
12.83 to 13.39 in A and 12.80 to 13.34 in B. Across y 13.12 ± 0.205
the visible length inside the crossing is only x 1.64–2.59 parked,
1.09–3.13 in A and 1.21–3.11 in B. Use the same profile along x and
keep lengths of at least 0.30 m. Several earlier bars reach about 3 m.
At y 14.90 the shorter segment from x 1.58 to 2.85 in A at 65
disappears at 80. The proposed first bar has no parked returns in
the strip y 0.30 ± 0.22 and x 0.15–3.15. In A only 32 of 788 there
reach 80. Measuring a band does not settle whether it belongs to this
crossing or establish an additional full stripe. Check both ends against
a clear view before extending or shifting the group.

## Do the boxes represent vehicles inside buildings?

**None of the 2,390 foreground returns in the candidate's late overlapping
boxes lay 0.50 m inside the corresponding mapped footprint.** Nine of the
eleven boxes had fresh observations. The scanner had already moved by the
time the three tracks began at 1,115.816 s. Keep this interval out of any
stationary placement decision. The [motion review](survey-end-motion.md#what-would-a-shorter-recording-change)
proposed an exclusive end of `1788301743963308330` ns, 1,112.316349 s.
That would withhold 26 of 5,588 displayed frames. Neither the end nor
the [whole-track eligibility decision](survey-end-motion.md#keeping-whole-tracks)
has changed here.

I tested 22,694 car and 253 bus rows in the published frames against
348 valid Arrow footprints in site coordinates. No footprint was dropped.
Project the box centre and heading to the horizontal plane, use recorded
dimensions, then repeat with a minimum of 0.90 m on each dimension.
Reject pairs separated vertically by more than 0.50 m using terrain plus
box height against footprint base and height. None separated. Intersect
against polygons inset by 0.50 m. Bisect the inset from 0.50 to 10 m for
15 steps for each positive pair. This gives a maximum plan depth, with
no evidence of the exact shape of a ground-level façade.

| Pose               | Before cut, 22,837 rows | From cut, 110 rows | Deepest late box (m) | Trail positions inside inset |
| ------------------ | ----------------------: | -----------------: | -------------------: | ---------------------------: |
| Saved              |                       3 |                  7 |                1.738 |                            0 |
| Tilt alone         |                       3 |                  9 |                1.898 |                            0 |
| Add horizontal fit |                       3 |                 11 |                1.929 |                            0 |

Both dimension rules gave identical pairs. The next table gives candidate
results by public ID. Footprint suffixes follow `datasf:ynuv-fyni/201006.`.
The last column is the maximum depth of any foreground point inside a box
in plan. Negative means outside. A point can occur in more than one box. Counting it does not establish
which cluster the tracker used.

| ID    | Footprint | Seconds                                                | Fresh / predicted | Maximum box depth (m) | Points | Maximum point depth (m) |
| ----- | --------- | ------------------------------------------------------ | ----------------: | --------------------: | -----: | ----------------------: |
| `2`   | 0001630   | 4.599582, 4.799433                                     |             0 / 2 |                 1.003 |    540 |                  −9.036 |
| `17w` | 0004479   | 1,003.614244                                           |             0 / 1 |                 1.377 |      0 |                       — |
| `1cv` | 0004479   | 1,116.216139, 1,116.616427, 1,116.816510, 1,117.016406 |             3 / 1 |                 1.700 |    884 |                   0.008 |
| `1cx` | 0004479   | 1,116.216139, 1,116.416299                             |             1 / 1 |                 0.643 |    686 |                   0.165 |
| `1cy` | 0023397   | 1,116.216139 through 1,117.016406, five frames         |             5 / 0 |                 1.929 |    820 |                   0.439 |

Use the [source match](survey-end-motion.md#how-to-check-the-published-source)
on the original December producer. I matched all 14 rows by frame, timestamp,
export order, position and velocity with a consistent ID map. Require
confirmed state, zero misses and a matching confirmed filter observation
from `cluster_mean_v1` for a fresh row. The first three predictions had
21, 23 and 23 misses. The last rows of `1cv` and `1cx` had one and two.
Count foreground class 1 in the same frame under the candidate transform.
The saved placement gave 1,353 returns in its seven late boxes, also none
0.50 m inside. These tests cannot establish that the late tracks belong
to moving vehicles.

## What can the operator verify?

I reopened the archived replay in VelocityVisualiser at about 04:39,
13:58, 18:31 and 18:36. In Align I chose Broadway at Franklin, refreshed
Records and drew decision `CHB3RRM3`. Street Painter showed zero marks,
one capture in the site field and nine medium proposals. **Comparing a
saved pose** had no matching open run. Registration and Snap were disabled.
The native comparison showed the saved decision only. No proposal was
approved or sent.

I checked the published scene at
[04:39](https://velocity.report/surveys/broadway-franklin/?debug=true&replay-source=published&replay-paused=1&replay-time=279&scenery-height=geoid18#evidence)
and [18:36.5](https://velocity.report/surveys/broadway-franklin/?debug=true&replay-source=published&replay-paused=1&replay-time=1116.5&scenery-height=geoid18#evidence).
Use Aerial (25°, 50 m) and Overhead (90°, 80 m) with GEOID18
(−32.516 m). The early queue sits along the road. Late labels and lane
arrows appear over a roof obliquely. From above the arrows run along
the road. Google 3D imagery provided context only. No crossing overlay
is saved to judge for height or occlusion.

Before accepting anything, bind the stable interval to a matching run,
check the elevated surfaces and another wall facing across the weak
direction, and repeat the comparisons on that interval. Confirm both
ends and the marking type at the four approaches against dated evidence.
If those views remain obscured, measure the kerbs, crossing ends and
perpendicular wall faces together. Preserve the existing decision and
raw recording.

## Which inputs identify this comparison?

The [recording table](survey-crosswalk-inventory.md#matching-the-eleven-archived-replays-to-the-web)
identifies capture `704287db-881f-4d32-b83a-62ae81fe3e5d`, its original
packets and the two distinct VRLOG fingerprints. The VV archive was
`5baf2b62-e071-4474-a32d-7a71650151a6`. For tracker support I used
`5712db0e-b2c6-4216-8f39-43604b954908` and rechecked the final 150
track sets and filter digest against the source match above. The native
app at `59e93fb1b044deac1d29115c77566eb8e0486dfe` had unchanged
Visualiser sources at `207fa716c28e7c6ca3b4f808ed2c743004c6f9b9`,
the export comparison revision.

The Arrow readback matched decision `gms:01M69M1GC8BKNGCKD2CHB3RRM3`
and registration `gms:01M69M1GATWWKRS4B8P3BD1424`. The historical
decision names a different reference bundle from the current site model.
The current model and bundle match the published receipt. Retain both
identities. The table gives SHA-256 digests.
Use the [source and date notes](survey-crosswalk-inventory.md#inputs-for-the-eight-recordings)
for the reference layers. The USGS cloud is public domain. The DataSF
kerbs and footprints use PDDL 1.0.

| Input                                   | Digest                                                             |
| --------------------------------------- | ------------------------------------------------------------------ |
| Scan                                    | `964a6bb2ada59437fac4505473684a68b608069baae5ccec6e95102beb776a78` |
| Historical decision bundle              | `70191162c8d64eecf4b399a3c2a525f061dd1e401ef2850a1dfe316f0099e12a` |
| Current bundle                          | `aa0ae11b9f0432bb08b06d672c36aff9785dfb08c1592ddde224d923405eabef` |
| Model                                   | `e8791888f9e556e633fc7964884bbb64dc4b2f311083f42671335cc5863f0a22` |
| Airborne binary                         | `d3146c80adaf2e27f3006cf3649ddb45fa4d962553714ff755328921e44292e4` |
| Ground grid, JSON                       | `964f6550d57547253ae2f92f3cfff9f43beef56fcbdcc22a7aba2336afb7f343` |
| Fixed features, JSON                    | `e8148f91470c24c11693ac4c012b7a935bab6b958ac9ae0228d9464b33128dab` |
| 72 crossing proposals                   | `5217cd80699f9602ebd087da833478e2faafe4a4c4f784a9b34c4facf3a1205c` |
| Drive `s2-1_20260901152858_00033.pcap`  | `902c9cc7e30f59ac76dbb87063ec8fd80e8a80ad5634be71760e7fc23cde2095` |
| Odometry                                | `24484a8419f8d28cfdb9316b25f8dd79786a554869bfacd08d8242ef63fa481e` |
| Start link                              | `54e343d6457238c0097c39c172e48bce685b8bfe84ef6de33dbad70e9a953551` |
| Drive run                               | `e595dd62e606e19314cd680d86ff8d7a224554173f85a49db102ba594a521f77` |
| Stored drive comparison                 | `adb89779978aa4b367f062cbb69857c4bfebb62cf94ea77c71eef2525b292751` |
| Compressed web chunks in filename order | `b3dda6c44001b20910baf04fbdd2b122877023fb3888db64dc0398430831cd46` |
