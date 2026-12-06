# Full-rate trail playback at Marina–Broderick

The Marina–Broderick comparison replays the full capture once and exports both retained
cadences from the resulting VRLOG. It tests Option A from the higher-rate trails plan.
[Higher-rate trails plan](../../plans/lidar-higher-rate-trails-plan.md#a-full-rate-export-and-viewer-interpolation)

- **Layers:** L5 tracking, L9 recording and scene export, survey playback
- **Related:** [Columbus playback spike](higher-rate-trails-spike.md), [Marina continuity audit](marina-broderick-track-continuity-audit.md)

## Question and method

How much does retention contribute to visible stepping, and how frequently can the player
advance a box and its trail tip between recorded rotations? The three arms are stride-2 hold,
stride-1 hold, and stride-1 linear playback. One settled analysis replay uses the shipped
Student-t tracker and the checked-in `config/tuning.defaults.json` for all arms. The exports
start at rotation ordinal zero, keep the full capture, and use the default 60-second chunk
target. The opening foreground overlay retains 901 rotations with a 10-second chunk target
and caps each frame at 1,200 foreground points.

The player evaluates eligible positions at the capture playhead. It requires adjacent source
rotation IDs up to 125 ms apart, the same unique track and anchor, and compatible source,
estimate and fragment metadata. Explicit coasts and building crossings split the history and
suppress interpolation. The dashed tip follows the displayed box centre where the recorded
trail reaches the left anchor. The box's heading, extent and labels still come from that
anchor. With foreground returns visible, the player draws the recorded pose at the same
rotation as the cloud. The ready part of a chunk remains usable while the next chunk loads.

Run both exports with the stamped producer after the VRLOG closes.

```bash
velocity scene export --vrlog "$VRLOG" --out "$SCENES/stride-2/part-000" \
  --site marina-broderick --title 'Marina at Broderick' --export tracks --stride 2
velocity scene export --vrlog "$VRLOG" --out "$SCENES/stride-1/part-000" \
  --site marina-broderick --title 'Marina at Broderick' --export tracks --stride 1
```

Serve the stride-1 asset bundle on a local survey preview and use `?trail=hold` and
`?trail=linear` for the two full-rate arms. Use the stride-2 bundle for the decimated control.
Recording-bound review decisions apply to the original export. The new exports assign their own
local track IDs.

## Frozen inputs

| Item                | Value                                                                   |
| ------------------- | ----------------------------------------------------------------------- |
| Capture             | `20260902T1003_80858-12c_marina-broderick.pcapng`                       |
| Capture SHA-256     | `1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`      |
| Producer            | `v0.5.1-pre53`, `4ea7b0af661852cf66b4166e8bd82e10a82f8d7f` (PR #1427)   |
| Tuning file SHA-256 | `4d1908656b71bb3ac37e8c6a98fd4b6c8e442f1ff80697c374540636bf0da6d6`      |
| Replay              | Settled replay on recorded UDP port 2369, capture speed mode `analysis` |
| Local evidence      | `marina-option-a-1427` on the attached LiDAR volume                     |

The scene records observed returns and inferred poses in the sensor frame at capture time.
Box coordinates and extents use metres, speeds use metres per second, and headings use radians.
[Geometry data purpose](../../geometry-priors-data-purpose.md)

## Rotation and export checks

Both scene bundles resolve to VRLOG run `6f00dc2d-2eb4-4ff3-a06c-ee4c82d73128`. Its
`header.json` plus `index.bin` hash is
`e89dfd2ba0f8c3135cd122c5124cee35c8d04698707e9fa902590cf63f1573ef`.
The first rotation starts at capture time `1788368604602530330` ns. The replay API returned
configuration fingerprint `0cf5a46d7b9f`. The VRLOG tuning hash is
`sha256:74bd4288c9b820a47572d578a3836fb07259f01d9918d2467d01e7e1dfad8d2b`.

The comparison decoded all chunks and read the full VRLOG. It aligned exported frames to
the VRLOG by rotation ID and capture timestamp, and mapped each export-local ID back to its
recorded track ID. All shared track rows matched, including dimensions, speeds and coast
flags. The 901 foreground frames matched the stride-1 track rows and timestamps. All three
exports report the online `cv_kf_v1` estimator. The full scene spans 1,202.123505 s.

| Export                   | Rotations | Empty rotations | Tracks |    Rows | Chunks | Gzip frame bytes |
| ------------------------ | --------: | --------------: | -----: | ------: | -----: | ---------------: |
| Stride 2                 |     6,011 |              15 |  1,939 |  64,527 |     20 |        2,189,353 |
| Stride 1                 |    12,021 |              30 |  1,939 | 128,979 |     20 |        4,041,990 |
| Opening cloud and tracks |       901 |               0 |    146 |   9,525 |      9 |        5,217,620 |

The VRLOG also holds 41 background records. The rotation IDs run consecutively from 12,022
to 24,042. The median interval is 99.997 ms and the p99 is 100.903 ms. One interval is
158.796 ms and fails the 125 ms guard. The filter sidecar matches all rotations and their
128,979 track steps. It marks 99,919 observed steps, with the 29,060 remaining steps matching
the export coast flags. Recompressing the arms on shared chunk boundaries gave 3,781,327
and 2,055,828 bytes for stride 1 and stride 2, an 84% increase.

The published and regenerated backgrounds match on all 22,092 points, their units and
the sensor frame. The local scene bundles carry forward the published context geometry and
placement `gms:01M8W5Y49HY92RYPMT2V2EE57R` on that basis. The local Gerardus instance
offered a different placement. The prior placement check, recorded with the carried
geometry, scored 0.017 at the pose and 0.013 at the best tested displacement.

## Position reconstruction and visual timing

For the withheld-rotation screen, hold uses the preceding box centre and linear weights the
two retained endpoints by capture time. The screen requires the same eligible track in all
three samples. Its two native intervals total roughly 200 ms. The viewer interpolates
only within one native interval. Turn and competing-track windows come from the Marina
continuity audit. The low-speed passages are the first two cars screened from the new
export with at least six consecutive observed rows at or below 0.7 m/s, bracketed by
observations at or above 1.2 m/s. [Marina continuity audit](marina-broderick-track-continuity-audit.md#reviewed-splits-and-false-detections-for-future-tracker-runs)

| Window                               | Paired rows | Excluded rows | Hold p50 / p95 / p99 (m) | Linear p50 / p95 / p99 (m) |
| ------------------------------------ | ----------: | ------------: | ------------------------ | -------------------------- |
| Full survey                          |      45,904 |        18,548 | 0.341 / 1.124 / 1.295    | 0.026 / 0.160 / 0.440      |
| Turn, +16.22 to +36.62 s             |         999 |           515 | 0.567 / 1.172 / 1.411    | 0.034 / 0.240 / 0.587      |
| Competing tracks, +67.82 to +85.62 s |         567 |           162 | 0.483 / 1.254 / 1.396    | 0.029 / 0.161 / 0.422      |
| Limited support, +459 to +463 s      |          89 |           283 | 0.440 / 1.571 / 3.236    | 0.082 / 1.247 / 1.775      |
| Car `22`, +40.724 to +43.724 s       |          16 |             — | 0.040 / 0.262 / 0.262    | 0.010 / 0.027 / 0.027      |
| Car `29`, +44.624 to +50.625 s       |          30 |             — | 0.051 / 0.291 / 0.732    | 0.027 / 0.220 / 0.231      |

At +50 ms within each native bracket, 94,823 of 128,970 left-end rows qualified (73.5%).
The p95 remaining movement from the interpolated position to the right anchor was 0.566 m.
Across withheld rows, linear error exceeded hold on 2,012 pairs. The largest linear error
was 2.227 m at +457.124568 s on local track `iy`. Its recorded box length was 12.98 m,
18.42 m and 14.91 m across the three observations. At +457.324120 s the same track had a
linear error of 1.973 m against 1.626 m for hold. Those cases warrant checking cluster
membership and box fitting before attributing the jumps to vehicle motion.

The Chromium playback sample used the PR #1427 viewer with the opt-in patch. It started
at +24.25 s, ran each arm for about 2.6 s at 1× and
0.25×, and used the same fixed camera. Instrumentation timed successive position changes
submitted through actual box draw calls and their projected displacement in CSS pixels.
Browser frame callbacks measure main-thread scheduling separately. The sample used a
1,280 × 800 desktop viewport and a 390 × 844 emulated phone viewport on the same host.

| Viewport and arm at 1×          | First draw (ms) | Pose-change interval p95 / p99 (ms) | Screen step p95 (px) | Pose intervals > 50 ms |
| ------------------------------- | --------------: | ----------------------------------- | -------------------: | ---------------------: |
| Desktop, stride 2 hold          |           1,255 | 201.9 / 398.2                       |                 35.9 |              103 / 103 |
| Desktop, stride 1 hold          |           1,017 | 113.2 / 214.4                       |                 18.2 |              202 / 202 |
| Desktop, stride 1 linear        |           1,372 | 10.9 / 98.6                         |                  1.6 |             24 / 2,152 |
| Phone viewport, stride 2 hold   |             995 | 208.5 / 208.6                       |                 38.8 |                66 / 66 |
| Phone viewport, stride 1 hold   |           1,471 | 101.5 / 102.6                       |                 20.2 |              134 / 134 |
| Phone viewport, stride 1 linear |           1,031 | 10.3 / 11.2                         |                  1.8 |              9 / 1,515 |

At 0.25×, the linear arm's pose-change interval p95 was 11.2 ms on the desktop and
10.3 ms in the phone viewport. No main-thread callback interval exceeded 50 ms in either
viewport or speed during these samples. First-draw times are single local observations.
At a direct seek to +24.274085 s, all eight interpolated desktop boxes and all five in the
phone viewport returned to their recorded positions when the foreground cloud drew.
At +60.044069 s the viewer drew the same two box positions while the next chunk was
pending and after its request failed. Four visible boxes held their poses through the
158.796 ms capture gap at +843.423464 s. Playback wrapped to the opening. Reader and
renderer regressions also exercise part ends, ID and anchor changes, coasts, building masks,
and the trail tip at the recorded anchor.

## Decision

Keep linear motion opt-in. At Marina it reduced both the retained-frame stepping and the
withheld-position error, with a tail of pose intervals above 50 ms. A real handset and
compositor presentation timestamps remain open, as do physically timed positions between
rotations and source confirmation of manoeuvres, occlusions and stops. The low-speed
cases describe the tracker's estimates. The results support reviewing the largest extent jumps with cluster evidence and sampling the other
named survey windows before changing the published default.

## Replay Source controls

Open the Marina–Broderick survey with `?debug=true` and select **Source** beside **Layers**.
The chooser offers the published survey and the three comparison arms. A change keeps the
capture playhead. The comparison arms use their paired tracks and timelines with the survey's
measured street geometry. The foreground clip remains in the local evidence bundle.

The card shows the export stride, draws containing an interpolated box, dropped frames and
chunk errors. Dropped frames include rotations rejected by the exporter and indexed frames
in chunks the viewer could not read. Chunk errors count distinct unreadable chunks.
The counters describe the current page session.

## Interpolated ground ribbon and playback timing

This follow-up originally defaulted the Marina–Broderick Debug view to stride-1
interpolation at 1×. The standard survey opens with its published replay.

While the Debug replay is playing in a visible tab, 1× advances one second of capture time
per second on the browser's monotonic clock. Playback speed scales that interval. Time spent
paused or with the tab hidden is excluded. The playhead still accounts for the full elapsed
interval after a slow redraw.

The ground ribbon now extends to the interpolated box on each eligible draw, with a filled
end that follows the measured road surface. The trail fades over the trailing two seconds
of capture time. Missing rotations, explicit coasts and other interpolation guards still
break the ribbon. A line-only trail can still use a dashed tip between recorded positions.

A local Chromium run used the stride-1 export above, a 1,280 × 800 viewport, a fixed camera
and playback from +24.25 s. Each speed included a deliberate 425 ms main-thread stall.
Playhead drift is the difference between elapsed capture time and the browser's elapsed time
scaled by playback speed. Ribbon counts come from the rendered mesh buffers. The cap offset
is the largest horizontal distance from the filled end's centre to the grounded box centre.

| Speed | Elapsed browser time (s) | Elapsed capture time (s) | Playhead drift (ms) | Filled ends drawn between rotations | Most updates for one track in one interval | Maximum cap offset (m) |
| ----: | -----------------------: | -----------------------: | ------------------: | ----------------------------------: | -----------------------------------------: | ---------------------: |
|    1× |                   1.8387 |                   1.8387 |                 < 1 |                               1,833 |                                         12 |                  0.026 |
| 0.25× |                   1.8364 |                   0.4591 |                 < 1 |                               1,832 |                                         48 |                  0.050 |

The playhead held its position when paused. The counts describe the geometry submitted by
this browser run. The main-thread stall still interrupts drawing until the browser can
present again.

## Homepage default

The homepage uses the stride-1 export at 1× for both the replay and the track charts.
The four opening cars and the featured pedestrian retain their IDs. We matched 610
observed boxes for those five tracks across shared rotations by capture timestamp and
ground-plane box centre. The homepage also uses the reviewed handoffs and exclusions
after checking the corresponding boxes in the new export. The fragment paired with
track `3h` changed from `3f` to `3g`, and excluded detection `s` became `t`.
Both reviews are tied to the digests of their respective VRLOGs. Chart values are
calculated from the samples in the export the homepage plays.

## Recorded frames by default

The homepage and Marina–Broderick Debug now open at 1× on recorded stride-1 frames.
Boxes and trails update at the recorded rotation times. The playhead advances by elapsed
visible time, including time spent waiting for a slow redraw. Debug can switch to
**Stride 1 · interpolated frames** in the Source card beside Layers.
