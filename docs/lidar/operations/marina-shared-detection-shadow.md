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

## What the guard flagged

| Scope                                               | Result                                                                                                                                                      |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Known merge on `001b` and `001k`                    | Seven of seven rotations. The guard flagged 12299–12304 and 12311.                                                                                          |
| First separation after the merge                    | Both tracks kept their baseline observations at 12305 and 12312. Neither separation was flagged.                                                            |
| 12 m around `001b`, over its 202 observed rotations | Seven flags, all the known `001b` and `001k` pair. No additional nearby track was flagged in this window.                                                   |
| All 12,021 analysed rotations                       | 248 flagged rotations, 251 distinct frame-local clusters and 255 owner–peer flags across 53 directed track pairs. The baseline applied 99,919 observations. |
| Peer also had a separate baseline assignment        | One of the 255 flags, outside the `001b` window. Those assignments can still carry useful independent evidence in a future enforcement design.              |

The first joined cluster held 292 returns. Of those, 238 lay inside only the assigned
track's projected footprint and 54 inside only `001k`'s. Across the six contiguous flagged
frames, the assigned track's independent prior stayed 2.61 m wide while the member spans
across its axis were 5.11–5.22 m. At rotation 12301, which supplied the displayed 1.65 mph
minimum, the 300 returns included 239 exclusive to `001b` and 60 exclusive to `001k`.
The later one-frame merge contained 347 returns, 268 and 79 exclusive to the two priors.
`001b` received every baseline assignment in these intervals and `001k` had no separate
assignment during them.

There was another width spike to 4.30 m at 25.424 s alongside the coasted `001j`. Its last
independent observation was at 24.224 s, outside the 0.8 s prior-age limit by then. The guard
produced no flag for that pair. This establishes the time bound of the diagnostic. The
ownership of the returns at that earlier width spike remains unresolved.

The replay matched the archive's 12,021 capture timestamps and all 128,979 filter steps.
Comparison used creation sequence in place of generated UUIDs. Observation IDs, prior and
posterior state, covariance, support and lifecycle records agreed after that remapping.
The effective configuration matched the archive apart from the shadow block. An independent
stride-one scene export also matched all 128,979 published track rows on geometry, kinematics,
classification and coast flags after accounting for export-local IDs. The flags leave the
baseline measurements in place, including the affected speed minimum.

The seven frames establish recall on the known development incident. The 0.8 s age limit
bounds how long an independent footprint can support a flag.

## Return-level review

Of the **244 other flagged clusters**, **111 joined returns from two distinct road users**,
**70 came from a single vehicle**, and **63 remained unresolved**. The 111 confirmed clusters
occurred in 35 review windows. Seven of those windows (15 clusters) involved two vehicles.
Most other confirmed clusters involved compact road users such as pedestrians and cyclists.

| Finding                                 | Review windows | Distinct flagged clusters | Owner–peer flags |
| --------------------------------------- | -------------: | ------------------------: | ---------------: |
| Two distinct road users                 |             35 |                       111 |              111 |
| One vehicle                             |             14 |                        70 |               74 |
| Unresolved                              |             20 |                        63 |               63 |
| **Total outside the known `001b` pair** |         **69** |                   **244** |          **248** |

Including the seven previously confirmed `001b` clusters gives 118 confirmed clusters out of
251 flagged across the capture. Within the 244 additional clusters, the confirmed count is
45.5%. Even if all 63 unresolved clusters were real merges, the count would be 174 of 244
(71.3%). These bounds describe this flagged set. The review used one development recording
and one reviewer. It supplies no estimate of recall beyond the known example, because
unflagged detections were outside the review.

### Review method

The unit of review was one L4 cluster in one native LiDAR rotation. Grouping flags by
unordered track pair with a gap of up to three rotations produced 71 windows, including the
two known `001b` windows. These windows organise the review. A road-user pair can appear in
several windows, and a cluster can appear in more than one pair. Four clusters in windows
40 and 41 each generated two flags and are counted once in the cluster column.

The review used foreground XYZ returns saved by the full-rate shadow VRLOG. The filter
sidecar and VRLOG were joined by capture timestamp. The recorded height-band and DBSCAN
settings reconstructed L4 membership. The review examined the flagged detections and up
to ten rotations on either side, covering 1,351 distinct rotations. I compared plan and
elevation views of the flagged cluster with the adjacent returns. Where the geometry was
ambiguous, I compared returns in fixed sensor coordinates and followed the observed motion
over longer track histories. Track IDs located the observations. A merge required two
coherent bodies distinguishable in the returns. A continuous single vehicle envelope across
neighbouring rotations supports the single-vehicle label. Sparse lobes, coasted boxes and
two track IDs alone leave ownership unresolved.

