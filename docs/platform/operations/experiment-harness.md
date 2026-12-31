# Experiment harness

- **Status:** Implemented runner and deployment files; NAS deployment and soak pending
- **Plan:** [Unattended experiment harness](../../plans/platform-experiment-harness-plan.md)
- **Next steps:** [Bounded queue, compatibility and deployment acceptance](../../plans/platform-experiment-harness-next-steps.md)

`velocity experiments` runs the mechanical steps of approved experiments on
arrow-worker without an agent session. It leaves interpretation, manual work,
reports, approval and adoption with the experiment author and owner.

## Run and inspect

Use the [host profile and installation files](../../../deploy/harness/README.md).
Keep captures read-only and all state, logs, generated configurations, recordings
and databases outside the checkout. Run one replay at a time.

```bash
velocity experiments tick -root /var/lib/velocity-harness/repo -host /var/lib/velocity-harness/host.json -dry-run
velocity experiments run ground0001 -root /var/lib/velocity-harness/repo -host /var/lib/velocity-harness/host.json
velocity experiments status -host /var/lib/velocity-harness/host.json
```

`run` selects one slug; `tick` selects every eligible slug, ranked by downstream
machine time, age and slug. Selection never changes a spec's approval. A clean,
checked-in local `main` is required. A dirty checkout or a different local head
refuses execution; no reset or stash hides local edits. Each unit checks Git again
before starting. The host status records the observed commit and skip reasons.

With `fetch_on_tick: true`, a tick fetches `origin/main` and fast-forwards a clean
local `main`. It never creates a merge commit. A network failure is recorded and
execution continues from the checked-in local revision. A failed fast-forward is
also reported; the operator resolves divergent history. `-offline` disables fetch
and publication; `-no-publish` disables publication while allowing fetch. A dry run
selects without fetching, building, replaying or publishing.

The timer's service account needs its exact Go toolchain and dependencies cached.
Executors are built through `make build-experiment-tools` into
`<evidence_root>/builds/<commit>/bin/`; each reports `-version`. Cache reuse checks
binary hashes and the pinned source commit. The worker and harness share the
state-estimation tool's argument builder. The CLI is in the `velocity` binary;
replay/evaluation tools remain separate stamped binaries, as the plan's interim
executor contract permits.

### Evidence on a share that refuses `O_EXCL`

The arrow NAS (NFSv3) refuses `chmod` and exclusive creates, which breaks `git worktree add`
and the executors' write-once files. Three host settings keep evidence there:

- `build_root` (absolute, optional) holds `builds/<commit>` on local disk instead of under
  `evidence_root`. The build cache is rebuildable.
- `stage_attempts: true` runs each attempt in `<stage_dir>/<run>/work` and copies the
  finished attempt to the evidence root with synced, non-exclusive writes. A failed copy fails
  that attempt and keeps the staged files.
- The harness's own records use `experiments.CreateTemp`, a checked random name without
  `O_EXCL`.

The build version is the `VERSION` file when a checkout carries one, else the Makefile's
`VERSION`. Executors receive `PATH`, `HOME`, `TMPDIR`, `LANG`, `LC_ALL`, `LD_LIBRARY_PATH` and
the eligibility settings `VELOCITY_COHORT_MANIFEST`, `VELOCITY_ANNOTATION_ROOT` and
`VELOCITY_ELIGIBILITY_DB`. Without a cohort manifest that assigns a capture and a use ledger,
development replays are refused; the harness does not assign cohorts.

## Spec compatibility and dependencies

Unversioned specs use the original contract. `spec_version: 1.0` is strict;
`1.<later minor>` accepts additional descriptive fields while keeping the understood
execution fields. A different major version is skipped before decoding the rest of
its header. Unsupported kinds, unknown execution parameters, stale tuning
fingerprints and unavailable capabilities are visible skips for that experiment;
they do not stop unrelated eligible experiments. Repository `validate` remains
strict so malformed current specs are caught in CI.

A manual step may carry `closed`. Implementation closures are a commit reachable
from local `main` or a squash PR reference such as `"#1006"`; decisions are `D-NN`
entries in `docs/DECISIONS.md`; capture, annotation and frozen-split closures use
`sha256:<64 hex digits>`. Reports use the existing report path. The validator checks
these locally. An unclosed manual predecessor blocks its dependent machine units;
the harness never closes it itself. Independent units can still run.

`depends_on` requires an answered predecessor. `needs_runs: [slug]` requires a
successful, complete run note checked into the local repository. A failed or
incomplete note does not release a data dependency. Fetching after a remote merge
makes that note available to the next scheduling pass.

## Executors and parameters

