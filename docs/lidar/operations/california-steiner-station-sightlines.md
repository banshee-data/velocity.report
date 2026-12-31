# California–Steiner station sightlines

The [earlier check](survey-crosswalk-inventory.md#do-the-two-station-footprints-contain-solid-walls)
found beams going past the edges of two petrol station outlines. Did the scanner also see
past the points that the tracker assigned to vehicles inside those outlines?

## Where should we look next?

**Inspect two tracks on the southwest forecourt first.** Both mobile scans
reached beyond 90.1% of the tested returns. The stationary scanner also saw
past many of those missed on the drives. Only 154 returns on `gt` and `351`
missed both tests below. The evidence argues against treating the entire roof
outline as a ground-level wall. It cannot tell us what stood at each point
when the vehicle was recorded.

The vertical clearance beneath a canopy, the edges of a pump and the width of a
vehicle box are separate questions. A nearby ray can miss a thin object. Even several
rays can pass through glass. A parked vehicle can also remain through many windows.
Keep the original observations, both station polygons and the accepted placement.
Leave the [southern crossing](survey-crosswalk-inventory.md#what-do-the-californiasteiner-drives-add)
on Arrow. Neither a change to the traffic count nor publication follows from this check.

## How often did the scanner see beyond a return?

I compared **341,009 individual returns** from 3,748 observed track and frame pairs
on 26 tracker IDs. Each return was at least 0.50 m inside an outline in plan and
0.35–2.50 m above the local terrain. I stopped before frame 80711, the earlier
of the two [candidate cuts](survey-end-motion.md#did-the-scanner-move-at-californiasteiner).
This excludes 15 low returns at the northwest station. The cut is a sensitivity
check. It has no effect on the published recording.

For a return at position `q`, take a mobile beam with origin `o`, unit direction
`u` and measured range `L`. Write `s = (q − o) · u`. Use only positive `s`.
A **pass** requires `L − s > 2 m` and a perpendicular distance to the beam
of at most 0.20 m. A **near end** requires the endpoint to be within 0.20 m
of `q` in three dimensions. Count either result once per rotation. Require
three or more rotations separately on each drive. Different beams can give both
results at the same position.

For a **parked repeat**, require a nearby endpoint in at least three of the first
32 stationary windows and three of the last 33. One nearby beam can apply to
many returns. The counts describe coverage of the measured samples. They give
no independent trials or estimate of the probability of a collision.

| Station   | Returns | Pass on both drives | Near end on both drives | Both tests | Neither drive gave three passes |
| --------- | ------: | ------------------: | ----------------------: | ---------: | ------------------------------: |
| Southwest | 228,407 |             195,031 |                   2,052 |        179 |                           3,808 |
| Northwest | 112,602 |             112,273 |                       5 |          5 |                               0 |
| Total     | 341,009 |             307,304 |                   2,057 |        184 |                           3,808 |

At least one member passed on both drives in 3,745 of the 3,748 observations.
All members did so in 3,073. Changing the radius to 0.10, 0.15 and 0.30 m
gave 283,205, 297,120 and 327,451 returns respectively with passes on both drives.
For the three narrow northwest tracks `1zb`, `23j` and `2cn`, all 78,998
low returns passed on both drives at 0.20 m. The earlier
[edge test](survey-crosswalk-inventory.md#which-observations-still-need-a-closer-look)
left `1ua` at VV index 7,397 open. Both drives passed beyond all 154 low
returns in that observation and all 165 on `w6` at 3,557.

### What did the stationary scanner see at other times?

I went back to the 65 parked windows. For each assigned return I dropped
windows starting within 30.25 s of its native timestamp. I looked for a
beam passing within **10 mm** of the return and continuing more than 2 m
beyond it in at least three remaining windows. This is a test of repeated
directions from one scanner. The tolerance does not describe its survey accuracy.

Of the 3,808 points without three passes on either drive, **958** also had
a parked repeat at 0.20 m. All 958 kept that repeat after the time exclusion.
All 958 passed the 10 mm test. Before the exclusion, windows starting at 130,
150 and 1,250 s from the first data packet each reached beyond all 958 points
within 4 mm. Only eight had three 10 mm passes in each half after exclusion.
Visibility changed substantially during the recording.

| Station   | Pass in ≥3 parked windows | Pass in ≥3 per half | Neither three parked windows nor both drives |
| --------- | ------------------------: | ------------------: | -------------------------------------------: |
| Southwest |                   227,753 |             155,747 |                                          154 |
| Northwest |                   112,601 |             112,223 |                                            0 |

The last column contains 145 returns on `gt` and nine on `351` in 48 frames.
They are leads for inspection. **No point in this column establishes a collision.**
The three cases below account for all 154. Use site east and north in metres,
height above the local terrain and the one-based VV index.

- **14 on `gt` at 2,005–2,018.** One per frame at about (40.50, −61.12),
  0.90 m high. In 46–47 eligible windows a beam came within 10 mm and
  ended within 0.20 m along the beam. The arrival drive passed beyond them
  in 32–46 rotations. Departure gave no repeated pass. Check for a thin
  fixed feature mixed into the cluster. Hold the surface identity open.
- **One on `351` at 12,712.** At (40.40, −63.58), 0.65 m high, all
  56 eligible windows with a beam within 10 mm had a return more than
  0.40 m short. Neither drive passed at 0.20 m. At 0.30 m, arrival passed
  eight times and departure once. Look across this line of sight.
- **The other 139** had at least 13 arrival passes each but insufficient
  repeated evidence on departure. Widening only the parked test to
  0.20 m left 26 of them, all on `gt` at 2,058–2,074. Check the low
  returns near (39.14, −63.41), 0.40–0.75 m high. The same wider parked
  test passed for the 14 and the single point above.

These are search locations. Check dated ground-level evidence for the
positions of posts, pumps and any openings before deciding which returns
belong to the vehicles. If a site visit is needed, tie the three patches to
the kerbs and two non-parallel fixed faces. Record what changed since the
survey. Leave the remainder of the forecourt visible for review.

### Does sampling change the result?

As a check on dense clusters I grouped the low returns by
`floor((E, N, U) / 0.10)` in site metres. Test each occupied cube at the mean of
its assigned positions. Each cube belonged to one station. The greatest distance
from a member to its mean was 0.131 m rounded up. The headline figures above
use individual returns.

| Station and footprint      |  Cubes | Pass on both drives | Near end on both | Both tests | Neither two-drive test |
| -------------------------- | -----: | ------------------: | ---------------: | ---------: | ---------------------: |
| Southwest `201006.0036821` | 44,396 |              39,173 |              332 |         72 |                  4,963 |
| Northwest `201006.0105430` |  1,554 |               1,536 |                5 |          5 |                     18 |

At 0.10 m the two drives reached beyond 37,668 means. At 0.15 m they reached
39,354, at 0.20 m 40,709 and at 0.30 m 43,335. At 0.20 m, 36,012 means
also had three passing rotations on at least one drive with rays more than 10°
from the parked viewing direction, no repeated near end on either drive and no
parked repeat. The angle is measured at the tested position.

## Which frames can I check?

I opened run `replay-e7a77071-2280-4f60-b0db-7592def22707-81ec1d0b` in
VelocityVisualiser at
`59e93fb1b044deac1d29115c77566eb8e0486dfe` on 31 December 2026.
The isolated server was at `2568f8ac67227d41d468ef09fc135a04a7fa769b`.
Street Painter showed the accepted pose, an open run and one four-vertex
crossing with seven 0.67 m stripes. Its revision was
`gms:01MB4N7KT6ZS054P4SY05MS0GG` on Arrow. I checked each inspector timestamp
against the 13,155-frame native index.

| Track | VV index | Data frame |                                                                                                                                                                 Public second | Low returns | Pass on both | Parked repeat with no repeated pass on either drive |
| ----- | -------: | ---------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | ----------: | -----------: | --------------------------------------------------: |
| `gt`  |    2,029 |      69673 |   [162.101709](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=162.101709&scenery-height=geoid18#evidence) |         351 |          167 |                                                  14 |
| `ib`  |    2,109 |      69752 |   [170.002078](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=170.002078&scenery-height=geoid18#evidence) |         975 |          975 |                                                   0 |
| `2cn` |    9,863 |      77481 |   [943.004649](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=943.004649&scenery-height=geoid18#evidence) |          28 |           28 |                                                   0 |
| `353` |   12,732 |      80340 | [1228.907221](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=1228.907221&scenery-height=geoid18#evidence) |         295 |          210 |                                                  10 |

The links open the unmodified player, which begins 40.002983 s into the replay.
All four times matched the frame numbers in the public chunks. I opened them
with Google scenery at 25° and 90°. The player reported GEOID18 −32.536 m.
The live page identified the same replay. Trees, roofs and the map
panel limit the view. The display alone cannot identify individual returns.
The counts come from the packet comparison. No imagery supplied coordinates.

### What happens to the six lanes?

The public [window reader](../../../public_html/src/js/scene-lane-windows.js)
admits all six paths on every one of 12,711 frames. Each window covers
`[0, 1271109246)` microseconds from the part start, including all 52 frames
from 80711 and the 14 from the movement warning at 80749. Changing only the
replay hash or only the part start by one nanosecond in a read-only test
excluded all six paths.

The compressed vectors match `af22939e176215a32349383ea402a41c3d001d30`
byte for byte. I applied each pose to the same twelve published sensor-space
endpoints. In site metres the two positions differed by 12.57–13.77 mm in
plan and −8.69 to +4.48 mm vertically (Arrow minus public). This compares
transforms, without rating either against the road. The six IDs are
[missing from the current street layer](survey-crosswalk-inventory.md#would-fresh-street-vectors-keep-the-public-lanes).
Keep the original paths available. Check recording scope and the lane
reviews before changing the stable interval or replacing any vectors.

## How to repeat the comparison

Start with the [7 December California inputs](survey-crosswalk-inventory.md#inputs-for-the-three-comparisons)
and the [frame join and sample digests](survey-crosswalk-inventory.md#how-to-repeat-the-measurement-check).
Use capture `e7a77071-2280-4f60-b0db-7592def22707`, site `808580c89`
and decision `gms:01M9E0B4NY2YT39D6DM2T8ZZY3`. The public placement uses
`gms:01M9HB92B5DASFQ3HY2WND0QR5`. Both refer to bundle
`5d21da2bd9c994e6a1f7ea5914002f16d24137af97ed79e48c306b5258200e37`.
Use the same ground grid for both stations. Interpolate bilinearly at each
site position. Fingerprints below are SHA-256.

| Input                            | Digest                                                             |
| -------------------------------- | ------------------------------------------------------------------ |
| Replay header followed by index  | `134af2e0d6f2e2c1e16ee55bba72c1477db3a42b24b1a4a3db7fa5c134953337` |
| Recorded execution configuration | `93dc36f0f8683a0fefbde347fdd3899565e6572c6899df7165b82219fc2cf88c` |
| Arrow ground response            | `2eeab62923672a1d8225a73fe7f5c4184816230c3ff3800ebf7b6d801af2bd56` |
| Public placement                 | `dca6f7f39c9328e6a243a006577aace640e16d7cef3164d4e1c193b4a2c42eb1` |
| Compressed public vectors        | `8c80b9af26b7c9a7d805f9880436273e726217fec88631989dd4f20ddcb4269b` |

### Recover the assigned points

Use the [observed vehicle box screen](survey-crosswalk-inventory.md#where-are-the-vehicle-boxes-relative-to-the-buildings)
at the Arrow pose. In the 3,708 selected frames I matched 667,708 distinct
packet keys against 2,360,160 data packets. Keep foreground order and the
original double-precision measurements. Check the recorded intensity and
float32 coordinates. All 11,554,326 foreground points agreed.

Use the original Pandar40P parser and L4 code as at
`8f6f93403a8d814b4f22293c317475f071e6d0b4`. Apply the recorded
−2.8 to +1.5 m height band and `dbscan_xy_v1` with 1 m radius,
minimum eight points, mean centre, 0.05–20 m diameter and maximum aspect
ratio 60. Retain the deterministic 8,000-point limit. It applied to 234
frames. Require the assigned cluster ID and a unique centroid agreeing
with the sidecar at float32 precision. All 4,014 observations matched,
giving 531,860 members across four footprints. These assignments are
inferred by repeating the recorded procedure. Use the original polygon
boundary for signed plan distance and keep the two station subsets above.

### Align the two drives away from the stations

Use the [two packet files, anchors and forward trajectories](survey-crosswalk-inventory.md#which-controls-locate-the-south-crossing)
with `config/experiments/route-slam/december.json` (SHA-256
`4edd6e73d192afb6744e1a0eafb743ddad0a09331fcb361d9336fac754bb72fa`).
The packet timing and point routines came from `tools/route-slam/stream.py`
at `e9cf46f43ca8991982768a5741231f85d1a953e7`. Use seconds from
`2026-12-08T01:28:09Z`. Arrival covered [1950, 1958) and used 66 of
73 rotations. Departure covered [3336, 3342) and used 52 of 56.
Interpolate both scanner origin and transformed endpoint at firing time.
Skip intervals over 0.15 s. The earlier [1944, 1950) approach gave a
weak held-out score of 0.216 and contributes no votes.

Use the [stationary surface procedure](survey-crosswalk-inventory.md#which-recording-fixes-the-position)
about (54, −31, 51) m east, north and up. Take the first point per
0.17 m cube per window before averaging. Require five windows. With the
14 nearest centres within 0.90 m, use covariance eigenvalues in ascending
order. Require the first below 0.0016 m² and below 0.055 times the second,
and the second above 0.012 m². Keep normals with absolute up component
below 0.20 or above 0.965. Split uprights at absolute east component 0.65.

Use the same mobile selection and eight starts as for the southern crossing.
Before fitting, exclude both station polygons with a 3 m margin from the
reference centres, held-out centres and sampled mobile points. This left
626, 971 and 1,299 training centres respectively for the two wall groups
and ground. Use no stripe intensities or vehicle trajectories. Select by
training score alone and refine on the full training sample. As a check,
refine all eight starts independently. Within each pass the final transforms
differed from the selected one by less than 0.2 mm at every tested cube mean.
All transformed fitting points remained outside the two polygons with a 2 m
margin. The starts test local convergence. Both drives share the same anchor
site and cannot establish absolute accuracy independently.

| Pass      | Training / held-out score | Translation (m)        | Rotation vector (°)    | East wall      | North wall     | Ground         |
| --------- | ------------------------- | ---------------------- | ---------------------- | -------------- | -------------- | -------------- |
| Arrival   | 0.4981 / 0.4438           | −0.012, +0.009, −0.011 | −0.008, +0.021, −0.005 | 258/395, 0.102 | 114/269, 0.076 | 387/570, 0.079 |
| Departure | 0.5176 / 0.5182           | +0.094, +0.368, +0.062 | +0.092, −0.205, +0.709 | 331/395, 0.079 | 141/269, 0.064 | 472/570, 0.192 |

The last three columns give held-out matches within 0.36 m and p95 absolute
normal error in metres among matches. Departure ground error approaches
the nominal 0.20 m test radius. Changing the radius is therefore important.

For the beam test, include returns at 2.5–62 m without the fit's height
or plan crop. For a rotation, take the midpoint of the origin bounds.
If the furthest origin lies `a` metres from it and a target lies `d` metres
away, search directions within `asin((a + 0.30) / d)` of the target
direction. Check each candidate against its own firing origin. Store minimum
distances as float32 per rotation. For the parked windows, recover absolute height by adding the interpolated
ground height to each stored height. Search the unit directions for the 10 mm
test, then check perpendicular distance and range with the same formula.
I compared mobile endpoint hits with direct
nearest-neighbour searches and 27 evenly indexed targets with exhaustive
ray searches on the first rotation of each pass.
