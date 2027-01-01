# Repository instructions

This is the canonical repository-wide guide for coding agents. Tool-specific entry points import
or link to this file; update shared agent instructions here rather than copying them into wrappers.

Read [the coding standards](.github/knowledge/coding-standards.md) for repository conventions.
Domain-specific knowledge remains in its canonical module under `.github/knowledge/`; reference
that module when adding guidance instead of restating its rules here.

## Check capacity before unattended work

On machines with the [storage preflight](docs/plans/platform-agent-storage-plan.md)
enabled, use the configured launcher before adding worktrees or starting heavy jobs.
Check for the repository-local `vr-worktree-add` and `vr-storage` Git aliases. Where
installed, use `git vr-worktree-add` for a new checkout and `git vr-storage` with
the estimated peak and foreground command for heavy phases. A storage hold pauses
new writes. Report it and keep recovery work available. Do not bypass a hold by
switching to a temporary checkout or an unverified mount. Use `git vr-watch status`
where installed. If a managed job pauses, recover space and request a checked
`git vr-watch resume`. Keep the supervising process alive. Detached development
servers and scene export clients cannot be supervised by this launcher; its Make
guard refuses those managed goals. Do not treat a direct admission-only check as
automatic pausing.

## Keep experiment findings in Git and raw outputs local

Required evidence and large working files belong on the directly attached `/Volumes/lidar`
volume. The NAS is a final archival store; local development, replay, alignment, builds and
validation must work with it disconnected. Never replace required local evidence with a
NAS-only copy or symlink, or delete it merely because an archival copy passed verification.
Before cleanup, trace service configuration, symlinks, dataset indexes and database/blob
references. Keep their complete dependency set local and verify it without NAS access.
See [local evidence storage](docs/platform/operations/local-evidence-storage.md) and the
[free-space workflow](.claude/skills/free-space/SKILL.md).

Commit detailed, human-readable experiment reports in `docs/`. Preserve the question, methods,
arm definitions, numerical findings (including per-case summaries where they affect the decision),
interpretation, limitations, frozen provenance, and recommendations. Reports must distinguish
observed measurements from physical validation and explain what the evidence does not establish.
Link reports from the relevant README, plan, and development-log entry. A report is part of the
engineering record, not disposable output; do not remove it when cleaning up raw results.

A generated experiment run note is the narrow exception to the authored-report rule:
`data/experiments/runs/<slug>/<run-id>.md` may contain the harness's bounded, generated,
write-once provenance and named headline tables (64 KiB maximum). It must pass
`make check-harness-notes`; it adopts nothing and does not replace an authored report.
Raw evidence, row-level metrics and runtime state remain local. See the
[harness runbook](docs/platform/operations/experiment-harness.md).

Never commit raw experiment, replay, analysis, or benchmark outputs on any branch or PR. Recordings,
row-level data, generated metric/configuration dumps, runtime logs, coverage output, database
snapshots, and campaign state belong outside the checkout or in ignored local output directories.
Do not attach raw output to a report or rename it into `docs/` to evade this rule. Edited summary
tables and numerical findings that explain the experiment belong in the written report.

Directories named `results` at any depth are local output only. Never stage them, create a raw
results branch, or bypass the ignore rule with `git add -f`. Keep reusable implementation and
hand-authored test fixtures in their normal source locations. Reports must be readable without
links to untracked repository output; describe archived evidence and retain provenance identifiers
without importing raw artefacts.

Before committing or pushing, run `make check-no-results` and inspect the staged diff. The guard
rejects `results` directories; review must also catch raw outputs placed elsewhere. Fix a failing
check by removing output from the index while preserving needed local evidence. When a report is
mixed into an output directory, move and edit the report into `docs/` before removing that directory
from Git. For a branch that has already committed raw results, remove them from the proposed
commits as well as its final tree before publishing the PR. Do not rewrite shared main history.

## Keep documents in the repository

Write every document as Markdown in this repository: reports, records, briefs, design notes,
plans, reviews, findings, and notes meant to outlive the conversation. Commit it on a branch and
review it in a pull request like code. Do not create documents in agent-native storage (Claude
artifacts or Claude Docs, ChatGPT or Gemini canvases, Copilot pages, shared chats, or documents
made through a Notion or Google Docs connector), even when a tool's own guidance says to create
its document first: those stores are private to one account, unversioned and invisible to the
next agent. Short answers asked in chat stay in chat. An interactive preview may be shown while
working, but its source and any write-up are committed. When someone explicitly asks for a copy
in agent storage, make it after the repository file and have it name the file as canonical.

