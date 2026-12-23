# Domain tag vocabulary

This planning review proposes a compact, explicit classification of the entire
Velocity Report backlog by what is delivered and what work is required. It
preserves the release schedule and the existing measurement workstreams.

- **Status:** Proposed for owner review. The earlier eleven-slug plan was parked
  under D-32; this is a replacement proposal, not an adopted release change.
- **Layers:** Cross-cutting (documentation, backlog, CI)
- **Canonical:** [label-vocabulary.md](../lidar/architecture/label-vocabulary.md)

## Decision to review

The existing backlog has priorities, sizes, release slots, thirteen `S-*`
workstreams and optional `{math}` and `{frontend}` annotations.
[D-32 and D-37](../DECISIONS.md) govern scheduling. They answer different
questions from an operator asking for all Swift Visualiser work.

Use two orthogonal axes, a deliverable domain and a work kind. There are 39
domain codes and nine work-kind codes; codes are three to five characters,
with the established two-character VV exception. The aim is a small, meaningful
vocabulary, not an arbitrary cap: a rare domain is justified by a distinct
owner or decision boundary. Do not create a code for every layer, sensor,
road feature, host, metric, release, test case or UI view.

- Exactly one primary domain: where the deliverable's acceptance belongs.
- Exactly one work kind: the next outcome required, not a list of all activities
  incidentally involved. For a completed row, the outcome actually described.
- At most one secondary domain if the same item has a second independently
  significant deliverable or acceptance surface. Mere dependencies, languages,
  technologies and inputs do not earn a secondary domain.
- Existing `S-*` workstreams, priorities, sizes and optional annotations are
  unchanged. They are not translated or replaced by this classification.
- The section and evidence in the original text determine progress. A merged PR
  or entry in Complete is historical completion, not proof of field accuracy,
  a qualified metric, or native operator acceptance.

## Domain vocabulary

