# A 20 Hz trail file from existing captures

Evaluate a derived trail stream on a fixed 50 ms grid for offline or latency-bounded consumers.

- **Canonical:** [Recording format](../../data/structures/VRLOG_FORMAT.md)
- **Status:** Proposed, pending a named downstream reader and its timing requirements.
- **Related:** [Playback and Astera review](lidar-higher-rate-trails-plan.md), [stop-measurement contract](lidar-variable-cadence-stop-measurement-plan.md).

## Scope and work

**Disposition.** Defer implementation until a consumer names the file reader and time contract.
For an offline prototype, anchor the grid to the part start, query at integer multiples of 50 ms, preserve original off-grid timestamps alongside it, and omit unsupported intervals or mark them unavailable.

**Entry criterion.** A consumer needs persisted 50 ms samples, reproducible cross-client output,
or a latency contract that browser interpolation cannot provide. Run this against full-rate
source data and keep one paired A export as the baseline.

| Task                                | Work and output                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1. Freeze the file contract        | Propose an opt-in trail stream with a declared grid epoch, a 50,000 µs interval, segment boundaries, source rotation/track keys, immutable anchor timestamps, reference-point and estimator IDs, availability, evidence support, and contributing anchor ages. Use integer capture time and never interpolate across part boundaries. Decide explicitly how irregular source anchors are represented beside the grid.                                                    |
| B2. Implement two offline arms      | Compare capture-time linear interpolation with fixed-assignment RTS smoothing and resampling over same-ID supported intervals. Use the recording's filter sidecar and count states that cannot be smoothed. Export the filter anchor as a distinct field or trajectory if RTS runs on that anchor. Use whole-track look-ahead only for completed files.                                                                                                                  |
| B3. Prototype live only if required | Compare bounded causal CV at each requested time with a fixed capture-time look-ahead arm. Use actual elapsed time for covariance propagation and expire stale output. Log result age, prediction horizon, missed deadlines, revisions and correction magnitude. Keep point clouds, track events and behaviour metrics bound to original capture times.                                                                                                                  |
| B4. Compare optional models         | Hold assignments fixed to isolate estimation. Compare CV, velocity initialisation if births dominate, and gated CA or CV/CA IMM candidates. Sweep jerk spectral density, coast acceleration decay and IMM mode dwell times in seconds. If assignment is the fault, make a separate replay comparison of Gaussian and Student-t costs starting at ν = 4 with a fixed hard gate. Score switches, clutter and real manoeuvre response before interpreting smoother quality. |
| B5. Integrate a reader and qualify  | Read both legacy and new data. Exercise unavailable points, timestamp alignment with original tracks and points, and revisions across chunks. Report support coverage, error by case/horizon, p95/p99 correction, generated file size, time to first chunk and peak decode memory.                                                                                                                                                                                       |

**Decision gate.** Every emitted sample resolves to its declared part, reference point and
support. Require zero synthetic bridges over declared gaps, zero changes to capture-bound metrics,
and error, coverage, age and deployment budget set with the first consumer before scoring.
Compare added complexity with linear interpolation using the same held-out windows. Physical
position or derivative claims need independently timed reference evidence.

Use the [Student-t refresh](../lidar/operations/student-t-survey-refresh.md) to select the current association baseline. Treat synthetic ticks as derived values throughout speed, dwell and following analyses.
