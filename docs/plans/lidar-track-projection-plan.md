# One track calculation for PCAP replay, SQLite and web export

Record the evidence once, compute each track feature once per analysis revision and make
every reader name that revision. A reviewer should be able to click a bar in the public
preview, see exactly which eligible tracks contributed locally and seek to each peak.
Changing playback density must leave the bar unchanged.

- **Status:** Proposed. No schema, endpoint, estimator or publication change has shipped through this plan.
- **Canonical:** [PCAP analysis](../lidar/operations/pcap-analysis-mode.md)
- **Contracts:** [VRLOG streams](../../data/structures/VRLOG_FORMAT.md), [platform vocabulary](../platform/PLATFORM.md#platform-vocabulary), [immutable run configuration](../lidar/operations/immutable-run-config.md)
- **Evidence:** [Reproduced discrepancies](../lidar/operations/track-reconciliation-2026-12.md) and [intersection visits](../lidar/operations/intersection-visits-2026-12.md)
- **Companion:** [Admin browser and review workflow](lidar-track-browser-plan.md)
- **Related:** [Shared storage](lidar-vrlog-observation-format-plan.md), [asynchronous tracking](lidar-cluster-observation-log-and-async-tracking-plan.md), [track tables](../lidar/architecture/track-storage-consolidation.md), [scene delivery](lidar-web-scene-export-plan.md)

## Decision

The PCAP sequence is the retained packet source. VRLOG 1.x stores committed L4 evidence where
enabled. A versioned analysis stream should own track membership, state and support. SQLite
holds transactional job and review records plus a rebuildable index of accepted estimates.
The same Go calculation supplies that index, the admin API and export. Use the current 0.5
FrameBundle reader immediately for what it can prove. Do not wait for the future worker.

| Alternative                                           | Benefit                                                   | Cost driving the decision                                                                             |
| ----------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Run perception again per consumer                     | Always has raw inputs                                     | Slow browsing, changed builds or tuning, unstable IDs and no common revision                          |
| Treat the current SQLite rows as complete histories   | Fast queries                                              | Summary rows omit instants. Optional live history is prunable and has no run key                      |
| Scan a display VRLOG for every question               | Simple recovery for recorded fields                       | Expensive corpus filters, missing historical support and no way to recover all L4 or tracker counters |
| Committed evidence, one analysis, indexed projections | Fast search and repeatable export with independent replay | Requires an explicit commit boundary, capability checks and a rebuild path                            |

Keep live retention independent. Preserve transactional labels, links, deletions and audit
history even if all derived tables are rebuilt. No additional database server or always-on
analytics task is needed on the Pi.

```mermaid
flowchart TD
    A["Ordered local PCAP sequence"] --> B["Validate clock, joins, calibration and selected window"]
    B --> C["Optional background preparation"]
    C --> D["Scored rotations only"]
    B --> D
    D --> E["Commit L4 observation stream"]
    E --> F["Versioned track analysis"]
    G["Legacy FrameBundle VRLOG"] --> H["Verify available fields"]
    H --> I["One ordered Go reader and feature calculator"]
    F --> I
    I --> J["Verified SQLite generation"]
    I --> K["Indexed native track samples"]
    J --> L["Pinned selection and aggregate"]
    K --> M["Seek and project frames"]
    L --> N["Admin workspace"]
    M --> N
    L --> O["Release checks and export"]
    M --> O
    O --> P["Static web bundle allowed by release policy"]
```

## 1. Record a replay with an exact identity

1. **Reserve the job.** Return a stable job ID from the PCAP start request and the server's
   resolved run ID as soon as it exists. Bind an idempotency key to the complete request.
   A retry returns the same job. Reject a reused key with different inputs. Follow the
   returned job to its result. Retire the basename, newest-run and sleep sequence in
   [publish-scenes.py](../../tools/s2-archive/publish-scenes.py). Fail early if the server
   and offline reader disagree on database identity or cannot read the same evidence.
2. **Freeze inputs.** Digest the ordered file contents, byte or packet ranges, decoded
   sequence, sensor, calibration, clock source, joins, dropped rotations and acquisition
   window. Store capture times as integer nanoseconds and use half-open ranges. Preserve
   the effective configuration asset, build SHA, profile, full or foreground mode,
   reference and pose hashes, and processing versus scoring bounds. A path is a locator.
3. **Separate preparation from scoring.** Give the settling pass its own counters. Drain
   callbacks, freeze the settled snapshot and reset the tracker before opening the scored
   writer and counters together. A headless warm-up that retains tracker state needs an
   explicit retained-history flag and separate scoring start. Warm-up maxima must never
   enter a window maximum. Use the same packet and rotation selection in CLI and server.
4. **Record independently of the viewer.** The offline writer consumes ordered rotations
   even with no gRPC client. Back-pressure the PCAP reader on a bounded queue. Record
   empties, failures, skipped ordinals and acquisition discontinuities distinctly. Count
   background snapshots separately. A writer error must reach the job. A client dropping
   a frame has no effect on evidence. Retain the original files under the
   [local evidence policy](../platform/operations/local-evidence-storage.md).
5. **Commit before exposure.** Drain writes, close and verify the stream and required
   sidecars. Verify the ordered content hashes and decode totals. Commit the manifest
   then build the derived index. Only a verified generation can be selected for release.
   A successful packet read, an existing header or an old completed flag is insufficient.

A capture can have several deliberate analyses. A new estimator, tuning set or trajectory
gets its own lineage. A new chart colour, display stride or ID redaction needs no perception
run. Re-indexing existing evidence needs no packet replay.

## 2. Define the bridge to SQLite

The proposed logical records below extend existing runs and the committed generation reader.
Use the existing database and its migration system. Review table names before implementation.

| Record and key                                      | Contents and ownership                                                                                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run receipt, run ID                                 | Input manifest digest, pass and scoring interval, evidence type, content hashes, clock and calibration identities, expected and actual counts, missing ranges, build and configuration         |
| Analysis revision, run ID and revision              | Parent and evidence digest, estimator and stage, feature version, frame of reference, pose and lane revision, support capabilities, completion and reconciliation outcome                      |
| Track summary, revision and source track ID         | Start, last observation and end, counts by state, class, feature values and quality, peak reference and links to sample spans. Keep existing run rows as a compatibility view during migration |
| Sample span, revision, track ID and first ordinal   | Last ordinal, time bounds and reader location in the original indexed stream. Allow multiple spans per track. Store offsets and validity, avoiding duplicate point payloads                    |
| Event, revision and event ID                        | Directed crossing, interaction or transition, participating track keys, start and end, support, uncertainty and reason for suppression                                                         |
| Review, original subject and review revision        | Human decisions and lineage, kept independently of recalculation. Require an explicit remap for a split or merge                                                                               |
| Export receipt, selection hash and release revision | Selected analysis digests, property and filter versions, geometry, audience, display options, file digests, coverage and validation outcome                                                    |

Scope every revision to its run. A sample key includes run, analysis revision, track ID
and rotation ordinal. Preserve measurement and frame time separately. Equal timestamps
are valid ordering ties. A seek index uses ordinals to resolve them. Never join UUIDs
across runs, match by sensor and time alone, or use a public part-local ID for a database
lookup. A creation sequence helps compare repeat runs only within a proven common input
and tracker lifetime. Keep the [identity plan](lidar-deterministic-track-identity-plan.md)
separate from customer-facing track numbers.

### Compatibility and missing data

- **0.5 display recordings.** Read through the existing replayer. Check header, index,
  chunk lengths, content hashes and decode coverage. Split background, tentative, confirmed,
  predicted and ended states. Compare comparable snapshots at the same phase. A last
  confirmed running maximum can check a full-run counter. It cannot by itself locate a
  peak, measure a cropped maximum or recover lost body endpoints. If a field was never
  stored, mark it unavailable. Keep unverified legacy summaries visible for diagnosis.
- **1.x observations.** Reuse the [generation catalogue](../../internal/lidar/storage/vrlog/catalogue.go)
  and its durable frontier. A committed observation alone has no car track. Bind the
  downstream association and estimate revision before enabling browsing. Preserve source
  links to supporting observations and residuals. Extend the analysis stream with any
  missing lifecycle counters before retiring the parallel run writer.
- **No compatible stream.** Offer the existing summary with a warning. Do not silently
  substitute sensor history. Mark fields requiring new perception as needing replay.
  A human deletion or exclusion must survive rebuilding and prevent accidental reappearance.

## 3. Calculate once at native resolution

Use a streaming Go reader with adapters for each supported format. Feed the existing
L8 metric implementations an ordered series of typed estimates, support flags and interval
boundaries. The tracker owns estimation. L8 owns the metric definitions. The API and
[scene exporter](../../internal/scene/export.go) serialise a frozen result. JavaScript
chooses presentation and units. Python orchestrates jobs. Neither recomputes peaks or
class membership from draw frames.

A metric definition specifies version, stage, required evidence, reference point, unit,
selection rule, support, missing reasons, denominator and rounding. Store values in SI at
source precision, plus first attaining instant for extrema. Distinguish a sampled zero,
a forecast, no sample and an unsupported measurement. Keep the original estimator's
lifetime maximum, average and recorded class for audit alongside newly defined metrics.

- **Proposed car headline.** Select confirmed passages with the chosen final class policy.
  Use the maximum of eligible observed speed samples in the selected interval. Compute
  over native samples before clipping display frames, applying stride, rounding, splitting
  parts or remapping IDs. For a clipped track record truncation. A track reaching a peak
  earlier than the interval cannot bring that peak into the interval. Keep full-transit
  and within-window results separate.
- **Methods.** Name online centre, smoothed and bumper estimates separately. Retain
  support and fallback source at each instant. Never substitute a different estimator
  without a declared policy. Coasting must be excluded by support even when the optional
  speed-source string is absent. A smoothed trail drawn with online speed says so.
- **Aggregation.** Follow the [headline contract](../ui/DESIGN.md#43-scene-and-radar-speed-summaries)
  for the strict greater-than-5-mph cutoff, nearest ranks and bins. Reduce once per
  eligible track, then aggregate the population. Recompute across selected members.
  Never average percentiles, sum overlapping time windows or count two analyses of
  the same passage. Publish coverage and exclusions beside every denominator.
- **Interactions.** Reuse [following and exposure rules](lidar-behaviour-analytics-plan.md).
  Compute leader relations using the scene context before filtering the displayed cars.
  Keep complete episodes through chunk boundaries. Count supported time at native cadence.
  The [visit study](../lidar/operations/intersection-visits-2026-12.md) shows the bias
  from discarding intervals. Carry unknown exposure across blind periods.

For one source window select a single accepted revision for aggregate mode. Union overlapping
selections of the same source event before reduction. Reject unresolved overlapping versions.
Compare mode shows paired differences separately. Concurrent views require validated association
before combining counts. Otherwise show separate sensor populations.

## 4. Recover, reconcile and release

Persist the job outcome separately from the availability of its projections. A usable
sequence is recording, sealed, indexing, verified. Mark truncated, failed, missing or
mismatched outputs explicitly. An intentionally cancelled prefix needs its own accepted
bounds and receipt before anyone can use it as a shorter run.

- During transition, track first-insert success before marking an ID saved. Check affected
  row counts and retain failed updates for retry. Never replace a labelled row wholesale.
  Make the run flag, attached manifest and successful final flush agree before advertising
  readiness. Quarantine unresolved writes and keep the original error.
- Write files to a staging directory, verify, sync and rename on the same volume. Stage
  index rows under a fresh generation in bounded transactions. In a short final SQLite
  transaction compare the expected parent, switch the active pointer and write the
  receipt. A filesystem rename and SQL transaction cannot be atomic together. On restart,
  resume a sealed orphan by digest, discard no evidence, and reject a pointer to absent
  or different bytes. Readers retain their old pinned generation through a rebuild.
- Start with a read-only diff by run, including both anti-joins, per-state totals, coverage,
  ordering, times, support and values. Exact stored counts and IDs must match the contract.
  Compare like-precision values before presentation. Account for legacy rounding only at
  its documented quantum. Never waive a wrong population as floating point noise.
- Repair into a shadow generation from verified bytes. Preview changes, preserve labels
  and explicitly resolve any missing links. A second rebuild must produce the same
  semantic digest. Promote only after checks pass. Roll back by switching to the prior
  verified pointer. If source information is missing, retain the limitation or replay
  with a new run ID and pinned configuration.
- Cache by ordered content digests, revision, metric contract, filter, lane and pose inputs,
  exporter version, audience and display options. Header plus seek-index hashes and
  top-level names, lengths and mtimes are useful hints. They do not protect all chunk
  bytes. Verify at sealing and after a change, without hashing the full run per click.
- Let admin preview and static publishing use the same manifest builder. Use a private
  crosswalk to verify public part IDs, then exclude that crosswalk from public output.
  Stage the complete bundle, decode it, compare the selected population and aggregates,
  check the allowed fields and switch the release pointer last. Retain the prior bundle.
  The [geometry checklist](../geometry-priors-data-purpose.md#publication-checklist)
  and [mobile restrictions](lidar-route-capture-plan.md#privacy) still govern release.

## 5. Delivery and acceptance

| Order | Deliverable                                                   | Required evidence                                                                                                                                                                                                 |
| ----- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Read-only run audit and exact start receipt                   | The three storage cases, two-pass counts and display stride case in the investigation become reproducible integration tests. Detect every injected mismatch. A failed start never selects yesterday's run         |
| 2     | Separate settling and completion, publish stable revisions    | Both modes count exactly the scored rotations. Include empty frames and background, interrupted close, missing sidecar, disk full, cancellation, queue pressure and crash at each commit boundary                 |
| 3     | Index legacy capabilities and implement the common calculator | Two builds of unchanged bytes match. No lost labels. Test late class, equal timestamps, coast, zero, missing end, mixed rates, overlapping clips and moving pose gaps                                             |
| 4     | Run the browser beside current views                          | Reconcile row counts, selected peaks and instants against the source. Use the [browser tests](lidar-track-browser-plan.md#acceptance) and measure query plans and latency                                         |
| 5     | Publish from a verified, pinned selection                     | Full and reduced display rates, reordered chunks rejected, cross-part tracks, public remapping and online versus smoothed fixtures. Identical analytical values for identical definitions. No private identifiers |
| 6     | Migrate reviewed runs and retire duplicate reducers           | Report accepted, excluded and unresolved runs by build. Require zero unexplained differences in promoted cohorts, demonstrated rollback and approval of any changed metric definition                             |

Keep the present publisher available until shadow comparisons pass. Replay only where
the required evidence is absent. Run any future perception arms through the
[experiment configuration workflow](../../config/CONFIG.md#experiment-parameter-sets).
Software agreement qualifies the data path. Physical speed, gap and lane accuracy each need
their own independent validation.
