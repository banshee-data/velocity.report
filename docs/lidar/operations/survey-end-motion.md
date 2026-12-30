# Did the sensor move at the end of the survey?

On 30 December 2026 I checked the last 150 rotations of eight recordings.
At four sites the ground and two sets of upright surfaces moved together
relative to the scanner. At Laguna–Eddy and California–Lyon–Baker all the
public vehicle conflicts with building interiors fell in those final seconds.
A constant change to the street map would move the rest of the recording too.

**Keep the four time limits below for review.** No recording was shortened.
The tests left the saved registrations, published scenes and counts unchanged.
Laguna's [four saved crossings](survey-crosswalk-inventory.md#saving-the-four-crossings-on-arrow)
need the recording interval settled before publication. The measurements give
no reason to survey those paint ends again.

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

In the [public replay](https://velocity.report/surveys/laguna-eddy/?debug=true&replay-source=published&replay-paused=1&replay-time=1310.615406#evidence)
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
