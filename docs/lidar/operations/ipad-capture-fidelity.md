# iPad capture fidelity

Three iPad recordings from 3 December 2026 were checked against the Mac Wireshark fixture
`kirk0.pcapng` and the separate `lidar_20Hz.pcapng` fixture. The audit asks whether the files
contain a continuous Pandar40P packet stream, whether the observed rotations agree with the
sensor clock, and whether the Mac perception pipeline can replay the files.

## Findings

| Capture           | Capture duration (s) | Valid packets / sequence span | Missing | Complete rotations |  Mean RPM | Mac L1–L6 frames |
| ----------------- | -------------------: | ----------------------------: | ------: | -----------------: | --------: | ---------------: |
| iPad 12:09        |               52.556 |               94,498 / 94,498 |       0 |                524 |   599.487 |              526 |
| iPad 12:50        |               18.660 |               33,652 / 33,652 |       0 |                185 |   599.512 |              187 |
| iPad 14:24        |               35.708 |               64,342 / 64,342 |       0 |                357 |   599.484 |              359 |
| Wireshark `kirk0` |               83.183 |             149,741 / 149,741 |       0 |                830 |   599.504 |              832 |
| `lidar_20Hz`      |               60.090 |              74,507 / 108,163 |  33,656 |              1,201 | 1,200.033 |            1,203 |

The three iPad recordings contained 192,492 numbered packets with zero sequence gaps,
duplicates, late packets, malformed payloads or backwards azimuth steps. Their largest
adjacent azimuth step was 0.21°, the same as `kirk0`. All five captures used 1,266-byte
numbered packets and return mode `0x38`. The Mac replay counted the two capture-edge
frames in addition to the complete wrap-to-wrap intervals.

| Capture           | Sensor rotation interval min–max (ms) | Capture rotation interval min–max (ms) | Largest capture packet interval (ms) | Capture packet intervals ≥10 ms |
| ----------------- | ------------------------------------: | -------------------------------------: | -----------------------------------: | ------------------------------: |
| iPad 12:09        |                        99.895–100.088 |                          4.786–407.718 |                              309.320 |                             223 |
| iPad 12:50        |                        99.882–100.117 |                         99.365–100.690 |                               26.570 |                              18 |
| iPad 14:24        |                        99.899–100.096 |                         83.036–100.682 |                               29.636 |                              37 |
| Wireshark `kirk0` |                        99.887–100.393 |                         96.655–103.186 |                                8.851 |                               0 |
| `lidar_20Hz`      |                         49.965–50.032 |                          48.637–51.419 |                               17.517 |                           1,202 |

The iPad's recorded receipt times were burstier than the Wireshark baseline, especially
at 12:09. All three sensor-clock packet streams held to 0.553–0.558 ms between adjacent
packets. An interval in the capture clock can therefore look like a stalled rotation
even when the intervening packets are present and the sensor clock is regular. Use
sensor timing for rotation-rate checks and retain capture timing for receipt jitter.

The 20 Hz fixture had exactly 1,202 runs of 28 missing sequence numbers, with the
adjacent azimuths rounding to 301° and 53° every time. That repeated missing sector is
visible even while the sensor still turns at 20 Hz. Treat this fixture as a check that
the audit finds gaps. Its capture alone cannot establish whether the sensor
configuration or the capture path omitted the sector.

## Method and limits

TShark 4.6.4 independently decoded the packet payloads on UDP destination port 2369.
Sequence spans account for late packets and duplicates and assume one continuous
sensor counter per UDP flow. They cover the first through last observed sequence;
they cannot measure loss before the first or after the last packet. Complete
rotations are intervals between successive forward raw block-azimuth wraps.
Rotation intervals use timestamps of the wrap-bearing packets. They are estimates
at packet resolution. `kirk0` has 32 records outside the selected UDP stream and
the 20 Hz fixture has 52. These are outside the sequence calculation.

The Mac L1–L6 benchmark ran the full profile with the checked-in tuning defaults
at source commit `d5eb4d046b30a5048694b02666711228a2360887`. Tuning fingerprint
`ab0c4035780d` came from `config/tuning.defaults.json`
(SHA-256 `9ad7377fa5d356ba5f9d8756d48721708071da3295702350c835110b38b41675`).
The benchmark processed the full captures on an Apple M1 Pro, with compact
summaries and no point-cloud output. Track counts compare different scenes and
do not measure recorder fidelity.

`kirk0` was captured by Dumpcap 4.4.9 on macOS on 5 December 2025. It is a
historical baseline. Attribution of any timestamp delay to the sensor, network,
adapter or recorder requires a simultaneous mirror on the same sensor stream,
matched by sequence and payload.

## Reproduction

```bash
velocity lidar pcap-analyse \
  --reference internal/lidar/perf/pcap/kirk0.pcapng \
  --pcap "$IPAD_CAPTURE_1" --pcap "$IPAD_CAPTURE_2" --pcap "$IPAD_CAPTURE_3" \
  --pcap internal/lidar/perf/pcap/lidar_20Hz.pcapng \
  --port 2369 --pipeline --config config/tuning.defaults.json --json
```

| Input basename                                                                   | SHA-256                                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `hesai-2026-12-03T200948Z-B05B5519.pcap`                                         | `4c67b8202573c4c5baf799b69d8d714c176b560dd7fad2a3f7c540ee9bbf90f7` |
| `hesai-2026-12-03T205019Z-7D378B05.pcap`                                         | `f18e8c2332749e3b0f211b35f620455debf2c7090e5695e9b10417bf4c04de38` |
| `hesai-2026-12-03T222443Z-ab201f11-572d-432c-bc7e-d932dd0d2d32-part-000001.pcap` | `4bb45b6a603c755ae2095880dc6aa8f6139dc9b77d0072a3dd36972dedea1511` |
| `kirk0.pcapng`                                                                   | `2864ebde38e736b496d33361e9bcdc9246aa5147459ec48aee0f8f11f1f58b9a` |
| `lidar_20Hz.pcapng`                                                              | `e85e04a85229355e4fec3d4f8b7c34f3a5de0f88963f8e145c028db739d56d06` |