| Code    | Domain                              | Decision boundary                                                                                                                                                                                                                       |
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
| `EXP`   | Experiment infrastructure           | Harness, job queue, tuning objectives, run comparison infrastructure, provenance of experiment specs. A particular experiment belongs to the question's domain with RUN.                                                                |
| `FUSE`  | Cross-sensor fusion                 | Synchronised radar/LiDAR pairing, fusion and cross-sensor observation association. Single sensor ingest/estimation belongs to RADAR, CAP or MEAS/BODY/STATE.                                                                            |
| `GRND`  | Ground surface                      | Ground and road surface fitting, slope, terrain height and ground segmentation. Background occupancy and moving foreground are BGND; points clustered into objects are CLUST.                                                           |
| `INF`   | Infrastructure and deployment       | Host provisioning, storage budgets, networking, operational security, device upgrades, deployment and release activation. Build scripts/CI/artifact generation BUILD; runtime composition LIFE.                                         |
| `IOS`   | iPhone/iPad app                     | Native mobile Swift capture and analysis application; current iOS capture PR and future mobile product work. Physical rig RIG, core capture CAP, native macOS VV.                                                                       |
| `LIFE`  | Runtime and lifecycle               | Concurrency, process supervision, capture/replay switching, async workers, state machine, clocks/deadlines and resource coordination. Domain-specific track birth/expiry is TRACK; host lifecycle/deployment is INF.                    |
| `MAP`   | Street geometry and semantics       | Gerardus/static street model, directed lanes, kerbs, crosswalks, stop-line geometry, speed-limit attribution and street indexing. Pose estimation is POSE; an explicit Swift editor deliverable is VV.                                  |
| `MATHS` | Formal mathematical methods         | Cross-domain derivation, equation coherence, proofs or formula/config parity where no one calculation owner dominates. A body or state implementation uses BODY/STATE, and may keep its original maths marker.                          |
| `MEAS`  | Per-observation measurement         | Observed face/edge/centroid/medoid attribution, range/aspect observation model, measurement inputs and observation/reference transforms. Does not own temporal filtering or inferred full vehicle dimensions (STATE and BODY).          |
| `MET`   | Traffic behaviour metrics           | Headway, DRAC, PET, stop compliance, speed, jerk, interaction measures and aggregation. Evidence/reference scoring is REF; reports consuming metrics are RPT.                                                                           |
| `PERF`  | Performance measurement             | Benchmark runtime, memory, throughput and budgets; performance regressions, baselines, and attribution. Structured telemetry and logging are TELEM; harness mechanics EXP.                                                              |
| `POSE`  | Registration and localisation       | Static sensor pose, SLAM/odometry, trajectory alignment, reference anchors and location validation. Editing the road map belongs to MAP.                                                                                                |
| `PUB`   | Public publishing and viewer        | Public site, survey scene exports and dataset publication, web public scene presentation. Local Svelte operator interface is WEB, internal measurement scene composition is SCENE.                                                      |
| `RADAR` | Radar-specific sensing              | Radar serial ingest, waveform/FFT, transit processing, radar calibration and direction. Cross-sensor association is FUSE.                                                                                                               |
| `REF`   | Reference evidence and evaluation   | Ground truth, physical/object labels, reviewed masks, annotation packs, frozen cohorts, reference scoring and qualification. A client feature for authoring labels is VV or WEB.                                                        |
| `RIG`   | Portable field instrumentation      | Physical sensor mounting, backpack/bike/vehicle rig, battery, IMU/GNSS timing hardware and field operating protocol. App implementation is IOS; algorithms for localisation POSE; new acquisition work kind FIELD.                      |
| `RLOG`  | Recording and replay                | VRLOG and PCAP replay contracts, recording formats, cursor/seek, timing, durability, re-emission and faithful recorded playback. Acquisition is CAP; actually rerunning an experiment is RUN.                                           |
| `RPT`   | Reports and distribution of metrics | PDF/Typst, report-data formatting, report presentation, comparisons or report-specific context. Computation that serves every consumer is MET.                                                                                          |
| `SCENE` | Scene composition                   | Registered dynamic objects, spatial relations, scene contracts and internal scene rendering fixtures. The public artefact is PUB and a client interaction belongs to VV/WEB.                                                            |
| `SIM`   | Simulation and game                 | Driving game, synthetic road/circuit experience, simulator demand representation and simulation-specific interaction. A synthetic control testing an estimator remains MEAS/BODY/STATE/RUN.                                             |
| `STATE` | Temporal state estimation           | Per-track filtered or smoothed position, velocity, acceleration, covariance, uncertainty propagation and temporal models. Physical body extent is BODY; matching and ownership are TRACK; behaviour outputs MET.                        |
| `STORE` | Persistence and schema              | SQLite schema, migrations, SQL boundary, persistence/recovery contract, durable records and STORE backup. API exposure is API; recording containers are RLOG.                                                                           |
| `TELEM` | Telemetry and diagnostics           | Structured logs, tracing, error/drop accounting, health instrumentation and diagnostics as an emitted evidence surface. Actual performance comparison is PERF; an explicit UI deliverable is VV/WEB.                                    |
| `TRACK` | Track identity and association      | L5 association, split/join, coasting semantics, reacquisition, birth/expiry and identities. Within-track position or covariance is STATE; raw observation anchor MEAS; shape BODY; class CLASS.                                         |
| `VV`    | VelocityVisualiser for macOS        | Swift/Metal operator workflows, native inspection, annotation controls, geometry editing, native rendering and acceptance. iOS is IOS; web panels WEB.                                                                                  |
| `WEB`   | Private Svelte operator app         | Admin/Svelte screens, controls, navigation, charts and shared web operator UI design. Public site is PUB; service contracts are API.                                                                                                    |

## Work kind vocabulary

