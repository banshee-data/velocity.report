# Sensor time on the angled December drive

Two gaps in the [intersection study](route-intersections-2026-12.md#across-the-two-clock-gaps)
split one drive into three legs. Did the Pandar40P miss the road, or did our clock test
discard observations we already had? The six original PCAPs contain every numbered
packet between the first and last. Using elapsed sensor time recovered all 538 rejected
rotations, including the three at each gap.
We then matched all 15,047 rotations in both directions. The clock held throughout,
but the two raw trajectories disagreed by 11.33 km at the far end. A later
[levelled replay](#levelled-replay) reduced the separation to 318.88 m.
Both results are for local review. Neither establishes a position on the map.

## What the packets say

The recording began on December 10, 2026 at 02:32:25 UTC. Times below are offsets from
that whole second. All 2,708,485 packets ran in order from 9,906,528 to 12,615,012.
Adjacent sensor stamps differed by 551–561 µs throughout. The two longest gaps between
**accepted rotation starts** in the original replay were 399.780 and 399.800 ms.
Those are different from the intervals between individual packets in the table.

| Location | Offset (s) | Sequence before → after | PCAP interval (ms) | Sensor interval (µs) | Packets in first 5 ms after gap |
| -------- | ---------: | ----------------------- | -----------------: | -------------------: | ------------------------------: |
| Moving   |  42.303969 | 9,981,693 → 9,981,694   |            260.684 |                  556 |                             478 |
| Stopped  | 303.838605 | 10,452,449 → 10,452,450 |             58.818 |                  554 |                             115 |

Count from the first packet after the interval up to, but excluding, 5 ms later on
the PCAP clock. At the usual cadence about nine packets fit in that time. A delayed
read followed by a burst would explain this pattern. The files cannot tell us where
the delay occurred.

At the five file boundaries, the last packet in one file and the first in the next
were 566, 481, 569, 556 and 572 µs apart on the PCAP clock. The _next_ interval in
each new file lasted 50.244, 45.626, 46.581, 47.920 and 47.760 ms respectively.
Neither of the two trajectory breaks fell on a boundary. These findings apply to
the recorded sequence span alone. No independent receiver measured traffic on the wire.

## Two clocks, one set of returns

The control uses [grid-85.json](../../../config/experiments/route-slam/grid-85.json),
session `last`. The [sensor recipe](../../../config/experiments/route-slam/sensor-85.json)
keeps only that session and sets `motion_clock` to `pandar`. The original recipes
still use PCAP arrival times. Both arms use single returns at 600 rpm, every fifth
firing block, 2.5–60 m, the same angle and firing corrections, timed deskew and
85 cm mapping voxels. Neither advances the pose to compensate for a missed sweep.

The sensor calendar reads September 6, 2017 at the start of this recording.
Use only elapsed sensor time, anchored once at the first packet's PCAP time.
Carry that anchor over every buffer and file boundary. Check the calendar, fractional
microseconds, sequence increments modulo 2³² and a 500–610 µs interval around the
expected 556 µs for this particular mode. Reject the run on a bad clock or sequence.
Keep the original PCAPs and the receipt interval diagnostic for transport analysis.
This gives us no evidence of absolute time synchronisation.

Fit the clock against firing angle on each complete rotation. Retain the original
75% support, 500 µs RMS and 98–102 ms period gates. Use the fitted period for
within-sweep firing times and the fitted start for motion. Split above 350 ms.
For each leg compare the end of forward sweep i with the start of reverse sweep
i + 1 where the starts are less than 150 ms apart. Align at the first such boundary
and measure 3D separation at the last. The control comes from the frozen 85 cm
archive. The sensor review reads the original scans in each direction, checking
each sampled scan against its initial fingerprint before matching.

## Timing and trajectory

| Clock  | Accepted | Rejected by clock fit | Largest interval between starts (ms) | Legs |
| ------ | -------: | --------------------: | -----------------------------------: | ---: |
| PCAP   |   14,509 |                   538 |                              399.800 |    3 |
| Pandar |   15,047 |                     0 |                              100.216 |    1 |

| Clock and leg | Rotations | Forward path (m) | Largest step (m) | Endpoint disagreement (m) |
| ------------- | --------: | ---------------: | ---------------: | ------------------------: |
| PCAP 1        |       411 |           350.22 |             2.11 |                     61.20 |
| PCAP 2        |     2,366 |         1,940.01 |             2.46 |                  1,675.19 |
| PCAP 3        |    11,732 |         9,138.99 |             3.21 |                  5,521.36 |
| Pandar        |    15,047 |        11,440.60 |             1.64 |                 11,325.12 |

The sensor run covered rotation starts from 0.599215 to 1,505.199152 s. Both passes
ran without a reset. Even with small individual steps, the two estimates ended
almost a whole path length apart. The timing repair recovers observations. It
leaves substantial disagreement in the accumulated motion. Neither arm in this
table applies road or wall constraints, surveyed anchors or loop closure.

The three control legs have separate origins. Their endpoint discrepancies cannot
be added or compared directly with the discrepancy over a single continuous drive.
The test measures internal agreement of two fits to the same returns. It provides
no surveyed positions, independent orientation or height checks. Use the validated
sensor clock for motion on this capture. Keep the old poses, scan indices and
map anchors separate.

## Levelled replay

On 25 December 2026 Hydra replayed the six parts once in both directions at
`7aa9386adeff84ae83f807763ebfd8b3f4225b35`. The 85 cm grid, two registration
threads and deskew came from `sensor-85.json`. The [vertical correction](route-intersections-2026-12.md#retaining-height)
used 95 road plane estimates to infer the mounting normal (22.21° from vertical).
The `walls-30` setting smoothed observations of vertical surfaces over 30 seconds
in each direction. It retained the translations. No map controls entered this fit.

| Measure                                           | Observed on Hydra |
| ------------------------------------------------- | ----------------: |
| Rotations accepted / dropped                      |        15,047 / 0 |
| Continuous legs                                   |                 1 |
| Forward path length                               |       11,440.60 m |
| Forward height change                             |          −50.51 m |
| Endpoint separation in 3D                         |          318.88 m |
| Horizontal separation at the endpoint             |          306.43 m |
| Signed vertical difference, forward minus reverse |          −88.23 m |
| 95th percentile separation in 3D                  |          297.71 m |

The large reduction from the raw 11,325.12 m measures agreement between two
directions using the same returns. Road slope and mounting error can still
affect the height. There is no independent elevation measurement in the file.

To locate the worst stretches, pair each forward sweep end with the next reverse
sweep start. Align the horizontal origins and headings at the first boundary
of each interval. At each five-minute mark use the first such pair at or after
the mark. The second column starts afresh each time. The third keeps the initial
alignment for the whole drive. The rounded export reproduces the full horizontal
separation to within 2 mm.

| Pandar elapsed interval (s) | Horizontal separation in interval (m) | From drive start (m) |
| --------------------------- | ------------------------------------: | -------------------: |
| 0.112–300.012               |                                 95.58 |                95.58 |
| 300.012–600.012             |                                 10.69 |               167.96 |
| 600.012–900.012             |                                 46.46 |               231.94 |
| 900.012–1,200.013           |                                 44.86 |               256.52 |
| 1,200.013–1,504.612         |                                143.12 |               306.43 |

## Reproduction and provenance

Use Python 3.12.13, NumPy 2.4.6, SciPy 1.17.1, KISS-ICP 1.3.0 and pydantic-settings
2.16.4. This read-only review prints aggregate measures. It keeps the scan index,
two input chunks, solver state and poses in memory. It writes no trajectory archive.

```sh
python3 -B tools/route-slam/review_clock.py config/experiments/route-slam/sensor-85.json \
  /Volumes/lidar/lidar/pcaps/s2/Captures
```

The six originals share the prefix
`hesai-2026-12-10T023225Z-e652b04c-776e-4319-b72a-3b78ebc7119c-part-`.
The control files are under `/Volumes/lidar/evidence/route-intersections-20261222/grid-85/`.

| Input               | SHA-256                                                            |
| ------------------- | ------------------------------------------------------------------ |
| `grid-85.json`      | `4af7e708a1ce38d82fee4fc90fb46be7d24070f894b39f9c6368f7044ed2b3a0` |
| `sensor-85.json`    | `5038ec0e2dac3fc95c1cb821b5e2cd78e783122d2d349cb1eb2dda4cadbd8ff6` |
| Control `last.json` | `85537b09ada4d0c6c0d2183272e99dec08e1101eef2d4c56028c53e8c492cff4` |
| Control `last.npz`  | `404eb6291471d65e93a8ff1f37c0ca9d43e3fa664b6870f1dc37e9512b854290` |
| Angle calibration   | `d0f15c636fa70ebe5217e7f8ff96e75eefc0ff7b9b4e8f41f3cb085ec6c3084f` |
| Firing time         | `72e01a3fa27fef59e237d3717f167d822700045d957976860123d8531e91fa1d` |
| `000001.pcap`       | `49b6bd7d9049407c6047f91a8c2f0cd29853af76cad109591804ea33783e86a9` |
| `000002.pcap`       | `46210d87d73cc0414a3f473b047f0fc10703bf88b7a96bf60f8c96cbcefcd025` |
| `000003.pcap`       | `d3d63d0bacd0d15994cda8c1b64a62db9588e36714546ef9881757f0454e286f` |
| `000004.pcap`       | `77e72947e1c08e2d6f0a6c079f7f793863bde2576712f6833cb8ed773264b956` |
| `000005.pcap`       | `2c842b01974f35ae9ecefa56370c398245288950f905bd819f26fda35a8b9cec` |
| `000006.pcap`       | `65d4dbe964f7bda070251ba8829ee9e7b5f48ff1de86447ba7f665370aa495ce` |

### Retained motion review

The raw timing check above and the levelled export have different entry points.
The latter reads the same six files in order (3,586,034,284 bytes in total) and
writes a compact `motion-odometry-v2` file. All six PCAPs on Hydra matched the
SHA-256 values above on 30 December 2026. The [Captures guide](motion-capture.md#clocks-and-review-queue)
describes the clock selector and draft binding. Choose **Pandar elapsed** before
loading the levelled file.

Hydra's volume image is
`/Volumes/WD_BLACK/vr-slam-scratch.kl0ppd7D/VR-SLAM-scratch.sparseimage`.
Keep this image until the export has a verified independent local copy. On
30 December 2026 a read-only mount of the APFS volume
`A0C7BBA3-79F8-4A9F-B9A9-ECB3C8A2602F` confirmed the following relative path,
length and digest. The volume was detached after verification.

- File under the volume root — `runs/pandar-85-588e8950-e5d3-4df3-94b8-62934d773941/angled.sensor-85.walls-30.motion.json`
- Length — 1,310,015 bytes
- SHA-256 — `17474f77ac503beef83d8b67211c2e5d5bec96e55ad177713259bb11d29938d5`

The file contains one unplaced leg with 15,047 poses, no station or crossing review
and `review_only` set. The PCAP receipt bounds are `1796869945586717000` and
`1796871450277122000` ns. The two clocks bind those same bytes differently.

| Clock        |        Elapsed ns | Source ID                                                          |
| ------------ | ----------------: | ------------------------------------------------------------------ |
| Pandar       | 1,504,713,140,000 | `06bf494b5602370e3f8fc255cd268318472f1def8b6ab55df7c2e3af7e0e8ca2` |
| PCAP receipt | 1,504,690,405,000 | `c3b1006b5dcb347f6e78d71c7c549f46b488a93c76679aa03d71cbbf931bc4a6` |

The [25 withheld crossings](route-edges.md#reviewing-the-two-clocks) belong
to the receipt-time review at
`/Volumes/lidar/evidence/route-edges-20261223/angled.park-edges.motion.json`
(SHA-256 `775b1d782a1b3532772c284e961aee84b94f205b099b44a0d3288f89f918d6f2`).
Keep the original three legs and the Fulton label at 742.579 s on that clock.
Opening the same number of seconds on the sensor clock selects a different
packet window. A delay in receipt alone cannot identify a stop.

In an isolated Captures session, the API served both files unchanged and rejected
a request with the other clock's source ID in each direction (HTTP 409). The sensor
view opened one leg with no inherited controls. It showed 98% stable returns at
303.290 s and expanded to a one-second window containing 1,799 packets. The
sensor sequence was continuous across the receipt delay.

With two synthetic anchors, adding one withheld point between sweeps left all
15,049 existing fitted positions and headings unchanged. Only the interpolated
display point was added. All three picks reopened. The full export comparison
after reopening differed at the serialised byte level. Comparing the fields
and completing the return through both clocks in the browser remain open.
These synthetic picks contribute no field evidence.

### Reproducing on Arrow

Use the pinned Hydra revision above or verify that the replay tools, parameters
and sensor calibration match it. The three paths below were unchanged at
`d19713df9a37e72b470f8a60421ebf818fe49f5e`, the revision selected for Arrow.
Arrow parity remains unverified.

- `tools/route-slam/`
- `config/experiments/route-slam/`
- `internal/lidar/l1packets/parse/sensor_configs/`

Use the Python packages above in an isolated environment. Hydra also used
Pydantic 2.14.4 and pydantic-core 2.50.5. Verify the six hashes
against the table before replay. Stage a read-only copy on the worker under
`/srv/banshee/evidence/<run>/inputs/`. Keep the [originals on Hydra](../../platform/operations/local-evidence-storage.md).
Check the local disk reserve, available memory and active jobs, including Gerardus
and the [experiment harness](../../platform/operations/experiment-harness.md).
Use a fresh output path for one foreground run. Set `RUN_DIR` to that worker-local
run directory and execute from the repository root.

```sh
: "${RUN_DIR:?Set RUN_DIR to the local run directory}"
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 \
  python3 -EsBu tools/route-slam/motion_review.py \
  config/experiments/route-slam "$RUN_DIR/inputs" \
  "$RUN_DIR/angled.sensor-85.walls-30.motion.json" --clock pandar
```

| Recipe in `config/experiments/route-slam/` | Bytes | SHA-256                                                            |
| ------------------------------------------ | ----: | ------------------------------------------------------------------ |
| `sensor-85.json`                           |   468 | `5038ec0e2dac3fc95c1cb821b5e2cd78e783122d2d349cb1eb2dda4cadbd8ff6` |
| `road-motion.json`                         |   254 | `2d28af22f01305d4ee311d98fab4c3d263902ad732f4e90eef1ebcb51f8a904e` |
| `vertical.json`                            |   399 | `2b9a8f4816d4790e7addcae36f75578e7f3565d5b2eb40b5a34a310b889fa61e` |

Hydra took 605.75 s elapsed, 1,034.83 s user CPU and 7.37 s system CPU.
Peak RSS was 900,661,248 bytes on macOS. Linux reports peak RSS in KiB.
Check the ordered input hashes, clock, cadence, accepted sweeps and pose times
before comparing numerical results. Report the new output hash, trajectory
differences and resource measurements. The Hydra digest identifies that file.
A Linux build can round floating-point results differently.

## Independent checks still needed

1. Re-identify physical observations on sensor sweeps at both ends, along the
   early approach, at Fulton, through the park and along JFK and Sunset.
   Freeze the fit and withheld sets before adjusting the trajectory. Check
   endpoint positions, bearings and heights independently. No sensor-time
   score for the 25 intersections exists yet.
2. Keep [façade support](route-facade-passes-2026-12.md#field-goal) separate
   from route placement. The earlier mapped review is at
   `/Volumes/lidar/evidence/route-facade-20261222/mapped.json`.
   Use 50 cm for review and 25 cm to investigate candidate features. Measure
   ground, edges and depths independently. Reserve a whole pass and whole
   buildings for the [four-traversal test](../../plans/lidar-route-capture-plan.md#repeat-passes-on-the-same-walls)
   before assigning a finer level of detail.
