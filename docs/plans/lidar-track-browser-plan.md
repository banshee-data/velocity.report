# Browse car tracks from a speed distribution to a single rotation

An operator investigating an unexpectedly fast approach should be able to select the
survey, click a speed band, inspect the contributing car tracks and open the precise instant
of each peak. The same selection should produce the same figures in the export preview,
including a reason for every excluded track.

- **Status:** Proposed admin UI and API. All screens and values below are illustrative.
- **Canonical:** [UI design](../ui/DESIGN.md)
- **Depends on:** [Track calculation and release rules](lidar-track-projection-plan.md)
- **Evidence:** [Storage and export discrepancies](../lidar/operations/track-reconciliation-2026-12.md)
- **Related:** [Intersection visits](../lidar/operations/intersection-visits-2026-12.md), [lane review](lidar-survey-lane-review-completion-plan.md), [sensor comparisons](../research/lidar-traffic-sensor-comparisons.md)

## Keep the existing entry points

Extend [Runs](../../web/src/routes/lidar/runs/+page.svelte) and
[Tracks](../../web/src/routes/lidar/tracks/+page.svelte) in the local Svelte app.
Keep the shared scene player, frame lookup, labelling and VelocityVisualiser deep link.
Give live history a separate explicit mode. A failed VRLOG lookup leaves the selected
run and its summary in place with playback unavailable. Offer retry or diagnostics.
Never substitute tracks from other runs for a missing recording.

### Runs and recording health

```text
/app/lidar/runs                                      [Check selected] [Compare]
Place [All]    Capture dates [7 days]    Mode [Any]    Health [Needs attention]

    Survey / visit        Revision   Scored  Decoded   Saved / expected   State
[ ] Market · fixed        r3          12000    12000          924 / 924   Verified
[x] King · stopped        r1            600      600            9 /  10   Missing row
[ ] King · passing        r2            141      141            5 /   5   Local pose

King · stopped    Inspect differences    Open source    Preview index rebuild
```

Show job state, scored span, playback availability, agreement and spatial support separately.
A verified local track can have unknown lane assignment. A completed job can still need repair.
For each recording show sensor, source digest prefix, tuning and build, scoring and warm-up
times, track stage, active revision, dropped rotations, last verification and which metrics
are available. Expand a difference to show the source value, indexed value, public preview
value, owning definition and first affected instant. Distinguish missing, stale, expected
by policy, incompatible and unresolved.

Make checking read-only. A rebuild goes to a new generation with progress, cancellation and
a reviewable diff. Promotion is a separate authorised action. A rebuild cannot start a PCAP
replay, change a label or publish a survey. Replaying with a new configuration creates a new
run. Compare the two side by side, keeping each clock and population visible.

### Tracks and aggregate selection

```text
/app/lidar/tracks                     Survey  /  Visit  /  Approach  /  Track
[Cars] [Northbound] [Peak > 5 mph] [Fixed] [Verified]          [Save selection]
86 eligible of 124 tracks    38 excluded ▾    Visible 14m 32s   [Export preview]
Peak mph   p50 17.0   p85 25.4   p98 31.0   max 34.0

  5–10   ██████        12      Approach map      │ Track table · 25–30 mph
 10–15   ████████      16       ↑   ↑            │ ID    Peak     Seen    Support
 15–20   ████████████  24       │   │            │ 31    29.1     8.4s    7.9s
 20–25   ██████████    20   ────┼───┼────        │ 52    28.0     9.1s    9.1s
 25–30   ████           8 ◀     │   │            │ 18    27.6     6.2s    4.3s
 30–35   ███            6       ↑   ↑            │ 8 matches     [Open track]
```

Use a full-width workspace. The histogram and summary above it describe the base selection.
Highlighting a bin narrows the table and map. Show both counts and offer **Apply as filter**
to change the entire selection. Export the named selection only. Explicitly choose whether
to apply a highlighted subset. Never export only the loaded page. A track number is local
to its revision. Prefix it with a run alias in a multi-run result.

- Filter by site, survey, time of day and local date, deployment mode, approach, direction,
  lane, distance band, accepted revision, class, label, minimum matched count, duration,
  support, speed type and range, uncertainty, gaps and interaction type. Display defaults.
  Distinguish a final classification from a human label and a class at the cursor.
