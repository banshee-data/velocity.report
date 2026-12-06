# Native 20 Hz LiDAR tracking qualification

Qualify acquisition, tracking and publication at 50 ms per rotation on the deployment hardware.

- **Canonical:** [LiDAR pipeline reference](../lidar/architecture/lidar-pipeline-reference.md).
- **Status:** Proposed, pending a consumer that requires fresh observations.
- **Related:** [Playback and Astera review](lidar-higher-rate-trails-plan.md), [20 Hz pipeline readiness](../research/lidar-20hz-readiness.md).

## Scope and work

**Disposition.** Defer hardware changes. A playback benefit alone gives no reason to change acquisition. For the decimated control, discard completed rotations before perception to test the effect on observations and identity. Decimating the final export measures retention only.

**Entry criterion.** The consumer requires independently observed motion above the current
rotation rate or A/B demonstrate that missing source information is the limiting factor.
The Pandar40P's native 20 Hz mode yields a rotation every 50 ms at roughly half the ideal
points per rotation of 10 Hz for the same return mode.

| Task                                   | Work and output                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1. Instrument the production path     | Measure packet loss and rotation completion, callback wait, L3–L6 service, successful L5 observations, VRLOG and publication drops, client lag and result age. Reconcile the counts under real concurrency. Keep capture timestamps and wall-clock service timings distinct.                                                                                                                                      |
| C2. Capture matched scenes             | Confirm full azimuth, return mode, sensor motor setting and timestamp-derived cadence. On the deployment hardware and storage, record repeated 10–20–10 runs with the same placement. Include distant and narrow objects, mixed traffic, rapid manoeuvres and occlusion, with independently timed motion references for physical claims.                                                                          |
| C3. Run paired arms                    | Compare native 10 Hz, native 20 Hz, and 20 Hz decimated by two as a diagnostic of temporal support at unchanged per-scan density. Preserve source IDs/times and record where decimation happens. Measure density, detection recall, successful match intervals, identity, false births, and motion/behaviour error. Run matched offline replays for repeatability and a thermal soak on the Pi for deployability. |
| C4. Audit time and evidence thresholds | Review hit/miss rules, coast growth and expiry, history lengths, heading EMA, background warm-up and snapshots, smoothing lag and coverage/occlusion denominators. Preserve durations in seconds where appropriate and retain independent-evidence counts where required. Requalify measurement covariance and L3/L4 thresholds for the sparser returns. Use real Δt for process covariance.                      |
| C5. Qualify and record a decision      | Freeze the device/configuration and workload. Use the existing audit's proposed 48 ms service target as a qualification arm. Agree separate p95/p99 age, loss, backlog and recovery limits. Report errors by range, class and occlusion, dropped opportunity counts and plausible failure modes. Stage any hardware rollout through a reversible test site.                                                       |

**Decision gate.** Adopt native 20 Hz only if the full production path meets the agreed loss,
latency and recovery limits and the matched physical comparison improves the target measurement
without unacceptable loss of distant-object coverage or identity. Tightening the configured
budget changes the pass threshold. The capacity and observation gains need measurements. The
historical sector-limited fixture cannot qualify sustained full-rotation operation.
