# Decision audit

- **Status:** Living record; refreshed by release preparation. First audit October 19, 2026; states decided October 20, 2026

The state of each decision in the [decisions register](../../DECISIONS.md): whether the code and
the backlog still keep it, and what was done where they do not. The register records what was
decided and, in each entry's `Kept by:` line, what would fail if the decision were broken. This
audit records whether it currently holds. It is kept apart from the register so that the register
can keep its cadence of one or two edits a sprint (D-32).

## States

| State          | Meaning                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| Kept           | The code and the backlog agree with the entry                                                              |
| Drifted        | They disagree; the fix names a backlog item                                                                |
| Partly drifted | Part of the entry holds and part does not                                                                  |
| Overtaken      | Delivered work went past the entry; the entry is restated                                                  |
| Unbuilt        | Decided and scheduled, not yet built; a new entry is Unbuilt until the check in its `Kept by:` line exists |
| Pending        | Decided for a later release, as scheduled                                                                  |
| Superseded     | Replaced by a later entry, which it names                                                                  |

## Audit, October 20, 2026

The first audit was taken on October 19, 2026 in the [architecture
review](../../plans/platform-architecture-review-plan.md#p5-decisions-that-the-code-does-not-keep).
Ruth's pass on October 20 decided the states below and restated seven entries.

| Decision | Found | Evidence | Action, October 20 | State now |
| -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| D-01 | Kept | No fused transit table | Kept-by line added | Kept |
| D-02 | Kept | No FFT ingest | Kept-by line added | Kept |
| D-03 | Unbuilt | Scheduled v0.8.0 | Kept-by line added | Unbuilt |
| D-04 | Drifted | The entry said "v0.6 cycle"; the backlog places #391 in v0.5.8 | Restated without a milestone | Kept |
| D-05 | Kept | P1 v0.5.8, P2 and P4 v1.0, P3 v2.0 | Kept-by line added | Kept |
| D-06 | Partly drifted | Fix D's 0.25 default holds (`config/tuning.defaults.json`, `tracking_update.go`); the 0.15 run on kirk0 was not adopted; the cluster outlines from Fixes E and F draw by default in the visualiser, not debug-only | Restated, keeping the outlines on by the owner's choice; Kept-by line added | Kept |
| D-07 | Overtaken | The plan's Phase 9 is profile comparison; Swift-native labelling shipped through the annotation window (#656) | Restated as the profile comparison UI; duplicate backlog items to merge | Pending |
| D-08 | Kept | `typst_embed` is in the default build tags | Kept-by line added | Kept |
| D-09 | Kept | One product binary; the closure test that would keep it is planned | Kept-by line added | Kept |
| D-10 | Kept | One pi-gen image, one workflow, one os-list entry; the report ZIP carries the Typst sources, asserted in `typst_generate_test.go` | Restated without "tier"; rpi-image-gen parked; Kept-by line added | Kept |
| D-11 | Pending | go-echarts is in `go.mod`; report charts are Go SVG as decided; the non-report charts moved from v0.7 to v0.5.2 by the owner | Restated October 20 for v0.5.2; Kept-by line updated | Pending |
| D-12 | Partly drifted | Palette values agree across `palette.ts`, `palette.go` and DESIGN, pinned by `palette.test.ts`; the Svelte chart keeps its own copy; ECharts remains | Restated: ECharts leaves in v0.5.2 with its palette; Kept-by line added | Pending |
| D-13 | Pending | No containment at 3000 px; width wrappers exist at 48 and 96 rem; the v0.7.9 row lacked §5.7's bounds | v0.7.9 row amended with the bounds; Kept-by line added | Pending |
| D-14 | Drifted | Plot, stats and API wrappers, `--lidar-listen` and the foreground-forward flags remain; Make targets grew from 118 to 231 | Restated without "before v0.7.0"; the Make trim is Project F | Drifted |
| D-15 | Unbuilt | No partition or ATTACH code; the design said Draft and labelled four findings as CVEs they are not | Kept-by line added; the security review relabelled the findings as internal requirements (VR-SEC-002, 003, 005, 006) and left six contradictions and an auth precondition open; the owner settled them on October 21, 2026, and the design is Proposed | Unbuilt |
| D-16 | Drifted | The entry said "v0.8 placement"; the backlog now holds schedules in the queued safety reporting slot, after posted limits and the vector scene road layer they need | Restated: it follows the posted-limit record | Kept |
| D-17 | Drifted | The entry said `grid-heatmap` moved to a Go subcommand; none exists and the Python tool still runs from Make | Restated: `grid-heatmap` is retired | Restated: `grid-heatmap` retires once a Go-served grid view replaces it (amended October 20, 2026) | Drifted until the grid view lands and the tool is deleted |
| D-18 | Partly drifted | Per-track p50, p85 and p95 speed features in `l6objects/classification.go` and `features.go` | Kept-by line added | Partly drifted |
| D-19 | Kept | #352 | Kept-by line added | Kept |
| D-20 | Drifted | Nineteen survivors, listed in the [compatibility register](compatibility-register.md) | Restated with the consumer test and tombstones | Drifted until the register's v0.5.9 rows go |
| D-21 | Kept | `include_debug` in the protocol; the emitter's gate not traced | Kept-by line added | Kept, weakly verified |
| D-22 | Overtaken | `velocity device upgrade` reads `release.json` through `internal/ctl` and installs in place | Restated as operator-run upgrades | Kept |
| D-23 | Unbuilt | No `pkg/` directory, no code, no second consumer | Superseded by D-35 | Superseded |
| D-24 | Kept | No per-track speed percentile column in the schema | Kept-by line added | Kept |
| D-25 | Partly drifted | The drift check runs in two skills, not CI; personas run 117 to 286 non-empty lines against "about 40 to 80" | Kept-by line added; the length bound is an open question | Kept-by line added; the bound restated to about 400 lines on October 20, 2026; the failing CI step is a v0.5.11 row | Unbuilt (the CI check) |
| D-26 | Kept | `verify-static-elf.sh` and the static build workflow | Kept-by line added | Kept |
| D-27 | Unbuilt | The content tag hashes the size and the first chunk; no whole-file digest yet | Kept-by line added | Unbuilt |
| D-28 | Partly drifted | B10's deferral lapsed when B1 was measured; the rename clause predates D-31; three rows omitted clauses; the range-adaptive arm was measured but stayed open; W9 and W10 were not in the convergence plan | Restated; B10 to `/decision-review` with Euler; rows amended, a reading row each for the NHTSA spec and the rectangle paper, B11 parked, the eps arm completed, W9 and W10 added to the plan | Kept |
| D-29 | Partly drifted | The RTK probe is a v0.7.1 row and the plan's external reference; the test corpus non-goal lacked the second reopening trigger | Plan amended; Kept-by line added | Kept |
| D-30 | new | The closure test is planned for v0.5.9 | Entered | Unbuilt |
| D-31 | new | The three renames are scheduled in v0.5.3, and the register test lands first in the clip rename's series | Entered | Unbuilt |
| D-32 | new | Active plans counted by `report-plan-hygiene`; 18 active against a limit of twelve (11 `Active`, 7 `In progress`) | Entered | Drifted until the parking pass | Kept: twelve active after the parking pass; amended for breaking changes below 1.0 |
| D-33 | new | Twelve visualiser docs carry a "Source plan" header; those describing unbuilt features are to be removed | Entered | Drifted until the stubs go |
| D-34 | new | Scene assets are in git and copied into the image | Entered | Unbuilt |
| D-35 | new | The v0.8.0 incubation item moves to deferred | Entered | Kept |

D-06, D-10, D-12, D-13, D-15, D-28 and D-29 were audited later on October 20, 2026, at the owner's request, by a second Ruth pass; their rows are above.

D-15 review follow-up, October 21, 2026: the owner's storage choices are settled, but the design
is still unbuilt. Main appears once across history batches, and a month stays writable until
all touching sessions close and transit processing finishes. Crash recovery, reader admission,
cross-month links, and corrections to sealed months remain
[implementation blockers](../../radar/architecture/time-partitioned-data-tables.md#open-implementation-problems)
under #324; Proposed does not mean those problems have been solved.

D-18 and D-28 amendments, October 22, 2026: the [maths decision review](decision-review-maths-2026-10.md)
amended both entries, so their rows above are refreshed here without waiting for release
preparation. D-18 gained the nearest-rank rule for published aggregate speed percentiles, kept by
`internal/stats/nearest_rank_test.go`, which exists; its per-track percentile features are still
in `l6objects`, so it stays Partly drifted. D-28's B10 deferral lapsed and was renewed with a
trigger (the valid-following record pinned and l8fol0004 reported), so it stays Kept.

## October 26 decisions (D-36 and D-37)

**D-36 — Pending qualification:** layer ownership and the release schedule are now recorded in the
architecture and backlog. No physical-metric acceptance result is implied: the G-GEO-1,
G-UNC-1, G-SMO-1, and field reference gates remain unpassed unless their own evidence says
otherwise. The older audit's milestone evidence is a dated October 20 snapshot.

**D-37 — Kept in the backlog:** outstanding items carry priorities and workstream tags,
and `make check-backlog-format` verifies the metadata, known vocabulary and twelve-item
release cap. The completed ledger stays historical. Scientific gate validation remains separate.
The later D-37 revision replaces the historical workstream suffix with a primary tag and optional extra tags.
See [current D-37](../../DECISIONS.md#d-37--primary-backlog-tag-and-trailing-priority).

## October 27 decision (D-38)

**D-38 — Kept:** `make check-geometry-wording` exists, runs in `lint-docs` and its own CI
workflow, and passes. Its exclusions are named in the script, the vendored Gerardus contract among
them until gerardus#48 lands. Two publication-checklist items are open and scheduled, not drifted:
the published scene assets predate the context members the exporter now writes (the v0.7.8
re-export item), and the dataset licence is undeclared (D-34). No positional uncertainty is
computed yet; the estimator is specified, not implemented.

## How the audit runs

At each release, `/release-prep` will re-read every entry against its `Kept by:` line, record the
state here, and refuse its go decision when a state has changed without a register edit or a
backlog item. `/weekly-retro` will take the entries kept only by review in turn, a few a week.
Neither skill does this yet: the v0.5.9 decision-audit row wires them. A state
of Drifted always names the backlog item that fixes it.