For 250 of 251 flagged clusters, the reconstruction matched the recorded return count and
the observation centroid within 0.006 mm. At native rotation 16653 (window 36), the recorded
cluster had 47 returns and the nearest reconstructed cluster had 39. The original membership
could not be established from the foreground recording, so this flag is unresolved. Plots,
the per-window labels and the reconstructed points are retained in the run's local
`return-review` directory. These are LiDAR-based adjudications without independent field
ground truth.

### Cases that affect enforcement

Window numbers below are chronological within this audit and include the two known windows
(2–3). They identify groups of repeated flags, so a long encounter does not count as several
independent examples.

| Finding                                    | Windows                                                 | Distinct clusters | Return evidence                                                                                                                                                                                  |
| ------------------------------------------ | ------------------------------------------------------- | ----------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Two vehicles                               | 1, 44, 56, 58, 62–64                                    |                15 | Separate vehicle outlines joined in one cluster. At 962.624 s the two outlines shared a 490-return cluster and separated again.                                                                  |
| Two upright bodies on the eastern sidewalk | 11–24                                                   |                47 | The returns showed two upright bodies about 1.4–1.5 m apart. One track pair, sequences 350 and 297, accounted for 39 of these clusters.                                                          |
| Other distinct road users                  | 25–26, 29–32, 45, 49–52, 57, 60–61                      |                49 | Compact bodies could be followed on distinct paths. The returns included overtakes and opposing motion.                                                                                          |
| One vehicle                                | 4, 6, 33, 37–38, 46–47, 65–68                           |                46 | Two track footprints covered different parts of the same moving outline. Before and after the flag, the returns followed the same flank or envelope.                                             |
| One long vehicle                           | 35, 40–41                                               |                24 | The returns formed a single long, tall envelope. The flagged spans reached about 8 m long and the height span exceeded 3 m. Windows 40 and 41 covered the same passage and shared four clusters. |
| Unresolved                                 | 5, 7–10, 27–28, 34, 36, 39, 42–43, 48, 53–55, 59, 69–71 |                63 | The returns were too sparse to separate ownership, a lobe could have belonged to fixed scene geometry, or the recorded membership could not be recovered.                                        |

Keep the guard in shadow mode. Withholding every flagged assignment would withhold 70
detections that the returns show belonged to a single vehicle, including long vehicles
with separate front and rear track hypotheses. At 536.724 s, for example, the flagged
366-return cluster spans 8.2 m and follows the same tall outline as the adjacent rotations.
Before an enforcement trial, test whether recent independent observations follow one
coherent vehicle envelope and use that evidence to rule out those flags. Carry the known `001b` merges, the single-vehicle cases,
and the sparse cases into validation on another capture. Measure what withholding does to
continuity and speed as well as how often the detector flags a true merge.

## Evidence and provenance

| Item                                | Frozen value                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Capture SHA-256                     | `1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`                                                              |
| Baseline                            | VRLOG `6f00dc2d-2eb4-4ff3-a06c-ee4c82d73128`, producer `4ea7b0af661852cf66b4166e8bd82e10a82f8d7f`                               |
| Shadow build                        | `0.5.1-pre53`, producer `4c30dc95bbc95702b814a31fe4197c27f7b81509`                                                              |
| Parameter file SHA-256              | `83a541aace5e73510004308ae9f797d95a5fef7b4d6818b6db7a46552366cac6`                                                              |
| Effective tuning hash               | `sha256:24e738befbb1828eade3f6a5dba656fe2377a507b2541c25919bac88b690fd7e`                                                       |
| VRLOG run                           | `f639f543-8326-4a15-8fb2-794a0efd66fa`                                                                                          |
| VRLOG header and seek-index SHA-256 | `26a91098a3ceb71c08d95d3c573a943577629b56f1ee907c067cb3cffa8496a6`                                                              |
| Filter record SHA-256               | `5790584d71a93c36cbbac6d19ae22cc1cdc352179e66a06a8ff607c03a9e23ea`                                                              |
| Admitted development receipt        | `a156ab4f-5edc-4d6e-9346-3b443bf9c4a7`, policy digest `sha256:0e88cc99edfff1f1bba6c82046b8f4367d71b3685fefad3656bc31e23ba10bc9` |
| Run-local cohort manifest SHA-256   | `4b40c8696d40ea43ddbe94ef83862358f2b198aa90be0f5d1028b4d996a516d6`                                                              |
| Local evidence directory            | `marina-shared-detection-shadow-20261209` on the attached LiDAR volume.                                                         |

The return-review label ledger has SHA-256
`c347f8f0f9198d656481fce14329cf8d17cba324b2eeb0bda94c4268ab978421`.

The first request was refused because the committed registry identified the earlier Marina
PCAP and lacked the full PCAPNG digest used by the homepage. The run-local manifest adds only
the verified full capture to Marina's existing development cohort. The second request was
admitted for development evaluation by the same API. The repository's [cohort manifest](../../../config/cohorts/cohort-manifest.json)
remains the parent policy, SHA-256 `7a707250e0097467bee77e3ef41d229322363a84dd22ae7a7fec300702b50db0`.
