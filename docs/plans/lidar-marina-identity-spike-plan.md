# Marina–Broderick tracker identity spike

Find the lowest measured passage error among a bounded set of tracker changes during one
24-hour investigation. The target is the Marina–Broderick capture. Deployment at other sites
requires a separate comparison.

- **Status:** Four association arms scored on the reserved Marina windows. [Haight–Divisadero pilot completed](../lidar/operations/marina-identity-spike.md#pilot-at-haight-and-divisadero)
- **Completed comparison:** [Student-t on shipped geometry and with containment across 18 development sites](../lidar/operations/student-t-development-sites-2026-12.md)
- **Evidence:** [Passage results and provenance](../lidar/operations/marina-identity-spike.md#reserved-comparison)
- **Labelling:** [Foreground proposal coverage and occlusion evidence](../lidar/operations/marina-identity-spike.md#foreground-labelling-baseline)

## Score a passage

A passage is one independently identified road user moving through the reviewed area. Include
stops, restarts, turns, bikes, pedestrians and unknown types. Count a passage once if it is
missed, assigned another user's ID, split into successive IDs, or carried by two concurrent IDs.
The primary rate is affected passages divided by adjudicable reference passages. Publish the
numerator and denominator, the four overlapping failure counts, unresolved passages, false
tracks per minute, false lane hops per 100 passages and observed coverage around stops.
Report absolute speed error in mph only on intervals with independently supported motion.

Choose evaluation windows by time before viewing candidate outputs. Keep whole encounters in one
partition, including their approach and departure. Treat already inspected examples as
development data. Sample ordinary time windows as well as the junction, declare coverage and
keep flagged discovery examples outside the rate estimate. Make two passes over points with
tracker identities hidden. Record uncertain ownership and have disputed cases independently
adjudicated. Preserve the reviewer identity for every decision. An AI-reviewed development
mask remains provisional until the reference review policy is met.

## Twenty-four hours

| Hours | Work                                                                                                                                                       | Evidence for the decision                                                                      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 0–2   | Pin packet, build, recording clock, tuning and lane revision. Repeat the baseline at native cadence.                                                       | Paired row counts, timing and a comparison of trajectory values after resolving run-local IDs. |
| 2–7   | Label complete passages from raw returns. Trace development jumps through foreground selection, clustering, assignment and box position.                   | Frozen reference, list of ambiguous cases and first failing stage.                             |
| 7–12  | Compare the current scorer, Gaussian likelihood and Student-t on identical detections. On a development subset manually select the best available cluster. | Number of failures recoverable by association alone and paired passage errors.                 |
| 12–17 | Implement one mechanism selected by the first-failure tally. Run it alone and with the best scorer.                                                        | Improvement attributable to the mechanism and its interaction with the scorer.                 |
| 17–21 | Freeze one candidate and run it and the control end to end, including tracker feedback into foreground selection. Score reserved windows once.             | Paired outcomes, uncertainty by encounter or time block, coverage and runtime.                 |
| 21–24 | Review regressions and every new false join. Summarise speed changes where independent evidence supports them.                                             | Best measured arm or inconclusive result, effect sizes and representative losses.              |

Use checked-in parameter sets. The unchanged control is
[weekend-following-baseline.json](../../config/experiments/weekend-following-baseline.json).
For the Gaussian comparison match the solid-body settings in the
[containment control](../../config/experiments/association-containment-control.json) and
[likelihood arm](../../config/experiments/association-likelihood.json).
The [Student-t arm](../../config/experiments/association-student-t.json) enables the existing
four-degree-of-freedom cost on the same control. Preserve all other settings and cite config fingerprints.

## Select the intervention

- If a weak cluster survives, try a second match to an established track with exclusive
  evidence of ownership. Require stronger support for a new identity.
- If two viable detections compete, log the change in rank from a bounded lane term. Check
  turns, real lane changes and users outside the covered corridor. Use independently frozen lane
  geometry and reproduce the baseline when the map supplies no evidence.
- If two bodies merge, keep both assignments plausible over a short replay window and score
  them when separate returns reappear. Record a miss where the points cannot support a split.
- If support vanishes during a stop, use the return-fate evaluator to distinguish background
  absorption from detector rejection. If ownership stays correct but position jumps, test a
  stable measurement anchor on those fixed identities.
- If a clean track expires and reappears after a gap, test a one-to-one offline endpoint link.
  Preserve the gap for speed and stop measurements.

Prefer the lower passage-error rate among arms that preserve coverage and avoid new harmful
false joins. Show paired wins and losses and an interval for the difference. If the available
labels cannot distinguish the arms, publish the uncertainty and retain the baseline.
Keep row-level data, point packs and review journals on the attached LiDAR volume.

See the [point annotation workflow](../lidar/operations/point-annotation-tool.md),
[likelihood benchmark](../lidar/operations/tracking-geometry-fixes-benchmark-2026-11.md),
[overlap-end study](../lidar/operations/overlap-end-default-cost-2026-11.md) and
[bounded association design](lidar-cluster-observation-log-and-async-tracking-plan.md).

## Reserved Marina evaluation windows

Reserve elapsed seconds [630, 690), [860, 920) and [1120, 1180) from the published recording
origin for within-site evaluation. These three minutes in the second half were selected
before reading any candidate results. Within each 200 s stratum beginning at 600, 800 and
1000 s, rank 30 s starts at offsets 0, 30, 60, 90, 120 and 150 by the ascending SHA-256
of `marina-identity-spike-v1/<start in decimal seconds>`. Exclude starts whose interval plus
15 s on each side touches the previously inspected 941–942 s event. Take the first two starts
in each stratum and combine adjacent intervals.

Use a 15 s context apron at either end for identity review. Assign each passage once by its
first observed entry into the 18 m radius junction review area centred at (6.16, 14.08) m
in the original recording frame during a scored window. Use the same area for every arm. Report occupants
already inside at the start and those still in view at the end as boundary cases. Extend
context where necessary and exclude any encounter shared with development. The full capture
has previously been screened for jumps. These windows estimate error for sampled periods at
this site. An untouched capture is needed for a transfer claim.
