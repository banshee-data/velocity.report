# LiDAR variable cadence and stop measurement plan

Make Velocity Report measure stationary dwell at the times the LiDAR actually
observes a road user. Start with manual spin-rate changes in Hesai Web Control
and use the resulting evidence to qualify both the report and a future Go
sensor client.

- **Status:** Proposed
- **Decisions:** [D-36 physical measurement qualification and layer ownership](../DECISIONS.md#d-36--physical-measurement-qualification-and-gerardusl7-boundary)
- **Layers:** L1–L5 ingest and tracking, L7 scene geometry, L8 behaviour, L9 status and reports, Go device control
- **Canonical:** [LiDAR pipeline ownership](../lidar/architecture/lidar-pipeline-reference.md)
- **Companion plans:** [State estimation](lidar-state-estimation-plan.md), [Behaviour analytics](lidar-behaviour-analytics-plan.md#811-stop-behaviour), [L7 scene](lidar-l7-scene-plan.md)

## Scope and current behaviour

The Pandar40P documents **600 and 1200 RPM** settings in Web Control. Treat
**9–21 Hz** as the proposed range of observed scan cadences to qualify. A scan
is a rotation, and many UDP packets contribute to it. Track packet arrival rate,
motor RPM ÷ 60, assembled scan cadence, and usable observations per vehicle as
distinct signals. Qualify the installed firmware and keep the accepted control
setpoints capability-driven. [Hesai Pandar40P manual, sections 3.1 and 4.2](https://www.hesaitech.com/wp-content/uploads/2025/04/Pandar40P_User_Manual_402-en-250410.pdf#page=66)

- The live and PCAP readers already decode tail RPM and feed it to L2. The
  builder uses an integer-millisecond expected period to help decide rotation
  boundaries and gates on azimuth coverage. Live forwards only positive RPM,
  so an invalid reading can leave the previous expectation in effect. Exercise
  this behaviour during spin-up, loss and recovery. [Live listener](../../internal/lidar/l1packets/network/listener.go#L214),
  [PCAP reader](../../internal/lidar/l1packets/network/pcap.go#L149),
  [frame boundary rules](../../internal/lidar/l2frames/frame_builder.go#L384),
  [RPM handling](../../internal/lidar/l2frames/frame_builder_cleanup.go#L260)
- The parser defaults to system time and PCAP can override it with capture
  time. The pipeline supplies frame start time to L5. L5 already has capture-time
  diagnostics, optional cluster measurement-time prediction and elapsed-time
  coasting limits. Other rules still depend on counts, and the seconds-based
  smoother uses a 20 Hz sizing assumption. [Timestamp selection](../../internal/lidar/l1packets/parse/extract.go#L474),
  [tracking call](../../internal/lidar/pipeline/tracking_pipeline.go#L1230),
  [tracker timing](../../internal/lidar/l5tracks/time_domain.go),
  [coasting and observation time](../../internal/lidar/l5tracks/tracking_config.go#L379),
  [smoother cap](../../internal/lidar/l5tracks/smoother.go#L94)
- L5's stationary clock serves the L3 dwell absorption policy. Its position
  drift rule and the track's elapsed stationary time are useful for background
  handling. L8 stop measurement needs observation support around both
  boundaries, a near-zero-speed definition and its own uncertainty. The
  behaviour plan already defines stop metrics and the final-estimate production
  gate. [Stationary clock](../../internal/lidar/l5tracks/stationary.go#L215),
  [dwell policy](../../internal/lidar/pipeline/dwell_policy.go),
  [stop behaviour](lidar-behaviour-analytics-plan.md#811-stop-behaviour)

## Review and release decision

**Approve the 0.5.3 evidence work.** The decision this release can support is whether
each approach has enough time, motion and line-position evidence to estimate minimum
speed and stationary duration. The local package names S-MET (joint result), S-OBS (observation audit) and S-REF
(reference admission) below preserve this plan’s handoff boundaries. Use the unified
backlog tags MET, CAP/EVID and REF for their specific deliverables under D-37.
Without that audit, a 20 Hz sensor can appear to give a precise stop time even when
the tracker misses every other scan. The three deliverables below are proposed P1
work within the physical evidence release. Public intersection reporting and Go
control writes have separate qualification paths.

| Review finding                                                                                                                                                                  | Likelihood / consequence                                  | Resolution and evidence required                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A per-frame minimum changes when the sample count changes. Taking a minimum selects downward noise excursions, while the norm of noisy velocity near zero can be biased upward. | High / a roll can look stopped or a stop can look rolling | Define ground speed as the norm of the road-plane velocity of one stable body reference. Recompute the minimum for each plausible whole trajectory in the same approach window. Report a supported minimum and the largest observation gap. A continuous minimum inside a gap needs a validated motion model. |
| Dwell boundaries and their uncertainty depend on which observations count as stationary.                                                                                        | High / falsely narrow error bars                          | Freeze epsilon, motion tolerance, hysteresis, maximum admissible gap and minimum support on development data. Check threshold membership with speed and displacement uncertainty. Mark ambiguous edges, split gaps and retain one-sided results. State which time bounds are conditional on continuity.       |
| The minimum over a whole queue can occur several vehicle lengths upstream of the sign.                                                                                          | High / correct speed attached to the wrong stop           | L7 supplies the directed lane, versioned line, region and crossing of the vehicle's front. L8 selects the qualifying episode by that rule, binds both metrics to the same approach ID and records which episode supplies dwell. Carry a distinct outcome for ambiguous geometry or identity.                  |
| Benchmarks and the reference probe can each have coarser sampling or a higher velocity floor than the event under test.                                                         | High / invalid accuracy or coverage claim                 | Reuse B1's analytic stop truth and split manifest. For each physical reference declare timing resolution, near-zero velocity bound, reference clock and line survey uncertainty. D-40's Kirkham cohort supports development. Short events beyond the reference's resolution stay unscored.                    |
| A replay throttle, stale RPM or a Pi queue can remove observations. Native 20 Hz can also reduce the returns on small or distant vehicles.                                      | Medium / apparent gain confined to easy tracks            | Reconcile rotations, processed frames and supported object observations. Measure native performance by range and support. Legacy recordings without sufficient timing provenance receive an explicit unavailable reason.                                                                                      |
| Operator commands and stored street evidence have different access and lifecycle requirements.                                                                                  | Medium / settings overwritten or location data exposed    | Keep hardware writes in a later device adapter with independent telemetry verification. Keep raw passes and surveyed geometry in their approved local stores. Use run-local identities and publish summary counts with the project privacy rules.                                                             |

The dependency most likely to delay physical scoring is an independently timed,
near-zero reference for a surveyed approach. The external-reference protocol already
specifies GNSS-locked native LiDAR acquisition time, a development-only site and
open receiver and survey decisions. Its probe logging floor of 10 Hz can itself
leave a 100 ms interval around a transition. Admit a physical event only when the
reference bounds can distinguish the alternatives being scored. An unresolved
reference still permits fixture validation. [Campaign protocol](lidar-external-reference-campaign-protocol.md),
[benchmark B1](lidar-driving-behaviour-benchmark-validation-plan.md#b1-reference-adapters-and-frozen-experimental-protocol-053),
[release decisions D-36, D-39 and D-40](../DECISIONS.md)

## 0.5.3 work spikes and acceptance

### Observation cadence audit

**S-OBS, medium.** Extend the existing capture statistics and L5 timing
diagnostics into a reproducible audit for a manually marked 600 → 1200 → 600 RPM
capture. Bind every segment to its source, capture window, clock and settings.
For the approach show packet loss or unknown, rotation interval, processed-scan
interval and the distribution and maximum of time between supported vehicle
observations. Compare point support, queue age and dropped frames on the Pi.
Exercise 9 and 21 Hz as observed limits in fixtures.

**Deliverable and exit.** A repeatable replay invocation, deterministic jitter,
duplicate, loss and clock-reset cases, and a concise capture-quality report.
Two analysis replay speeds over the same accepted evidence must yield identical
event timestamps and reasons. Dropping one 20 Hz observation at an edge must
widen that edge from 50 to 100 ms. Record native evidence availability by
setting and leave the native comparison pending for any missing capture.
S-MET consumes the per-approach timestamps and support mask.

### Stop reference and geometry admission

**S-REF, medium.** Extend B1's fixture and reference ledger with approach bounds,
directed line and frame version, front-face uncertainty, ground-speed truth,
stationary onset and release ranges, and distinct unknown-truth flags. Include
full stop, near-zero roll, brief stop between scans, queue stop followed by a
line stop, line crossing while moving, occlusion and a truncated episode.
Freeze the development and held-out assignments by site and object. Document
which rate, clock and near-zero limits each reference can resolve.

**Deliverable and exit.** A versioned stop-fixture manifest, a geometry and
reference admission checklist, and a frozen criteria record before held-out
scoring. The record names the epsilon and dwell detection floor, eligible
approach rule, numerical budgets for false stops, interval coverage and width,
and maximum indeterminate share. Choose thresholds on development evidence and
record unresolved budgets as such. Each accepted episode links to its directed
control line, time source and truth interval.
Missing survey, ambiguous line or insufficient reference resolution yields a
reason. S-MET consumes the admitted fixtures and reasons immediately.

### Paired minimum speed and dwell prototype

**S-MET, medium.** Build an offline L8 evaluator on B1 trajectories and the
audit's observation mask. Emit one record per eligible approach with run-local
approach and episode IDs, analysis window, supported minimum ground speed
(m/s) and its uncertainty method, near-zero threshold (m/s), contiguous dwell
bounds (s), line offset (m), coverage, classification or suppression reason,
and method, geometry and reference revisions. Keep filtered live estimates
labelled provisional. Use the existing L8 result contract for unavailable
values and one-sided bounds. A track that cannot be assigned to an approach
goes into the unassigned count. Legacy inputs must never default an absent
minimum or dwell to zero. [L8 result contract](../../internal/lidar/l8behaviour/result.go)

**Deliverable and exit.** A fixture-scored report with one example per outcome
and a count reconciliation. On a noiseless fixture with a 0.60 m/s constant
roll and a test epsilon of 0.20 m/s, recover 0.60 m/s minimum and zero
qualifying dwell. On the bracketed fixture below, recover the 0.45–0.65 s
timing bounds. A sub-scan stop can share exactly the same sampled positions
and velocities as a roll with a different between-scan path. Where both are
plausible, return indeterminate. Verify one-sided dwell on truncation, a
single scored approach for a queue-then-line stop, and suppression for an
unresolved ID split. Repeat at 9, 10, 20 and 21 Hz and with a mid-event rate
change. Account for every eligible approach as supported full stop, rolling,
no stop or indeterminate. Report speed and dwell availability separately so a
useful speed estimate survives a censored dwell.

**Handoff.** S-OBS and S-REF can start together. S-MET starts on analytic
fixtures, then joins the observation audit and reference manifest by version.
For 0.5.3 the review package is the audit, the admission ledger and the
fixture-scored prototype, each with failed cases and missing evidence visible.
The later B2–B5 work supplies perturbation tests, final-trajectory qualification,
metric propagation and held-out field validation. Compare both phases of
thinned 20 Hz data and interleaved native runs on all eligible approaches
before selecting a site default. The Go client can begin read-only discovery
independently. A verified spin-rate-only command and a bench fault test gate
operator writes. [Benchmark schedule](lidar-driving-behaviour-benchmark-validation-plan.md)

## Phase 1 Manual rate changes and data quality

1. **Observe the baseline on the Pi.** Extend existing packet and capture
   status with per-sensor interval quantiles and maxima, packet loss when
   sequence semantics permit, duplicate and late packet counts, socket and
   pipeline drops where measurable, per-scan coverage and points, timestamp
   provenance, clock discontinuities and time spent at each observed cadence.
   Also measure valid-observation intervals per track, especially near each
   stop line. Display nominal setting when known, tail RPM, assembled cadence
   and health separately. Reuse existing capture statistics and expose
   transition, degraded and recovered periods in status and recording metadata.
   [Existing capture statistics](../../internal/lidar/pcapsplit/capturestats.go)
2. **Record manual changes.** Log a timestamped marker with sensor identity,
   old and new settings, return mode, trigger mode, UDP sequence mode, FOV,
   firmware and clock status. Capture steady 600 → 1200 → 600 RPM passes on the
   same mount and enough traffic-free transition windows to measure settling.
   Automatically detect unmarked transitions from sustained RPM and rotation
   evidence. A single jittery arrival should only affect arrival diagnostics.
3. **Preserve measurement time end to end.** Carry acquisition time, timestamp
   source and quality, and host receive time where available. Qualify the
   sensor clock and its alignment to the independent reference. On fallback,
   freeze, reset or discontinuity, start a new clock segment or carry calibrated
   fallback timing uncertainty. Use PCAP timestamps for receive-time provenance
   and preserve sensor acquisition time on replay when qualified. Derive each
   object's measurement time from its contributing returns where supported.
   Replay speed and callback time govern delivery and diagnostics. Use capture
   time for prediction and elapsed-time metrics.
4. **Validate frame assembly and distinguish missing support.** Use azimuth
   progression and coverage as rotation evidence, and use plausible recent
   RPM and observed period for timeout and quality checks. Evaluate finer
   period arithmetic and per-rotation RPM summaries against transition
   captures before changing assembly. Where sequence is present and understood,
   use a bounded reorder window with explicit late and duplicate counters.
   Verify rollover, restart and configured sector behaviour. Count partial
   scans, sensor silence, dropped frames and unprocessed frames separately
   from observed empty detections. Preserve degraded segments in replay and
   expose them to tracking and L8. Apply this policy during warm-up and across
   both live and PCAP input.
5. **Audit rules with a nominal frame rate baked in.** Compare L3 warm-up,
   background update rates and long-stop absorption, L4 point-count and
   clustering thresholds, and L5 confirmation, miss counts, coasting, speed
   and heading history, smoother lag and buffer size. Use seconds for physical
   windows and retain sample-count or spatial-support minima where they
   express evidence. Verify every active time delta, including clamps and
   process noise, across 9–21 Hz and longer gaps. Size buffers for 21 Hz with a
   declared burst margin. Compare the ordinary replay throttle against an
   unthrottled analysis baseline and measure sustained Pi load, queue age and
   drops at native 20 Hz. [Replay throttle and unknown support](../../internal/lidar/pipeline/tracking_pipeline.go#L889)

**Exit evidence.** Capture files and status explain when the setpoint changed,
when usable scans settled, and where usable observations were absent. Identical
accepted evidence produces identical event times and quality flags across
replay speeds. A steady 10 Hz baseline retains its measurement behaviour, and
native 20 Hz has a documented throughput and loss budget on the field hardware.

## Phase 2 Dwell and stop reports

### Two measurements per approach

- **How close to stationary?** Report estimated minimum ground speed over a
  declared, sufficiently observed approach window, with an asymmetric
  uncertainty interval. Use a stable tracked body reference to test net
  displacement around the minimum with a range- and aspect-aware tolerance.
  Calibrate a practical near-zero speed threshold against true stops and slow
  rolls. Account for bias from choosing the minimum of a noisy, correlated
  series. An uncertainty interval overlapping the threshold or ambiguous
  displacement gives an indeterminate outcome when it could change the label.
- **For how long?** Report contiguous time within the near-zero definition,
  with start and end brackets, dwell bounds, and observed, inferred or censored
  support. Use elapsed time and a qualified trajectory with observation
  provenance. A hysteresis or persistence rule can confirm the event later,
  with its bounds anchored to the original transition evidence. Validate any
  interpolation against braking and restart references before using it to
  tighten estimates. Retain short candidates and their uncertainty so the
  confirmation rule's detection limit is measurable.

General stationary dwell can be computed wherever the same road user is
continuously supported. A stop-sign outcome also needs a versioned site frame,
lane and approach direction, a surveyed or qualified stop line, and the
vehicle's front-position uncertainty relative to that line. Choose the first
qualifying stop in the declared approach region and retain other episodes for
diagnostics. Queue stops upstream, creep-then-stop, stops beyond the line,
parking and multiple stop episodes need explicit attribution rules before the
approach is scored. Report **consistent with a full stop**, **rolling stop**,
**no stop observed with adequate coverage**, or **indeterminate**, with
minimum speed, dwell or its censoring status, and stop-line offset where
qualified. Define a slow-roll speed band above the stationary threshold.
Require positive evidence of continued motion in that band for a rolling
stop. A no-stop outcome is conditional on the declared limit for detectable
events. Report physical outcomes under the stated measurement definition and
keep jurisdictional interpretation separate. [Stop behaviour contract](lidar-behaviour-analytics-plan.md#811-stop-behaviour)

### Dwell bounds and error bars

For a supported single stop, let `a` be the last moving observation before
the stop, `b` the first stationary observation, `c` the last stationary
observation and `d` the first moving observation after it. Under the
continuous-episode assumption, onset lies in `[a, b]`, departure lies in
`[c, d]` and the timing-only duration range is
`[max(0, c − b), d − a]`. For example, observations at 12.00, 12.10,
12.55 and 12.65 s put dwell in **0.45–0.65 s** before timestamp, trajectory and
threshold uncertainty. A single stationary observation gives a zero lower
bound. A gap that could hide movement invalidates the continuity assumption
unless a separately validated inference supports it.

| Usable cadence | Ideal revisit | Sampling-only width of two-edge dwell bracket |
| -------------: | ------------: | --------------------------------------------: |
|           9 Hz |        111 ms |                                        222 ms |
|          10 Hz |        100 ms |                                        200 ms |
|          20 Hz |         50 ms |                                        100 ms |
|          21 Hz |         48 ms |                                         95 ms |

These widths assume one usable observation each scan and adjacent samples on
each edge. One missed 20 Hz observation makes that edge span about 100 ms.
Show actual edge gaps and yield after quality filtering. The 20 Hz sampling
advantage can be offset by fewer returns per scan, noisier body estimates,
fragmentation, or Pi backpressure. [Per-scan density at 10 and 20 Hz](../ui/visualiser/performance-investigation.md)

Propagate timing quality and correlated speed and body-position uncertainty
by recomputing the event on plausible **whole trajectories** once a calibrated
model is available. Keep observation bounds identified as bounds, and state
nominal coverage only for intervals whose coverage has been tested. If an
episode reaches the start or end of coverage, a rate change or a lost track,
emit a one-sided bound where justified or mark it indeterminate. Coasting and
background absorption supply no new stationary evidence. Use the existing L8
result uncertainty and suppression conventions. Persist enough source, clock,
geometry, support and method version information to reproduce the report.
[Result conventions](../../internal/lidar/l8behaviour/result.go)

For an intersection summary, show the outcomes over **all eligible approaches**
with counts for indeterminate cases and with dwell distributions accompanied
by counts of bounded, censored and suppressed episodes. Show statistical
uncertainty for the aggregate, accounting for site or time-block dependence
where relevant. The observed full-stop share and the share if all
indeterminate approaches were full stops give a transparent missing-evidence
range. Keep that range distinct from sampling confidence and from event-level
dwell bars. Avoid an exact dwell average over only completed episodes unless
its denominator and selection are shown.

### Qualification

Run three matched comparisons with the thresholds and acceptance budgets
written down before scoring.

| Comparison                                                                                                                                   | What it tests                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Analytic trajectories and packet fixtures with variable cadence, jitter, reordering, duplicates, burst loss, gaps and clock/rate transitions | Timing arithmetic, censoring and live/replay agreement under faults                 |
| Native 20 Hz captures replayed at their native cadence and thinned to approximately 10 Hz using both scan phases and original timestamps     | Sampling sensitivity on the same manoeuvres, retaining native 20 Hz point density   |
| Interleaved native 10/20/10 Hz captures of repeated runs with a synchronised independent reference                                           | Combined effect of sensor density, tracking, timing and field hardware at each rate |

Use controlled stops and rolls from the campaign probe where the independent
velocity and timing bounds resolve them, with a surveyed stop line. Record reference clock and near-zero uncertainty.
Include brief stops around 50–200 ms where the reference resolves them, slow
rolls near epsilon, ordinary and long stops, double stops, queue creep,
occlusion and degraded scans. Score held-out manoeuvres by setting, range,
aspect, point density and usable cadence. Report onset, departure and dwell
bias and absolute errors, interval width and empirical coverage, false
full-stop calls on rolls, missed short stops, indeterminate share,
fragmentation and Pi resource use. Adopt 20 Hz for a site only when it improves
the target stop measurements within the agreed false-stop, coverage,
indeterminate and resource budgets. Keep field reports provisional until the
existing final-estimate and uncertainty gates and the stop-specific reference
checks pass. [Behaviour plan production gates](lidar-behaviour-analytics-plan.md)

## Phase 3 Go sensor client

1. **Read-only first.** On the installed model and firmware verify the
   documented Web Control status/configuration contract, including identity,
   authentication, supported settings, persistence, and failure semantics.
   Check whether the vendor's PTC interface offers a supported spin-rate-only
   operation if the HTTP settings action writes a whole configuration. Hesai
   documents that Web Control's Settings Save applies the page's settings.
   Place a typed adapter in the Go server's device management boundary, with a
   separate lifecycle from UDP ingest. Expose configured setting, observed
   cadence and stale/unreachable status through Velocity Report. Use the
   configured sensor address and bounded polling and request deadlines.
   [Hesai Web Control settings](https://www.hesaitech.com/wp-content/uploads/2025/04/Pandar40P_User_Manual_402-en-250410.pdf#page=63)
2. **Add an explicit operator write.** Accept only the discovered and verified
   setpoints for the identified sensor. Serialise writes per sensor. Read
   current settings and report a conflict if they changed where the device
   supports checking. Keep the operation scoped to spin rate. If the only
   available web action requires a whole-settings submission, retain manual
   writes unless a firmware-specific contract protects concurrent changes and
   bench tests verify unrelated settings. Route writes through an authorised
   Velocity Report device command with audit history and a scoped destination.
3. **Verify application and recovery.** Track the previous, requested and
   read-back settings plus the transition interval. Report success after
   readback and independently stable on-wire RPM and usable scan cadence.
   After an ambiguous timeout, re-read and reconcile before any retry. Surface
   a mismatch, unreachable device or unverified application explicitly and
   give the operator a verified recovery path. Mark the acquisition interval
   using the same metadata as a manual change. On restart, rediscover current
   settings and resume passive observation. Keep manual Web Control available
   for recovery.
4. **Qualify on a bench sensor.** Exercise both change directions, unchanged
   requests, manual edits during a pending change, lost replies, reboots,
   unreachable devices, unexpected responses and unexpected firmware. Verify
   recovery, settings preservation, ingestion independence and audit
   completeness. Keep the pilot operator-driven. Consider scheduling or
   automatic control after the manual data and client pilot establish where
   each setpoint belongs.

## Adversarial review questions

### Manual monitoring and metrics

1. If RPM says 1200, assembled scans say 20 Hz, and the vehicle is only
   measured every 150 ms, which cadence and error bar appear in its report?
2. Can a packet burst, azimuth wrap with reordering, silent clock fallback, FOV
   change or replay throttle create a convincing but false stationary
   interval? Which fixture proves it cannot?
3. If observations disappear during a 10 → 20 Hz change or while a stationary
   vehicle is absorbed into the background, what evidence supports the dwell
   bound? What makes the episode indeterminate?
4. What is the shortest dwell that can be detected at each rate and at what
   false-full-stop and indeterminate rates? Can 20 Hz recover genuinely brief
   stops after the smoother's lag and evidence windows are applied?
5. Can a creeping vehicle satisfy the speed and displacement criteria? Does
   minimum-speed selection bias change with observation count? Does the
   reference resolve both zero motion and the threshold-crossing times?
6. Where does the site rule place a queued stop, park, double stop, stop after
   the line or an uncertain front face straddling the line? Can a track-ID
   change produce two scored approaches?
7. If 20 Hz yields narrower intervals only on easy, retained tracks, does the
   comparison still improve on a matched set of all eligible approaches?
   What are the minimum acceptable coverage, useful dwell resolution and Pi
   headroom before changing a site default?

### Go device control

1. Which model and firmware combinations have verified read and spin-rate-only
   write operations? What exact bench evidence shows that settings unrelated
   to spin rate survive each transition?
2. If a request times out after being applied, what distinguishes a lost reply,
   a firmware rejection and a motor that has yet to settle? When can the
   operator retry safely?
3. What happens when Web Control changes the setting during an app operation?
   Which conflicts can the firmware detect, and which require retaining a
   manual change workflow?
4. If readback reports 1200 RPM but packets stop or usable scans stay near
   10 Hz, which status and recovery path does the operator see?
5. Can the client stay within its request budget during control-network
   failures, establish the identity of the intended device after reboot, and
   keep sensor operations isolated from collection and replay?
6. What data survives app restart, who can change the setting, and can an
   operator reconstruct the intended setting, confirmed setting and degraded
   acquisition period from the audit record?
