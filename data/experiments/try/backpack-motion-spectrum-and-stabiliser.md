# Experiment: backpack motion spectrum and quasi-static stabiliser

Measure which wearer motion can be stabilised, then compare LiDAR-only and inertial processing
with acquisition timing qualified independently. The timing experiment includes cargo-bike loads.

- **Status:** Proposed
- **Layers:** L2 Frames, L3 Grid, L5 Tracks
- **Related plan:** [lidar-route-capture-plan.md](../../../docs/plans/lidar-route-capture-plan.md)
- **Comparison design:** [Single and concurrent LiDAR recordings](../../../docs/research/lidar-traffic-sensor-comparisons.md)
- **Timing design:** [portable-capture-timing.md](../../../docs/lidar/architecture/portable-capture-timing.md)

## Goal

Establish where re-rendering corrected points into the reference polar grid (option A in the
plan) remains useful during wearer motion. With one head, compare replays of the same traffic
and reserve static geometry for scoring. The inferred motion spectrum describes the estimator.
An independent reference is needed to establish true shake response. A later inertial comparison
has its own timing requirements.

## Hypothesis

Part one: a standing wearer's motion is dominated by yaw steps of a few degrees and sub-degree
pitch and roll sway, so most frames fall within what azimuth shifting and ring re-rendering can
correct.

Part two: with LiDAR-only keyframe stabilisation and the stability gate, a twenty-minute backpack
capture retains at least 80% of frames, reduces apparent motion on unused static surfaces and
reduces false foreground relative to replaying the same packets without stabilisation. Report
any loss of reviewed passes alongside these changes.

## Method

### One sensor first

1. Run the rigid-transform report on the five Van Ness files
   (`s2_sf_4_202609021427*` to `*144716`). Mark actual tripod nudges separately. On confirmed
   stable intervals, compare pose locked and estimated with identical foreground processing.
   Report false motion and per-pass changes on the same packets.
2. Record a rigid hold, a lift, a twenty-minute worn stop including ordinary sway, then a short
   walk and return. Keep the recording continuous and mark each transition independently.
   Re-register after the lift. Keep the final revisit out of the pose fit.
3. Reserve whole surfaces with several normal directions before fitting. Report apparent motion
   on those surfaces, false foreground, estimated pose spectra, step sizes and settle times.
   Report correspondence loss and rejected time. Score walking separately from the worn stop.
4. Replay the worn stop with stabilisation off, on with the gate off, and on with the gate on.
   Compare common retained intervals and complete recording coverage. Review gained and lost
   passes, fragmentation and changes in supported speed and gap estimates.
5. Use the earlier tripod archive only for separate site context. Report visibility, exposure,
   confirmed tracks per minute, settled-cell coverage at five and ten minutes, and p50 and p85
   over vehicle maximum speeds with sample sizes. Differences between visits combine traffic,
   sampling and mount changes. They cannot establish paired speed error.

### Timing qualification before an IMU comparison

Run the [six-step bench/field procedure][timing-procedure] before attributing a gain to inertial
deskew. This phase does not block the LiDAR-only motion survey.

| Test                                    | Saved evidence                                                                                                    | Proposed acceptance                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Known PPS/test edges and serial seconds | Reference analyser traces at MCU and LiDAR inputs, exact connector/firmware, UTC validity and PPS/message pairing | Correct second association, including midnight; measured edge-capture error within its allocation            |
| Clock mapping and point reconstruction  | Raw counters, held-out residuals, sample identities, decoder comparison for blocks and return modes               | Pacing/arrival changes do not change native point time; missed samples and wraps are detected                |
| Motion and sensor delay                 | Encoder-referenced multi-axis motion, ODR/filter settings, temperature, separate extrinsics                       | Acquisition-delay model validates on held-out motion; no unexplained phase residual assigned to clock offset |
| Loss/reacquisition and resets           | Independent 1/10/60 s GNSS, PPS, and serial outages; resets and injected timestamp jumps                          | Quality state/uncertainty changes, automatic rejection beyond budget, no fit across resets                   |
| Power and field load                    | Battery-side W/Wh, peaks, packet/FIFO loss, twenty-minute stand, walking and rough/smooth bike runs               | Add-on tested against 1 W reserve; enough measured pack runtime and no unreported loss                       |

Use the design's motion/range-dependent timing gate: the 100 µs combined residual is a prototype
target, not measured performance or a pass for every regime. Report median, p95, p99.9, maximum,
reference uncertainty, and rejected coverage. Inject ±0.1/0.5/1/5 ms offsets and 20 ppm drift into
the same recordings to show that the quality gate detects harmful timing errors. Compare shared
PPS, measured arrival alignment, and LiDAR-only variants without changing their source capture.
Test GNSS-free synthetic epoch acceptance separately before calling that mode viable.

## Inputs and setup

- Control capture: the Van Ness episode named above, on the S2 archive volume.
- Backpack capture: new, including the marked hold, worn stop and return walk above.
- Config: use a [checked-in parameter set per arm](../../../config/CONFIG.md#experiment-parameter-sets)
  and record its path and fingerprint in the report.
- Tooling: `velocity lidar pcap-split --dry-run --motion-json` for the timeline; the analysis-mode
  replay with `settle_before_recording`; `lidar-bench` for cost per frame.
- Environment: workstation replay; no live pipeline.

## Success criteria

- [ ] Part one: at least 80% of stand frames have pitch and roll within half a dense-band ring
      spacing of the reference; report residual yaw error after quantised azimuth shifting.
- [ ] Part two: frames retained at or above 80%.
- [ ] Part two: on common retained intervals, the median absolute held-out surface residual
      and the false foreground fraction on reviewed static returns both fall against the same
      recording without stabilisation. Report missing support, pass retention and fragmentation.
- [ ] Report the original 20% track-rate comparison and tripod bootstrap interval for p85 as
      contextual checks only. Neither can decide stabiliser acceptance across visits.
- [ ] No regression: the tripod control capture classifies as one static site with the stabiliser on.
- [ ] Stabiliser cost per frame recorded on the workstation and, once the Pi baseline lands, on the Pi.
- [ ] Before IMU claims: timing qualification passes for the stated range/motion/temperature envelope;
      uncertainty includes internal sensor delay as well as clock mapping.
- [ ] Timing failures reduce published coverage and are counted; they never become zero uncertainty.

## Risks and controls

| Risk                                                        | Control                                                                          |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Different traffic on the two days masks the comparison      | Use paired replays for decisions and reserve visits for context                  |
| The wearer's occlusion sector hides one approach            | Record the mask sector; compare only approaches visible to both runs             |
| Registration drifts where the corner lacks planar structure | Report residual over time; a drifting site is a finding, not an experiment fault |
| Settling consumes a quarter of the capture                  | Report coverage at five and ten minutes separately                               |

## Outputs

- Rigid-transform CSV per capture under the archive's analysis directory.
- Segment timeline JSON for the stabilised and unstabilised runs.
- Paired scorecard for the three replay variants and a separate tripod control summary.
- Decision note: option A or B for the grid and the remaining evidence gaps.
- Timing report: raw edge traces, firmware/configuration hashes, epoch/clock mappings, residuals,
  delay and extrinsic calibration, loss/reacquisition behaviour, and battery-side power.
- Separate backpack and bike acceptance envelopes, with timing rejection counts and retained coverage.

## Result

Fill after running.

## Next action

Use the paired scorecard to decide whether to refine the stabiliser or compare the world-frame
foreground model. Test the chosen thresholds on a separate recording.

[timing-procedure]: ../../../docs/lidar/architecture/portable-capture-timing.md#reproducible-qualification
