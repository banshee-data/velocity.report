# Qualify LiDAR replay on iPhone

Keep the recorder independent while qualifying an offline perception target. This plan gives the four device runs, their desktop references and the decision to take afterwards.

- **Status:** App shell built. Physical iPhone parity and the extraction decision are pending.
- **Canonical:** [iOS product decision](../ui/ios-capture-and-perception.md) and [replay and packet contract](../lidar/architecture/mobile-replay-contract.md).

## What exists

The Swift [perception app](../../tools/ios-perception/README.md) builds for iPhone and iPad and performs read-only structural inspection. An experimental gomobile harness separately exercised the existing Go replay path on desktop and linked an unsigned iOS build. The production target has no engine dependency. Physical iPhone replay, peak footprint and live field performance remain open. Production signing and the p-Capture bundle ID cutover are tracked in the [distribution plan](../ui/ios-capture-and-perception.md#app-identities-and-distribution).

## Desktop comparison already observed

The question was whether equivalent packet streams in Wireshark PCAPNG and classic PCAP produce the same frame summary, and whether the engine bounds an input which never completes a rotation. Wireshark 4.6.4 produced both container forms from the same source records. The wrapper used the existing replay pipeline, UDP port 2369 and embedded default tuning, then reopened the VRLOG for the frame summary. Each process ran one case on an M1 Pro Mac. Values below are from the final rotation-bound runs. Footprint is the macOS process peak in decimal MB. It includes more than the Go heap.

| Input                                 | Format | Expected outcome                                     | Desktop peak | iPhone peak |
| ------------------------------------- | ------ | ---------------------------------------------------- | -----------: | ----------- |
| Kirk, records 1–64,000                | PCAP   | 63,984 filtered packets, 355 recorded rotations      |     760.3 MB | Pending     |
| Same Kirk stream                      | PCAPNG | Same counts and frame-summary digest                 |     762.7 MB | Pending     |
| 20 Hz partial sweep, records 1–25,000 | PCAP   | Partial sweep, 230.3° observed against 340° required |     202.0 MB | Pending     |
| Same partial stream                   | PCAPNG | Same diagnostic, no success manifest                 |     209.2 MB | Pending     |

In both full runs the engine read 356 frames. The recorded frames contained 55 cluster observations and 3,939 track observations in total. The timing-and-count digest was `3e1f66be8c882da061debea6f60f4a478920aeb8a752dda2d5fcca85e5340d6a`. It covers counts and frame timing. Geometry, track identity equivalence and sustained throughput require their own evidence. A single laptop run per format gives a reference point with no estimate of variance.

Before the spike added its 300,000-point pending-rotation cap, the partial PCAP reached about 4,909 MB. The guard bounds one unfinished assembly and stops the reader on overflow. Total process footprint still depends on the rest of the pipeline. The full cases used `GOMEMLIMIT=768MiB`. The partial cases used no heap target. Match settings **within each case** across hosts.

### Frozen inputs and provenance

Use the following file hashes on both platforms. Equivalent streams have different container bytes. Regenerate with the named Wireshark version and verify the hash before comparison.

| Case    | Source capture and inclusive record range | PCAP SHA-256                                                       | PCAPNG SHA-256                                                     |
| ------- | ----------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Full    | `kirk0.pcapng`, 1–64,000                  | `c1014322a0ead0f6389397ea71efa23680fc33d9fa71c8d84089e0cd8e030faa` | `d6d79206ee6e6652bbe37b6223a115b74fc7ff3975c42b5317b6e3495c6415e1` |
| Partial | `lidar_20Hz.pcapng`, 1–25,000             | `b3e28f82ec4fb94d3bec09c475d258fe001c67023eed71698f327dbb13659f17` | `b6b2679050d97ddc9a6fa4543d5a43c5006c826d3f6002a6c1e956fc3b916305` |

Spike base `f5872dc86b9a34350f67576ae83398e9d22a2de8` plus the experimental wrapper and rotation-guard changes. The base SHA alone is insufficient to rebuild those changes. Go 1.27.4, gomobile `v0.0.0-20261202152028-1141fba19917`, iOS offline libpcap `a999701dca5c873779281938baee6bc185a8d4dc`, Xcode 26.3 and iOS SDK 26.2 identify the spike toolchain. Desktop used host libpcap. The effective parameter hash was `ab0c4035780dcc678bc21b112890c1db6cdc9c802eb3d1ab5d0f8d442e872d08`. The directly attached LiDAR volume holds evidence run `pcapture-gomobile-spike-20261203-sgU6OMq7`, final series `rotation-bound-desktop`. Keep raw recordings and process logs on that volume.

## Device acceptance and work order

1. **Freeze the runner.** Use the approved existing harness development profile and a real supported iPhone with Developer Mode enabled. Record device model, OS, app, runner revision including the guard, tuning hash, Go/toolchain flags, port and instrumentation. Identify the actual engine revision on both hosts. If it differs from the historical run, rerun the desktop controls from the identical revision first.
2. **Agree the memory budget before looking at the device numbers.** Specify a peak physical-footprint ceiling and acceptable device class for full and partial jobs. A Go heap target and the desktop peaks do not establish iOS headroom. A ceiling awaiting agreement keeps the decision open.
3. **Run four independent launches on each host.** Extend the harness to select one fixture, including the failing cases, per clean process. Disable result reuse. Confirm file and tuning hashes. Record absolute peak process footprint, peak minus idle, elapsed time, measurement method, thermal state and terminal result. Prefer a lifetime high-water measurement; label sampled maxima and sampling interval if that is all the profiler exposes. Report each arm separately and repeat any ambiguous measurement.
4. **Compare behaviour.** For each full case require the same filtered packet count, capture time endpoints, frame counts, frame-summary digest and effective parameters across device, desktop and both encodings. Reopen the committed result. For both partial cases require a bounded stop, the partial-sweep diagnostic with coverage and threshold, no success manifest and no process termination. Compare the measured peaks against the agreed ceilings and cleanly start another job after failure. Investigate any delta before sign-off.
5. **Decide how little to change.** Record the four observed iPhone results, numerical deltas and limitations in an authored report linked here. If parity or memory fails, keep the app split and profile the existing path. If both pass and file replay meets product needs, wire the existing runner behind the job API. Propose a narrow packet-to-frame extraction only when a second adapter or a measured bottleneck justifies it.

After the four short-run comparisons, qualify a full five-minute file, a rotation split between files and the semantic web/Swift trail comparison before claiming field-session or trail parity. The [iPad scene replay design](../ui/ipad-scene-replay.md) specifies these comparisons and an independent viewer test using a desktop export.

Live preview, long-session thermals, release installed sizes and abrupt physical power loss are separate qualification questions. They do not block the file-inspection shell and cannot be inferred from a short replay.
