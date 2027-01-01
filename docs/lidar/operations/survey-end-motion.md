# Did the sensor move at the end of the survey?

On 30 December 2026 I checked the last 150 rotations of eight recordings.
At four sites the ground and two sets of upright surfaces moved together
relative to the scanner. At Laguna–Eddy and California–Lyon–Baker all the
public vehicle conflicts with building interiors fell in those final seconds.
A constant change to the street map would move the rest of the recording too.

**Use the earlier end for the Laguna–Eddy web replay.** The original scans
remain intact. The [regenerated scene](#what-did-the-regenerated-site-show)
keeps the four crossings, the reviewed eastbound path and 231 qualifying cars.
The other three time limits remain under review. The comparisons below
use the earlier public files unless they name the shorter export.

The [full recordings](#what-would-a-cut-cost-over-the-full-recording) show
which complete tracks each option would retain and where the tracker saw
repeated surfaces or continued predicting after measurements stopped.

## What moved?

I fitted one rigid change per rotation against earlier returns on the same
site. The first warning is the start of three consecutive departures exceeding
0.05 m in translation or 0.15° in rotation. The baseline is the componentwise
median of the first 30 fits out of 150. Distances and angles below are norms
of differences from those translation and rotation vectors. Time is in seconds
from the first data rotation. A warning is a diagnostic, with no claim to time
the first physical movement exactly.

| Site                  | First warning (s) | Last shift (m) | Last turn (°) | Maximum shift (m) | Maximum turn (°) |
| --------------------- | ----------------: | -------------: | ------------: | ----------------: | ---------------: |
| Laguna–Eddy           |       1307.815480 |          2.232 |         9.181 |             2.232 |            9.181 |
| California–Lyon–Baker |       1246.618336 |          0.325 |         2.856 |             0.325 |            2.856 |
| Broadway–Franklin     |       1115.315952 |          0.923 |         6.036 |             0.923 |            6.036 |
| Franklin–McAllister   |       1206.725765 |          1.003 |         4.404 |             1.003 |            4.404 |
| Bush–Powell           |                 — |          0.002 |         0.016 |             0.006 |            0.028 |
| 1st–Mission           |                 — |          0.002 |         0.004 |             0.006 |            0.015 |
| Marina–Webster–Beach  |                 — |          0.001 |         0.003 |             0.013 |            0.043 |
| Embarcadero–Bay       |                 — |          0.001 |         0.003 |             0.005 |            0.008 |

The same four recordings failed the earlier
[beam test](survey-crosswalk-inventory.md#which-of-the-eight-placements-hold-up).
The new warning came 2.701 s earlier at California. In the last rotation,
the fractions of held-out controls within both tolerances were as follows.
Each triple gives ground, then upright surfaces with mainly east and north
normals. The counts include controls without a match in the denominator.

| Site       | Held-out controls |   Fixed pose (%) |  Fitted change (%) |
| ---------- | ----------------: | ---------------: | -----------------: |
| Laguna     |    859 / 383 / 80 |      4.8 / 0 / 0 | 85.2 / 82.0 / 92.5 |
| California |   396 / 252 / 279 | 28.3 / 6.4 / 7.9 |  68.2 / 92.5 / 100 |
| Broadway   |   115 / 184 / 122 | 33.0 / 4.9 / 3.3 | 98.3 / 93.5 / 88.5 |
| Franklin   |    232 / 59 / 107 |   12.5 / 0 / 4.7 |  56.0 / 88.1 / 100 |

One fit per rotation cannot account for movement within it. The final
rotation can end at the last available packet. Sparse returns also limit
the check. Marina had just two and six held-out upright controls. A quiet
end says little about movement earlier in the survey or absolute placement.

## Why moving the boxes afterwards fails

In VelocityVisualiser on `15e5cb20472d170259d42dd5e32c651f5d6e4528` I opened
the archived Laguna replay and drew Arrow decision
`gms:01M65714J5XHHJPWBYM3WPZ3D1`. I checked 1305.615393, 1308.615491 and
1310.615406 s. Extra boxes appeared along the frontage. The archived run
and the web export have different tracker histories. Their frame clocks
allow a time comparison only.

In the [original web replay](https://github.com/banshee-data/velocity.report/tree/e014766d4b2d75db4d805d090d060c27596e7021/public_html/src/scenes/laguna-eddy/assets/part-000)
ID `19u` appears in 31 frames, two unclassified, 18 pedestrian and 11 car.
Its reported extent grew from 0.90 × 0.10 m at 1304.615851 s to
7.18 × 2.27 m at 1308.615491 s and 9.71 × 6.22 m one second later.

For a separate check I initialised the same solver at identity 80 rotations
from the end. I applied each fitted change to the public trail point about
the sensor in Arrow axes, then added the fixed site translation. This left
all four flagged points inside footprint `201006.0011019`, even allowing
for its inner rings.

|    Time (s) | Original depth (m) | Depth after change (m) |
| ----------: | -----------------: | ---------------------: |
| 1310.015706 |              0.601 |                  0.541 |
| 1310.215644 |              0.640 |                  0.601 |
| 1310.415469 |              0.712 |                  0.689 |
| 1310.615406 |              0.940 |                  0.929 |

At California, seven of the 15 flagged points on `ov` remained over 0.50 m
inside. Maximum depth grew from 1.043 to 1.187 m. The tracker has already
combined measurements from different sensor positions. Neither result
establishes that a vehicle entered a building.

## What would a shorter recording change?

I chose a five-second margin from the last rotation timestamp, increased
to ten seconds where the warning had already begun five seconds from the
end. I withheld the rotation starting at or immediately before that limit
and everything after it. These are exclusive native boundaries. The last
web frame can be an additional rotation earlier because of sampling.

| Site       | First withheld frame | Exclusive time (ns) | Web frames kept / withheld | IDs on both sides, web / native |
| ---------- | -------------------: | ------------------: | -------------------------: | ------------------------------: |
| Laguna     |                73558 | 1788304102295932330 |                  6529 / 25 |                         19 / 23 |
| California |                24942 | 1788299643231996330 |                  6210 / 51 |                           3 / 5 |
| Broadway   |                47341 | 1788301743963308330 |                  5562 / 26 |                           6 / 6 |
| Franklin   |               159002 | 1788458155749226330 |                  6015 / 50 |                         33 / 34 |

The following [building screen](survey-crosswalk-inventory.md#how-much-traffic-overlaps-the-reference-buildings)
compares three populations of public car and bus samples. The first uses
all frames. The second keeps the prefix. The third also omits every public
ID present on both sides, including IDs that changed class. Each cell
gives samples, displayed box hits and trail hits against the 0.50 m inset
of Arrow footprints with height checks. The public footprints gave the
same counts except for 14 original trail hits at California.

| Site       |          Whole |     Before cut | Before cut without shared IDs |
| ---------- | -------------: | -------------: | ----------------------------: |
| Laguna     |  9059 / 12 / 4 |   8944 / 0 / 0 |                  8883 / 0 / 0 |
| California | 6628 / 45 / 15 |   6391 / 0 / 0 |                  6335 / 0 / 0 |
| Broadway   | 22947 / 10 / 0 |  22837 / 3 / 0 |                 22785 / 3 / 0 |
| Franklin   | 40579 / 25 / 5 | 40372 / 25 / 5 |                40214 / 25 / 5 |

Broadway still has two box hits on `2` at 4.600–4.799 s and one on `17w`
at 1003.614 s. At Franklin, check the first 4.23 s. The five trail hits
on `4` at 1.027–1.828 s reach 1.302 m inside `201006.0002152`. The other
20 box hits are on `i`. A trim at the end cannot address these cases.
These web samples lack observation support. They include possible coasts.

## Can the first box keep the published peak?

Only after recomputing the peak over eligible observations. I compared
the keys of `replay_vehicle_peaks_mps` in each part's `timeline.json`
with all IDs in the frames. The third column counts shared replay keys
whose peak exceeds every retained `spd` by more than 0.01 m/s and agrees
with the withheld maximum to within 0.01 m/s. The last two columns count
the separate `vehicle_speed.track_peaks` IDs used in the histogram.

| Site       | Shared replay keys | Peak in withheld frames | Replay keys only after cut | Shared histogram IDs | Histogram IDs only after cut |
| ---------- | -----------------: | ----------------------: | -------------------------: | -------------------: | ---------------------------: |
| Laguna     |                  7 |                       5 |                          5 |                    6 |                            3 |
| California |                  1 |                       0 |                         12 |                    1 |                            6 |
| Broadway   |                  4 |                       2 |                          9 |                    4 |                            6 |
| Franklin   |                  5 |                       2 |                         12 |                    5 |                            6 |

At Laguna the replay peak on `19u` was 1.68 m/s and the retained sample
maximum was 0.21 m/s. On `19n` the figures were 8.67 and 5.91 m/s.
These differences measure exposure to a change of scope. Some peaks
could precede the movement itself. A zero sample can also mean the tracker
has yet to estimate speed. Neither a stop nor an eligible passage follows
from this comparison.

## How to repeat the check

Use the [capture, pose and clock table](survey-crosswalk-inventory.md#matching-the-eleven-archived-replays-to-the-web)
and [packet and model digests](survey-crosswalk-inventory.md#inputs-for-the-eight-recordings)
at `15e5cb20472d170259d42dd5e32c651f5d6e4528`. I rechecked the packet hashes,
the archived header plus index digests and the four sets of compressed
web frames. The four timeline files match that commit byte for byte.
The offline arithmetic used the existing outputs without retuning.

1. Remove the leading background and repeated snapshot times from the
   native index. Require consecutive frame IDs. Match every second
   rotation to the public frame ID using the listed offset and elapsed
   nanoseconds truncated to microseconds. For each rotation start the
   packet range 54,670 ns after stamps ending in 330 ns or 52,700 ns
   after those ending in 300 ns. Check the first packet time exactly.
   Stop before the next such packet or at EOF.
2. Apply the listed Pandar40P firing and angle corrections at measured
   RPM. Keep 3–60 m slant range and rotate to Arrow axes about the sensor.
   Take the first rotation at or after 480 s as reference. Require a
   return within 0.10 m at both 960 and 190 s. For Bay use 475, 820 and
   190 s respectively. Take the first surviving point per 0.23 m voxel.
3. Estimate each normal from the 15 nearest surviving points before
   thinning, within 1.10 m. Require the two smallest standard deviations
   below 25 mm and above 50 mm respectively and their variance ratio
   below 0.08. Ground needs absolute vertical normal above 0.96 and height
   below −0.60 m relative to the sensor. Upright surfaces need below 0.20
   and above 1.20 m. Group by the larger absolute horizontal normal
   component, ties north. Hold out site cells where
   `(floor(E/6) + 2 floor(N/6)) mod 3 = 0`, in metres.
4. Start at identity and carry the fit forward. Match each fitting control
   to the nearest transformed return `q`. With distance `d`, signed plane
   residual `r` and normal `n`, solve weighted least squares for the
   six increments using row `[q × n, n]` and target `−r`. Weight each row
   by `1 / ((1 + (d/0.55)^4) (1 + (r/gamma)^2) max(100, group size))`.
   Use gamma 0.21 m for four iterations then 0.065 m. Left-compose the
   rotation vector and translation. Stop after 12 updates or an increment
   norm below 0.00001 in radians and metres. A held-out match needs
   distance at most 0.38 m and absolute plane residual at most 0.10 m.

For the four native checks the archived builder was
`42c8b39d909e4b077aa355e3cc7a8fae1df77f18`. I checked frame and track-set
IDs and timestamps against the last 150 rotation entries. The native
counts are intersections of the two adjacent ID sets including tentative,
coasted and deleted rows. Each matched the intersection over the full
150-rotation window.

The first background frame in each archive carries the final rotation's
timestamp. Its points can still agree with the earlier scene. At Laguna
99.77%, 99.74% and 100% of held-out controls matched that background.
Use the native frame time when checking scope. The embedded background
creation time is on the November replay clock.

I decoded the last background entry before each candidate cut. The three
coordinate arrays had equal lengths and finite values. The match test
used the same held-out controls and tolerances without refitting. The
last column is the first 16 hexadecimal digits of SHA-256 of the embedded
background message bytes, in original wire order.

| Site       | Zero-based index | Points |     Fixed matches (%) | Message digest     |
| ---------- | ---------------: | -----: | --------------------: | ------------------ |
| Laguna     |            12942 |  71700 |   100 / 99.74 / 98.75 | `73efc82317c98782` |
| California |            12340 |  69917 |     100 / 100 / 98.92 | `e1b18828e819f93b` |
| Broadway   |            11136 |  70159 | 99.13 / 97.83 / 99.18 | `f0c5370313cd0298` |
| Franklin   |            12039 |  71014 |     100 / 96.61 / 100 | `60592ff614a91634` |

These candidates agree locally with the reference. The test does not
establish whether the background estimator used any later inputs.

For each candidate follow the [Scott replay procedure](../../ui/december-survey-scene-review.md#scott-replay-scope)
on the exact source run. Check lifetimes, returns, stopped road users and
short passages on both sides. Withhold any decision about partial tracks
until that review. Rebuild the background, trails, lane windows, peak
tables and counts together. Recheck both map layers and the new replay
fingerprint. The end check alone cannot qualify the entire interval.

## Which tracks had observations on both sides?

The original December runs that supplied the web viewer are available.
**All four apparent incursions at Laguna–Eddy had fresh measurements
after the sensor moved.** Removing predictions alone would leave all four.
Keep the recording intact for review and use the timestamps below if preparing
a separate export. None of the four proposed cuts falls in a quiet interval.

The earlier native column uses the November archive. The table here uses
the [published producer](student-t-survey-refresh.md#replay-and-export),
`8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`. Both use the same exclusive
time for each site. Their frame numbers and tracker histories can differ.
For example, the Laguna cut is frame **26,166** in the published source
and 73,558 in the archive.

| Site                  | First withheld frame in published source | Non-deleted rows | Matched web rows | IDs spanning cut | Confirmed observations both sides | Car or bus both sides |
| --------------------- | ---------------------------------------: | ---------------: | ---------------: | ---------------: | --------------------------------: | --------------------: |
| Laguna–Eddy           |                                   26,166 |            3,509 |            1,742 |               20 |                                16 |                     2 |
| California–Lyon–Baker |                                   24,942 |            2,501 |            1,252 |                3 |                                 3 |                     1 |
| Broadway–Franklin     |                                   22,299 |            2,080 |            1,049 |                6 |                                 4 |                     1 |
| Franklin–McAllister   |                                   24,160 |            6,631 |            3,302 |               33 |                                23 |                     3 |

The last column requires at least one confirmed observation classified
as a car or bus on **each** side. The IDs in table order are `19b` and
`19o`, then `o7`, `1cf`, and finally `3ky`, `3l7` and `3mf`. These are
export-local IDs. One ID can include several classes and the association can
change during sensor movement. Inspect the other shared IDs too, including changes of class.

### Where does the apparent speed come from?

In the final 150 rotations, Laguna's `19u` reached **1.7795 m/s at
1,307.715541 s** as a pedestrian. The web stride skipped that rotation.
The first confirmed car observation was at 1,308.515489 s, after the warning
at 1,307.815480 s. The four flagged web times above have measured cluster
IDs 1, 2, 4 and 4 in their respective frames. One intervening rotation at
1,310.315556 s had a miss. The filter reported a prediction there. The
cluster associations do not establish the presence of a moving car.

The highest confirmed observation on `19n` in this window was 8.7067 m/s
at 1,308.715502 s, also between web frames. The cut would remove all confirmed
car observations on both IDs in this window. It would also remove supported
samples **before** the warning. On `19o`, the largest confirmed speed in the
retained part of the window was 4.5772 m/s. It rose to 5.1797 m/s at
1,307.615592 s. These are tracker estimates within the window. They cannot
replace the lifetime peaks or establish a physical stop.

Inspect tracks spanning the cut before choosing the end of a new replay. Include
the interval between the cut and the warning. Review speed and class together
at full rate, then recompute eligible peaks for the retained interval before
sampling for display. No track, class, speed or published interval changed.

### How to check the published source

Use the [four published VRLOG fingerprints](survey-crosswalk-inventory.md#matching-the-eleven-archived-replays-to-the-web)
and the web files at `50a56ba15e9abf5224ba5d6d758cbff34dd7ae3a`.
Match SHA-256 of the native header followed by the index to the export header
and publication receipt. Require the same build and tuning fingerprints.
The table gives SHA-256 of the final track sets and the complete compressed
`filter_record.ndjson.gz` for each original run.

| Site       | Run                                    | Track sets                                                         | Filter record                                                      |
| ---------- | -------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Laguna     | `2251007b-7676-4cdf-8237-3deb2ffbb32c` | `425076378b3ed10f8d0631f78c21a620b370e6f21bd045dcd133eb2ddb51abf9` | `527d0037448e0eb93385a6e1b8384eca009f7682282d5233f385c1db968f49a5` |
| California | `e4788dfb-7478-4b21-8247-75853c12ac97` | `456fdaf5f9267551807465e4db8c8b075d4642be7d707b4adcc7d9be3b3a085f` | `268a820d4dccdec9309487456ceb051b77d7f8d9ec250578efc10f7fd32bf233` |
| Broadway   | `5712db0e-b2c6-4216-8f39-43604b954908` | `2ae61a4ad059ad974e24b8a9280c49c97e15df70d7413052b366a0fd67af78c1` | `816db1da1f88d722ef00c8248d5da22cf42c9a86a75e657b64b52000c4bdbfc3` |
| Franklin   | `03989896-d30c-4b48-8df9-ce0db1b80791` | `fdd46f8d509298937e144792a4114e5e803abbde70be3cb56a9ed0e34f705b14` | `05c1f552080d1f1f6647bc723a3c4f44bbe09a904039d2ce83a59b1970ea599f` |

1. Use the last 150 data rotations after removing snapshots as above.
   Check the payload frame number and timestamp against the index, including
   the track set where present. Hash each original track set in order with
   its byte count as a little-endian unsigned 32-bit prefix. Use length zero
   for an absent track set.
2. At every second rotation from the start, match the frame number, elapsed
   microseconds and all non-deleted tracks in export order. Require position
   and velocity in both horizontal axes and speed to agree within 0.005001
   in metres or metres per second. Require the mapping between source and
   web IDs to be one-to-one throughout the window. All 7,345 web rows matched.
3. Join each non-deleted native track by its original ID and frame timestamp
   to exactly one filter step. The observation flag agreed with zero misses on
   all 14,721 rows. None had a refused update. Count an observation only with
   confirmed status in both records, zero misses, the observation flag and a
   measurement. An ID spans the cut if present in the window on both sides,
   including the first withheld rotation on the later side.

## What would a cut cost over the full recording?

**At Laguna the proposed cut falls during an apparent stop.** At California
an earlier end would keep exactly the same set of complete vehicle IDs.
At Broadway and Franklin, moving back to a gap in traffic would discard most
of the recording. Keep the originals and the proposed times for review.
This comparison changes no public interval, count or peak.

On 30 December 2026 I repeated the [source check](#how-to-check-the-published-source)
from the first data rotation of each December run through the last. I used
the web assets at `d040ab6b8afb85191248e5896e240e6dd25c5577`. A vehicle ID
here means the tracker reported a car or bus on at least one confirmed
observation anywhere in that ID's lifetime. One ID can change class or
cover several objects. The counts describe exposure to the cut.

| Site       | Rotations | Native rows | Web rows | IDs spanning cut | Of those, ever a vehicle |
| ---------- | --------: | ----------: | -------: | ---------------: | -----------------------: |
| Laguna     |    13,108 |     105,390 |   52,646 |               20 |                        8 |
| California |    12,521 |      60,544 |   30,293 |                3 |                        1 |
| Broadway   |    11,175 |     112,774 |   56,393 |                6 |                        4 |
| Franklin   |    12,130 |     333,380 |  166,647 |               33 |                        5 |

All 612,088 non-deleted rows matched a filter step on ID and nanosecond
timestamp, including the step's own frame time. Confirmation and observation
flags agreed with state and misses. No matched step had `ur` set. A confirmed
observation also needs a positive measurement timestamp. All 305,979 web
rows matched on the five [kinematic fields](#how-to-check-the-published-source)
and export order. The ID mapping stayed one-to-one where sampled. One of
4,819 Franklin IDs never appeared at the web stride. This comparison makes
no claim that the web and native class labels agree.

### Keeping whole tracks

For each half-open interval, consider non-deleted IDs whose first to last
row overlaps it. Exclude the entire ID if it appears on the first or last
retained rotation or the next rotation, has rows outside the interval, was
first seen earlier, was last seen at or after the end, or has an observation
timestamp outside it. Count only confirmed observations of the remaining
IDs. Drop IDs with none. No building, speed or class test determines
completeness.

First start at rotation zero and end just before the [proposed cut](#what-would-a-shorter-recording-change).
The last column counts complete vehicle IDs with no confirmed car or bus
observation on an even rotation. A different class can still appear on
those rotations.

| Site       | Rotations kept | Boundary IDs excluded | Complete IDs | Confirmed observations | Vehicle IDs | Missed at stride two |
| ---------- | -------------: | --------------------: | -----------: | ---------------------: | ----------: | -------------------: |
| Laguna     |         13,057 |                    23 |          793 |                 69,144 |         233 |                    1 |
| California |         12,420 |                     8 |          409 |                 30,224 |         185 |                    1 |
| Broadway   |         11,123 |                    19 |          983 |                 70,649 |         614 |                    2 |
| Franklin   |         12,029 |                    53 |        2,134 |                233,787 |         750 |                    3 |

As a sensitivity check, take each vehicle ID's highest observed `speed_mps`
across the retained confirmed observations, including other classes on
that ID. Among IDs with a confirmed car label, keep peaks strictly above
5 mph and take the nearest-rank 85th percentile. Repeat from zero-based
rotation 400 as in the [Scott review](../../ui/december-survey-scene-review.md#scott-replay-scope).
The speed columns give the population size and p85 in mph. This calculation
cannot establish valid individual passages or replace the published statistics.

| Site       |   From zero |    From 400 | Complete IDs from 400 | Observations from 400 | Vehicle IDs from 400 |
| ---------- | ----------: | ----------: | --------------------: | --------------------: | -------------------: |
| Laguna     | 231 / 23.08 | 226 / 23.08 |                   774 |                66,572 |                  228 |
| California | 179 / 27.45 | 179 / 27.45 |                   399 |                29,121 |                  185 |
| Broadway   | 610 / 22.51 | 594 / 22.48 |                   950 |                67,823 |                  598 |
| Franklin   | 700 / 22.11 | 672 / 21.33 |                 2,063 |               225,592 |                  722 |

Finally, keep the start at zero. Find the latest cut no later than the
proposed end where no vehicle ID's first-to-last row interval includes
either adjacent rotation. Other road users can still be present. Compare
the sets of complete vehicle IDs with the first calculation.

| Site       | First withheld time (ns) | Elapsed (s) | Complete vehicle IDs | Further IDs lost |
| ---------- | -----------------------: | ----------: | -------------------: | ---------------: |
| Laguna     |      1788304028695072330 |   1,232.114 |                  214 |               19 |
| California |      1788299629931990330 |   1,228.719 |                  185 |                0 |
| Broadway   |      1788300866449981330 |     234.803 |                  100 |              514 |
| Franklin   |      1788457138750648330 |     185.927 |                  121 |              629 |

At California check the earlier cut first. The background at index 12,340
falls **after** that alternative. The preceding snapshot at 12,039 has
69,916 points and held-out matches of 100%, 99.21% and 98.92%. At the other
sites document the excluded IDs. Losing much of the survey to avoid a
partial passage would make it harder to assess the observed traffic.

### A stop across the Laguna cut

In VelocityVisualiser built at the web revision above I opened the December
Laguna run. I stepped from F13101 to F13102, the first withheld rotation
(frame ID 26,166), then inspected F13123 and F13151. These last two are
the first warning and the last flagged trail point. The native labels
`2242` and `8175` correspond to web IDs `19b` and `19u`. I checked the
short labels against the full IDs in the source. Street Painter showed
the [four saved features](survey-crosswalk-inventory.md#saving-the-four-crossings-on-arrow)
in comparison mode. Selecting a saved pose did not bind it to this run.

Between 1,305.715349 and 1,307.715541 s, `19b` had 21 consecutive confirmed
car observations. The largest horizontal shift from the first position was
39.2 mm. Speed peaked at 0.0466 m/s. At the first withheld rotation
I took all returns inside the native oriented box centred on track XYZ,
using the recorded heading of the box and half each reported dimension.
Of 190 packet returns, 41 had a neighbour within 0.20 m in at least one
of the three reference rotations at 190, 480 and 960 s. I compared the
remaining 149 with the nearest packet returns in 3D in the unchanged
sensor frame.

|     Time (s) | Within 0.10 m | Median distance (mm) |
| -----------: | ------------: | -------------------: |
| 1,300.915745 |             3 |                  623 |
| 1,303.915292 |           143 |                   12 |
| 1,305.615393 |           149 |                    8 |
| 1,307.715541 |           144 |                   12 |
| 1,308.715502 |             5 |                  151 |

Each of the next 20 rotations matched at least 143 points. This supports
a stationary interval. Box membership alone cannot assign the returns to
the track. I started the [rigid fit](#how-to-repeat-the-check) at identity
150 rotations from the end. Applying the fit to each cloud increased the
match count at 1,308.715502 s from 5 to 91. At 1,309.515883 s it recovered
only 48 of 149. Keep the original for review. Neither the apparent
acceleration to 1.7967 m/s nor the loss of matches proves a departure.
The nearby `19o` reached its observed peak before the warning. Neither ID
qualifies as a complete passage at the proposed cut.

### Which part of Laguna can we use?

Keep the [four saved crossings](survey-crosswalk-inventory.md#saving-the-four-crossings-on-arrow)
and the original recording. For a new preview use the first 13,057 rotations,
from 1,788,302,796,580,583,330 ns inclusive to 1,788,304,102,295,932,330 ns
exclusive. Take [whole tracks](#keeping-whole-tracks) at native cadence.
The last included rotation is 1,305.615393 s. Starting at rotation 400
costs five more vehicle IDs. Ending at the earlier gap costs 19.

I checked both the Arrow and public placements at full rate. I used the
recorded box centre where valid, otherwise the track centre, and transformed
the heading into the horizontal site plane. I tested the reported dimensions,
the display box with each dimension at least 0.90 m and the track point
separately. Of 12,645 confirmed car and bus positions on 233 complete IDs,
6,320 fall between web samples. **None intersected a mapped building**,
even before allowing for boundary or height uncertainty. The same held for
221 earlier observations on excluded IDs. Neither of the two unusable public
footprints had an intersecting bounding rectangle.

Of 176 confirmed car and bus positions in the withheld tail, 34 display boxes
intersected a footprint and 24 reached its 0.50 m inset. I allowed 0.50 m
vertically between the ground-based box and the building height interval.
No planar hit separated in height. The 79 usable public and 138 Arrow
footprints gave the same counts. The signed depths below measure the box
**centre** from the original edge. A negative depth means the centre stayed
outside even though the box crossed the inset.

| ID    | Time (s)                  | Building suffix | Boxes reaching inset | Greatest signed depth (m) |
| ----- | ------------------------- | --------------- | -------------------: | ------------------------: |
| `19u` | 1,308.515489–1,310.715416 | `0011019`       |                   22 |                     2.521 |
| `1az` | 1,309.615916              | `0011019`       |                    1 |                     0.035 |
| `1be` | 1,310.515435              | `0002593`       |                    1 |                    −1.077 |

Eight measured track points crossed the inset, all on `19u`. The stride-two
view missed the single box on `1be`. Testing the 5,085 predicted car and bus
positions separately gave three inset boxes and one inset track point, all
in the tail. These are conflicts between measurements and mapped outlines.
They cannot establish that a vehicle entered a building.

#### Which movements survive?

Count a centre strictly inside a saved four-corner footprint once per
confirmed car or bus observation. An ID can visit several footprints.
These counts describe tracker support. They cannot give traffic volumes
or turning ratios.

| Crossing | Observations | Between web samples | IDs | IDs with at least three observations |
| -------- | -----------: | ------------------: | --: | -----------------------------------: |
| North    |          888 |                 446 | 112 |                                  100 |
| West     |          251 |                 122 |  40 |                                   39 |
| East     |          206 |                 102 |  35 |                                   31 |
| South    |           34 |                  20 |  32 |                                    0 |

I checked two movements in VelocityVisualiser and at the same requested times
in the [published player](https://velocity.report/surveys/laguna-eddy/?debug=true&replay-source=published&replay-paused=1&replay-time=651.30652#evidence)
with the four Arrow crossings in the local preview. The west-to-east car
`lm` (native suffix `ac9c`) rose from 26 to 41 consecutive hits between
651.306520 and 652.806933 s. On the north-to-west turn `d6` (`6f34`) went
from 22 to 38 between 415.803585 and 417.403526 s. The browser samples
every other rotation. Use the native source to check individual hits.

The eastbound Eddy lane `gms:01M8QAY3PSHGCK4PMV48R8A105` had 5–29 distinct
IDs at each of 29 evenly spaced stations including both ends, 41 IDs in all.
I used centres within 1 m moving at least 1 m/s within 25° of the tangent
taken 0.10 m either side, clipped at the ends. This supports retaining the
path for review. The saved lane window ends at 1,788,304,107,396,008,000 ns.
The [second review](#can-the-shorter-replay-keep-the-eddy-lane) checks
the lane against the new part digest and times.

#### Why do observations disappear on the south side?

All 32 IDs had a predicted position in the crossing. Only `5k` and `ds`
had a second confirmed car or bus position there. Substituting box centres
gives 180 observations on 59 IDs, 39 with at least three. A box centre
changes as the visible part of the vehicle changes. It cannot supply
missing track measurements.

At 254.201249 and 254.301244 s the native inspector showed 419 and 420
hits for `5k` (`ed96`). At 254.401257 and 254.501182 s it showed zero
hits, still labelled Confirmed at 6.3 m/s. The source had one then two
misses. At the first miss, 26 nearby foreground returns remained. The
recording's height band kept six. For `ds` (`3b1d`) at 447.603751 s it
kept five of 23.

The fixed ceiling was **1.50 m above the sensor origin**. In sensor Z the
two near corners of the south crossing lie at 0.813 and 0.961 m and the
far corners at 1.591 and 1.446 m. At one far corner the modelled road
itself lies above the ceiling. I solved for road Z at each corner by
transforming to the accepted site frame and interpolating the ground grid
bilinearly. In 65 [stationary windows](survey-crosswalk-inventory.md#which-recording-fixes-the-position)
the 18,893 returns inside the southern outline within 0.18 m of the surface
had median height residual −3 mm and fifth to 95th percentiles −14 to
+18 mm. This restricted sample checks the local surface where visible.

For each ID take the last confirmed car or bus centre in the crossing,
one rotation before and four after. The next rotation was a miss in all
32 cases. I matched 662,808 stored foreground returns in 192 rotations to
the original packets by payload key, block and channel. The largest 3D
difference after calibration was under 0.004 mm. Count foreground points
within 1 m horizontally of each candidate point, including itself. First
restrict both to a rectangle within 1.35 m in sensor X and 1.50 m in Y of
the recorded position, including predicted positions as search centres
only. The table counts rectangles with at least one group of eight, the
recording's density threshold.

| Rotations from last observation | Sensor Z −2.8 to +1.5 m | Height 0.2 to 4.5 m above Arrow ground | All foreground |
| ------------------------------: | ----------------------: | -------------------------------------: | -------------: |
|                               0 |                      32 |                                     32 |             32 |
|                              +1 |                       1 |                                     32 |             32 |
|                              +2 |                       0 |                                     29 |             30 |
|                              +3 |                       0 |                                     25 |             25 |
|                              +4 |                       0 |                                     22 |             22 |

Allowing neighbours 1 m outside each rectangle left both height columns
unchanged. Moving the first-miss search 50 rotations earlier and later
at the same XY gave eight qualifying road-relative groups across 64
controls in the original rectangles. Other traffic can occupy the patch.
The exception `c0` (`e22e`) had 11 neighbours including itself under the
fixed band and 28 relative to the road. Its frame had 15,679 foreground
returns in the fixed band, above the 8,000 input cap.

This is a count before subsampling, clustering and association. The road
comparison uses the saved surface directly. It measures available support.
An estimated ground surface may give a different result. Test
the [surface filter](../../../config/experiments/README.md) with the
association settings held fixed and check assigned returns, ID continuity,
false joins and stops. Moving the crossing or extending a predicted trail
would leave the height loss in place.

#### Can the first box use the sampled peak?

For all 233 vehicle IDs the replay peak in `timeline.json` agreed within
0.00501 m/s with the maximum over even rotations including predictions.
Against the full-rate maximum over confirmed observations of each ID,
62 replay peaks were lower by more than 0.01 m/s, six by more than 0.10 m/s.
In all 62 cases every observed maximum fell between web samples.

At 222.700538 s native car `5x` (`4747`) reached 4.7485 m/s. On the next
rotation the inspector showed 3.9 m/s with a maximum of 4.7 m/s. The
sampled replay peak was 3.89 m/s (8.70 mph). The separate speed distribution
retained 10.63 mph for the ID. The replay dictionary, distribution and
on-screen speed badges serve different purposes. For a first-box maximum,
compute the peak from confirmed observations across the complete eligible
interval before sampling. Keep the timestamp and exclude predictions.
The sampling loss alone cannot establish physical speed accuracy.

#### Repeating the Laguna check

Use the [December source and filter record](#how-to-check-the-published-source),
[whole-track digest](#inputs-and-repeat-checks) and [capture and pose](survey-crosswalk-inventory.md#which-recording-fixes-the-position).
I checked the viewer built at `a2d4594436a196a639a09d1918988520a3df2df1`.
Its visualiser tree matched `ecc758a130de747339cc3b6ea5edd61ca7adc956`.
Use the public vectors and placement at that revision and site `808580bc5`
with registration `gms:01M65714J5XHHJPWBYM3WPZ3D1`. The frozen SHA-256
values identify the inputs to the 30 December 2026 check.

| Input                      | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| Effective execution config | `9cb609c6d0892d56cf9453a3b067897f03719107df055bfdeec4c11de6d01a4a` |
| Public placement           | `0e4e8b3ee3e21bfc7a5d331811d9cf974c5fee951cacbc752f3bd7dcb517f969` |
| Compressed public vectors  | `05d4a7b7599afd4b9009fe04a1971a8bf676cd12bea2c318c20173abf4c686a3` |
| Arrow fixed features       | `ff17b03f790708e838cf2e049753eac76ee9d4d1cfbe038b1b46229aba9e3ed6` |
| Arrow ground               | `835d9063bdbd6e4d79428459309061c6dc11326b8217d25dc3f7acc7d31b6b0a` |
| Four-crossing preview      | `7bc4dd45bdb7095c97c05797f7dca9ecacd1007094bc313d0fef042c4517d308` |

#### How to export just the complete tracks

I ran the scene export command on the [December recording](#how-to-check-the-published-source)
with the [reviewed Laguna interval](#which-part-of-laguna-can-we-use).
Here `$VRLOG` is the original run directory and `$PART` a fresh local output directory.

```sh
velocity scene export --vrlog "$VRLOG" --out "$PART" --export tracks \
  --site laguna-eddy --title 'Laguna at Eddy' --stride 1 \
  --whole-tracks-before-ns 1788304102295932330
```

The end is the absolute timestamp of the first withheld rotation, frame
26,166. The last retained frame is 26,165 at 1,788,304,102,195,976,330 ns.
The exporter reads through the **entire** recording and filter record to
catch IDs that appear again after the cut. It compares clocks, sensor,
track IDs, confirmed state, misses and the four horizontal position and
velocity components. A measured step needs an applied observation with a
positive measurement time. The [whole-track rule](#keeping-whole-tracks)
uses native rotations, including any skipped by the display stride.

The header retains the original VRLOG fingerprint. Its `whole_tracks`
entry binds the exclusive end, filter digest and counts before sampling.
I checked the 22 compressed chunks independently against the protobuf
track sets and the compressed filter record. I joined on rotation number
and source time, checked the order of eligible rows and required a
one-to-one mapping between original IDs and the new local keys.

| Check                                              | Local export |
| -------------------------------------------------- | -----------: |
| Native rotations read                              |       13,108 |
| Rotations retained                                 |       13,057 |
| IDs touching or spanning a boundary                |           23 |
| Further IDs without a confirmed observation        |          840 |
| Complete IDs retained                              |          793 |
| Confirmed observations                             |       69,144 |
| Confirmed predictions shown for continuity         |       25,249 |
| Vehicle peaks with matching source frame and speed |          233 |

All 94,393 rows matched the native positions, velocities and speeds
within display rounding. Each row states whether the tracker observed
the object or coasted. The timeline carries the speed, source and
absolute frame timestamp of each vehicle peak. The first maximum wins
ties. A supported bumper reading takes precedence when available.
Tentative rows and predictions cannot set a peak. The distribution uses
the unrounded speeds, so the 231 qualifying car IDs give p85 of 23.08 mph.

The car previously called `5x` is now `2t`. Its maximum at
1,788,303,019,281,121,330 ns is 4.75 m/s on display and 10.62 mph
when converted before rounding. The timeline can supply that value
from the first box. This check leaves the website's speed badges unchanged.
The through and turning examples `lm` and `d6` now have keys `ax` and
`6b`. Recheck references to local keys before using a shorter replay.

For this run, SHA-256 of the compressed chunks concatenated in ascending
index order was `d3fb1233450697a90d04f2565c60226a1260b1a3dbdee2b39066e4843e6abad7`.
The timeline digest was `1f3a366c4bf2fea3db484eba493d2cb8501dda124aacf43d31af6d59c05a8b8f`.

**The first export stayed local.** The first stored background carries the final
rotation time, five seconds beyond the cut. [December entry 12,942](#inputs-and-repeat-checks)
precedes it, but the settling pass used the full capture. Check its
inputs before selecting a background. The eastbound lane's reviewed
window extends 5.100076 s past the proposed end. Recheck the lane,
background, crossings and trajectories together in the shorter scene.
No source recording, Arrow feature or public asset changed.

#### Can we keep the published background?

**Yes for the local comparison.** The first frame time alone gives a
misleading answer. On 30 December 2026 I checked the opening background
against the track source for all 27 published street surveys. The new
exports reproduced **628,178 of 628,178 displayed points**, in order,
including the confidence value. No background file needs replacing on
account of a different run ID alone. Matching points do not validate a
placement or prove that a particular laser return contributed to the grid.

| Source of the public tracks                      | Surveys | Displayed points | Background and tracks name the same VRLOG |
| ------------------------------------------------ | ------: | ---------------: | ----------------------------------------- |
| December pre53 batch, excluding Marina–Broderick |      23 |          528,862 | No                                        |
| Marina–Broderick bumper run                      |       1 |           22,092 | No                                        |
| California–Steiner and Polk–Jackson              |       2 |           52,639 | Yes                                       |
| Scott–Clay, complete tracks before the bump      |       1 |           24,585 | Yes                                       |

The 24 older backgrounds say pre52 and have the same start as the
corresponding pre53 track parts. California and Polk start playback 400
rotations into their recordings. Their backgrounds describe the full
source interval. Scott already uses the shorter source. Keep both real
producer identities wherever they differ. Union and Broadway have no
public scene to compare. SoMa 1 is an unlocated demo.

For Laguna, entry zero carries the time of the last rotation of the
settling pass. In producer `8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16`,
`prepareSettledPCAPReplay` drains the frame builder, resets the pipeline
and restores the saved grid for the source path. The recorder calls
`SendBackgroundSnapshot` **before** starting the recorded pass.
The publisher uses the last foreground clock for the enclosing frame.
The embedded snapshot has its own wall clock. It was made 8.492 ms
after the recording header, before any recorded rotation.

Laguna had periodic background writes disabled, a minimum warm-up of 50
frames and a 30 s ceiling. The grid saves its cells as the regions settle.
The initial 69,779 points had a median observation count of 59 and a
maximum of 98. The next two snapshots had medians of 359 and 648.
The later candidate at entry 12,942 had a median of 12,623 and a maximum
of 13,960. Selecting it by timestamp would replace the background with
a much later estimate. The archived file does not identify a last input
packet for every cell. Retain the full acquisition interval and distinguish
it from the shorter track window.

To repeat the comparison, use the 27 site directories with a published
track part at `5ecae93fc1b88c1cc76882f396f3dd4134809182`, excluding SoMa 1.
For each site I compared the live background and first part header
byte for byte with that tree. Match the part's `source_vrlog_sha256`
against the native header followed by the index. Require agreement on the
build and tuning. At Marina use [the bumper recording](marina-bumper-stop-study.md)
`b3639a51-9d39-4b89-bdc8-1e56dbb69e24`. The December batch copy beginning
`e8fad59d` gives the same background but fails the track fingerprint check.

I ran `velocity scene export --export background` through the scene command
at `170aff3808503c95ea794db170ddc6781f437a24`, giving it each original site
ID and title. Compare the decompressed objects after setting aside only
the generation time, build version, build SHA, tuning hash and source
fingerprint. All agreed, including bounds and ground height. I separately
decoded the first settled protobuf snapshot. Keep the first XYZ in each
0.25 m voxel, flooring each index and rounding coordinates to centimetres
after selection. Compare the ordered XYZ and confidence values directly.

For a catalogue receipt, sort by site ID. Join the ID, point count, background
source fingerprint, track source fingerprint, compressed background SHA-256
and raw track header SHA-256 with single spaces. Append LF to every line.
SHA-256 of those bytes was
`46f4160b8b2b62d2447fec70bb169301b21565f3dc422e18b46d0251274b15b0`.

#### What changes in the shorter Laguna player?

In VelocityVisualiser I selected car `4747` at the [peak](#can-the-first-box-use-the-sampled-peak).
The inspector showed 4.7 m/s. One step later the speed fell to 3.9 m/s
and the maximum stayed at 4.7 m/s. I then stepped from the last retained
rotation to the first withheld one. Car `2242` stayed at 0.0 m/s with
a 3.5 m/s maximum. Its hit count rose from 64 to 65. The local export
excludes its entire passage. I used the recording fingerprint to identify
the source. The standalone inspector had no clip binding.

I kept the public background and eastbound Eddy geometry in a local
preview. I intersected the existing lane window with the new track
interval in the preview only. Its first instant is 6,670 ns into the recording.
Only the exclusive end changed. I added the four saved crossings from
the [checked preview](survey-crosswalk-inventory.md#can-we-compare-new-paint-without-replacing-lanes).
At 222.700538 s the viewer offered overhead and oblique views of all
four groups of seven stripes. The southern stripe break remained visible.
I checked the western turn at 413.703773 s, the eastbound passage at
652.606939 s and the empty final frame at 1,305.615393 s. These were
local views with survey geometry. The earlier Google imagery comparison
used the original replay.

Regenerate the survey page with the track part. The previous page retained
241 car tracks after a file-only swap. With the new timeline, the survey
loader and scene template gave 231 qualifying cars and p85 of 23.1 mph.
In the browser, choosing eastbound Eddy gave 49 tracks with a median of
18.4 mph and p85 of 26.7 mph. The other 182 had no confirmed origin.
The comparison is conditional on the single available lane. It cannot
establish the turning ratio or a distribution for the opposite direction.

The through car `ax` first appears in this export at 649.106650 s at
2.57 m/s. Its observed peak occurs 3.500289 s later. Choosing **Max mph**
while the page loaded left the menu on maximum and the list on minimum.
After reading the selection as the review opens, I repeated that sequence
at 649.106651 s. The list and graph both showed **23.95 mph**. Switching
to **Min mph** showed 5.74 mph on the same track. This checks the track
review controls. Timed minimum badges on the scene have a separate purpose.

#### Can the shorter replay keep the Eddy lane?

**Yes, within the existing extent.** On 30 December 2026 I checked both
ends of eastbound Eddy against the complete tracks in the new export.
Keep the 2.45 m wide line. Shorten its time window with the recording.
This is a decision about the existing display. The current proposal on
Arrow remains open.

The input to the original Visualiser review survives in two copies. Under
`visualiser-lane-parity-20261202a/individual-lane-review-20261202`, use
`corpus-export-1396-522cf557/reviewed` and
`placement-release-20261202/final-corpus-inputs`. In both directories
`laguna-eddy.geojson` has SHA-256
`7cf0a0b692fb79338db8effd0a22429adbe589d70b99a4f3923eeed782cb9216`.
This matches the recorded lane response in both corpus summaries. The
copies document the same review. They supply no extra traffic.

The site-frame feature `gms:01M8QAY3PSHGCK4PMV48R8A105`, revision
`gms:01M8QAY3Q5B1KPPDE6XKRWNS5K`, came from proposal
`gms:01M8PPMC71KTZFTB5HR38KB0FY`. With the accepted [scan and bundle](survey-crosswalk-inventory.md#saving-the-four-crossings-on-arrow),
the exporter returned the same ID, attributes and ordered sensor coordinates
as the published lane. The ends in metres are (22.27, 15.45, −0.46) and
(−4.73, 15.05, 0.15). The 27.003 m horizontal segment stops in the
junction. Do not infer a continuation across the east crossing.

The [original lane receipt](https://github.com/banshee-data/velocity.report/blob/becbe1dd87b06fbcd2050ff6c3834e8df3f1636c/public_html/src/scenes/laguna-eddy/assets/vectors/reviewed-lanes.json)
refers to the earlier replay. At `cb6f498fd` the lane had the same clock
limits but the December source fingerprint beginning `a71d178f`. I checked
the [exact December recording](#how-to-check-the-published-source) again.
The new export keeps its fingerprint and start. The half-open lane window
runs from 1,788,302,796,580,590,000 to 1,788,304,102,295,932,330 ns.
The original end was 5.100076 s later. Only the end changed.

I used the 29 stations and heading test [above](#which-movements-survive)
on the exported observed car and bus centres. For a passage, keep aligned
centres within 1 m laterally and up to 1 m beyond either end. Take the
forward difference between the first and last projections of the same ID.
Split the interval at 652.8576745 s. The halves contain different IDs
and share the same recording and placement.

| Interval | IDs | IDs within 1 m of west / east ends | At least 80% of length | Of those, no gap above 151 ms |
| -------- | --: | ---------------------------------: | ---------------------: | ----------------------------: |
| First    |  20 |                              2 / 9 |                      5 |                             5 |
| Second   |  21 |                              3 / 9 |                      4 |                             3 |

One ID met both endpoint tests. The station counts range from 5 to 29.
In VelocityVisualiser I selected `8f82` (web `1v`) from 162.300097 to
164.200090 s and `301e` (web `kj`) from 1,202.414316 to 1,204.714541 s.
Confirmed hits rose from 5 to 24 and from 5 to 28. The web speeds at
the respective ends were 4.21 to 13.97 m/s and 3.32 to 11.76 m/s.
The early car began 1.043 m along the line, just outside the endpoint
test. I used the signed Debug build at `a2d459443`. Its visualiser and
protocol trees match `e014766d4`. I checked the native header and index
digest before loading. The inspector lacked a clip binding. Street Painter
showed the accepted record for comparison only.

Arrow still returned the four crossing rows and no saved travel lane.
Its current medium proposal `gms:01M8NT5D8RGSTT0Q94WEK6BE7V`, row
`gms:01M8NT5D8RBWEVZ57WW7ECFNAZ`, reports 32 tracks and the same width.
Its eastern end is 0.302 m across from the historical line. Within the
last two metres and the one metre extension, ten IDs in each half had
aligned observations within 1 m of either line. I took the median signed
lateral distance per ID and then the median of the absolute values.
In the first half this was 0.284 m for the saved line and 0.115 m for
the proposal. In the second it was 0.522 m and 0.273 m. Between 9 and
18 m the saved line was closer in both halves. This warrants a review
of the bend before changing the line. The origins of these tracks and
the field used for fitting may overlap.

#### What did the regenerated site show?

The [west crossing](https://velocity.report/surveys/laguna-eddy/?debug=true&replay-source=published&replay-paused=1&replay-time=1204.714541&crosswalk=gms%3A01MB4D5SV26C6CJKTW7W1E1VFK&crosswalk-view=oblique#evidence)
shows the eastbound car leaving the stripes. I reopened all four marks
in Street Painter. North and west showed 0.60 m, east and south 0.61 m.
The four feature and row IDs and all strokes agreed with the fresh
`--crosswalks-only` and `--crosswalk-preview` responses. I used the
previous vectors at `e014766d4` with precisely those crossings and the
shorter window, keeping the other layers and the full background.
Compressed vector SHA-256 is
`a16284bfad5390f5090baa3c29b06fd36f98877d2bdb0aa8ca5ec20e21f3a89d`.

I built the site and checked all four crossings at 90° and 42° at
1,204.714541 s. Each showed seven stripes. The break in the sixth
southern stripe survived both views. At time zero the lane was absent.
At one second and at the last frame it was visible. No car remained
at the cut. Eastbound Eddy still selected 49 of the 231 qualifying
tracks. The [earlier imagery check](survey-crosswalk-inventory.md#does-the-paint-clear-the-road-at-laguna)
used the same paint, terrain and placement with the longer replay.
The local build used survey layers alone. No pose, tracker default or
source recording changed.

After [#1593](https://github.com/banshee-data/velocity.report/pull/1593)
shipped on 30 December 2026, I reopened the [west crossing](https://velocity.report/surveys/laguna-eddy/?debug=true&replay-source=published&replay-paused=1&replay-time=1204.714541&crosswalk=gms%3A01MB4D5SV26C6CJKTW7W1E1VFK&crosswalk-view=oblique#evidence)
in the public player at 20:04. The page reported the shorter recording
scope and showed 21:45 at the end of the timeline. All approaches gave
p85 of 23.1 mph across 231 vehicles. Selecting Eastbound Eddy gave
26.7 mph across 49 vehicles.

I used the saved crossing selector at 90° and 42° with Google 3D
imagery enabled. East was clear. Scenery hid parts of three northern
stripes, the middle of the west crossing under the eastbound trail
and parts of the southern ends. **Show paint through scenery** restored
the missing pieces. The [gap in the sixth southern stripe](https://velocity.report/surveys/laguna-eddy/?debug=true&replay-source=published&replay-paused=1&replay-time=1204.714541&crosswalk=gms%3A01MB4D5SVH6N7K7AZBB34KD1M7&crosswalk-view=overhead#evidence)
remained visible at both angles with either setting. The imagery served
as visual context only. I kept no imagery and moved no endpoints.

All 29 Laguna asset files and the 27 public surveys’ compressed vector
files matched `411edcd433130f76a66bb45440a4e9019821c3bd` byte for byte.
The served player used module revision `4d042fa71f`. The 22 standard
crossings at seven sites matched fresh Arrow exports, including feature
and row IDs, outlines and strokes. Count 179 stripes in those arrays.
The southern gap at Laguna gives 180 pieces. Both
[historical Marina patterns](survey-crosswalk-inventory.md#saved-revisions-and-public-paint)
matched the 19 strokes in the served module. Corresponding outline
vertices differed by less than 2 × 10⁻¹⁴ m. These two spans retain
their earlier IDs and placement.

### Are the earlier conflicts observations?

At Broadway–Franklin all three earlier web conflicts were predictions.
Track `2` had 21 and 23 consecutive misses at 4.599582 and 4.799433 s.
Track `17w` had 23 at 1,003.614244 s. Retain these cases in the audit
when comparing a view limited to observations.

At Franklin–McAllister the 25 earlier web boxes had fresh support.
Both IDs began on the first rotation. The complete-track rule would
remove them even if the recording ended much later. I checked the
original returns separately at all 25 times.

| ID  | Time (s)          | Footprint        | Web boxes | Foreground points in boxes | Over 0.50 m inside | Maximum depth (m) |
| --- | ----------------- | ---------------- | --------: | -------------------------: | -----------------: | ----------------: |
| `4` | 1.027154–1.827524 | `201006.0002152` |         5 |                         51 |                 46 |             1.389 |
| `i` | 0.427397–4.227311 | `201006.0003795` |        20 |                      5,462 |                  0 |             0.105 |

For `4`, all 46 deep returns matched within 0.20 m at both 190 and 960 s.
At 480 s all 46 had a nearer return by over 0.50 m in the same direction
within 0.13°. Across 120 later samples, 85 reproduced at least 90% of
the 46 locations. In 18 samples at least 90% had a nearer return by over
0.50 m. The points lay 0.012–0.654 m above the modelled ground. There is
evidence for a persistent surface here. The tracker changed the label
to pedestrian during the opening seconds. Check the ground-level edge
and cluster membership before claiming a vehicle or changing the map.

For `i`, the inset conflict concerns the extent of the box. Of the 5,462
points, 5,318 repeated at 190 s. In the later samples 36 met the 90%
repeat test and 35 met the 90% nearer test. A clear line of sight cannot
be assumed when a patch disappears. Neither test identifies a physical
object. At 1.027154, 1.827524 and 4.227311 s all 398 held-out fixed
controls passed without a change of pose. This argues against transient
sensor movement as the cause. It cannot establish absolute registration.

### Inputs and repeat checks

Use the [published runs and filter digests](#how-to-check-the-published-source).
Extend the length-prefixed track-set SHA-256 to every data rotation. Use
the same held-out controls and wire digest as for the November snapshots.
The table gives the latest background before each **original proposed**
cut in the December producer. Times are the enclosing frame timestamps.
The last three point counts differ from the November archive.

| Site       | Index |           Time (ns) | Points |     Fixed matches (%) | Background digest  |
| ---------- | ----: | ------------------: | -----: | --------------------: | ------------------ |
| Laguna     | 12942 | 1788304086396060330 | 71,700 |   100 / 99.74 / 98.75 | `b8d4dbb2dd57d593` |
| California | 12340 | 1788299631031804330 | 69,918 |     100 / 100 / 98.92 | `2941a5bd79142965` |
| Broadway   | 11136 | 1788301741463350330 | 70,168 | 99.13 / 97.83 / 99.18 | `ec78e3fc7a7a2ba6` |
| Franklin   | 12039 | 1788458152649386330 | 71,006 |     100 / 96.61 / 100 | `77dd6770b1310af4` |

| Site       | All track sets, SHA-256                                            |
| ---------- | ------------------------------------------------------------------ |
| Laguna     | `66d655e9580734004dea7ae357abdae7f92ed0b5df82959c62f40134d410b6a1` |
| California | `d493224a9bbdd84cafe53d3756904cf9109805ae4bb062582343044d7a90b061` |
| Broadway   | `0e0c73fff5b24f002bc0c897fce44797644513f1b04dce2869c33a73f6b9afeb` |
| Franklin   | `971c2eebdba803c93c321e62f6ee21da6767bfa5461883bcadfb7cc4921e44c6` |

For the Franklin point check use the [packet and model inputs](survey-crosswalk-inventory.md#inputs-for-the-eight-recordings)
and Arrow decision `gms:01M67EQ26XD5T0YGAF8MZNC0D8`. Match each foreground
point's return reference to the 10 × 40 layout and the first eight bytes
of SHA-256 of the UDP payload. Use packet, block and channel to check
XYZ against the calibrated return. Across 76,771 points the maximum
difference was below 0.004 mm. Select inside the native box as for Laguna.
Transform to Arrow axes and translation. Respect holes, use the lowest
exterior ring base through its highest base plus building height, and measure
horizontal distance inside the polygon. Subtract bilinearly interpolated
ground for local height. For the visibility check take the first rotation
at or after every ten seconds from 10 through 1,200 s. Compare Euclidean
distance and, separately, range on the nearest unit direction within 0.13°.
Repeated locations count once per source point per test rotation.

All four start receipts record `settle_before_recording=true`. The
[producer](https://github.com/banshee-data/velocity.report/blob/8443b7f80a6ecd26f8b5677fb1b5e5f9cabd1a16/tools/s2-archive/publish-scenes.py#L38-L46) uses the full
window once before recording it. Good local matches do not exclude earlier
exposure of the background model to the disturbed end. For a replay that
must exclude that influence, limit **both** passes to the stable interval.
Recheck the resulting tracks, background, trails, lane windows, full-rate
peaks, vehicle counts and both map views before release.

## Did the scanner move at California–Steiner?

**Yes, within the published interval.** This is the December recording at
Steiner, separate from the September California–Lyon–Baker survey above.
The [south crossing](survey-crosswalk-inventory.md#what-do-the-californiasteiner-drives-add)
is saved on Arrow. Keep the publication decision open.

I repeated the [150-rotation check](#how-to-repeat-the-check) using the
[California–Steiner inputs](survey-crosswalk-inventory.md#inputs-for-the-three-comparisons)
and Arrow decision `gms:01M9E0B4NY2YT39D6DM2T8ZZY3`. All 27,002 UDP
payloads from sequence 9,316,248 to 9,343,249 matched the original departure
file, part 12. Use the packet at the rotation stamp plus 54,670 ns for
these windows, even where buffered packets arrive in a burst. Fit on
292 ground and 255 and 427 upright controls. Hold out 145, 175 and 178.

The first sustained warning was frame 80749 at 1309.810992 s from the
first rotation, or 1269.808009 s on the web. Frame 80762 ended the run
with a 0.383 m shift and 2.823° turn relative to the baseline. The share
of held-out controls meeting both tolerances fell to 14.48%, 3.43% and
17.42% at the fixed pose. The fitted change gave 69.66%, 100% and 100%.
This is evidence of movement relative to stationary surfaces. It cannot
recover vehicle speeds during the movement.

I checked the archived VRLOG in VelocityVisualiser at displayed indices
13,123 and 13,155 of 13,155. These correspond to data frames 80730 and 80762. At [1269.708062 s](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=1269.708062#evidence)
the public aerial view showed three vehicles. At the
[last frame](https://velocity.report/surveys/california-steiner/?debug=true&replay-source=published&replay-paused=1&replay-time=1271.109245#evidence)
the overhead view showed 13. Several boxes overlap near the kerb.
The underlying frame has nine observed and four coasted vehicle labels.

All 12,711 public frame IDs and times match the native index after skipping
400 rotations and allowing for the 44 background entries. Use stride one.
The 22 compressed chunks and timeline matched
`0514a25ccafeeadf4f928dc01e281779cb61aad2`. The timeline SHA-256 is
`42ce2bc466f71ee81b0239461e6c4234cbbb54e91eaa6df56535d6b80ac525d4`.

| First excluded frame      | Exclusive Unix ns   | Web kept / excluded | Shared IDs / only after | Shared replay peaks / only after | Shared histogram IDs / only after |
| ------------------------- | ------------------- | ------------------: | ----------------------: | -------------------------------: | --------------------------------: |
| 80749, warning            | 1796696623233172330 |         12,697 / 14 |                 37 / 58 |                            8 / 5 |                             2 / 0 |
| 80711, five-second margin | 1796696619432679330 |         12,659 / 52 |                 16 / 84 |                           4 / 10 |                             2 / 0 |

For each ID shared across the warning and present in
`replay_vehicle_peaks_mps`, compare the published peak with the maximum
`spd` before the warning. Keep all labels for the ID and omit coasted
samples. Seven of eight reached a higher maximum in the final 14 frames.

| ID    | Before (m/s) | Published (m/s) | In histogram |
| ----- | -----------: | --------------: | ------------ |
| `345` |         3.33 |            5.28 | Yes          |
| `37m` |         1.81 |            2.02 | No           |
| `37n` |         3.75 |            3.75 | Yes          |
| `37u` |         1.48 |            1.95 | No           |
| `37v` |         0.90 |            1.28 | No           |
| `37w` |         0.12 |            1.08 | No           |
| `38c` |         0.00 |            1.61 | No           |
| `38e` |         0.00 |            1.49 | No           |

A zero can precede the first speed estimate. None of these differences
establishes the physical speed. At the earlier boundary `345` peaks at
only 1.96 m/s in the retained observations. Review the complete passage
before choosing a cut. Recompute replay colours and the 506-track histogram
from the accepted interval, including eligibility checks.

Of the final 96 observed vehicle samples from the warning onwards, five
boxes on `37w` and `395` intersect the 0.50 m inset. No observed trail
point does. Either boundary leaves **4,009 observed box hits and 3,526
observed trail hits** against Arrow buildings. The earlier boundary also
removes one predicted box and trail hit on `351`. Check the low frontages
separately. Neither cut was applied.

## Did the scanner move at Polk and Jackson?

**Yes. Treat the last eight frames as suspect.** A late car label belongs
to points that mostly recur on earlier surfaces once we allow for scanner
movement. An earlier track crosses the histogram threshold during
the same interval. Keep the original recording and review that passage
before choosing a cut. Moving the whole survey would change the street
under the earlier traffic.

I repeated the [150-rotation check](#how-to-repeat-the-check) for
[the December Polk recording](survey-crosswalk-inventory.md#inputs-for-the-three-comparisons).
The California–Steiner control reproduced the six control counts, warning
frame 80749 and final translation and rotation above. At Polk use Arrow
decision `gms:01M9DYG129VWF6GDPQEZ92VP7X`, packet times 54,670 ns after
the tested rotation stamps and sequences 3,265,008–3,292,009 inclusive.
Use rotations 19349, 24143 and 16451 for the earlier controls. Fit on
178 ground, 587 east-normal and 833 north-normal points. Hold out
145, 181 and 407 respectively.

The first sustained warning was frame **29091**, at 1415.107545 s on the
web clock (Unix ns `1796693262020790330`). The largest displacement and
turn came at the end. Each percentage below counts matches among the
same held-out points in the order above.

| Frame | Shift (m) | Turn (°) |        Fixed pose (%) |   Fitted change (%) |
| ----- | --------: | -------: | --------------------: | ------------------: |
| 29090 |     0.012 |    0.108 |     73.79 / 100 / 100 |   74.48 / 100 / 100 |
| 29091 |     0.022 |    0.161 | 71.72 / 92.82 / 96.81 |   71.72 / 100 / 100 |
| 29096 |     0.127 |    0.766 |  52.41 / 19.89 / 3.19 | 57.24 / 100 / 99.75 |
| 29097 |     0.165 |    1.014 |  42.07 / 14.92 / 1.97 |   48.97 / 100 / 100 |
| 29098 |     0.208 |    1.274 |   33.10 / 7.73 / 0.98 |   48.28 / 100 / 100 |

### Was the late car on the frontage moving?

The evidence favours a false detection. I selected
`trk_9450c8e7-f5a2-472b-9356-01796dd9a0ea` in VelocityVisualiser.
This is web ID `3ur`. For the last 50 frames, pair each non-deleted native
track with its web row in order. Require a consistent ID and agreement
within 0.005001 in metres or metres per second for X, Y, both velocity
components and speed. All 98 IDs passed.

| VV index of 14,598 | Source frame | Inspector          | Recorded and exported class |          Speed (m/s) |
| ------------------ | ------------ | ------------------ | --------------------------- | -------------------: |
| 14592–14593        | 29092–29093  | Tentative, dynamic | Unspecified                 |            0.00–0.02 |
| 14594              | 29094        | Tentative, car     | Unspecified                 |                 0.18 |
| 14595              | 29095        | Confirmed, car     | Unspecified                 |                 0.26 |
| 14596              | 29096        | Car, five hits     | Car                         |                 0.62 |
| 14597              | 29097        | Car, six hits      | Car                         |                 2.06 |
| 14598              | 29098        | Car, zero hits     | Car, coasted                | 2.06 carried forward |

VV displayed 0.6 and 2.1 m/s on the two observed car frames. The
[stream converter](../../../internal/lidar/l9endpoints/grpc_frames.go)
classifies a track when the recorded label is empty. The first four
frames lack field 26 in the archived track. The next two have class 7
and confidence 0.8. Use the recorded fields to time the first car label.
The last row adds no measurement.

I repeated the fit **without controls within 10 m horizontally of
(60, −57) m** in the site frame. That left 114, 546 and 781 fitting
points. The warning still began at 29091. The final shift was 0.205 m
and the turn 1.270°. For each of the 175 and 94 assigned returns on
29096 and 29097, transform the point about the sensor by that frame's
fit to the earlier controls. Keep the earlier windows fixed and repeat
the [Polk recurrence test](survey-crosswalk-inventory.md#could-the-polk-boxes-be-reflections).

| Points compared                              | Count | Repeated within 0.10 m | Within 0.15 m | Within 0.25 m |
| -------------------------------------------- | ----: | ---------------------: | ------------: | ------------: |
| All, original placement                      |   269 |                      7 |             9 |            54 |
| Same points, allowing for motion             |   269 |                    105 |           197 |           232 |
| Originally at least 0.50 m inside an outline |   136 |                      7 |             9 |            36 |
| Same 136, allowing for motion                |   136 |                     68 |           126 |           136 |

Allowing for motion increases the count inside the mapped outlines
from 136 to 172 and the greatest depth from 0.955 to 1.244 m. Repetition
supports stationary returns. It cannot identify the surface or prove
the ground-floor wall position. Do not shift a registration to remove
a box. Eight of the 2,116 observed conflicts fall in the warning
interval, two each on `3ur` and `3u4` and four on `3u5`. Earlier
conflicts still involve 2,108 observations on 44 IDs, including
2,101 observations with deep assigned points. Continue the separate
[frontage check](survey-crosswalk-inventory.md#could-the-polk-boxes-be-reflections).

### What would a cut change at Polk?

The deployed player showed [four vehicles before the warning](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=1415.007442&scenery-height=geoid18#evidence)
and [nine at the peak of `3ur`](https://velocity.report/surveys/polk-jackson/?debug=true&replay-source=published&replay-paused=1&replay-time=1415.707696&scenery-height=geoid18#evidence).
The corresponding export rows include one coasted vehicle at each time.
I checked both times from overhead and the later one from an oblique view
with Google scenery enabled. The display showed GEOID18 −32.513 m.
I reopened the east crossing under the accepted decision in Street
Painter. It has four vertices and seven 0.66 m bars. The public vector
file still has no crossing. Scenery supplied no geometry.

All 14,149 public frame IDs and times match the native rotation sequence
after 400 rotations, allowing for 49 background entries. Use stride
one and subtract 39.998984030 s. The 24 compressed frame chunks
in filename order give SHA-256
`c565322ddc0b4d3948dcdf6e009306608271fa7fa041bdb5dbfd4480f5eae40f`.
The served manifest, header, index, final chunk, placement, vectors and
timeline matched `50a01bf7bc1b480ff28bd580cb8a0a8ed74785b9` on
31 December 2026. The timeline SHA-256 is
`87fff798fbb3a737865d674e631f412aa8977584f49a7bebcc5f4aa0aeb25b40`.
I used the same revision of VV and server build `2568f8ac67227d41d468ef09fc135a04a7fa769b`.
The converter and L6 sources agree between these two revisions.

The timeline has 335 replay peaks and 267 histogram entries. Excluding
the final eight frames would split 44 IDs, seven with replay peaks and
four in the histogram. Another 25 IDs appear only in those frames.
Two have replay peaks, `3ur` and `3us`, and neither enters the histogram.

| Shared ID | Highest observed before warning (m/s) | Published peak (m/s) | In histogram |
| --------- | ------------------------------------: | -------------------: | ------------ |
| `3rt`     |                                  3.09 |                 3.09 | Yes          |
| `3sj`     |                                  6.44 |                 6.44 | Yes          |
| `3sv`     |                                  3.69 |                 3.69 | Yes          |
| `3te`     |                                  1.92 |                 2.62 | Yes          |
| `3tk`     |                                  1.15 |                 1.57 | No           |
| `3u4`     |                                  0.00 |                 0.67 | No           |
| `3u5`     |                                  0.00 |                 0.34 | No           |

Keep all classes for each ID and exclude coasted samples. The zeros
precede the first non-zero estimate. For `3te` (native suffix `cdfc`),
the native maximum before the warning is 1.91551 m/s (4.28 mph).
The published 5.86 mph clears the
strict 5 mph threshold. The last observed reading is at 29097. A cut
five seconds from the end, before 29049, would remove this entire ID.
Review its passage from 29050 before deciding which tracks to retain.
Recompute the colours and eligibility from the accepted interval.
Neither comparison changes the tracker, placement or public scene.