| Code    | Outcome                                                                                                                                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FIELD` | New physical acquisition, field survey, controlled probe/rig operation or physical-reference collection; reviewing already captured bytes is REV.                                |
| `FIX`   | Repair an identified existing defect or regression. Not general implementation.                                                                                                  |
| `IMPL`  | Deliver implementation or authored tool/contract capability. Incidental tests are part of delivery, not a second kind.                                                           |
| `OPER`  | Release, deploy, archive, or operate existing tooling; building tooling is IMPL.                                                                                                 |
| `PLAN`  | Research/design/specification or decisions, before implementation/measurement.                                                                                                   |
| `REV`   | Inspect or label evidence, operator review, audit inventory or human decisions over existing inputs.                                                                             |
| `RUN`   | Execute controlled replay/rerun/A-B comparison or batch experiment to obtain outputs. If criterion is already pinned and the outcome specifically acceptance, use VALID instead. |
| `VALID` | Verify an implementation or evidence claim against declared acceptance checks, including hardware testing or actual UI walkthrough without acquiring a new survey.               |
| `WRITE` | Write or revise explanatory documentation, guide or report content without implementation or a new experiment.                                                                   |

## Apply the decision rule

Ask these questions in order.

1. What is the deliverable or independent acceptance surface? If it is a client
   control, choose the client even if it consumes algorithm or map results.
2. Choose exactly one kind for the next outcome: implementation, fix, run,
   validation, manual review, field acquisition, operation, planning or writing.
   A completed row describes the delivered outcome. In a mixed row choose the
   outstanding gate, not every incidental activity.
3. If this item requires independent changes or acceptance in a second domain,
   add one secondary; if two are equally primary, flag for a future split review,
   not an automatic rewrite.
4. Use MATHS only for cross-domain derivation or formula/configuration parity
   itself; a specific equation follows the domain that owns its output. Keep
   the existing `{math}` marker.
5. Never promote a dependency, release, language, sensor, host or incidental
   test into its own domain tag.

### Perception boundary review

A single DET bucket concealed three separately accepted pipeline outputs. A single
EST bucket similarly concealed the distinction between an observed measurement,
inferred body geometry and filtered temporal state. These distinctions are where
the current experiments actually differ. Use this pipeline order to resolve
ambiguity, not as six competing names for the same algorithm:

| Output / question                                                            | Domain | Contrast                                                                   |
| ---------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------- |
| Road and ground surface, gradient and ground segmentation                    | GRND   | Does not model static background occupancy.                                |
| Background settling, moving-foreground masks and return retention            | BGND   | Decides which returns are available before grouping.                       |
| Object membership, clustering and fragmented or merged clusters              | CLUST  | Neither association between rotations nor within-object location.          |
| Centroid/medoid/visible-face input measurement, observation covariance model | MEAS   | The measurement that enters estimation, not the temporally inferred state. |
| Inferred body extent, orientation and containment                            | BODY   | A physical extent is not an observed face or an identity.                  |
| Filter/smoother position, velocity, acceleration and uncertainty             | STATE  | Within a track; changing ID or joining tracks is TRACK.                    |
| Association, occlusion, birth/expiry, fragmentation and split/join           | TRACK  | Owns which observations belong together across time.                       |
| Class descriptors and labels                                                 | CLASS  | A class may inform association but its own correctness is separate.        |
| Cross-domain derivation and parity                                           | MATHS  | Specific formulas remain with the owning output.                           |

GRND (3 outstanding primary) and CLUST (2 primary, 6 participating) are
intentionally sparse but have different gates from BGND (14 primary). MEAS,
BODY and STATE also each have their own nonempty cohorts. For example,
the range-adaptive epsilon sweep is CLUST/RUN, foreground sensitivity
BGND/RUN, slope-surface acceptance GRND/VALID, centre-versus-extent error
decomposition MEAS/RUN+BODY, orientation fit BODY/VALID, adaptive uncertainty
STATE/VALID and bounded backward reassociation TRACK/IMPL. A proposed geometry
measurement entering a reassociation is MEAS with TRACK secondary if both are
delivered. Neither a generic perception nor an overlapping algorithm umbrella
code is needed. A perception view is a union of these tags.

### Core engineering boundary review

The original ENG group held unrelated code structure, lifecycle, configuration,
command and Make/build work. These are distinct closure and ownership surfaces;
replace it rather than add another catch-all.

| Example                                                                          | Domain |
| -------------------------------------------------------------------------------- | ------ |
| Layer or package split, dependency and dead-code boundaries                      | ARCH   |
| Service supervision, independent worker, source switching, clock lifecycle       | LIFE   |
| Schema/default/profile alignment and configuration assets                        | CONF   |
| CLI dispatch, flags, compatibility aliases                                       | CLI    |
| Make commands, build-cache infrastructure, CI checks and binary packaging        | BUILD  |
| Host storage, service installation, Tailscale, deployment and release activation | INF    |
| Runtime observation of drop counts, structured logs and health                   | TELEM  |
| Measured runtime, memory, budget and latency gates                               | PERF   |

An API endpoint or protobuf contract uses API, a storage migration uses STORE,
and an experiment job queue uses EXP rather than LIFE, unless the actual
deliverable is the service's runtime supervisor. The old ENG and DET and EST
codes are not valid aliases in the filtered backlog.

### Ambiguous acceptance examples

| Situation                                                  | Assignment                                                          | Why not its neighbour?                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Compare two velocity curves around an identity split       | TRACK/RUN (STATE secondary if changing the estimator independently) | RUN is work kind, not tracking subsystem.                          |
| Add face-aware association inspector in Swift              | VV/IMPL+TRACK                                                       | The concrete acceptance surface is native UI.                      |
| Review a split using existing annotation controls          | REF/REV+VV                                                          | The reviewed evidence, not a new Swift feature, closes it.         |
| Route anchor fit implementation in local Svelte            | WEB/IMPL+POSE                                                       | The operator interface is the delivery; localisation is secondary. |
| Compare map anchor hypotheses                              | POSE/RUN                                                            | Map geometry is an input, not edited work.                         |
| Verify an authorised curb/crosswalk geometry edit          | MAP/REV                                                             | POSE is sensor alignment, not street vectors.                      |
| Build directed-lane painter and acceptance controls        | VV/IMPL+MAP                                                         | Lane data and editor have separate acceptance.                     |
| Collect a new RTK ground-truth sequence                    | REF/FIELD                                                           | Existing capture playback is RUN, not fieldwork.                   |
| Analyse already recorded backpack sway and car-drive proxy | RIG/RUN                                                             | No new field acquisition requested.                                |
| Repeat a pinned timing benchmark on Arrow                  | PERF/RUN                                                            | Arrow is execution location, not a domain.                         |
| Distribute a signed app release                            | INF/OPER+VV                                                         | Deployment closes the work, not native UI changes.                 |
| Pair radar and LiDAR observations                          | FUSE/IMPL                                                           | Neither single-sensor ingest domain owns cross-sensor matching.    |
| Native iPad recorder                                       | IOS/IMPL+CAP                                                        | iOS is not VV; a physical backpack rig is RIG.                     |

### Alternatives considered

1. Keep the 11 long-slug proposal and retrofit existing `S-*` workstreams.
   Simple, but conflates duties and clients and hides ground/background/cluster,
   measurement/body/state/identity, architecture/runtime/config/CLI work.
2. Use strictly three-letter short codes and one general perception and
   engineering bucket. Easy to type but opaque names and broad catch-alls
   reintroduce classification ambiguity.
3. **Recommended:** human-readable three-to-five-character domain slugs (VV
   retained), with explicit owned outputs and one orthogonal work-kind axis.
   Rare but independent IOS, FUSE and CIVIC domains remain distinct, and common
   filters may union domains without inventing overlap tags. This yields 39
   domains and nine kinds, not a vocabulary per PR or feature. Keep future
   additions bounded by decision-boundary and actual examples, not a hard limit.

## Existing vocabulary migration

The parked proposal had eleven longer slugs. They mix languages,
implementation concerns and activities. The mapping is semantic, not blind
string replacement; one-to-many cases require reading the actual deliverable.

| Previous domain | New candidate domains                                                                | Rule                                                                            |
| --------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| go-structure    | ARCH, LIFE, CONF, CLI, BUILD, API, STORE                                             | Structural change follows owned boundary and runtime or build responsibilities. |
| go-lidar        | CAP, GRND, BGND, CLUST, MEAS, BODY, STATE, TRACK, CLASS, MET, POSE, SCENE, RLOG, REF | Assign the actual output owner, not the language.                               |
| go-radar        | RADAR, FUSE                                                                          | FUSE requires cross-sensor matching.                                            |
| data-schema     | STORE                                                                                | RLOG for replay container; API for wire schema.                                 |
| web-ui          | WEB, PUB                                                                             | Private operator app versus public presentation.                                |
| mac-visualiser  | VV                                                                                   | Native macOS only; IOS is separate.                                             |
| platform-infra  | BUILD, INF, LIFE, EXP                                                                | Build/CI, provisioning/deployment, runtime supervision or scheduling.           |
| observability   | TELEM, PERF, EXP                                                                     | Instrumentation, performance criteria or orchestration.                         |
| docs-plans      | DOCS or owned domain/WRITE or PLAN                                                   | Technical reports preserve subject matter.                                      |
| algorithm       | GRND, BGND, CLUST, MEAS, BODY, STATE, TRACK, CLASS, MET, POSE, MATHS                 | Actual mathematical output owner; MATHS for cross-cutting derivations.          |
| api-contract    | API                                                                                  | Use calculation owner when API is incidental.                                   |

The existing `S-UI` workstream includes both clients, deployment and Go hygiene;
VV work can also live in REF, MAP or metric-oriented workstreams. The scheduling
and measurement workstream taxonomy stays separate. No one-to-one mapping from
an `S-*` tag into a domain is assumed.

## Corpus pass

Snapshot: canonical backlog blob `21cd018ca0221ede2bfb247a4f13001d0ec421ab`
on main at `fff900d19807fc3aeb8c272dafd0f9247c9ea011`. Every top-level task
bullet was read and classified. No release, priority, estimated size,
workstream, task description or Complete row was changed.

| Original section state | Items |
| ---------------------- | ----: |
| Scheduled              |   287 |
| Parked                 |    87 |
| External projects      |    13 |
| Deferred               |    11 |
| Outstanding total      |   398 |
| Complete (historical)  |   233 |
| Total                  |   631 |

Primary counts partition the corpus; participating counts include the optional
secondary. Do not sum participating columns to count tasks.

| Domain | Outstanding primary | Outstanding participating | Historical primary | Historical participating |
| ------ | ------------------: | ------------------------: | -----------------: | -----------------------: |
| API    |                  13 |                        20 |                 14 |                       16 |
| ARCH   |                   9 |                        10 |                 13 |                       13 |
| BGND   |                  14 |                        18 |                  4 |                        5 |
| BODY   |                  11 |                        17 |                  7 |                       13 |
| BUILD  |                   9 |                        14 |                  8 |                        8 |
| CAP    |                  13 |                        25 |                  6 |                        9 |
| CAT    |                   8 |                        13 |                  0 |                        0 |
| CIVIC  |                   1 |                         1 |                  0 |                        0 |
| CLASS  |                   9 |                        13 |                  2 |                        3 |
| CLI    |                   2 |                         2 |                  5 |                        5 |
| CLUST  |                   2 |                         6 |                  3 |                        3 |
| CONF   |                   3 |                         3 |                  5 |                        5 |
| DOCS   |                   6 |                         6 |                  9 |                       10 |
| EXP    |                  16 |                        21 |                  6 |                       11 |
| FUSE   |                   1 |                         1 |                  0 |                        0 |
| GRND   |                   3 |                         3 |                  2 |                        2 |
| INF    |                   6 |                         8 |                 10 |                       10 |
| IOS    |                   0 |                         0 |                  0 |                        0 |
| LIFE   |                   4 |                         5 |                  2 |                        2 |
| MAP    |                  13 |                        27 |                  0 |                        3 |
| MATHS  |                   6 |                         7 |                  2 |                        3 |
| MEAS   |                   6 |                         6 |                  9 |                       11 |
| MET    |                  28 |                        34 |                  8 |                       16 |
| PERF   |                   5 |                        10 |                  9 |                       10 |
| POSE   |                  16 |                        22 |                  1 |                        4 |
| PUB    |                  14 |                        18 |                  3 |                        3 |
| RADAR  |                  13 |                        16 |                  4 |                        4 |
| REF    |                  31 |                        46 |                 16 |                       26 |
| RIG    |                   9 |                        16 |                  0 |                        0 |
| RLOG   |                  10 |                        15 |                 13 |                       17 |
| RPT    |                   9 |                        16 |                  5 |                        5 |
| SCENE  |                   6 |                         8 |                  2 |                        3 |
| SIM    |                   2 |                         2 |                  0 |                        0 |
| STATE  |                   6 |                         7 |                  7 |                        7 |
| STORE  |                  16 |                        26 |                 15 |                       19 |
| TELEM  |                   3 |                         8 |                  2 |                        3 |
| TRACK  |                  13 |                        20 |                 11 |                       17 |
| VV     |                  29 |                        36 |                 17 |                       22 |
| WEB    |                  33 |                        37 |                 13 |                       15 |

| Kind  | Outstanding | Historical |
| ----- | ----------: | ---------: |
| FIELD |           6 |          0 |
| FIX   |          24 |         36 |
| IMPL  |         242 |        154 |
| OPER  |           3 |          2 |
| PLAN  |          20 |          4 |
| REV   |           9 |          9 |
| RUN   |          41 |         18 |
| VALID |          47 |          5 |
| WRITE |           6 |          5 |

The native application has 29 primary outstanding rows and 36
including a secondary VV tag. 17 historical rows are VV-primary and
22 involve it. The IOS code is deliberately present although the current
canonical backlog has no IOS-tagged row: #1402 is a recent concrete iOS
delivery not yet reconciled to backlog history. That is a backlog-gap signal,
not a reason to misclassify native mobile work under the Mac app or invent an
outstanding row. The same reasoning retains sparse FUSE and CIVIC.

This is the canonical backlog inventory, not a count of fully accepted
workflows. Recent PRs and incomplete operator checks require reconciliation
against the linked plans. Historical entries without PR numbers and the
explicit closed-unmerged entry retain their original text and state.

Three useful prioritisation choices are now visible without scheduling changes:
the P1/M shared-sample suggestions in Physical Fit F5 (VV/IMPL+REF);
the packaged interactive split-review walkthrough for merged shadow #1511
(reconciling it to a VV/VALID acceptance item, rather than promoting a tracker
experiment); and deferring further run-only studies until required frozen
references and review controls are available (TRACK/RUN or MEAS/RUN versus
REF/REV and REF/VALID). These are examples for owner review, not decisions to
change the priority or to run anything.

## Current engineering review cross-check

Three still-open PRs and a sample of 27 merged PRs reviewed on 23 December
2026 are mapped here as a separate, time-bounded sanity check. These are
PRs, not new backlog entries or automatic evidence of a task's completion.
Reconcile each to an existing plan before introducing any additional work.

| PR                                                                 | Domain/kind     | GitHub state at audit | Scope or caveat                                                                   |
| ------------------------------------------------------------------ | --------------- | --------------------- | --------------------------------------------------------------------------------- |
| [#1511](https://github.com/banshee-data/velocity.report/pull/1511) | TRACK/RUN+VV    | Merged                | Face-aware shadow recovery; 11 Arrow runs, still needs interactive native review. |
| [#1510](https://github.com/banshee-data/velocity.report/pull/1510) | POSE/PLAN       | Merged                | Repeat-survey route planning; not accepted placement.                             |
| [#1507](https://github.com/banshee-data/velocity.report/pull/1507) | WEB/IMPL+POSE   | Draft                 | Captures route scrub and anchor fitting; no real accepted map anchors.            |
| [#1160](https://github.com/banshee-data/velocity.report/pull/1160) | REF/IMPL+BUILD  | Open                  | Eligibility guard and CI capture access.                                          |
| [#503](https://github.com/banshee-data/velocity.report/pull/503)   | INF/IMPL+API    | Open                  | Opt-in Tailscale access.                                                          |
| [#1509](https://github.com/banshee-data/velocity.report/pull/1509) | TRACK/RUN+VV    | Merged                | Shadow rules; not production adoption.                                            |
| [#1508](https://github.com/banshee-data/velocity.report/pull/1508) | WEB/IMPL+POSE   | Merged                | Citywide local coverage explorer; geometry provenance acceptance separate.        |
| [#1500](https://github.com/banshee-data/velocity.report/pull/1500) | BUILD/IMPL      | Merged                | Dependency updates.                                                               |
| [#1506](https://github.com/banshee-data/velocity.report/pull/1506) | PUB/IMPL        | Merged                | Public dependency update.                                                         |
| [#1504](https://github.com/banshee-data/velocity.report/pull/1504) | WEB/IMPL        | Merged                | Svelte dependency update.                                                         |
| [#1505](https://github.com/banshee-data/velocity.report/pull/1505) | DOCS/IMPL       | Merged                | Offline docs dependency update.                                                   |
| [#1497](https://github.com/banshee-data/velocity.report/pull/1497) | WEB/IMPL+POSE   | Merged                | SLAM debugger; two-anchor acceptance separate.                                    |
| [#1495](https://github.com/banshee-data/velocity.report/pull/1495) | INF/IMPL        | Merged                | Worktree and storage guard.                                                       |
| [#1503](https://github.com/banshee-data/velocity.report/pull/1503) | TRACK/RUN+VV    | Merged                | Competitor veto in shadow.                                                        |
| [#1499](https://github.com/banshee-data/velocity.report/pull/1499) | POSE/RUN        | Merged                | IMU-free route/facade study; no two qualified anchors.                            |
| [#1493](https://github.com/banshee-data/velocity.report/pull/1493) | VV/IMPL+MAP     | Merged                | Street Painter synthetic pilot.                                                   |
| [#1492](https://github.com/banshee-data/velocity.report/pull/1492) | FUSE/IMPL+STORE | Merged                | Offline sensor pairing spike.                                                     |
| [#1498](https://github.com/banshee-data/velocity.report/pull/1498) | MEAS/PLAN       | Merged                | Research review, no adoption.                                                     |
| [#1502](https://github.com/banshee-data/velocity.report/pull/1502) | TRACK/RUN+VV    | Merged                | Six-site shadow review.                                                           |
| [#1501](https://github.com/banshee-data/velocity.report/pull/1501) | VV/IMPL+TRACK   | Merged                | Movement and split review; independent labels separate.                           |
| [#1496](https://github.com/banshee-data/velocity.report/pull/1496) | SIM/FIX+PUB     | Merged                | Controller dropout diagnostic.                                                    |
| [#1494](https://github.com/banshee-data/velocity.report/pull/1494) | SCENE/PLAN      | Merged                | Shared replay/browse/export calculation plan.                                     |
| [#1491](https://github.com/banshee-data/velocity.report/pull/1491) | MAP/REV         | Merged                | Preserve crossing review evidence.                                                |
| [#1457](https://github.com/banshee-data/velocity.report/pull/1457) | PUB/IMPL+MEAS   | Merged                | Observed bumper speeds on homepage replay.                                        |
| [#1490](https://github.com/banshee-data/velocity.report/pull/1490) | WEB/FIX         | Merged                | Web dependency patch.                                                             |
| [#1489](https://github.com/banshee-data/velocity.report/pull/1489) | DOCS/IMPL+PUB   | Merged                | Accessible backlog and decision links.                                            |
| [#1471](https://github.com/banshee-data/velocity.report/pull/1471) | CAP/PLAN        | Merged                | LiDAR market review.                                                              |
| [#1402](https://github.com/banshee-data/velocity.report/pull/1402) | IOS/IMPL+CAP    | Merged                | iPhone/iPad capture, field proof remains separate.                                |
| [#1488](https://github.com/banshee-data/velocity.report/pull/1488) | SIM/IMPL+PUB    | Merged                | Race controls and offline updates.                                                |
| [#1487](https://github.com/banshee-data/velocity.report/pull/1487) | MAP/REV         | Merged                | Crossing evidence review.                                                         |

## Representation and maintenance

Inline blocks on outstanding rows follow D-37:

```text
- [#NNN] **P1** (#NNN) Deliverable: [plan](plans/example.md) `M` {math} {d=VV;k=REV;s=REF} `S-REF`
```

The domain block goes immediately before the final workstream; `s` is omitted
unless warranted. All other metadata retains its place. It is a proposed
additive D-37 convention, not an alteration of D-32 release caps.

[Historical classifications](../backlog-complete-domains.md) bind each exact
Complete row to its classification by the SHA-256 of the UTF-8 Markdown bullet
without its line ending. No task copy, new status or modification of historic
prose is stored. When moving a newly completed item, keep the ordinary Complete
row format, remove its inline domain block, and add the row digest and its
classification to the index. If the outcome changed, review the classification
rather than blindly copying it. A missing row or stale digest fails the check;
a line-number shift alone does not. An actually duplicated historic row is
flagged instead of assigning one digest to two different tasks.

### Filter and validate

Use the same source file and one small standard-library script. No generated
backlog should be edited, committed as duplicate task prose, or become a new
scheduling authority.

```bash
# Swift work, primary and directly related, including parked items
python3 scripts/backlog-domains.py --domain VV
# Only scheduled primary Swift work
python3 scripts/backlog-domains.py --domain VV --primary-only --state scheduled
# Native acceptance and evidence review (OR within one axis, AND across axes)
python3 scripts/backlog-domains.py --domain VV --kind VALID --kind REV
# Physical work, experiment runs, or their combination with a domain
python3 scripts/backlog-domains.py --kind FIELD
python3 scripts/backlog-domains.py --kind RUN --domain TRACK --domain STATE --domain MEAS --domain BODY
# Closed history and all-corpus counts
python3 scripts/backlog-domains.py --domain VV --state complete
python3 scripts/backlog-domains.py --state all --counts
# Current rows grouped by their existing plan links
python3 scripts/backlog-domains.py --domain VV --plans
# Check all domain assignments and original D-37 formatting separately
python3 scripts/backlog-domains.py --check
python3 scripts/check-backlog-format.py
```

A plan can contain multiple work types and domains. The `--plans` view derives
its domain set from current linked backlog rows, avoiding hand-maintained
duplicate `Domains:` fields across the plan corpus. The plan's domain set is
therefore an aggregate of its rows, not an instruction that a row inherit every
domain a broad plan mentions. Plans without links have no derived assignment;
do not invent a new task to fill that gap. The old proposal to add plan metadata
and hard CI cross-checks is deferred until this trial demonstrates useful
classification boundaries and the owner accepts the taxonomy. Cross-project
plan links and assumption-only references remain outside this local index.

### Remaining planning review and acceptance

- Review the sampled ambiguous assignments above, especially whether the
  owner prefers VV primary for a mixed editor/algorithm row or TRACK primary for
  a shadow study that also adds a Swift view.
- Verify the filtered output against the native, Svelte, registration and
  evidence workflows, and the recent PR cross-check. Do not equate code in main
  to accepted field/interactive work; reconcile missing acceptance items in
  the existing plans by explicit decision.
- The proposed backlog-prune changes consume these codes instead of inferring
  long labels and retain its existing PR/completeness/size checks. Once agreed,
  wire the standalone validation into docs CI as an explicit follow-up. No new CI gate,
  plan-wide metadata churn, promotion or scope expansion is required to review
  this draft.
- Prefer a new code only where tests of the assignment rule reveal a meaningful
  gap. A proposal must identify an example not covered without ambiguity and
  explain what neighbouring code excludes. Remove synonyms only with an
  explicit reviewed mapping; do not silently recode history.

No implementation of product features, new sensor tests, new experiments, or
release scheduling is part of this classification pass.
