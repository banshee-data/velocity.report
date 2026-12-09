# Marina–Broderick shared-detection shadow replay

This development replay checks which baseline associations a proposed shared-detection guard
would withhold. The known case is the two intervals on homepage track `001b` where one cluster
spanned two prior footprints and the baseline box took the full cluster.

- **Related:** [Confirmed `001b` case](marina-broderick-track-continuity-audit.md#confirmed-shared-detection-on-homepage-track-001b) and [tracker update index](tracker-update-index.md)
- **Parameter set:** [marina-shared-detection-shadow.json](../../../config/experiments/marina-shared-detection-shadow.json)

## Method declared before replay

Replay the same Marina PCAP from the beginning, with background settling before recording and
online `cv_kf_v1` state. Compare to the [original full-rate homepage replay](marina-broderick-full-rate-trails.md#rotation-and-export-checks).
The only requested tuning change is the optional shadow block. The diagnostic reads the baseline
assignment just before any matched motion update and writes `shared_detections` in the filter
sidecar. It uses complete cluster membership and the last independent footprints of confirmed
tracks, projected to the capture instant using their last independently observed velocities.
For a flag, the cluster span must grow by at least 0.65 m along or across the assigned prior
footprint, and each prior must have at least eight returns and 8% of the cluster inside its
own footprint and outside the other. Use 0.35 m of footprint margin and at most 0.8 s of prior
age. Hold the diagnostic priors through flags for the owner and for a peer with no separate
assignment.

Compare native rotations 12299–12304 and 12311 against the preceding and following separated
frames. Report the number of these known merged rotations detected and missed, plus extra flags
in the `001b` passage and the other tracks implicated. For one spatial control, include nearby
owner or peer tracks whose published centre comes within 12 m of `001b` during its observed
lifetime. Also report the full replay's frame, cluster and flag denominators. Join capture clocks
and track creation sequences across the baseline and shadow sidecars. Verify that baseline
associations and state estimates reproduce at full rotation rate. A flag is a diagnostic
judgement, and the nearby cases require independent return-level labels before scoring precision.