Use the [portable capture verification procedure](../../../data/experiments/corpora/README.md#verify-the-portable-catalogue)
before enabling a worker. The service checks the selected case against its
catalogue before building or starting a baseline or box replay. Missing files,
invalid PCAPNG section headers, link stubs and size or SHA-256 mismatches block
that spec without spending a replay attempt. The verifier itself is read-only.

Each host maps portable corpus/index files to its own absolute capture directory.
A corpus entry's optional `capture_root` overrides the global `capture_root` and
`capture_subdir` together. For example, bind `kirk-labelled` to
`/mnt/captures/lidar` on Linux or `/Volumes/lidar/lidar/pcaps` on Hydra, while
retaining the legacy `s2` subdirectory for the first-segment corpus. Both replay
executors use the same effective directory. Directory bindings participate in
the run identity. Capture names remain relative and cannot escape that directory.
The checked-in Kirk manifest selects kirk0 only; it does not supply labels or
approve a run. Advertise `pcap:kirk` after verifying service-user reads, and
`labels:kirk` only after installing reviewed references. A missing capability is
a host declaration failure, not proof that a file is absent.

Arms always name checked-in tuning files and their pinned fingerprints. Corpus
and index files are checked-in inputs, mapped by the host profile. The first
segment manifests select one capture from each of 23 screening sites, excluding
the held-out Embarcadero–Folsom site. Synthetic `case01` names do not identify an
archive capture: unattended corpus specs must name their sites explicitly.

| Kind                        | Supported parameters                                                     | Evidence and headline measures                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `state_estimation_baseline` | `ground_report`, `surface_ground`, `keep_evidence`, `warmup`, `duration` | Source hashes, deterministic summary, campaign metrics and spurious-cluster windows; frames, duration and confirmed tracks                   |
| `box_eval`                  | `lower_body`, `warmup`, `duration`                                       | Box summary and observations database; scored frames, confirmed tracks and wall time                                                         |
| `ground_truth_eval`         | `split_role` (`tuning` or `held_out`), `retention`                       | Frozen-reference paired per-frame score; HOTA, IDF1, MOTA, switches, fragmentations; optional pooled retention, fragmented and merged shares |
| `corpus_screen`             | `measures`                                                               | By default, the matching baseline's complete steady spurious-cluster window and lasting-track count                                          |

A named corpus screen may select `observed_clusters`, `frames_with_observations`
and `estimated_tracks` from the matching box replay's database. These count L4
observations, frames with observations and online track identities, respectively;
they do not establish confirmed vehicle counts or physical accuracy. The default
screen refuses an incomplete steady window and a box replay without a named
measure list. It never substitutes an unavailable measure with zero.

A `ground_truth_eval` host reference is keyed by `<slug>/<step>/<arm>` or
`<slug>/<step>` and contains `pack`, `manifest`, `split`, `a_db` and `b_db`. The
pack is reviewed truth, the manifest is its frozen split, and the two absolute
DB paths bind explicit, previously produced baseline and candidate estimate
versions. The evaluator's existing single-version and frozen-reference checks
remain authoritative. The harness does not invent a kirk replay or choose a
baseline from unrelated unit output. Configure these bindings before approving a
spec for unattended scoring. Use `retention: true` only with suitable retained
observation samples; the evaluator refuses inadequate evidence.

The optional `kirk0_tuning: true` parameter on the baseline and per-frame steps
selects the registered development protocol for the single `kirk0` case of
`kirk-labelled`. It replays the full capture with a six-second warm-up, 1024
samples and no settlement requirement. Scoring requires `split_role: tuning`
and the `kirk0-tuning` reference. Both arms declare online estimates. Per-frame
and retention scoring exclude the parked car `obj_788622b5`. The retention
domain floor stays at 50%. See the [Arrow check](../../lidar/operations/arrow-kirk0-tuning.md).

## Recovery and changed check-ins

The kernel lock covers the evidence root. Executor processes inherit it, so a
replay that survives a killed parent still prevents overlapping work. Under
systemd, `KillMode=control-group` also stops every descendant. Atomic, synced unit
records and per-attempt histories survive restarts. The ledger identifies the
unit by step, arm and case.

Each attempt has a fresh output directory. Failed staging databases are copied and
synced to that attempt's evidence directory before local scratch is removed. A
failed archive retains the source, and the next tick retries the archive before
starting another replay. A unit times out at three times its
estimate, and gets at most three attempts. A failed unit does not block unrelated
units. On restart, the original worker can recover an interrupted attempt under
the host lock when `reclaim` permits it; cross-worker reclaim also respects the
spec's policy and stale threshold. `reclaim: never` leaves recovery to the operator.
Completed units retain their original attempt and evidence. Their completion
receipts and summary digests are verified before reuse or publication; corrupt evidence refuses
reuse and remains available for investigation.

After correcting a failure, explicitly allow three more attempts without losing
successful units:

```bash
velocity experiments run host0001 -root /var/lib/velocity-harness/repo -host /var/lib/velocity-harness/host.json -retry-failed
```

The run stays at its pinned tool commit when a new check-in leaves the spec,
parameter files and data mappings unchanged. A spec, parameter file or corpus
manifest change supersedes remaining work and starts a fresh run. Source capture
hashes and frozen scoring inputs are checked before execution; changed bytes
refuse an attempt. Connectivity settings, budget changes and pause switches do
not reset the run's measurement identity.

Disk gates check both staging and evidence storage before every unit. The daily
machine-hour budget includes every retry's attempt history. A gate stops starting
work and records why; it does not sleep indefinitely. Create
`<evidence_root>/state/PAUSE`, or check in `config/harness.json` with `paused: true`,
to stop after the current unit. Remove the pause to resume on the next tick.
`status/heartbeat.json` describes the scheduling pass; `status/last-run.json`
contains current progress, publication status and any publication error.

### Worker monitoring

The 30-minute timer starts a one-shot service. An inactive service between ticks
is normal. The unit passes `-local-status /var/lib/velocity-harness/status` to
record startup before evidence access and mirror status locally. While executing
a spec the worker refreshes the heartbeat every minute. After a successful tick,
a new commit or Go version triggers an offline build of all three tools in
temporary storage. The service records the verified commit and Go version in
`status/build-ready`. A build failure fails the unit.

The separate five-minute timer checks local status, service and timer state,
Git sync, failed runs and NAS mount sources and modes. It tolerates 45 minutes
between idle or paused heartbeats and 15 minutes while checking or running.
Mount checks read the kernel mount table so a stalled share cannot block the
watchdog. They cannot prove the NAS is responding. A pulse shows worker liveness
and does not measure progress within a replay.

Failures go to the journal, active operator SSH terminals and a marker at
`~/.local/state/velocity-harness/alert` for subsequent logins. Identical alerts
repeat at most hourly. A healthy check clears the marker and reports recovery.
Inspect `journalctl -u velocity-harness -u velocity-harness-watch -u velocity-harness-alert`.
These local checks require a running host and systemd.

## Notes and connected publication

A run note contains pinned provenance, arm fingerprints, named headline measures,
per-unit wall time and estimate, attempt counts, failures and summary digests.
It is capped at 64 KiB and lives initially at
`<evidence_root>/notes/<slug>/<run-id>.md`. It is a measurement record, never the
experiment's interpretive report. Raw output remains under the evidence root.

Publication is disabled on arrow-worker. Keep `publish` absent and the service
flag `-no-publish` in place. The following describes the optional code path.
Review credential isolation and enforce the allowed PR operations before enabling it.
The worker mints a short-lived installation token from the local RSA key. It
creates a `harness/<slug>/<run-id>` branch at the pin and an initial draft PR as
the visible claim. At step boundaries it updates only the one note under
`data/experiments/runs/<slug>/<run-id>.md`. A branch containing any other change
refuses publication. Network errors are retained in status and retried on a later
tick without discarding local evidence.

Once machine work is complete, the PR becomes ready. The worker waits across
ticks for checks on the exact head SHA, at least one completed check, successful
commit statuses, and a review query showing no unresolved thread or requested
changes, with any required approval satisfied. More than 100 checks or review
threads require operator handling. A green PR stays open for human review and
merge. A later tick recognises a human merge. Failed and blocked runs retain
their drafts for recovery.

Without publication, copy a finished note into
`data/experiments/runs/<slug>/<run-id>.md`, review it, run
`velocity experiments check-note <path>` and `make check-no-results
check-harness-notes`, then check it in normally. Checked-in notes are write-once.
The `harness-pr.yml` guard rejects edits to existing notes and any other path on
a `harness/` branch. Do not publish an in-progress note manually: later changes
would violate that contract.

The runner was installed on arrow-worker on 2026-11-13 and completed one fixture replay
of kirk0 (30 s, 300 frames, 35 confirmed tracks) on local and on NAS evidence with
identical measures. That is installation evidence only: it ran no approved experiment and
is not the soak.

The local recovery, scheduling, Git sync, App publication gates and note guard
have automated tests. The NAS installation, real App credentials, reproduced
report bands, a held-out scoring acceptance and the week-long deployment soak
still require their own recorded evidence. These are not established by runner
unit tests.

### Labelled scoring preflight

Before building or replaying a spec containing `ground_truth_eval`, selection checks
that every scoring unit has a host reference binding. Arm-specific bindings take
precedence over the step-wide fallback. Each binding needs a named split, a readable
absolute pack directory, and readable, non-empty regular files for its split manifest
and both estimate databases. Missing inputs appear as `scoring preflight` skips in
both dry runs and normal ticks, without consuming replay attempts.

These are availability checks. The evaluator still verifies the frozen split's pins,
reviewed reference membership, and the estimate versions. Install a complete linked
label set and pack, retaining the revisions the split pins, then configure explicit
baseline and candidate database bindings before advertising `labels:kirk`. The
capability alone neither supplies references nor closes a spec's manual steps.
