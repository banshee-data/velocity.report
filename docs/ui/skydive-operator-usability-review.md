# Skydive operator usability review

A future time-boxed usability review of the Svelte LiDAR workspaces and VelocityVisualiser
(VV), using retained recordings and disposable review state. The goal is to measure the effort
of diagnosing and reviewing traffic evidence, especially recurring waits and navigation
friction, not to improve an algorithm or qualify a physical measurement during the session.

- **Status:** Proposed; not yet run. Requires Skydive access to both the browser and the
  native macOS app, an approved local review environment, and the retained fixtures below.
- **Scope:** One 90-minute operator session; extend to 120 minutes only for controlled
  repetitions. No implementation, fresh PCAP processing, production configuration change,
  field qualification, or publication.
- **Reference:** [Frontend design language](README.md),
  [Gerardus alignment pane](visualiser/gerardus-alignment.md),
  [local evidence storage](../platform/operations/local-evidence-storage.md).

## 1. Starting point and review scope

Use the following shipped capabilities on a pinned main build. Test draft features separately,
at their exact reviewed head if available. A draft that cannot be built or opened is a blocked
task, not an invitation to modify the app. Recheck the PR state and its head before the run;
the status and hashes below describe the preparation of this script, not a release promise.

| Surface                                  | Reference                                                                                                                                                                                                                                                                               | What the operator should be able to investigate                                                                                                                                                                                                                                     |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web: SLAM route debug, Citywide coverage | [#1497](https://github.com/banshee-data/velocity.report/pull/1497), [#1508](https://github.com/banshee-data/velocity.report/pull/1508), [Gerardus #256](https://github.com/banshee-data/gerardus/pull/256) (merged)                                                                     | Visit coverage, competing registrations, wall and kerb evidence, failed and conditional placements, and repeat observations. The exporter binds current tiles and an audit CSV separately; check that the tiles also match the audit's source geometry before using its pass flags. |
| Web: Captures, Review route              | [#1507](https://github.com/banshee-data/velocity.report/pull/1507) (draft, `2a5dc1ca`)                                                                                                                                                                                                  | Timeline, cloud and map, possible stops, per-leg anchor fit, withheld check and draft JSON. No verified geographic fit.                                                                                                                                                             |
| VV: Street Painter                       | [#1458](https://github.com/banshee-data/velocity.report/pull/1458), [Gerardus #252](https://github.com/banshee-data/gerardus/pull/252) (merged)                                                                                                                                         | Shared polyline edits, selection, move, extend, undo/redo and versioned kerb override. Existing lane and stop-zone editing remains. Kerb-to-kerb joins and street-centreline editing were outside this slice.                                                                       |
| VV: approach review                      | [#1493](https://github.com/banshee-data/velocity.report/pull/1493) (merged)                                                                                                                                                                                                             | Synthetic stop, rolling minimum, crosswalk-entry speeds and pedestrian encounters. Field-labelled inputs must be rejected in this pilot.                                                                                                                                            |
| VV: identity and split review            | [#1428](https://github.com/banshee-data/velocity.report/pull/1428), [#1501](https://github.com/banshee-data/velocity.report/pull/1501), [#1503](https://github.com/banshee-data/velocity.report/pull/1503), [#1509](https://github.com/banshee-data/velocity.report/pull/1509) (merged) | Source IDs, observed versus coasted support, paired replay and offline movement, competitor vetoes and shadow comparison.                                                                                                                                                           |
| VV: face-aware recovery                  | [#1511](https://github.com/banshee-data/velocity.report/pull/1511) (draft, `cac3d70a`)                                                                                                                                                                                                  | Leading/trailing face, centre and face prediction errors and withheld joins. Native batch and focused tests passed; interactive packaged Metal rendering remains unverified.                                                                                                        |

There are five tasks, not five separate environments. Where draft features need a different
build, pre-stage both versions and change only the build between matched attempts. Do not
compare a batch execution time on Arrow with interactive paint latency on Hydra.

## 2. Admission and fixture preparation

Prepare before starting the 90-minute clock. Record setup time separately.

- [ ] Confirm Skydive can operate a local browser and the packaged VV app on Hydra, see the
      viewport and Metal content, use menus and file pickers, and capture timings. If access is
      absent, record the affected steps as blocked; do not install permissions or work around
      access controls. If a viewport is inaccessible to automation but visible to a human, record
      it as an automation limitation until independently checked.
- [ ] Review [storage preflight and watchdog rules](../plans/platform-agent-storage-plan.md).
      Check free space and the existing hold before starting. Use the approved launcher and
      already retained local inputs. No new large checkout, heavy build, replay or unsafe cleanup.
      If a hold prevents a build or a fixture copy, block that task. Do not use another mount or
      change thresholds to bypass the hold.
- [ ] Record Git SHA and dirty state for web, VV, server and Gerardus; record the packaged
      app's displayed version/SHA or bundle digest if available, macOS/browser version, machine,
      viewport, display scale, network mode, cache state, selected source and review mode. Keep
      application version distinct from the recording's generator version.
- [ ] Start a local, authorised review configuration with an isolated browser profile and
      a disposable review store. Use a mock or isolated local Gerardus service with a recreated
      fixture and no route to authoritative Arrow writes. Confirm the displayed target before
      every edit and again after reconnect. Disable optional online imagery unless specifically
      authorised; no tracing from imagery outside the approved source.
- [ ] Create a private fixture manifest with recording/capture IDs, exact constituent file
      sizes and SHA-256 digests, replay/build/configuration/calibration fingerprints, geometry
      revisions, local review input digests, and the selected time ranges/track-pair IDs. Check
      the complete fixture set locally against its receipt. Do not infer identity from filenames,
      sizes, timestamps or location labels alone. Record checks outside the timed interaction;
      record any application identity-check wait inside the interaction.
- [ ] For edits, take a disposable baseline snapshot of the geometry and review journal.
      Capture the original source identity and immutable input digests before and after the
      session. Use a local draft/export only. If an operation cannot be isolated, stop before
      Save and mark that part blocked. Do not accept an actual registration, publish a survey,
      alter original captures, apply joins to raw tracks or change labels in an authoritative
      evidence store.

| Fixture                 | Source and expected preparation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Citywide coverage       | Use the private JSON exported by Gerardus #256 from the same audit CSV and archived tile receipt as the merged study. See [citywide review](city-view.md#private-intersection-coverage) and [intersection trial report](../lidar/operations/route-intersections-2026-12.md). Keep one weak visit and one strong-looking visit with known provenance. If the receipt is missing, allow navigation only and mark geometry unverified.                                                                                                                                                                                                                                                                                       |
| Six-part angled capture | Existing odometry and the six retained capture parts from the [draft route-anchor report](https://github.com/banshee-data/velocity.report/blob/2a5dc1ca506009436d75d17bb48424b87f5898e0/docs/lidar/operations/route-map-anchors-2026-12.md). The report records 14,509 accepted rotations and three legs; it records no saved real map anchors. Use disposable test anchors, not geographic truth.                                                                                                                                                                                                                                                                                                                        |
| Street Painter          | Select a local test-site fixture with a reference kerb, measured kerb negative control, editable lane, crossing and directed stop zone. Use a versioned, isolated copy or hand-authored synthetic geometry with known vertex order, dimensions and source. Never relabel a real survey as synthetic. The [alignment guide](visualiser/gerardus-alignment.md) and [crosswalk plan](../plans/lidar-visualiser-crosswalk-editing-plan.md) describe the workflows.                                                                                                                                                                                                                                                            |
| Approach review         | Pre-stage the synthetic table from the [native pilot guide](../lidar/operations/approach-review-pilot.md), bound to the saved test zone and crossing. Use its stop, rolling, left/clear, right/present, coasting and overlapping examples plus a separately mismatched table. The small synthetic fixture may be prepared using the guide if permitted; no raw replay is needed.                                                                                                                                                                                                                                                                                                                                          |
| Track review            | Full-rate retained Marina–Broderick replay and matching movement audits from the [Marina report](../lidar/operations/marina-intersection-movements.md) and [eleven-site study](../lidar/operations/passage-turn-comparison.md). Include the face-aware retained audits and recordings from [#1511's report](https://github.com/banshee-data/velocity.report/blob/cac3d70a49c32e77064016559c064748e51a9368/docs/lidar/operations/passage-turn-comparison.md#face-comparison-on-arrow-worker). Pin the exact run before using the short track IDs; a different replay may reuse an ID. Prefer development windows. Treat previously exposed validation/qualification recordings and correlated controls as diagnostic only. |

## 3. How to time each task

Start the task clock when the relevant screen is ready for the first action; separately measure
launch and initial connection. For each numbered task step, record wall-clock completion and,
where applicable, the time from input to first visible response and from input to first useful
paint or data (correct selection, readable values, point cloud or updated chart). Measure an
updated viewport, not merely an acknowledged click, request completion, or accessibility-tree
change. If response timing is inferred from screenshot polling, report its resolution and
uncertainty. Use monotonic elapsed time where available.

- **Cold:** first application launch or first opening of the fixture within the session.
  Record what is and is not cold; do not flush shared caches just to manufacture a cold test.
- **Warm:** navigate away and back or repeat the same comparable action once or twice.
  Do not change build, fixture size, sampling/window or network between matched repetitions.
- Record navigation clicks, keyboard actions, backtracks, retries, errors, dead clicks and
  unexpected context switches. Separate automated-runner/tool overhead from visible app wait
  where traces permit; mark unattributed time as unknown.
- Record periods with no useful progress, pending work indicators, freezes and cancellations.
  If a request is still pending, record its elapsed time and censored outcome, not a completed
  latency. At the task time box, move on and mark the blocked step instead of hanging.
- Where safe instrumentation already exists, retain browser network/render timings or
  native UI/log observations alongside wall time. Do not add telemetry or run speculative
  optimisation during this review.

Report attempted, completed, blocked, failed and not-attempted step counts, and completed
timing samples over attempted comparable operations. Give raw per-attempt values and median
or range only when the sample count supports it. Do not infer a population percentile from
two repeats.

## 4. Operator script (90 minutes)

### A. Web: registration triage and route fit (20 minutes)

**Preconditions:** the matching Citywide JSON, local geometry receipt, retained angled
capture, and #1507 draft build for the second half. Read-only navigation remains possible
on main if the draft is unavailable.

1. From `/app/lidar/slam`, open **Citywide coverage**. First load the pinned local review
   JSON; time until the map, visits and filter counts are useful. Filter for weak evidence,
   repeat visits, and the conditional start separately. Choose a weak visit and inspect
   the source, node, timestamp, both wall-grid searches, kerb result and candidate
   discrepancies. Repeat selection with a better-looking visit; record any needed
   cross-reference or unavailable jump to its actual capture. A repeated visit is not
   independent corroboration by itself.
2. At the weak visit, compare the displayed reference geometry with the archived audit
   receipt. An optional prepared negative fixture keeps street ID and name identical but
   uses coherently shifted current tiles. The marker should not inherit verified evidence
   from old geometry: require a digest binding or an explicit unverified outcome. If the
   application currently displays a pass without that binding, log an evidence defect and
   keep all dependent interpretation unqualified.
3. In **Captures**, open the six-part session via **Review route** or an amber motion
   period; inspect the cloud/map and timeline first. Time initial activity and preview,
   then return to the same timestamp with the same preview size. Compare 100 ms and
   one-second windows, recording the point cap/window and gaps. Inspect seams, a stable
   interval and a possible stop. Use a small prepared dropout fixture with several packet
   bursts separated by gaps inside the same seconds if available. Do not infer stationary
   motion from stable bins without continuous observation; note whether the interface
   makes within-second absence visible.
4. Select **Route & drift** and load the existing odometry, checking exact selected capture
   file digests against its manifest before interpreting the view. Where an isolated
   negative fixture exists, attempt metadata-matched foreign odometry (same time, size and
   file count, different digest). It must be rejected for qualified interpretation, or
   visibly labelled metadata-only/unverified. If the UI cannot establish byte identity,
   log this limitation and do not credit the apparent geographic fit.
5. Add two disposable controls on one continuous leg, inspect original and fitted
   trajectories, then mark an intermediate pick **Withhold for check**. Move that pick and
   verify the fitted path does not change from the withheld point (only its residual may
   change). Time each fit and the repeat; compare leg breaks, forward/reverse
   disagreement and displayed residuals. Do not fill missing legs or take a fitted
   control's own residual as independent localisation evidence. Export a route draft
   only; retain it for task E.

**Outcome:** a novice reviewer can identify weak evidence and recover its source context.
The route fit is explicitly unverified, its gaps are visible, the withheld control does not
influence fit, and neither a tile nor odometry identity mismatch can silently qualify the
result. If a gate fails, record the usability path and exact evidence defect separately.

### B. VV: geometry editing and the lane workflow (20 minutes)

**Preconditions:** packaged VV, isolated Gerardus target, pinned fixture and baseline
snapshot. Read the [Street Painter guide](visualiser/gerardus-alignment.md#paint-mode-the-street-painter).
No authoritative geometry or pose writes are permitted.

1. Load the recording; time first useful native scene, initial **Align** availability and
   opening Paint streets. Identify site, pose, reference revision and connection address.
   Select an open reference kerb (not a measured kerb); time the selection and overlay
   paint. Inspect the negative-control measured kerb to confirm it is not editable.
2. Select a line, move a vertex, move the whole line, extend using the available tool, and
   undo/redo. Record the shortest path and where selection or mode changes are necessary.
   Confirm vertex order, coordinates, z or source height and reference identity remain
   available. Where a capability is hidden, record the named precondition or absence;
   do not approximate an unsupported operation.
3. Select a directed travel lane, adjust a vertex, inspect direction and reverse it in
   the disposable copy, then undo. Inspect the traffic/lane review overlay and lane
   conformance controls where the chosen build exposes them. Record what is not yet
   implemented; do not mistake a planned feature for a defect in a shipped one.
4. Select or draw a crossing/stop-zone fixture, move and resize the default approach
   length, inspect direction, line and crossing separately, and undo the expansion.
   Do not assume that a polygon union or street-centreline tool has shipped. Check
   observed and operator-authored layers can be distinguished.
5. Save a named disposable draft or override, reopen it, and compare the saved geometry
   and metadata against the edit and baseline. Test undo/redo timing for a comparable
   repeat. If the app cannot isolate Save, do not use it; capture the preview only.

**Outcome:** repeatable edits and undo/redo preserve the intended geometry and provenance,
measured controls remain immutable, and save/reopen reproduces the disposable revision.
Report the time and action count for each common edit, including mode changes and waits.

### C. VV: approach metrics and diagnostic review (15 minutes)

**Preconditions:** the synthetic-only #1493 table, one matching saved test zone and a
mismatched negative table; no field scores.

1. In Street Painter, select the saved directed stop zone; choose **Open approach
   review…**, load the matching table and time first useful metrics. Identify capture,
   crossing/zone revision, movement and pedestrian-presence stratum.
2. Find a confirmed stop, a slow roll and a faster roll. Compare minimum speed inside the
   directed zone with first crosswalk-entry speed; a stop followed by acceleration must
   not be treated as a roll solely because entry speed is higher. Check dwell/observability
   and classified versus total counts alongside each value. For example, the pilot guide's
   left/clear stratum has one observable pass out of two and separate crossing-entry
   speeds. Use the guide's pinned fixture values rather than inventing new expected scores.
3. Find coasting, a missing/unknown actor or censored entry, the right/present overlap
   and short-PET cases. Observe whether unknowns, overlaps and denominators are explicit
   and whether the UI distinguishes censored occupancy from a measured sequential PET.
   Time transitions between strata and any required inspector/chart navigation.
4. Attempt the intentionally mismatched zone/revision table in the disposable fixture;
   expect rejection. Reload the correct table and verify the selection context.
   Do not attempt to enable field import or change the score.

**Outcome:** the reviewer can identify the metric and its observation context without
conflating speed at entry with stopping, zero with missing data, or a synthetic encounter
rate with field prevalence. Record whether source and denominator are available without
leaving the view.

### D. VV: native split, identity and shadow diagnostics (25 minutes)

**Preconditions:** retained full-rate VRLOGs, matching scene/audit data and pinned builds.
For face-specific controls use #1511 only when its exact draft implementation is available;
otherwise complete the baseline tasks and mark that subset blocked.

1. Load Marina, select **Compare → Split review**, scan A or open its movement audit.
   Time first usable queue and first paired native frame. Select a linked pair, a
   rejected pair and an unscreened case; use the shared timeline to inspect native
   return counts, observed points, coasted boxes, temporal gaps and competing identities.
   Inspect the existing **Identity Review** in Tracked Objects with a pinned and selected
   track. Time seeking, switching and drawing a point cloud separately where possible.
2. Compare A and B on the same recording and physical support, not just matching IDs or
   similar timestamps. Record source fingerprints and junction geometry; withhold the
   comparison if those differ. Inspect sampled source IDs, candidate rejection labels
   and competitor veto reasons. Inspect position, speed and following diagnostics where
   available, noting unsupported intervals rather than reading them as zero.
3. Using the exact #1511 retained evidence, inspect the three natural cases in the table
   below. Time navigating to each, previewing observed points, choosing centre/face
   comparison and locating forward/reverse errors, drift and rejected support. Do not
   select the answer from numeric summary alone: compare the actual visible points and
   face evidence. The callback or native batch tool is a preparation aid, not proof that
   the interactive Metal rendering works.
4. Preview a join and, only in a disposable Identity Review journal, save and undo one
   review decision. Confirm raw IDs, timestamps, observed/coasted support and original
   speed records remain unchanged. A shadow join adds no measurements or independently
   verified identity. Do not adopt tracker defaults or author a real track correction.

| Case on pinned replay | Pair        | Maximum centre and face prediction errors in draft report | Expected shadow decision to inspect                                          |
| --------------------- | ----------- | --------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Embarcadero–Bryant    | `5nk → 5nu` | 1.553 m; 0.215 m                                          | Proposed trailing-face continuation, outside junction core; movement unknown |
| Third–Folsom          | `292 → 297` | 1.518 m; insufficient alignment                           | Withheld                                                                     |
| Lombard–Laguna        | `2bs → 2by` | 1.800 m; 0.704 m                                          | Withheld, face error exceeds the 0.65 m study limit                          |

These reference numbers are from a shadow audit of retained, previously seen recordings.
They are a navigation aid and expected decision, not a field assertion. No additional
confirmed natural turns were recovered.

**Outcome:** the packaged native interface renders the same reviewed context as the retained
audit; an operator can see why a pair was withheld, find the relevant observed points,
preview reversible review actions and distinguish original identity from projected links.
Record any discrepancy between batch evidence and interactive presentation.

### E. Cross-surface draft and handoff (10 minutes)

**Preconditions:** disposable draft outputs from A, B and D; no writes to real survey data.

1. Reopen the route draft in the isolated Svelte profile and check selected recording,
   timestamp, anchors and withheld status. Switch to another recording, then return.
   Time switching and reopening; check that saved context does not leak between sessions.
2. Reopen the disposable Street Painter revision and VV identity journal in the matching
   app build. Confirm site, source/run, selected IDs, exact revisions and edits; note
   whether another operator can resume from a documented link, saved state or journal
   without reselecting everything by hand.
3. Compare immutable input digests and review-store baseline/after records. Retain a
   private receipt of changes in disposable state only. Keep or clean up only the
   disposable copy under the approved workflow; do not delete retained evidence.

**Outcome:** a second reviewer can resume the same source-bound work without accidental
acceptance or data loss. Record gaps in provenance and navigation separately from delays.

If the first 90 minutes leave capacity, use at most another 30 minutes to repeat the
slowest three successful actions under matched conditions and reproduce one blocked
case if permission or a fixture is already available. Do not expand the study into
implementation or rerun the full corpus.

## 5. Private run record and follow-up

Use the following fields for each attempt. Screenshots, local network traces and native
log snippets are optional supporting evidence stored outside Git, never automatically
uploaded. Record only what is necessary; redact local account details, access tokens,
private endpoint names and unrelated desktop content. Store the receipt and raw output
under the approved local evidence location, not in the checkout. Link only reviewed
summaries and provenance identifiers in a subsequent PR.

| Field               | Record                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Task and step       | A1–E3, operator intent, exact build/fixture and starting state                                                                               |
| Environment         | Browser/app/server revision, cache state, fixture size/window, timing method and resolution                                                  |
| Action sequence     | Control labels, inputs, click and key counts, backtracks, retries and context switches                                                       |
| Timing              | Input-to-response, input-to-useful-data/paint, whole step duration; censored duration if incomplete                                          |
| Outcome             | Complete, failed, blocked or not attempted; error/status text and whether the cause is observed or inferred                                  |
| Evidence gate       | Source identity, geometry/recording match, visibility/coverage and raw-write/persistence check; pass/fail/unknown independent of performance |
| Supporting evidence | Private screenshot/log reference, receipt hash, repeat count and denominator                                                                 |

The authored findings report should give the overall attempted/completed coverage and
the time spent in app waits versus interaction versus runner overhead, where attributable.
Show a short ranked list of recurring bottlenecks with exact steps and observed values.
Use frequency observed within the session, not an invented number of repeated surveys.
For a proposed optimisation, state the assumed recurrence and a conservative hypothetical
saving: repetitions per survey × seconds potentially removed; divide by 60 for minutes.
For example only, if 20 comparable actions could each remove 10 seconds, the upper
opportunity is 200 seconds per survey. This is not a measured improvement.

| Finding     | Reproduction and evidence                                             | Observed wait/actions (n/attempted)              | Frequency and potential saving                   | Impact and proposal                                                                                          |
| ----------- | --------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Placeholder | Build, case, exact steps, expected versus observed, private reference | Cold/warm individual samples; clicks and retries | Observed frequency; labelled estimate or unknown | Correctness blocker, task blocker, recurring slowdown, or polish; owner surface and suggested follow-up test |

Rank source/geometry mismatches, unintended writes, false precision and unrecoverable review
loss above speed improvements. Then rank task blockers and recurring waits by measurable
operator cost; distinguish missing functionality, ambiguous controls, app compute/paint,
network/service wait, and automation overhead. A visual pass is not a qualified registration,
field-validation result or proof of tracker correctness.

The handoff is a documentation PR proposing the highest-value improvements, with evidence and
limitations. Do not implement fixes, change the backlog's release order or merge product
changes as part of this run. The review is finished when each scripted task has a recorded
outcome, the source and disposable-write boundaries are accounted for, and the findings are
reproducible by another reviewer.
