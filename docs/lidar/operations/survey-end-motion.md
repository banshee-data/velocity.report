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
