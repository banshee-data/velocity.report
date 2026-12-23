# Plan: compare LiDAR runs in the main visualiser

This proposal adds a read-only comparison mode to the macOS VelocityVisualiser. Reviewers can follow
the same traffic in two files, trace an output back to its recorded inputs and inspect changes in
the existing 3D view and replay timeline.

- **Status:** Native Overlap, exact geometry Diff and the first Delta variables implemented. The wider evidence browser remains planned.
- **Prototype:** [Run comparison mock-up source](../ui/design/lidar-run-comparison.html)
- **Related:** [Visualiser workflow audit](../ui/visualiser/workspace-ux-audit.md), [immutable run configs](../lidar/operations/immutable-run-config.md) and [tracker update index](../lidar/operations/tracker-update-index.md)

## Reviewing identity breaks

The [Marina split review](../lidar/operations/marina-intersection-movements.md#reviewing-splits-in-velocityvisualiser)
uses this browser and playhead to inspect offline link decisions, compare possible
successors and check whether a candidate run retains one observed ID. Reviewers can
export the evidence for a case or apply the same Swift scan to a recording in batch.
The [split shadow review](../lidar/operations/intersection-split-shadow.md)
shows how to compare a proposed chain with the original decision and check for
false joins using vehicles observed together.
The [competitor check](../lidar/operations/intersection-split-shadow.md#competitor-guard-on-five-additional-junctions)
adds a separate veto queue and tests whether accepted turns survive.
The [four-arm study](../lidar/operations/passage-turn-comparison.md) compares
body and curve proposals against the same recording and verifies sampled cuts
on native rotations. The [face comparison](../lidar/operations/passage-turn-comparison.md#face-comparison-on-arrow-worker)
uses the same viewer to compare the filter centre and a consistent end of the
published box across a break. The [partial visibility study](../lidar/operations/passage-turn-comparison.md#partial-visibility-on-five-fresh-surveys)
compares the extent of the measured returns across that break. Split review
shows return loss, changes in extent, motion errors and any nearby track that
vetoed a proposed link. The [Howard comparison](../lidar/operations/passage-turn-comparison.md#delayed-return-recovery-at-howard)
adds the time to the first recovered observation, both prediction errors for
each observation and the error in the step between them.

## Workspace

Use the existing main Metal view and playback controls as the comparison workspace. **Compare**
opens a single trailing browser beside the scene. The browser is resizable and collapsible, and
shares the right-hand slot with the track inspector. Switching browser tabs, resizing the browser
or hiding it preserves the scene camera, cursor, track selection and range. Keep the current
single-run workflow available outside Compare.

| Surface          | Contents and behaviour                                                                                                                                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main 3D view     | One camera and sensor/world frame. Select a paired trail or box, pick a change marker, or step through returns. Keep A and B encodings stable across tools.                                                                                               |
| Replay timeline  | One capture clock, one playhead and one selected interval. Show A/B availability lanes, the selected variable and an event lane. Clicking a change or dragging the range updates the same scene.                                                          |
| Trailing browser | Pin A and B from **Runs**, browse effective keys and values in **Config**, select a signal in **Variables**, or inspect **Stats** and the selected event. Browse and stage changes while the current pair continues playing. Apply a new pair atomically. |

At desktop width start with a 300–360 pt browser. Collapse it at narrow window widths, with an
explicit way to reopen it. Keep the timeline under the scene column so marks line up with its
horizontal extent. Preserve native transport keys, mouse picking, orbit and top views. Make
timeline events keyboard accessible and expose the selected track, event and numerical values to
VoiceOver.

## First native slice

Open A as a normal replay and choose **Compare** in the main toolbar. Select **Open B
Recording…** in the trailing browser and choose a local FrameBundle VRLOG folder. The browser
shows B's build, effective parameter fingerprint and per-rotation status. The existing
playback slider remains the common cursor. Amber dashed boxes and trails show B in the
main view and follow the existing Boxes and Trails toggles. The browser status follows the
same published rotation as the primary cursor, including while paused. Closing the comparison
browser restores the previous pane layout. Browsing or replacing B uses no playback command.

The current implementation uses a local read-only index and an independent chunk file for B.
It requires an exact capture timestamp and native rotation ID, compatible sensor and
coordinate frame, and a non-empty, matching ordered list of recorded packet keys. These
content keys verify the inputs at the displayed rotation even when the older VRLOG header
carries no whole-capture digest. Missing or ambiguous B rotations, absent keys and different
inputs withhold the overlay and show the reason.

The Marina control uses baseline VRLOG `6f00dc2d-2eb4-4ff3-a06c-ee4c82d73128` and shadow VRLOG
`f639f543-8326-4a15-8fb2-794a0efd66fa`. The reader matched the packet keys and reproduced the
same A and B box and trail vertices on 14 rotations. These cover both known merge intervals,
their neighbouring rotations and three controls elsewhere in the capture. At rotation
12301 the active gRPC replay supplied 181 packet keys and 16 tracks, matching the local file.
The full indexes agreed on all 12,062 entry keys, including 41 background snapshots.
With the Metal renderer attached, seeking to 12301 and stepping to 12302 and back kept the
playhead and browser on the same rotation and preserved A's replay epoch. The same steps in
the application window showed 0:27, 0:28 and 0:27 on its single replay timeline.
The [shadow replay report](../lidar/operations/marina-shared-detection-shadow.md) gives the
capture and producer provenance. Run the optional real-recording checks in `RunComparisonTests`
with `TEST_RUNNER_VELOCITY_MARINA_BASELINE_VRLOG` and
`TEST_RUNNER_VELOCITY_MARINA_SHADOW_VRLOG` set to the local directories. For the
seek-and-step test, set `TEST_RUNNER_VELOCITY_MARINA_PLAYBACK_API` and
`TEST_RUNNER_VELOCITY_MARINA_PLAYBACK_GRPC_PORT` to an isolated server with the
baseline registered. The test opens A there and follows it with the Metal renderer attached.

## Linked Overlap and Diff

In the right-hand browser, **Overlap** keeps A's ordinary rendering with dashed amber B
boxes and trails. **Diff** draws A-only segments in solid cyan, B-only segments in dashed
amber and shared segments in muted grey. The browser shows exact segment counts. Diff
compares finite box edges and recorded trail segments, including their multiplicity, after
exact input matching. Support-dependent dashes are applied in Overlap. Diff keeps the
recorded counts and honours A's track filters in the scene. Track IDs are local to each run. Segment equality establishes
geometric overlap at one instant. Track correspondence, support differences, tolerances
and numerical deltas still require separate tools. If either side lacks a track payload,
the current A scene remains visible and the browser names the missing output.

The strip under the existing transport shows the two recording spans and marks
shared-detection reports by capture time. Spans show the header bounds. The current
rotation status identifies exact coverage and gaps. Click a flag or use the previous and
next buttons to seek the existing playhead. If A has a gap at a flag timestamp, navigation
continues from the selected flag while playback shows the next A rotation. The app reads the local VRLOG filter sidecars
off the main thread. B uses the selected folder. For A, the app tries the active replay
path and offers **Open A Evidence…** if the original folder is elsewhere. The selected
folder's header digest must match the active replay. A missing row is unknown. A
one-sided report label requires coverage in both sidecars and exact capture alignment
at the current rotation.

The native tests indexed 12,021 timestamped sidecar rows per run. A recorded zero
reports and B recorded 255 reports across 248 timestamps. Diff found zero A-only
and zero B-only box and trail segments at all 14 checked rotations. The live baseline
replay and attached Metal renderer showed one B-only report at 12301 in the 001b
merge interval and two at 17389 in the long-vehicle false-flag case. Seeking between these
rotations and stepping forward and back preserved the active replay and shared cursor.
This comparison measures the recorded outputs at the tested instants. The
[shadow replay report](../lidar/operations/marina-shared-detection-shadow.md) explains
the return review and distinguishes the merge from the long-vehicle false flag.

Run `ComparisonDiffTests` alongside `RunComparisonTests` using the same local
environment variables. The fixtures cover changed and coincident segments, duplicated
geometry, missing track payloads, stale render state, and absent or truncated sidecars.

## Native Delta and Variables

Choose **Delta** in Compare, then choose an A track in the scene or the right-hand
Variables browser. B lists exact anchors within 5 m as pairing suggestions. A
reviewer chooses the B track even if there is only one suggestion. Multiple
suggestions stay unresolved until that choice. Track IDs remain scoped to their
recordings, and the link lives in the current comparison session.

The chart and Variables browser use the same metric selection and the existing
replay cursor. The first variables are along-path, cross-path and vertical
position, and along-path jitter. The selected values appear in metres and the
chart plots signed B − A with a zero line. **Swap A/B** reverses the calculation
and the scene vector while retaining the active replay clock. Clicking the chart seeks
that same clock. The read-only window covers the selected rotation
and up to eight native rotations on either side. **Centre window here** freezes
a new window for the same accepted pair. If A is remote, choose the corresponding
local VRLOG through **Open A Evidence…**. The local header and centre frame must
agree with the active replay.

Every sample uses the recorded 3D online trail anchor, matching capture packets
and the same anchor definition in both files. The path basis is the chord
between the first and last paired observed midpoints. Positive along-path points
in the travel direction, and positive cross-path points to its left. The axis
requires at least 0.25 m of horizontal travel. Vertical offsets use the recorded
anchor height. Jitter is the signed along-path residual from time-weighted linear
interpolation between the previous and next native rotations. It requires both
arms to have observed samples in all three rotations, with each interval at most
500 ms. Solid traces end at gaps and resume on the next valid group. RMS uses
the same valid jitter timestamps for both arms. The scene shows the A-to-B
position vector or the two along-path residuals for the selected variable.

### Marina validation cases

The tests use the original Marina recordings identified above. The 001b owner
window is centred on rotation 12301 and the long-vehicle window on rotation 17389.
Both windows use 17 observed anchor pairs for position and 15 valid pairs for
jitter. The two recorded arms have identical position and jitter values in those
windows. RMS along-path jitter is 0.444 m per arm for 001b and 0.799 m per arm
for the long vehicle.

At 12301, the two B candidates include the coasting peer 2.508 m from 001b.
The native replay requires the reviewer to choose a candidate before publishing
deltas. A second window paired to the coasting peer keeps rotations 12299–12304
unavailable, leaving seven valid jitter pairs. The owner track is absent from
both recordings at rotation 12221, immediately before its first observation.
Additional cases omit one B sample or a complete rotation from decoded test
inputs to verify both edges of a gap.

Reversing the actual file roles preserves the common path basis and zero
differences. A test offsets the decoded B anchors in memory to check nonzero
values. At the centre rotation it makes along-path, cross-path and vertical
position differences of +1.000, +0.300 and +0.200 m, and an along-path jitter
difference of +0.400 m. Reversing the roles flips all four signs. The native
gRPC test confirms that choosing a pair, reversing the display order and
stepping preserve the same replay clock and epoch.

Run `ComparisonDeltaTests` together with `RunComparisonTests` with the local
Marina environment variables above.

The [Marina track defect audit](../lidar/operations/marina-grandma-track-defect-audit.md)
uses the native Delta reader and a whole-window scanner to distinguish unchanged A/B
output from absolute jitter supported by recorded point evidence.

## Three linked comparison tools

The linked modes share the selected variable and capture time. Start with lateral position. Selecting a
variable changes the chart and inspector while keeping the same capture-time selection. Choosing a
different geometry anchor changes its location readout and delta arrows together.

| Mode    | In the 3D view                                                                                                                                                                | In the timeline                                                                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overlap | A solid baseline trail and B dashed candidate trail, boxes or common LiDAR context as toggled. Show coincident portions with a shared mark and leave either track selectable. | A and B values on a common axis in the same units. Keep visible gaps for missing observations and show which run has a frame.                                   |
| Diff    | Emphasise A-only, B-only or changed segments and boxes. De-emphasise matched unchanged geometry. Inspect the selected input or output and its provenance.                     | Highlight intervals with changed values above the selected tolerance, plus added or removed events and one-sided coverage. Click to seek or select an interval. |
| Delta   | Draw a vector from the selected A anchor to the B anchor at the same capture time. Show its length and labelled direction.                                                    | Plot signed B − A with a zero line and units. An unmatched frame, different value definition or unresolved correspondence has no delta.                         |

Use fixed A/B identities and distinct line styles. Colour is a second cue. Give uncertainty and
coasting encodings distinct from file identity and change magnitude. Make dense input returns
opt-in at the selected frame or short interval. Give the selected event and relevant tracks
priority over whole-scene overlays.

A reviewer should be able to:

1. Pin the Marina baseline as A and the recorded shadow arm as B. Open the confirmed 001b case.
   The new diagnostic appears in Diff. Matched output curves coincide and their numerical deltas
   are zero within their specified tolerance. The existing [shadow replay](../lidar/operations/marina-shared-detection-shadow.md)
   defines this control.
2. Select the merge marker, step one native rotation either way and toggle the input returns
   against the output box and trail. Open another highlighted window where one long vehicle
   produced several track hypotheses. Use the [Marina return audit PR](https://github.com/banshee-data/velocity.report/pull/1447)
   as the case list and distinguish its labels from the raw guard flags.
3. Inspect a candidate with a trail change, or a sparse scene export. Select a position delta, seek
   to its widest deviation and inspect the matched sample. In an export-only gap, the timeline
   explains which side lacks coverage and the delta is unavailable. Change the browser to Config
   while holding that scene position.

## Inputs, outputs and confidence

Keep the evidence chain visible at the cursor. Choose **Returns**, **L4 detection** and **L5 output**
as independently switchable layers where the recording supplies them. A scene export may carry only
published output. Any reconstructed cluster membership is marked with its method and source.

| Value or event      | What the reviewer should see                                                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recorded input      | Source domain, timestamp, cluster return count and measured or assigned centroid and extent when available. A missing frame, missing sidecar or unavailable measurement has a distinct state.                                                                 |
| Estimated output    | Track ID scoped to its run, filter pose and velocity, display anchor, box and trail. Indicate measured update, coast, drop or display interpolation. Show speed in mph with an explicit reference definition, such as state speed or bumper-referenced speed. |
| Numeric delta       | Signed B − A for comparable scalar values. For geometry, compare matching anchors in the same axes and frame. Derive vector length in metres. Preserve signed along-track and cross-track components when a common axis is defined.                           |
| Cluster merge       | One L4 cluster with possible returns from multiple objects. Show the supporting returns, contributing footprints and review outcome when available.                                                                                                           |
| Track join or split | An identity correspondence or a recorded tracker or repair operation across segments. Label source, direction and effective time. Give an inferred A/B join and an applied repair distinct marks.                                                             |
| Confidence          | Show correspondence strength and its evidence separately from filter covariance, classification score and human adjudication. Include metric names and units. A missing measure or incompatible version displays as unavailable.                              |

A cluster mean versus a filter position within one arm is a measurement residual at a declared
anchor. It answers a different question from a paired B − A trail delta. Show both when the
sidecar supplies compatible data. Leave missing input speed unavailable. Use footprint intersection
over union only with matching coordinate frames and geometry semantics. Label resampled data and
tie distribution summaries to their sample population and coverage.

## Variables for finding unstable tracks

Keep one metric selector in the timeline and mirror it in the Variables browser. Stats shows the
selected family at the cursor and summarises the selected variable over the brushed interval.
Speed is one available motion output. Start the comparison with lateral position so a reviewer can
see where the trajectory differs before asking why.

| Family     | Signals shown in the mock-up                                                                     | Interpretation                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Position   | Along-path, cross-path and vertical anchor position, and output box width                        | Show signed coordinate components in a common path frame. Draw A → B at the cursor and label the three-dimensional separation in metres. Separately report the box-width delta.                                    |
| Motion     | Along-path and cross-path jitter, lateral rate, state speed and heading step                     | Mark the local reference and residual in the scene. Use signed lateral displacement per second and wrapped heading changes. Separate sustained sideways motion from high-frequency residuals.                      |
| Clusters   | Assigned return count, lateral span, number of nearby clusters and exclusive peer support        | Inspect the source L4 footprint against the L5 output. For exclusive support, show eligible returns / assigned membership and use percentage points for a paired difference. Preserve absent sidecar observations. |
| Continuity | Track fragment count, unsupported-rotation gap, association residual and input member-count drop | Use changes to propose a split, bad join or reacquisition jump for review. Show each event and the supporting inputs. Treat a candidate as a review cue until the returns and adjacent scans establish ownership.  |

Project both arms onto the same directed reference path. Use a fixed origin and axis for a
straight segment. On curves, freeze the reference path for the selected interval and record its
source. Each synthetic jitter sample is the signed displacement from the line between its two
adjacent exact samples on that axis. A first implementation can use a declared short trend window
to reduce sensitivity to measurement noise. Show the window and sample requirements. Omit the
jitter value across a coast, gap, ambiguous link or missing exact neighbours. Report range RMS for
both arms over the same valid timestamp set, alongside the paired count. A low signed mean can
coexist with high jitter.

For splits and joins, keep both sides of the graph and show its one-to-many or many-to-one links
at the event. Block paired track deltas while a link is unresolved. Regional counts can still be
compared in the same spatial region and time window, with the region and population identified.
Make a missing track, a missing rotation and a recorded count of zero visually distinct. Store
units, threshold definitions and stage semantics with the variable being plotted. Treat a large
association residual or a sudden drop in cluster members as a candidate signal, with its
denominator, and keep those signals visible individually.

## Run and file contract

1. **Identify.** Reuse the existing run catalogue and grouping by capture or clip. Show filename,
   artifact type, run ID, capture fingerprint and interval, file or parent digest when available,
   build version and Git SHA, parameter and effective config hashes, coordinate frame and coverage.
   Group builds under a capture while keeping run and config instances separately selectable.
   Config diff shows changed effective keys first and exposes full values, units, default origins
   and missing keys. Stats support cursor, range and run scopes with counts and denominators.
2. **Align.** In the first slice, require a shared capture fingerprint and compatible coordinate
   frame. Join by capture timestamp and native rotation identity when both exist. Report time
   coverage, unpaired rotations and unavailable provenance. Support changed trim or output stride
   without stretching either clock. Preserve exact matching for decision evidence. A later nearest
   or interpolated display mode must show the tolerance, clock offset and sample distance. Keep
   unverifiable captures browseable with comparison disabled and an explanation. Cross-capture
   registration is a later design.
3. **Correspond.** On a reproducible replay allow an explicitly verified identity map. Across
   different trackers or versions, propose links using capture-time, spatial and sustained
   observation support. Track IDs, creation sequence and export indices alone are insufficient.
   Keep one-to-many and many-to-one candidates and expose ambiguous and unmatched segments.
   Require accepted or independently verified correspondence for quantitative paired deltas. Keep
   manual comparison links local to a review session and read-only with respect to recordings.
4. **Read.** Use the active A replay and an independent read-only B source indexed by capture
   time, with sidecars discovered by provenance. Reuse the run list, VRLOG index, trail and box
   geometry, and filter-record semantics. The current Runs loader replaces the active server
   replay and restarts the gRPC stream. Decide in the spike whether a bounded server-side indexed
   read or a local reader fits B best. Load a small timestamp window, cancel stale seeks and
   bound caches by time and memory. Keep required files on the attached evidence volume.

Share the selected time, pair, range and compatibility state across the scene, chart and browser.
The [native visualiser architecture](../ui/visualiser/architecture.md) and [track event timeline design](../ui/visualiser/track-event-timeline.md)
describe the rendering and transport split and an event lane proposal. Reuse the Inspector for
identity-review evidence and preserve the authority of existing labels. Recording inspection leaves
tracker repairs and tuning changes in their existing workflows.

## Mock-up and review gate

The mock-up uses a schematic point cloud and synthetic positions, widths and speeds. The 001b
rotations and long-vehicle review case use Marina evidence as navigation anchors. **Recorded
shadow** demonstrates unchanged outputs and added event evidence. **Trail candidate** and
**Sparse export** illustrate changed geometry and absent samples. Treat all other numeric
readouts as design fixtures.

Try these interactions before choosing a build slice:

- Pick a different B and move the common cursor. See whether A and B fit on a single camera and
  whether a missing B sample is apparent with the browser closed.
- Use Overlap, Diff and Delta on the selected track. Check whether shared geometry, one-sided
  changes and direction of change remain distinguishable.
- Jump between **Cluster merge**, **Long vehicle**, **Track join** and **Track split**. Step over an event with
  returns on and compare its evidence in Stats. Check that a candidate track join reads
  differently from a detection merge.
- Switch Config and Stats while scrubbing, collapse the browser and reopen it. Compare the
  docked view with the larger scene. Decide how much event detail belongs in the scene and
  which metrics deserve space in the compact timeline. Compare along jitter and lateral rate on the same interval, then inspect cluster support and fragment count.

After design approval:

| Slice                                | Exit evidence                                                                                                                                                                                                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Same-capture alignment and read path | Reopen exact frames from two local files without restarting A. Verify time and camera continuity with stride changes, missing coverage, invalid provenance and reversed A/B. Measure seek latency and memory on a representative recording before setting a budget.                         |
| Linked Overlap and Diff              | Compare exact A/B box edges and trail segments in the main renderer and show recording spans and diagnostic flags under the transport. Reproduce the Marina cluster-merge and long-vehicle flags at their recorded rotations. Exercise one-sided geometry, duplicates and missing evidence. |
| Delta and evidence browser           | Validate position and jitter in the native viewer. Extend Variables to lateral rate, width, speed and support, and add join and split evidence once the corresponding definitions are available.                                                                                            |
| Wider workflow                       | Add candidate matching, enriched sidecars or more file adapters once the comparison contract holds. Trial a capture beyond Marina and measure time to a defensible return-level finding with and without comparison.                                                                        |