Committed Markdown must not link to agent-native storage for its content;
`make check-agent-doc-links` enforces this in CI. To write or move a document, follow the
[repo-docs skill](.claude/skills/repo-docs/SKILL.md).

## Run experiments from checked-in parameter sets

Run each experiment arm from a tuning config file in `config/experiments/`, not from flags or
patches typed at the time. If no file holds the arm's parameters, build one before the runs: copy
`config/tuning.defaults.json`, change only the keys the arm changes, and add a row to
`config/experiments/README.md` naming each changed key and the report. Run the arm from that file:
the replay form's Tuning Config dropdown on the LiDAR Status page (`/app/lidar/status`),
`tuning_config` on `POST /api/lidar/pcap/start`,
`--config` at startup, or a replay tool's `-tuning`. Record the file's path and fingerprint in the
report's provenance, and commit the file with the report. A parameter set is hand-authored
configuration, not raw output, so it belongs in Git. `go test ./internal/config -run Experiment`
fails when a set changes a key its row does not name. Steps, the server's limits on applying a file,
and the mapping from replay experiment names to keys are in
[config/CONFIG.md](config/CONFIG.md#experiment-parameter-sets).

## Project

**velocity.report** is a privacy-preserving traffic monitoring platform. It measures vehicle speeds using radar and LiDAR sensors mounted on a Raspberry Pi. No cameras, no licence plates, no PII: by architecture, not policy.

Canonical tenets: [TENETS.md](TENETS.md). Full architecture: [ARCHITECTURE.md](ARCHITECTURE.md).

### Purpose of geometry and scene data

The platform measures traffic and the physical structure around it. Geometry, scene and prior data
is measured spatial data: observed or inferred positions, extents and surfaces at a stated time.
[Geometry priors: data purpose](docs/geometry-priors-data-purpose.md) is canonical for what the
records describe, the context they carry and the vocabulary to use. Describe such data as measured,
observed or inferred geometry, and do not add direction for recreating a structure from it.
`make check-geometry-wording` (part of `make lint-docs`) flags the phrases to avoid.

## Commands

The Makefile is the canonical entry point. Run `make help` for the command overview.

### Quality gate (every commit must pass)

```bash
make lint      # Check Go, web, docs, and repository hygiene
make format    # Format Go, web, macOS, Markdown, and SQL
make test      # Run maintained test suites
```

### Per-language validation

```bash
# Go
make format-go && make lint-go && make test-go && make build-radar-local

# Web
make format-web && make lint-web && make test-web && make build-web
```

### Building

```bash
make build-velocity            # Single multi-call velocity binary (server + device + tune)
make build-radar-local         # Build velocity-report-local (requires libpcap)
make build-velocity-linux      # velocity, Linux ARM64 with pcap
make build-velocity-mac        # velocity, macOS ARM64 with pcap
make build-velocity-mac-intel  # velocity, macOS AMD64 with pcap
make build-velocity-static     # Fully static Linux AMD64 and ARM64 binaries via Docker (D-26)
make build-web                 # Svelte frontend → web/build/
make build-public-html         # Public site → public_html/_site/
make build-docs-offline        # Embedded repository docs → docs_html/_site/
make build-mac                 # macOS visualiser (requires Xcode)
```

If `make build-radar-local` fails due to missing pcap: `brew install libpcap` (macOS) or `sudo apt-get install libpcap-dev` (Linux).

Build through `make`, never a bare `go build`. The Makefile's LDFLAGS stamp `version.Version`, `GitSHA` and `BuildTime`, and a bare build leaves all three unset: the binary then reports `vdev` / `git sha: unknown`, and so does everything it writes. A VRLOG header and a published scene asset both record `build_version` and `build_git_sha`, which is how a recording is traced back to the code that made it — once it says `dev`/`unknown` that cannot be reconstructed. A bare build also drops the `typst_embed` tag.

`make build-radar-local` builds the embedded offline docs first, so it needs pnpm on PATH. Confirm the stamp after building:

```bash
./velocity-report-local version   # expect v<VERSION> and git sha == HEAD
```

### Development servers

```bash
make dev-go              # Go server with radar disabled (localhost:8080)
make dev-go-lidar        # Go server with LiDAR enabled (gRPC mode)
make dev-go-lidar-both   # Go server with LiDAR + 2370 foreground forward
make dev-web             # Vite dev server (localhost:5173)
make dev-public-html            # Public site preview (localhost:8090)
make dev-docs-offline    # Repository docs preview (localhost:8093)
```

### Running a single test

```bash
# Go: single package or test
go test ./internal/lidar/l4perception/... -v
go test ./internal/lidar/l5tracks -run '^TestKalmanPredict$' -v

# Web (Jest): single file or test name
cd web
pnpm run test -- path/to/file.test.ts
pnpm run test -- -t "test name regex"
```

### Setup (first time)

```bash
make install-web          # SvelteKit app dependencies
make install-public-html         # Public site dependencies
make install-docs-offline # Embedded repository docs dependencies
make install-python       # Local dev Python tooling
```

### Other useful targets

```bash
make proto-gen        # Regenerate Go + Swift protobuf stubs
go run ./cmd/velocity report pdf --config report.json --db sensor_data.db --output ./reports
make test-go-cov      # Go tests with coverage (→ coverage.html)
make test-perf-all    # LiDAR perf gate across every gated profile
make perf-baseline-all # Recapture perf baselines (median of 5 runs)
```

A tuning change moves the config fingerprint, which makes the perf gate refuse the
committed baselines rather than compare against them. Recapture in the same change:
see [performance-regression-testing.md](docs/lidar/operations/performance-regression-testing.md).

### Publishing runs (`make scene-assets`)

A run replays every site in full — around forty minutes each, most of a day for
the set — so anything it starts with wrong is paid for twice. Check all of this
before starting one, not an hour in.

1. **Pull, then build.** `git pull` and `make build-radar-local`. A run from a
   stale checkout publishes tracks the current pipeline would not produce, and
   the perception commits that move them land often. Being a few days behind is
   enough to matter.
2. **Check the stamp.** `./velocity-report-local version` must report the
   Makefile's `VERSION` and a git sha equal to `HEAD`. `vdev` / `unknown` means
   it was not built by `make`; rebuild rather than publishing assets that cannot
   say what made them.
3. **One database.** The server's `--db-path` and `publish-scenes.py` must name
   the same file — the script reads the run records the server writes, and
   `DB_PATH` sets both. A mismatch is invisible until each replay finishes and
   the export that follows fails on a database that was never there.
4. **Machine paths go in `local.mk`**, untracked, per the header of the Makefile.
   Passing them per-invocation is how they end up disagreeing between the server
   and the publisher.
5. **`make scene-assets-status` is the preflight.** It resolves every site to
   packets and checks the run records are readable. It must pass clean first.

If a replay finished but its export failed, the VRLOG on disk is complete: export
from it again rather than replaying. The recording is the expensive half, and a
failed run leaves it behind on purpose.

Published scene assets are measured spatial data. Before publishing or describing them, work
through the [publication checklist](docs/geometry-priors-data-purpose.md#publication-checklist).

## Architecture

The system has four independent components communicating over HTTP and gRPC:

```mermaid
flowchart TB
	Radar["Radar <br> (serial)"]
	Lidar["LiDAR <br> (ethernet)"]
	GRPC[gRPC API <br> :50051]
	GRPC --> Vis[macOS visualiser]
	API[HTTP API <br> :8080 <br> radar + LiDAR]
	API --> Vis
	API --> Web["Web <br> (Svelte)"]
	API --> PDF[PDF report]
	Go --> API
	Go --> GRPC
	Go["Go binary"]
	DB <--> Go
	DB[("SQLite")]
	Radar --> Go
	Lidar --> Go
```

### Data-flow notes for AI agents

- The physical deployment diagram in [ARCHITECTURE.md](ARCHITECTURE.md) was simplified on purpose.
- Detailed host and network facts now live in tables: network configuration and key runtime paths.
- Canonical LiDAR layer topology (including the L1-L10 concept chart and reading notes) lives in [ARCHITECTURE.md#segmented-concept-status-chart](ARCHITECTURE.md#segmented-concept-status-chart).
- Treat this file as the high-level map; use [ARCHITECTURE.md](ARCHITECTURE.md) for authoritative detail.

### Go server (`cmd/`, `internal/`)

The core. Runs as a systemd service on Raspberry Pi (ARM64 Linux). Handles:

- **Radar ingest** (`internal/radar/`): serial port reader for OmniPreSense OPS243-A → inserts `radar_data` and `radar_objects`
- **LiDAR ingest** (`internal/lidar/`): UDP packet decoder for Hesai Pandar40P → layered perception pipeline (L1–L9)
- **Transit worker**: background sessionisation of `radar_data` → `radar_data_transits`
- **HTTP API** ([internal/api/](internal/api/)): radar stats, config, capabilities, report generation, sites, site-config periods, timeline, transit worker control, DB stats, SVG chart endpoints (`/api/charts/timeseries|histogram|comparison`)
- **LiDAR HTTP API** ([internal/lidar/server/](internal/lidar/server/)): registered on the same main mux (`--listen`, default `127.0.0.1:8080`); the separate :8081 listener is retired. Replay and recording, tuning parameters, sweeps, grid and regions, chart JSON (`/api/lidar/chart/*`), and the background grid SVG (`/api/charts/grid`)
- **Offline docs** ([internal/docsite/](internal/docsite/)): serves the embedded Eleventy docs site at `/docs/` on the main HTTP mux; source is `embed` (default) or `disk`
- **gRPC server** (`internal/lidar/l9endpoints/`): streams `FrameBundle` protobufs to the macOS visualiser; supports live, PCAP replay, VRLOG replay, and synthetic modes

### LiDAR perception pipeline (`internal/lidar/l*`)

Layer pipeline (L1–L9; L7 is unimplemented):

For the canonical L1-L10 model and concept chart, see [ARCHITECTURE.md#segmented-concept-status-chart](ARCHITECTURE.md#segmented-concept-status-chart).

| Layer | Package         | Purpose                                                                                         |
| ----- | --------------- | ----------------------------------------------------------------------------------------------- |
| L1    | `l1packets/`    | Hesai UDP decode, PCAP replay; sub-packages `network/` and `parse/`                             |
| L2    | `l2frames/`     | Frame assembly from raw points, polar↔Cartesian geometry, frame export                          |
| L3    | `l3grid/`       | Background model (EMA baseline + EMA of absolute deviation), foreground extraction, region mgmt |
| L4    | `l4perception/` | DBSCAN clustering, OBB estimation (PCA), ground removal, voxel downsampling                     |
| L5    | `l5tracks/`     | Kalman-filtered MOT, Hungarian assignment, OBB heading smoothing, track coasting                |
| L6    | `l6objects/`    | Track classification (vehicle, pedestrian, noise) and quality assessment                        |
| L8    | `l8analytics/`  | Run metrics, cross-run comparisons, scoring, percentile helpers                                 |
| L8    | `l8behaviour/`  | Behaviour: following gap and time gap, local path, leader choice, exposure                      |
| L9    | `l9endpoints/`  | gRPC streaming, VRLOG recording/replay (protobuf), chart data for the web                       |

**`pipeline/`** is the composition root: it orchestrates L3–L6 and is the only package that imports from all layer packages; layer packages never import `pipeline/`.

**Pipeline depth** is set by the per-layer `engine` selector in the tuning config: `"none"` disables a layer, and disabled layers must form a suffix (L5 cannot run without L4). That yields three depths — `l3-only`, `detect`, `full` — derived rather than configured separately, with ready-made configs in `config/profiles/`.

Parameter tuning: `internal/lidar/sweep/`; combinatorial sweep, auto-tuner, and HINT (human-involved) tuner.

Mathematical references for each layer: `data/maths/`.

### Database (`internal/db/`)

SQLite via `modernc.org/sqlite` (pure-Go; bundled SQLite version pinned in `go.mod`). JSON-first schema: raw sensor events stored as JSON with generated columns for indexed fields. WAL mode enabled.

Key tables: `radar_data`, `radar_objects`, `radar_data_transits`, `radar_transit_links`, `lidar_bg_snapshot`, `site`, `site_config_periods`. Migrations: `internal/db/migrations/`. Use `DROP COLUMN` directly in new migrations (SQLite 3.35+).

### Go PDF report pipeline (`internal/report/`)

Produces PDF reports: direct DB queries → SVG charts ([internal/report/chart](internal/report/chart)) → Typst data/templates ([internal/report/typst](internal/report/typst)) → `typst compile`. No Python or HTTP round-trip. Entry points: `POST /api/generate_report` (HTTP handler) and `velocity report pdf` (CLI subcommand in [internal/cmd/server/pdf.go](internal/cmd/server/pdf.go)).

### Python PDF generator — removed

`tools/pdf-generator/` was removed from the repository. The Go pipeline above handles all PDF generation.

### Web frontend (`web/`)

Svelte 5 + TypeScript + Vite. Fetches from Go HTTP API. Dev server on `:5173`; production build served as static files by the Go server. The LiDAR operator pages (Status with the replay and recording form, Debug, Regions, Sweeps) live under `/app/lidar/`; their charts use LayerChart.

### macOS visualiser (`tools/visualiser-macos/`)

Swift/SwiftUI/Metal app (macOS 14+, M1+). gRPC client streaming `FrameBundle` protos from the Go server. Renders 3D point clouds, track bounding boxes, and trails. Supports live, replay, and synthetic modes.

### Protobuf (`proto/`)

[proto/velocity_visualiser/v1/visualiser.proto](proto/velocity_visualiser/v1/visualiser.proto) defines `VisualiserService` and `FrameBundle`. Regenerate with `make proto-gen`.

## Agents

The Claude Code personas are defined in `.claude/agents/`; their invocation syntax is specific to
that client. Use the agent mechanism supported by the active tool.

| Agent      | Domain                                    | Class     | File                                                 |
| ---------- | ----------------------------------------- | --------- | ---------------------------------------------------- |
| **Appius** | Implementation, code review, migrations   | Technical | [.claude/agents/appius.md](.claude/agents/appius.md) |
| **Euler**  | Algorithms, maths, statistical validation | Technical | [.claude/agents/euler.md](.claude/agents/euler.md)   |
| **Grace**  | Architecture, design docs, feature specs  | Technical | [.claude/agents/grace.md](.claude/agents/grace.md)   |
| **Malory** | Security, pen test, privacy verification  | Technical | [.claude/agents/malory.md](.claude/agents/malory.md) |
| **Flo**    | Planning, sequencing, risk, coordination  | Editorial | [.claude/agents/flo.md](.claude/agents/flo.md)       |
| **Terry**  | Documentation, UX copy, release notes     | Editorial | [.claude/agents/terry.md](.claude/agents/terry.md)   |
| **Ruth**   | Scope decisions, tradeoffs, arbitration   | Both      | [.claude/agents/ruth.md](.claude/agents/ruth.md)     |

Paired Copilot definitions live in [.github/agents/](.github/agents/). Check drift with `make check-agent-drift`.

Each agent references the shared knowledge modules in `.github/knowledge/` rather than restating project facts. See `docs/platform/operations/agent-preparedness.md` for the full layered knowledge architecture.

## Skills

The following repository workflow skills are available as Claude Code slash commands:

| Skill                     | Command                               | Purpose                                                                                    |
| ------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------ |
| plan-graduation           | `/plan-graduation <plan>`             | Graduate a completed plan to symlink, consolidate into hub doc                             |
| plan-review               | `/plan-review [plan]`                 | Scope, technical, and risk review of a design plan                                         |
| review-pr                 | `/review-pr [PR/branch]`              | Security, correctness, and maintainability review                                          |
| address-pr-comments       | `/address-pr-comments [PR]`           | Triage PR review comments, apply fixes in per-area commits, draft replies                  |
| ship-change               | `/ship-change`                        | Format → lint → test → build → commit                                                      |
| weekly-retro              | `/weekly-retro`                       | Weekly backlog health, plan consistency, and drift check                                   |
| standup                   | `/standup`                            | Daily repo and worktree standup with priorities                                            |
| security-review           | `/security-review [path]`             | Security audit: static analysis, fuzz targets, checklist                                   |
| trace-matrix              | `/trace-matrix [task-group]`          | Trace backend surfaces against MATRIX.md                                                   |
| fix-links                 | `/fix-links [path]`                   | Fix dead links and stale backtick paths in Markdown                                        |
| style-fix                 | `/style-fix [path]`                   | STYLE.md conformance pass: auto-fix safe issues, honour ignore markers                     |
| width-check               | `/width-check [path]`                 | Advisory: report Markdown prose lines over 100 columns (never fails CI)                    |
| devlog-update             | `/devlog-update`                      | Update devlog from git history since last entry                                            |
| backlog-prune             | `/backlog-prune [--scan-all-prs]`     | Groom backlog: PR audit, release theme coherence, L/XL splits                              |
| update-pr-description     | `/update-pr-description [PR]`         | Generate PR title and description from the branch diff                                     |
| docs-release-prep         | `/docs-release-prep [--scope X]`      | Links, graduation, simplify, split, questions, disk image prep                             |
| release-prep              | `/release-prep [--scope X]`           | Full release gate: format, lint, test, build, drift, style, docs, changelog                |
| research-briefing         | `/research-briefing [--since]`        | Weekly LiDAR and safety literature review: discover, evaluate against the repo, brief      |
| lidar-market-review       | `/lidar-market-review [date]`         | Fortnightly LiDAR price review: update the market watch Latest table and log               |
| podcast-transcript        | `/podcast-transcript <url>`           | Two-pass ASR of a podcast, reconciled and checked; full text archived, docs summarise      |
| run-experiments           | `/run-experiments [12h] [area]`       | Unattended experiment run: pick the most impactful, rule first, adopt what passes, PR each |
| experiment-review         | `/experiment-review [goal]`           | Weekly queue review: rank next experiments, labelling priorities, superseded items, specs  |
| decision-review           | `/decision-review [scope]`            | High-capability preparation of open project, schema, maths, and research decisions         |
| decision-review-voice     | `/decision-review-voice <packet>`     | Lightweight discussion; save confirmed choices as ready for integration                    |
| decision-review-integrate | `/decision-review-integrate <packet>` | High-capability review, downstream updates, PR, and focused return questions               |
| free-space                | `/free-space [--min-mb N]`            | Find disk space to free; keep required evidence on lidar and archive optional copies       |
| repo-docs                 | `/repo-docs [topic or link]`          | Write or move a document as repository Markdown, never in agent-native storage             |
| vv-survey-review          | `/vv-survey-review`                   | Resume VV registration, crossing and browser checks by approach                            |
| game-design               | `/game-design [topic/files/PR]`       | Frame game discussion and review with World, Physics, Traffic, Goals, UI, and Data         |

Skill definitions: [.claude/skills/\*/SKILL.md](.claude/skills/).

The [decision-review guide](docs/platform/operations/decision-review.md) explains the report,
voice handoff, decision log, and integration checkpoints. Model selection and voice availability
depend on the active client; the packet carries context across clients and sessions.

### SF game design and review

For discussion, implementation, or review affecting the SF game, read and apply the
[game-design skill](.claude/skills/game-design/SKILL.md) and its
[shared framing](.github/knowledge/game-design.md). This includes `public_html/src/sf/**`,
`public_html/src/js/sf-*`, `public_html/src/js/__tests__/sf-*`,
`public_html/sf-*`, `tools/sf-drive/**`, and `docs/ui/sf-*.md`, plus shared code when the
change affects the game. Use World, Physics, Traffic, Goals, UI, and Data as the exact anchors;
a change may span several. Apply the framing to code reviews as well as authored changes.
Codex and Copilot skill entry points link to the canonical procedure; folder/path instructions
route game reviews to it without applying game terminology to unrelated platform work.

## Development log updates

Feature PRs add unique Markdown fragments under `docs/devlog-fragments/pending/` rather than editing
`docs/DEVLOG.md`. Follow [the fragment workflow](docs/devlog-fragments/README.md) for format, exemptions,
and consolidation. A twice-weekly helper folds landed fragments into the journal in one PR.
Experiment reports still need a devlog entry: link the report from the fragment.

## Commit format

See [.github/knowledge/coding-standards.md](.github/knowledge/coding-standards.md) for the full prefix table and rules. AI edits always include `[ai]` plus the language tag.

Commits that change behaviour must include test updates for affected code in the same commit. Do not split the test update into a follow-up.

## Key conventions

See [.github/knowledge/coding-standards.md](.github/knowledge/coding-standards.md) for production paths, product names, version format, formatting rules, and documentation update policy.

- **Speed percentiles** (`p85`, `p98`) are aggregate over a population of vehicle max speeds, not per-track observations