- Group by approach, date, time band or mode. Show counts, coverage and exclusions before
  rates or percentiles. Show a separate unassigned bucket. Do not pool incompatible methods,
  concurrent views, repeat analyses or moving and fixed exposure by default. For short
  visits show observed passage counts and visible seconds per line. Withhold extrapolated
  hourly flow and sparse percentiles according to the selected reporting policy.
- Keep the distinction between a list of software tracks and reconciled crossings. Show
  fragmented, split and merged candidates and any excluded duplicates. A reviewed linkage
  has its own revision. Never infer a vehicle identity across visits.
- Sort on the column named in the control. Provide distinct **Peak**, **Mean** and **At
  cursor** labels. Keep the selected row when changing pages, restore scroll on Back and
  show when a filter removes it. Expose counts and units to screen readers. Supply table
  alternatives for charts, keyboard filter and seek controls, focus restoration and text
  for every status. On narrow screens stack selection, list and detail in that order.

### Track inspector

```text
King · stopped   r1   Track 31   car   online centre   [Previous] [Next] [Open in VV]
Local metres / street map              Peak 29.1 mph       [Seek peak]
    vehicle box and velocity arrow     Matched 79          Predicted 5
    recent trail and visible sector    Road position        Approach N
    leader and bumper support          Gap 12.4 m           Net gap 1.1 s
[<] [Play] [>]  04.200 s    ━━━━━━━●━━━━   ━━━━━━━        [Show gaps]
Speed     ──────────╱╲───       ──────    Observation gap
Distance  ───────╲───────       ──────    [Evidence] [Labels] [Provenance]
```

Drive map, chart, selected neighbour, frame and cursor from one acquisition instant.
Distinguish measurement time from rotation time. Step by source ordinal even across tied
timestamps. A chart bucket returns the exact event pointer. Do not snap a missing peak
to the closest display frame. Fetch the native sample for the inspector. Keep visible
breaks for missing returns and predictions, and suppress direction at unresolved speed.
Offer local metres whenever placement fails. Street placement and support for lane claims
need independent checks. An earlier visit can contribute static geometry only.

## Track features and their limits

Each value links to its calculation version, units, evidence, coverage and reason for missingness.
These groups are proposed UI fields. The [calculation plan](lidar-track-projection-plan.md)
owns how the values are computed. The [behaviour plan](lidar-behaviour-analytics-plan.md)
owns interaction definitions.

| Group              | Browse or sort by                                                                                   | Inspect at the cursor                                                       | Suppression or warning                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Passage            | Source, class, confidence, start, end, span, length travelled, matched frames and supported seconds | Frame, measurement time, position and uncertainty                           | First or last sample clipped, prediction, ID break, unknown class                                                                 |
| Motion             | Peak and time, mean with weighting named, approach speed, time stopped                              | Velocity components, scalar speed, estimator and reference point            | Poor pose, unsupported measurement, clock discontinuity, mixed estimators                                                         |
| Shape and tracking | Supported dimensions, heading stability, longest gap, closed occlusions, split and merge flags      | Observed points or faces, fitted box, residual, prediction state            | A visible face alone cannot establish full extent. A retired prediction cannot establish a stop                                   |
| Following          | Eligible seconds, minimum positive gap and time, closing exposure, leader changes                   | Leader rear, follower front, same-path distance, relative speed and support | No leader, ambiguous path, hidden endpoints, speed floor or coasting. Distinguish distance from net time gap                      |
| Platoons           | Line crossings, headways, complete and partial group sizes, duration, neighbour retention           | Speed spread and spacing change on jointly observed seconds                 | Require both boundary gaps for a complete group. Separate arrivals from queue discharge                                           |
| Lateral motion     | Path variation, reviewed transitions and changes in surrounding gaps                                | Lateral position with uncertainty and the lane boundaries used              | Without lane evidence show path variation only. Exclude turns, merges, pose jumps and clipped transitions from weaving candidates |

Launch with passage, speed, dimensions, coverage and existing labels where available.
Add following only on qualified paired evidence. Treat platoons, lateral movement and
acceleration as research views until independently assessed. Never infer intent.
Speed percentiles belong to a population of track maxima. A single car has no p85.

## One query for table, chart and export

