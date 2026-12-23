# Unified backlog tags

The canonical [BACKLOG](../BACKLOG.md) uses one leading tag list for all work,
including closed work. It does not maintain parallel workstream, domain,
maths/frontend or activity fields. Release slots and priority govern scheduling;
tags are a way to find related work, not a second schedule.

- **Status:** Proposed for owner review. Supersedes the parked eleven-slug proposal and the initial domain-block trial.
- **Layers:** Cross-cutting (documentation, backlog, CI)
- **Canonical:** [label-vocabulary.md](../lidar/architecture/label-vocabulary.md)

## Format and assignment

Use exactly one bracketed list immediately after the Markdown bullet. Each
code is three to five uppercase letters, with the established VV exception.
List the useful concrete subjects and action together in that same set.
Order is for readability, not a primary/secondary classification; no separate
field or mandatory pairing exists.

```text
- [VV, REF, REV] [#123] (#45) Review shared samples: PLAN_LINK `M` **P1**
- [TRACK, STATE, MATHS, RUN] Compare the identity split estimates: PLAN_LINK `S` **P0**
- [MAP, VV, IMPL] [#456] Delivered the geometry editor.
```

Keep one deliverable per row. Include a tag only if the task's outcome is
actually about that subject or action. Dependencies, implementation languages,
hosts and incidental tests do not all become tags. One specific tag is enough
for an unambiguous task; use several where they make the item genuinely easier
to find. Do not add a generic perception, frontend or engineering tag when
more precise ones exist. Tags belong here and not in other metadata on the
same row. Project-specific vocabularies can remain in their own plans and
tools; they do not become a second global classification.

In the examples, PLAN_LINK stands for the existing Markdown link relative to the backlog.
Outstanding rows keep the original issue and PR references, deliverable, plan
links, size and bold priority (last). Historic Complete rows receive the same
leading list; retain the original prose, references, order and any original
size. Do not fabricate a priority, PR reference, or an acceptance claim for
history. [D-32 and D-37](../DECISIONS.md) still govern release caps and priority.
No row is moved, split, promoted or marked complete by this migration.

## Tag vocabulary

