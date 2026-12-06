# Higher-rate LiDAR trails for playback, export and capture

The current Pandar40P recordings complete roughly one rotation per 100 ms. The public scene
publisher retains every second rotation, giving roughly 200 ms between published frames. A
viewer or derived export can evaluate a trajectory every 50 ms. More frequent independent
measurements require changes upstream of the export.

- **Canonical:** [Playback spike report](../lidar/operations/higher-rate-trails-spike.md)
- **Status:** Option A screened on Columbus and run on Marina–Broderick. Playback remains opt-in pending device and source-evidence checks.
- **Companion plans:** [B. Fixed-grid trail export](lidar-20hz-trail-export-plan.md) and [C. Native capture qualification](lidar-native-20hz-tracking-plan.md).
- **Layers:** L2 rotations, L4 detections, L5 tracking, L9 recording and scene export, web playback.
- **Decision record:** [A spike results](../lidar/operations/higher-rate-trails-spike.md).
- **Marina test:** [Paired full-survey export and playback](../lidar/operations/marina-broderick-full-rate-trails.md).
- **Dependencies:** [Scene export](lidar-web-scene-export-plan.md), [state estimation](lidar-state-estimation-plan.md), [native 20 Hz audit](../research/lidar-20hz-readiness.md).

## Answers for Astera review

**1. Who needs 20 Hz, and what is acceptable?** Use recorded survey playback as the first
consumer. Its clock is the playhead in capture time. At 1×, the proposed review target is a
visible pose update at least every 50 ms during eligible motion, after assets are loaded.
Measure actual time between presented pose changes and long stalls on a desktop and phone.
A browser animation callback count alone cannot show that a new pose reached the screen.
For A, allow a future endpoint up to 125 ms from the preceding rotation, require exact recorded
pose at an anchor or visible foreground cloud, and hold when the bracket is unavailable.
These are proposed playback criteria. Product tolerances for physical error and live result age
remain open. Score visual error in screen pixels at fixed review views alongside metres and
coverage by track. The clip supplies no independent physical reference between rotations.

