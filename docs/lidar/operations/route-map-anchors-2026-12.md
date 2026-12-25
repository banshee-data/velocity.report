# Fitting timed map picks to the angled drive

Can the positions marked in Captures constrain the LiDAR path, and can a second
intersection reveal what drifted? The [motion review](motion-capture.md#fitting-the-route)
now fits timed picks to the trajectory. The operator can reserve a crossing for a check.

**The fresh replay yielded three local paths.** The whole-session draft visible in the
review browser contained no saved positions. There is no observed geographic fit, street
identity or measured error against surveyed crossings for this run. The measurements
below compare forward and reverse processing of the same packets.

## Packet replay

Replayed all six Pandar40P parts beginning 10 December 2026 at 02:32:25 UTC. The
capture computer's first packet is 0.586717 s after the nominal file epoch. Subtract
that offset before comparing a sweep with a Captures pick. Keep both ends of the
deskewed turn. The forward pose is timed at the end and the reverse pose at the start.

This run repeats the [intersection study](route-intersections-2026-12.md#retaining-height)
setting for the final tilted capture. Use KISS-ICP in both directions, every fifth
firing block, 2.5–60 m range, 85 cm mapping voxels and timed deskew. Apply the median
road normal as the fallback for wall-derived vertical estimates with 30 s smoothing.
The estimated median tilt was 22.30°. Use a fresh solver when successive accepted
sweeps are over 350 ms apart. The 14,509 accepted rotations and 538 rejected by the
clock fit agree with the previous run. All six source hashes, angle and firing
calibrations and the grid recipe matched its receipt.

| Leg | Forward clock (session s) |  Poses | 3D travel (m) | Horizontal disagreement (m) | 3D disagreement (m) |
| --- | ------------------------: | -----: | ------------: | --------------------------: | ------------------: |
| 1   |              0.171–41.672 |    411 |        350.22 |                        7.08 |               12.05 |
| 2   |            42.071–303.175 |  2,366 |      1,940.01 |                       86.86 |               86.96 |
| 3   |         303.574–1,504.690 | 11,732 |      9,138.99 |                       61.53 |               88.59 |

This table uses the paired-turn endpoint calculation in `vertical.error` for direct
comparison with the earlier run. The browser instead interpolates to a common
millisecond clock and reports horizontal distances. It aligns the two poses at each
interval's start and measures the distance between their predicted endpoints. Small
differences follow from the distinct sample times.

## What the stops show

The activity strip suggested stops at 279–308, 333–349 and 458–490 s. The first
straddles a clock break. Take the midpoint of each stop's intersection with a leg,
keeping only overlaps of at least one second. On the third leg the first comparison
therefore starts at 305.787 s. No position or orientation passes across either reset.

| Third leg interval       | Horizontal travel (m) | Forward/reverse disagreement (m) |
| ------------------------ | --------------------: | -------------------------------: |
| Start to possible stop 1 |                  0.02 |                             0.01 |
| Possible stop 1 to 2     |                100.84 |                             1.58 |
| Possible stop 2 to 3     |              1,067.00 |                            10.86 |
| Possible stop 3 to end   |              7,957.99 |                            61.69 |

The long final stretch needs intermediate controls. A lull alone cannot establish
a crossing. The two directions can share a systematic error. Neither a small
disagreement nor its ratio to distance proves accuracy on a map.

## How the fit is checked

The browser uses the forward increments for a planar pose graph. It reserves the
reverse path for comparison. Insert a pose at each picked time by linear interpolation
of levelled displacement and unwrapped angle. The first and last recording boundaries
allow a nearest pose within 500 ms. Leave picks in internal clock breaks unmatched.

Initialise the map frame with the first control and the first explicitly known bearing,
or fit a single rotation about the first control from the marked displacements. The
second method needs a baseline of at least 10 m in both frames. Preserve metric scale.
The map uses a local east/north approximation about the first control. Treat long
distances, slope and errors in the marked positions as additional uncertainty.

Minimise the squared errors in consecutive translations rotated by the updated heading,
heading increments, marked positions and any selected bearings. Solve the banded normal
equations for up to eight iterations. Weight each position by a nominal 2 m scale and
each supplied bearing by 5°. For each edge use 0.08 m and 0.08° times the square root
of travel in metres, with a 0.01 m floor on travel. These are provisional relative
weights. They have no survey calibration. Poorly placed controls can bend the route.

**Map miss** is the norm of the difference between the original, oriented displacement
and the picked displacement. Normalise by horizontal travel only above the baseline
threshold. Fitted residuals report distances to picks after optimisation. Withheld
locations and bearings are excluded from initial alignment and the objective. Use a
separate observation of a crossing for an independent check. Keep the time, location,
heading and evidence for each pick. Check both sides of a reset separately.

As a software check, positions derived from each local path's ends with its middle
pose withheld recovered all three paths within 1 mm at those sample times. Moving the
last synthetic endpoint 0.0003° north at the equator left a 29.39 m error at the
withheld midpoint while the two fitted controls were within 3 mm. A separate browser
check on a temporary range verified that adding a withheld point left both anchor
residuals unchanged. These artificial positions were removed. They establish no
physical accuracy. No accepted Gerardus location or building geometry changed.

## Reproduction and provenance

Start from the code in this report's commit, based on `89a864233`. The replay used
Python 3.12, NumPy 2.4.6, SciPy 1.17.1, KISS-ICP 1.3.0 and pydantic-settings 2.16.4.
The compact output keeps the poses, source fingerprints and per-leg checks. Intermediate
scans stay in memory. The script refuses to overwrite an existing output.

```sh
root=/Volumes/lidar
out=$(mktemp -d "$root/evidence/route-anchor-repeat.XXXXXX")
python3 tools/route-slam/motion_review.py config/experiments/route-slam \
  "$root/lidar/pcaps/s2/Captures" "$out/angled.motion.json"
shasum -a 256 "$out/angled.motion.json"
```

The retained output under `/Volumes/lidar/evidence/route-anchor-20261223` has SHA-256
`1835c0e33ba82cf7a87b1bbeb0b6d4ee4cd024cbae7bc7e23d6f36bb74db000b`. The preview
served those same bytes. The optional server file is fixed by the operator. The
server checks recording names, file count, total size and packet endpoints. Loading a
file in the browser checks count, total size and packet endpoints. Neither path rehashes
the entire recording on every visit. Verify the receipt separately for evidence use.

| [Recipe](../../../config/experiments/route-slam/) | SHA-256                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| `grid-85.json`                                    | `4af7e708a1ce38d82fee4fc90fb46be7d24070f894b39f9c6368f7044ed2b3a0` |
| `road-motion.json`                                | `2d28af22f01305d4ee311d98fab4c3d263902ad732f4e90eef1ebcb51f8a904e` |
| `vertical.json`                                   | `2b9a8f4816d4790e7addcae36f75578e7f3565d5b2eb40b5a34a310b889fa61e` |
| `anchor-fit.json`                                 | `17a1533f638f081966ab11d164d81263847a5ac709fea1ffdfedafafb9a6660e` |