| Tag     | Meaning                             | When to use                                                                                                                                                                                                                             |
| ------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API`   | Service contracts                   | HTTP/gRPC/proto interfaces; auth mechanisms that are purely contract-level; API naming and transport. A service calculation belongs to its owning domain; deployment security belongs to INF.                                           |
| `ARCH`  | Software architecture               | Package/layer boundaries, modularisation, dependency direction, structural hygiene and cross-surface compatibility cleanup. Runtime behaviour is LIFE, configuration CONF, CLI changes CLI, local build tooling BUILD.                  |
| `BGND`  | Background and foreground           | L3 occupancy/background settling, foreground masks, retained road-user returns, noise and scene-change recovery. Ground-surface estimation is GRND; object membership grouping is CLUST.                                                |
| `BODY`  | Physical body geometry              | Orientation, observed spans, inferred extents, shape of the tracked physical box, containment and persistent body geometry. MEAS describes what the sensor directly measures; STATE estimates temporal kinematics; TRACK owns identity. |
| `BUILD` | Build and CI                        | Make targets, compilation, local caches, test/build infrastructure, release artifact generation, static binaries and CI pipelines. Deployment and host provision INF; performance criteria PERF.                                        |
| `CAP`   | Acquisition and ingest              | Raw packet parsing, clocks, sensor rotation and capture/session/clip inputs. Durable replay containers are RLOG; radar-specific ingest is RADAR; a portable rig is IOS/RIG.                                                             |
| `CAT`   | Vehicle catalogue                   | Model-level vehicle inventory, physical shell and identifiability catalogue. Runtime road-user class decisions are CLASS. External project placement remains a separate section.                                                        |
| `CIVIC` | Civic tools                         | Public communication or participation artefacts independent of core product surfaces, such as the bumper sticker generator; ordinary public survey pages use PUB, reporting uses RPT.                                                   |
| `CLASS` | Object classification               | Feature/shape descriptors for class decisions, class policy, classifier models and vocabulary. Raw clustering uses CLUST; identity TRACK; physical geometry BODY; catalogue identification CAT.                                         |
| `CLI`   | Command interface                   | User-facing binary dispatch, subcommands, flags, command aliases and CLI compatibility. Internal restructuring is ARCH; tuning asset format CONF; Make and packaging BUILD.                                                             |
| `CLUST` | Cluster formation                   | L4 point grouping, DBSCAN/segmentation, membership, cluster fragmentation and near-merge controls. BGND decides which returns enter; MEAS calculates observations from resulting clusters; CLASS uses descriptors.                      |
| `CONF`  | Configuration and tuning            | Schema, defaults, config validation, runtime configuration asset parity, profiles, parameter identity and format as delivered. Searching parameter values is EXP/RUN or the owning scientific domain/RUN; CLI deprecation is CLI.       |
| `DOCS`  | Documentation and governance        | Docs tooling, canonical plans, policy and editorial coherence as the deliverable itself. A technical report about MEAS/BODY/STATE is MEAS/BODY/STATE/WRITE, not DOCS.                                                                   |
| `EVID`  | Evidence lineage and integrity      | Capture/recording provenance, source binding, eligibility receipts, traceability, versioned evidence contracts and independent reproduction. REF is ground truth, scoring or qualification rather than the chain of custody.            |
| `EXP`   | Experiment infrastructure           | Harness, job queue, tuning objectives, run comparison infrastructure, provenance of experiment specs. A particular experiment belongs to the question's domain with RUN.                                                                |
| `FIELD` | Physical fieldwork                  | New physical acquisition, field survey, controlled probe/rig operation or physical-reference collection; reviewing already captured bytes is REV.                                                                                       |
| `FIX`   | Defect or regression repair         | Repair an identified existing defect or regression. Not general implementation.                                                                                                                                                         |
| `FUSE`  | Cross-sensor fusion                 | Synchronised radar/LiDAR pairing, fusion and cross-sensor observation association. Single sensor ingest/estimation belongs to RADAR, CAP or MEAS/BODY/STATE.                                                                            |
| `GRND`  | Ground surface                      | Ground and road surface fitting, slope, terrain height and ground segmentation. Background occupancy and moving foreground are BGND; points clustered into objects are CLUST.                                                           |
| `IMPL`  | Implementation                      | Deliver implementation or authored tool/contract capability. Incidental tests are part of delivery, not a second kind.                                                                                                                  |
| `INF`   | Infrastructure and deployment       | Host provisioning, storage budgets, networking, operational security, device upgrades, deployment and release activation. Build scripts/CI/artifact generation BUILD; runtime composition LIFE.                                         |
| `IOS`   | iPhone/iPad app                     | Native mobile Swift capture and analysis application; current iOS capture PR and future mobile product work. Physical rig RIG, core capture CAP, native macOS VV.                                                                       |
| `LIFE`  | Runtime and lifecycle               | Concurrency, process supervision, capture/replay switching, async workers, state machine, clocks/deadlines and resource coordination. Domain-specific track birth/expiry is TRACK; host lifecycle/deployment is INF.                    |
| `MAP`   | Street geometry and semantics       | Gerardus/static measured street geometry, directed lanes, kerbs, crosswalks, stop-line geometry, speed-limit attribution and street indexing. Pose estimation is POSE; an explicit Swift editor deliverable is VV.                      |
| `MATHS` | Mathematics                         | Explicit derivation, mathematical methods, formal/statistical analysis, equation coherence or formula parity; use alongside the concrete subject when relevant. Merely consuming a formula is not enough.                               |
| `MEAS`  | Per-observation measurement         | Observed face/edge/centroid/medoid attribution, range/aspect observation model, measurement inputs and observation/reference transforms. Does not own temporal filtering or inferred full vehicle dimensions (STATE and BODY).          |
| `MET`   | Traffic behaviour metrics           | Headway, DRAC, PET, stop compliance, speed, jerk, interaction measures and aggregation. Evidence/reference scoring is REF; reports consuming metrics are RPT.                                                                           |
| `MOB`   | Mobile survey workflows             | Measurements with a moving or lifted sensor, backpack, bicycle or route capture, including motion-mode transfer. POSE is localisation at any sensor regime; RIG is physical instrumentation.                                            |
| `OPER`  | Operations                          | Release, deploy, archive, or operate existing tooling; building tooling is IMPL.                                                                                                                                                        |
| `PERF`  | Performance measurement             | Benchmark runtime, memory, throughput and budgets; performance regressions, baselines, and attribution. Structured telemetry and logging are TELEM; harness mechanics EXP.                                                              |
| `PLAN`  | Planning and research               | Research/design/specification or decisions, before implementation/measurement.                                                                                                                                                          |
| `POSE`  | Registration and localisation       | Static sensor pose, SLAM/odometry, trajectory alignment, reference anchors and location validation. Editing the road map belongs to MAP.                                                                                                |
| `PUB`   | Public publishing and viewer        | Public site, survey scene exports and dataset publication, web public scene presentation. Local Svelte operator interface is WEB, internal measurement scene composition is SCENE.                                                      |
| `RADAR` | Radar-specific sensing              | Radar serial ingest, waveform/FFT, transit processing, radar calibration and direction. Cross-sensor association is FUSE.                                                                                                               |
| `REF`   | Reference evidence and evaluation   | Ground truth, physical/object labels, reviewed masks, annotation packs, frozen cohorts, reference scoring and qualification. EVID is provenance and integrity; a client feature for authoring labels is VV or WEB.                      |
| `REV`   | Manual review                       | Inspect or label evidence, operator review, audit inventory or human decisions over existing inputs.                                                                                                                                    |
| `RIG`   | Portable field instrumentation      | Physical sensor mounting, backpack/bike/vehicle rig, battery, IMU/GNSS timing hardware and field operating protocol. App implementation is IOS; algorithms for localisation POSE; new acquisition work kind FIELD.                      |
| `RLOG`  | Recording and replay                | VRLOG and PCAP replay contracts, recording formats, cursor/seek, timing, durability, re-emission and faithful recorded playback. Acquisition is CAP; actually rerunning an experiment is RUN.                                           |
| `RPT`   | Reports and distribution of metrics | PDF/Typst, report-data formatting, report presentation, comparisons or report-specific context. Computation that serves every consumer is MET.                                                                                          |
| `RUN`   | Experiment or replay execution      | Execute controlled replay/rerun/A-B comparison or batch experiment to obtain outputs. If criterion is already pinned and the outcome specifically acceptance, use VALID instead.                                                        |
| `SCENE` | Scene composition                   | Registered dynamic objects, spatial relations, scene contracts and internal scene rendering fixtures. The public artefact is PUB and a client interaction belongs to VV/WEB.                                                            |
| `SIM`   | Simulation and game                 | Driving game, synthetic road/circuit experience, simulator demand representation and simulation-specific interaction. A synthetic control testing an estimator remains MEAS/BODY/STATE/RUN.                                             |
| `STATE` | Temporal state estimation           | Per-track filtered or smoothed position, velocity, acceleration, covariance, uncertainty propagation and temporal models. Physical body extent is BODY; matching and ownership are TRACK; behaviour outputs MET.                        |
| `STORE` | Persistence and schema              | SQLite schema, migrations, SQL boundary, persistence/recovery contract, durable records and STORE backup. API exposure is API; recording containers are RLOG.                                                                           |
| `TELEM` | Telemetry and diagnostics           | Structured logs, tracing, error/drop accounting, health instrumentation and diagnostics as an emitted evidence surface. Actual performance comparison is PERF; an explicit UI deliverable is VV/WEB.                                    |
| `TRACK` | Track identity and association      | L5 association, split/join, coasting semantics, reacquisition, birth/expiry and identities. Within-track position or covariance is STATE; raw observation anchor MEAS; shape BODY; class CLASS.                                         |
| `UNC`   | Uncertainty and error bounds        | Quantified measurement or estimation uncertainty, covariance calibration, uncertainty propagation, confidence bounds and error budgets. STATE is temporal estimation itself; MET is the physical behaviour measure.                     |
| `VALID` | Acceptance and validation           | Verify an implementation or evidence claim against declared acceptance checks, including hardware testing or actual UI walkthrough without acquiring a new survey.                                                                      |
| `VV`    | VelocityVisualiser for macOS        | Swift/Metal operator workflows, native inspection, annotation controls, geometry editing, native rendering and acceptance. iOS is IOS; web panels WEB.                                                                                  |
| `WEB`   | Private Svelte operator app         | Admin/Svelte screens, controls, navigation, charts and shared web operator UI design. Public site is PUB; service contracts are API.                                                                                                    |
| `WRITE` | Explanatory writing                 | Write or revise explanatory documentation, guide or report content without implementation or a new experiment.                                                                                                                          |

## Decision examples

The perception tags follow separately testable outputs: GRND for ground
surface, BGND for background and foreground, CLUST for membership, MEAS for
observed measurement, BODY for physical extent, STATE for temporal state,
TRACK for identity across time and CLASS for road-user class. MATHS and UNC
can be applied wherever mathematical or uncertainty work is actually owed.
Likewise ARCH, LIFE, CONF, CLI, BUILD, INF, PERF, TELEM, API and STORE separate
engineering outcomes instead of one catch-all ENG tag.

| Work                                                  | Leading tags                      | Boundary                                                                         |
| ----------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------- |
| Compare two velocity curves around an identity split  | `[TRACK, STATE, RUN]`             | Identity and state estimates are both being compared.                            |
| Add a face-aware inspector in Swift                   | `[VV, TRACK, IMPL]`               | Native control and track association, not generic frontend.                      |
| Review a split with existing annotation controls      | `[REF, VV, REV]`                  | The reviewed evidence is the outcome.                                            |
| Add Svelte route anchor fitting                       | `[WEB, POSE, IMPL]`               | An operator control for localisation. MOB if specifically a moving-sensor route. |
| Verify a crossing geometry edit                       | `[MAP, REV]`                      | Street geometry, not sensor pose.                                                |
| New portable reference capture                        | `[REF, RIG, MOB, FIELD]`          | Physical acquisition, not replay.                                                |
| Repeat a pinned timing benchmark on Arrow             | `[PERF, RUN]`                     | Arrow is a host, not a tag.                                                      |
| Update an integration receipt's source hash           | `[EVID, FIX]`                     | Evidence lineage, not new ground truth.                                          |
| Calibrate adaptive covariance using frozen references | `[STATE, UNC, MATHS, REF, VALID]` | Each subject is part of the declared acceptance.                                 |
| Pair radar and LiDAR observations                     | `[FUSE, IMPL]`                    | Cross-sensor matching, not both single-sensor tags by default.                   |
| Build an iPad recorder                                | `[IOS, CAP, IMPL]`                | Native iOS, not macOS VV.                                                        |

## Migration from earlier labels

The previous stream and domain labels did not partition the same concepts:
for example, S-UI included release builds and DB schema, while visualiser
features lived under S-GEO or S-REF. Do not mechanically carry those broad
stream names into every row or create new umbrella aliases that duplicate the
specific tags. Use the actual task output. The old source is preserved in
Git; these are the equivalent lookup areas, not exact historical membership
aliases.

| Former classification                  | Relevant new tags or selection                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| S-REF                                  | REF, EXP, EVID; specific subject with REV, RUN or VALID where relevant                  |
| S-OBS                                  | CAP, GRND, BGND, CLUST, MEAS, RLOG; specific observation or transport outcome           |
| S-GEO                                  | MEAS, BODY, STATE, TRACK, MAP, POSE, CAT; geometry-bearing clients and contracts        |
| S-UNC                                  | UNC, STATE, MATHS; specific contracts or metric uncertainty rather than a common bucket |
| S-MET                                  | MET, MATHS, RPT; named metric and action                                                |
| S-SCENE                                | SCENE, MAP, POSE, PUB or client surface                                                 |
| S-EVID                                 | EVID, REF, RLOG, STORE, CAP, TELEM, PERF as the particular deliverable requires         |
| S-MOBILE                               | MOB, RIG, IOS, POSE, CAP as relevant                                                    |
| S-CLASS                                | CLASS, CAT, specific class-dependent metric or control                                  |
| S-RADAR                                | RADAR or FUSE; report/store/API where that is the actual work                           |
| S-UI / former frontend marker          | VV, WEB, PUB, IOS or SIM, based on the delivered surface                                |
| S-PUBLISH                              | PUB, RPT, relevant underlying surface or content                                        |
| S-PLATFORM                             | ARCH, LIFE, CONF, CLI, BUILD, INF, PERF, TELEM, API, STORE, EXP, DOCS as appropriate    |
| Former maths marker                    | MATHS plus the specific scientific subject                                              |
| Prior domain, kind and secondary block | All specific tags in the leading list, with duplicates removed                          |

The previous digest-bound Complete index is unnecessary: the historical rows
are directly tagged and remain readable in one place. Historical sections keep
their facts and links. The original text is preserved after removing only the
old classification markers and repositioning existing size and priority on
outstanding rows. For the initial migration, each of the 631 delivered or
outstanding rows was checked against its original text, section and metadata.

| State             | Items |
| ----------------- | ----: |
| Scheduled         |   287 |
| Parked            |    87 |
| External projects |    13 |
| Deferred          |    11 |
| Outstanding       |   398 |
| Complete          |   233 |
| Total             |   631 |

These counts describe the migration snapshot, not a permanently fixed backlog.
Tag counts overlap; calculate live counts with the filter instead of summing
tag totals. The migrated snapshot contains 36 outstanding and 22 historical VV
items; the IOS tag is present for future native mobile work even though the
backlog still needs to reconcile the already-delivered #1402 work. The sparse
codes remain meaningful rather than collapsing them into general engineering.

## Dated engineering review cross-check

Three still-open PRs and a sample of 27 merged PRs reviewed on 23 December
2026 are mapped here as a separate, time-bounded sanity check. These are
PRs, not new backlog entries or automatic evidence of a task's completion.
Reconcile each to an existing plan before introducing any additional work.

| PR                                                                 | Tags                | GitHub state at audit | Scope or caveat                                                                   |
| ------------------------------------------------------------------ | ------------------- | --------------------- | --------------------------------------------------------------------------------- |
| [#1511](https://github.com/banshee-data/velocity.report/pull/1511) | [TRACK, VV, RUN]    | Merged                | Face-aware shadow recovery; 11 Arrow runs, still needs interactive native review. |
| [#1510](https://github.com/banshee-data/velocity.report/pull/1510) | [POSE, PLAN]        | Merged                | Repeat-survey route planning; not accepted placement.                             |
| [#1507](https://github.com/banshee-data/velocity.report/pull/1507) | [WEB, POSE, IMPL]   | Draft                 | Captures route scrub and anchor fitting; no real accepted map anchors.            |
| [#1160](https://github.com/banshee-data/velocity.report/pull/1160) | [REF, BUILD, IMPL]  | Open                  | Eligibility guard and CI capture access.                                          |
| [#503](https://github.com/banshee-data/velocity.report/pull/503)   | [INF, API, IMPL]    | Open                  | Opt-in Tailscale access.                                                          |
| [#1509](https://github.com/banshee-data/velocity.report/pull/1509) | [TRACK, VV, RUN]    | Merged                | Shadow rules; not production adoption.                                            |
| [#1508](https://github.com/banshee-data/velocity.report/pull/1508) | [WEB, POSE, IMPL]   | Merged                | Citywide local coverage explorer; geometry provenance acceptance separate.        |
| [#1500](https://github.com/banshee-data/velocity.report/pull/1500) | [BUILD, IMPL]       | Merged                | Dependency updates.                                                               |
| [#1506](https://github.com/banshee-data/velocity.report/pull/1506) | [PUB, IMPL]         | Merged                | Public dependency update.                                                         |
| [#1504](https://github.com/banshee-data/velocity.report/pull/1504) | [WEB, IMPL]         | Merged                | Svelte dependency update.                                                         |
| [#1505](https://github.com/banshee-data/velocity.report/pull/1505) | [DOCS, IMPL]        | Merged                | Offline docs dependency update.                                                   |
| [#1497](https://github.com/banshee-data/velocity.report/pull/1497) | [WEB, POSE, IMPL]   | Merged                | SLAM debugger; two-anchor acceptance separate.                                    |
| [#1495](https://github.com/banshee-data/velocity.report/pull/1495) | [INF, IMPL]         | Merged                | Worktree and storage guard.                                                       |
| [#1503](https://github.com/banshee-data/velocity.report/pull/1503) | [TRACK, VV, RUN]    | Merged                | Competitor veto in shadow.                                                        |
| [#1499](https://github.com/banshee-data/velocity.report/pull/1499) | [POSE, RUN]         | Merged                | IMU-free route/facade study; no two qualified anchors.                            |
| [#1493](https://github.com/banshee-data/velocity.report/pull/1493) | [VV, MAP, IMPL]     | Merged                | Street Painter synthetic pilot.                                                   |
| [#1492](https://github.com/banshee-data/velocity.report/pull/1492) | [FUSE, STORE, IMPL] | Merged                | Offline sensor pairing spike.                                                     |
| [#1498](https://github.com/banshee-data/velocity.report/pull/1498) | [MEAS, PLAN]        | Merged                | Research review, no adoption.                                                     |
| [#1502](https://github.com/banshee-data/velocity.report/pull/1502) | [TRACK, VV, RUN]    | Merged                | Six-site shadow review.                                                           |
| [#1501](https://github.com/banshee-data/velocity.report/pull/1501) | [VV, TRACK, IMPL]   | Merged                | Movement and split review; independent labels separate.                           |
| [#1496](https://github.com/banshee-data/velocity.report/pull/1496) | [SIM, PUB, FIX]     | Merged                | Controller dropout diagnostic.                                                    |
| [#1494](https://github.com/banshee-data/velocity.report/pull/1494) | [SCENE, PLAN]       | Merged                | Shared replay/browse/export calculation plan.                                     |
| [#1491](https://github.com/banshee-data/velocity.report/pull/1491) | [MAP, REV]          | Merged                | Preserve crossing review evidence.                                                |
| [#1457](https://github.com/banshee-data/velocity.report/pull/1457) | [PUB, MEAS, IMPL]   | Merged                | Observed bumper speeds on homepage replay.                                        |
| [#1490](https://github.com/banshee-data/velocity.report/pull/1490) | [WEB, FIX]          | Merged                | Web dependency patch.                                                             |
| [#1489](https://github.com/banshee-data/velocity.report/pull/1489) | [DOCS, PUB, IMPL]   | Merged                | Accessible backlog and decision links.                                            |
| [#1471](https://github.com/banshee-data/velocity.report/pull/1471) | [CAP, PLAN]         | Merged                | LiDAR market review.                                                              |
| [#1402](https://github.com/banshee-data/velocity.report/pull/1402) | [IOS, CAP, IMPL]    | Merged                | iPhone/iPad capture, field proof remains separate.                                |
| [#1488](https://github.com/banshee-data/velocity.report/pull/1488) | [SIM, PUB, IMPL]    | Merged                | Race controls and offline updates.                                                |
| [#1487](https://github.com/banshee-data/velocity.report/pull/1487) | [MAP, REV]          | Merged                | Crossing evidence review.                                                         |

## Filter and validate

The same tag list and one standard-library parser power search, counts,
validation and the existing D-32 release cap. There are no duplicate backlog
files or historical indices to maintain.

```bash
# Swift Visualiser work, including parked items
python3 scripts/backlog-tags.py --tag VV
# Scheduled Swift work needing acceptance
python3 scripts/backlog-tags.py --tag VV --tag VALID --state scheduled
# All frontend surfaces (any selected tag)
python3 scripts/backlog-tags.py --any-tag VV --any-tag WEB --any-tag PUB --any-tag IOS
# Tracker / measurement experiments, with RUN required and one subject required
python3 scripts/backlog-tags.py --tag RUN --any-tag TRACK --any-tag STATE --any-tag MEAS --any-tag BODY
# Physical work and all historical Swift work
python3 scripts/backlog-tags.py --tag FIELD
python3 scripts/backlog-tags.py --tag VV --state complete
# Count all tags, or derive tags for plans linked by specific rows
python3 scripts/backlog-tags.py --state all --counts
python3 scripts/backlog-tags.py --tag VV --plans
# Check the canonical file (same parser as the filter)
make check-backlog-format
```

Repeated `--tag` requires all tags; repeated `--any-tag` requires any selected
tag. The groups can be combined without treating one tag type differently from
another. The `--plans` view derives the set from matching backlog rows, not
from duplicated plan metadata. Use `--state complete` for history; by default
only outstanding work is selected.

Keep the vocabulary small by requiring a concrete distinction and an example
before adding a tag. It currently has 51 codes including actions and subjects,
with no arbitrary hard cap. Review sparse tags for genuinely distinct meaning.
No generated view is edited or made a second scheduling authority; the
backlog and linked plans retain their respective roles.
