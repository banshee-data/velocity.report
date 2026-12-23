# Sensor time on the angled December drive

Two gaps in the [intersection study](route-intersections-2026-12.md#across-the-two-clock-gaps)
split one drive into three legs. Did the Pandar40P miss the road, or did our clock test
discard observations we already had? The six original PCAPs contain every numbered
packet between the first and last. Using elapsed sensor time recovered all 538 rejected
rotations, including the three at each gap.
We then matched all 15,047 rotations in both directions. The clock held throughout,
but the two raw trajectories disagreed by 11.33 km at the far end. Keep the drive
out of the map.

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
sensor clock for motion on this capture. Refit the [vertical constraints](route-intersections-2026-12.md#retaining-height)
on the new sweep sequence and test against independent control points before
placing the drive. Keep the old poses, scan indices and map anchors separate.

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