**2. Where is the 5 Hz limit?** Export retention explains it for the opening Columbus window.
The pre53 refresh and the earlier sampled publication both use stride two for the survey. In the earlier pair, the stride-one and stride-two publications share the same source fingerprint and start.
All 151 retained rotations match in timestamp and track contents, including a consistent
mapping between the two sets of export-local IDs. No fresh replay is needed to establish
that result. The original filter record or a replay remains necessary to locate per-object
misses at detection or association. Measure age since the last applied observation in capture
time and classify misses by stage. All 11,635 clip track rows omit measurement support.
[Paired-export review and failure cases](../lidar/operations/higher-rate-trails-spike.md#paired-export-and-outlier-review)

**3. Which point should move?** Keep the published box centre for the web box and its tip.
Use the recorded position only when both neighbouring rows use that fallback. Keep the filter
position as a separately identified trajectory for estimation. At 0.900 s the largest withheld
box-centre miss was 3.70 m, while the corresponding filter-position miss was 0.23 m. Estimated
width jumped to 9.11 m for one rotation. Review cluster membership and box fitting for this
event before changing process noise. The cause of the width jump is still unverified. An RTS
comparison in B must score each arm against the same reference point. The current smoothing
option changes the filter position and velocity. [Scene exporter](../../internal/scene/export.go)

**4. When should a trail stop, and where can the spike mislead?** Interpolate within one
part between consecutive source rotations only, using a unique ID, the same anchor, source
and revision, and a gap at most 125 ms. Refuse explicit coasts and masked crossings. A legacy
row without support permits a display estimate of unknown support. For B, encode that
uncertainty explicitly. Test both the moving tip and the historical line after the next frame
arrives. The history builder permits edges up to 500 ms between adjacent exported rows,
so a missing rotation can reappear as a joined historical line. Also delay a future chunk
while its preceding chunk is visible. The local prototype awaits look-ahead and can stall before returning
a usable current frame. Both need review before rollout. [Viewer](../../public_html/src/js/scene-player.js), [reader](../../public_html/src/js/scene-reader.js)

Use the known Lombard–Broderick turn at +109.807 s and Embarcadero–Broadway at +36.819 s
as regression cases. Freeze separate full-rate windows for a turn, stop, occlusion and
reacquisition at a different placement before scoring any new rule. Score heading wrap,
corner cutting, stop overshoot, box jitter, identity switches, and unsupported joins.
Record exclusions and errors per event and track, alongside pooled row quantiles. A lower
pooled p95 can coexist with a worse tail on a pedestrian or on one particular turn.
[Reviewed turn windows](../lidar/operations/published-scene-yaw-investigation.md)

**5. Which algorithms merit tuning?** Keep online CV for A. A rendering tick never advances
the filter's hit/miss counters or creates an observation. For B, begin with fixed assignments
and linear interpolation. Test velocity initialisation if errors concentrate in the first second.
Held-out standardised along-track residual RMS was 2.42 in the first second and 0.85 thereafter.
If errors persist during reviewed, supported manoeuvres, compare CV and offline CA or IMM on the
same filter anchor. Tune jerk noise, coast decay and mode dwell in seconds, with actual capture
intervals. Use the shipped Student-t association with the default geometry as the baseline for new replays.
On Marina, Student-t affected 1 of 41 labelled passages against 6 for the former scorer.
If assignments explain a residual, compare the shipped scorer against Gaussian and a lighter
Student-t tail at the same hard gate. Score switches, false births, and genuine manoeuvre response.
A change in export cadence alone supplies no reason to retune association.
[Motion evidence](../lidar/operations/gest1-second-segments-2026-11.md), [current association baseline](../lidar/operations/student-t-survey-refresh.md)

## A. Full-rate export and viewer interpolation

**Question.** How much visible stepping comes from retention, and does short-gap spatial
interpolation on full-rate data improve playback enough for the first consumer?

### Steps to execute

| Task                                   | Dependency | Work and output                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1. Freeze paired inputs               | None       | Completed the Columbus comparison using the published pair and an in-memory stride-two control. On the evidence host, select one closed analysis VRLOG with turns, stop–go and occlusion, and export the same rotation window at strides 2 and 1. Record recording hash, build/configuration, rotation range, absolute start, and chunk settings.                                                                                               |
| A2. Verify the source boundary         | A1         | Match shared frames by source rotation ID and timestamp. Compare the scene rows after resolving export-local IDs against VRLOG IDs. Instrument or read the filter record for matched/coasted support if the missing motion predates export. Count empty frames, gaps and surviving rotations.                                                                                                                                                   |
| A3. Add a reversible viewer experiment | None       | Compare held stride 1 with capture-time linear interpolation inside pairs of consecutive source rotations. Start with a 125 ms maximum interval. Require a unique matching track with a stable reference point, source and estimate revision. Refuse explicit coasts, building crossings and missing endpoints. Advance the box centre and trail tip together. Keep heading, dimensions, labels and analytics tied to the recorded frame.       |
| A4. Read the signal and its cost       | A1, A3     | Compare stride-2 hold, stride-1 hold and stride-1 linear over the same source times. Plot or report per-case anchor error from withholding alternate rows, the eligible fraction, endpoint snaps, and visible jumps and rests. Measure gzip size at the same chunk boundaries, first-frame time, cache/load stalls and main-thread frame intervals on a dense desktop and a mobile viewport.                                                    |
| A5. Review alignment and decide        | A2, A4     | Walk through straight travel, turns, stops, births/deaths, crossings and reacquisition. Check a direct seek, playback at 1× and 0.25×, chunk and part boundaries, loops, and a failed next-chunk fetch. With the foreground cloud visible, use the recorded pose at that cloud's time. Compare the cloud hidden and shown. Record whether stride 1 alone suffices, whether to adopt the opt-in viewer behaviour, or whether a consumer needs B. |

On a host with the original recording, use one stamped build and a shared start/count. This uses
the existing export CLI. Choose a window whose first rotation is present in both arms.

```bash
velocity scene export --vrlog "${SPIKE_VRLOG}" --out "${SPIKE_DIR}/stride-2" \
  --export tracks --stride 2 --start-frame "${SPIKE_START}" --frame-count "${SPIKE_COUNT}"
velocity scene export --vrlog "${SPIKE_VRLOG}" --out "${SPIKE_DIR}/stride-1" \
  --export tracks --stride 1 --start-frame "${SPIKE_START}" --frame-count "${SPIKE_COUNT}"
```

**Decision gate.** Require exact shared-frame parity apart from local IDs and export metadata,
zero synthetic joins on scripted discontinuities, unchanged recorded poses with the cloud
visible, and tail error measured on paired cases. A first screening target is a lower p95
withheld-anchor error than hold on each supported motion category. Review eligibility and p99
errors alongside it. Require no new sustained playback stalls against stride-1 hold on the
declared devices. Withholding estimates tests reconstruction agreement with the tracker.
Physical error needs an independent reference.

### Next engineering tasks

- [x] Port the opt-in comparison to the current player. Reuse its box anchor and ground pose, and honour replay fragment boundaries, review-mode visibility and trail speed rules.
- [x] Use the same gap rule for the moving tip and the completed history, and test a slow next chunk with a usable current frame.
- [ ] Review the two named historical outliers with source evidence. Select fresh cases by capture time and source hash on the current baseline.
- [ ] Run the device and held-out motion checks in A4–A5 before changing the published stride.