These are proposed operations below the existing local LiDAR API. Keep existing URLs working.
Reuse the existing server's access checks and safe directories. Clients submit IDs and typed
filters, never SQL or file paths. Bound ranges, page sizes and chart resolution server-side.

| Operation        | Proposed contract                                                                                                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create selection | `POST /api/lidar/track-selections` validates an allow-listed filter, normalises units, resolves accepted revisions and overlap, and returns a selection ID, semantic digest, counts, exclusions, available fields and coverage                    |
| Browse           | `GET /api/lidar/track-selections/{id}/tracks` returns a cursor page, stable row keys and a next cursor. The sibling `summary` returns the histogram, statistics and grouped counts for the complete selection                                     |
| Inspect          | Extend `GET /api/lidar/runs/{run}/tracks/{track}` with a pinned revision. A bounded `samples` subresource accepts ordinal or time range and returns points, support, discontinuities and exact event anchors. Reuse the scene and frame endpoints |
| Check            | A run-scoped reconciliation job returns progress and counts by reason. Only the local review API can fetch private mismatched keys or request a shadow rebuild                                                                                    |
| Preview          | A selection-scoped preview resolves the release policy and lists included fields, suppressed cells, ID remapping and differences from the last receipt. An explicit export pins that same revision and digest                                     |

Example selection request for a fixed survey, with illustrative private identifiers.

```json
{
  "runs": [{ "run_id": "example", "revision": "r3" }],
  "mode": "fixed",
  "class_policy": "final_car",
  "metric": "observed_centre_peak_v1",
  "population": "survey_cars_above_5_mph",
  "approach": "northbound",
  "start_ns": "1800000000000000000",
  "end_ns": "1800000060000000000"
}
```

- Serialise nanoseconds as decimal strings and use relative microseconds for playback.
  Interpret local dates using the site's zone and explicit offsets through daylight-saving
  changes. Reject ambiguous wall time. Keep the source interval half-open.
- Bind selection, label revision, sort key and final row key into an opaque cursor. Use
  keyset paging with explicit null ordering and a deterministic run, revision and ID
  tie-break. Pin all pages and the preview. A changed active revision prompts refresh.
  A retired selection returns an explicit stale response and never moves the cursor into
  another generation. Keep saved filter templates distinct from frozen selections.
- Index the accepted summaries by run, revision, class, peak and ID, and separately by
  start time. Index sample spans by run, revision, track and ordinal. Check plans for
  multi-run queries. Stream large reductions on the server, retain only bounded pages
  in the UI and cancel stale requests. Use min/max chart envelopes with event keys.
  Load nearby chunks on demand. A table request must never export a whole VRLOG.
- A full-resolution private export and a shareable web preview use the same analytical
  selection. The public profile can suppress rows or fields and must show the resulting
  population difference before release. Keep private IDs, exact mobile paths, raw returns
  and reviewer details local. For mobile surveys allow only approved geometry and eligible
  aggregates. Follow [the release checklist](../geometry-priors-data-purpose.md#publication-checklist).

## Acceptance

1. With two replays over the same clock interval, remove the selected recording from a test
   fixture. Playback becomes unavailable. The second run contributes zero samples. Restore
   the recording and seek to the same track and instant in the browser and visualiser.
2. Click a bin and page through every result, including tied values and an intervening
   index rebuild. The union of distinct row keys equals the bin. Counts stay pinned or
   fail explicitly. Verify Back, keyboard-only operation, large type and narrow screens.
3. Exercise absent class, zero speed, predicted speed, a late peak, class revision, a
   partial leader, an interrupted group and a lost mobile pose. Every suppressed value
   gives a reason and never enters a denominator as zero.
4. Compare the API, private preview and decoded public bundle for the same permitted
   population at strides 1 and 2. Match analytical counts, peak values and histogram
   bins. Verify a planted private identifier is absent from all public files and URLs.
5. On the Pi and a desktop measure cold and warm first page, filter-to-summary, random
   seek, memory, storage per minute and rebuild time on one large survey and the archive.
   Proposed warm targets are 300 ms for 50 rows, 1 s for the summary and 500 ms for a
   seek. These are design targets awaiting measurement. Show progress and cancellation
   for cold indexing. Publish sample size, p50 and p95 latency and the query plans.
