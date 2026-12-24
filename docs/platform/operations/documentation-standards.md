# Documentation standards

Rules and conventions for Markdown documentation across the velocity.report repository, covering metadata format, structure, and prose style.

Active plans:

- [platform-documentation-standardisation-plan.md](../../plans/platform-documentation-standardisation-plan.md)
- [line-width-standardisation-plan.md](../../plans/line-width-standardisation-plan.md)

## Metadata format

All docs under `docs/` use the `- **Key:** value` canonical metadata format.
Enforced by [scripts/check-doc-header-metadata.py](../../../scripts/check-doc-header-metadata.py) via `make lint-docs`.

### Key normalisation (applied)

- `Layer` → `Layers`
- `Related variants` → `Related`
- `Last updated` → banned (see below)

### Banned Keys

The following metadata keys are banned and removed automatically:

| Key                    | Reason                                                                |
| ---------------------- | --------------------------------------------------------------------- |
| `Author`, `Authors`    | Duplicates `git blame`; credits the last editor, not the right people |
| `Created`, `Date`      | Duplicates `git log`; goes stale immediately                          |
| `Last Updated`         | Duplicates `git log`; goes stale immediately                          |
| `Original Design Date` | Duplicates `git log`; goes stale immediately                          |

Enforced via `BANNED_KEYS` and `RE_KEY_DATE_SUFFIX` in the metadata checker.

## Structure rules

1. Capability docs remain under [docs/lidar/](../../lidar) and [docs/radar/](../../radar).
2. Client docs remain under [docs/ui/](../../ui).
3. Data science references live under `data/`, with stable maths docs in
   [data/maths/](../../../data/maths) and proposals in [data/maths/proposals/](../../../data/maths/proposals).
4. Execution work remains under [docs/plans/](../../plans).
5. Root keeps only governance/reference docs (`README`, `COVERAGE`, `DEVLOG`).
6. A doc that describes or publishes geometry, scene or prior data calls it measured spatial data
   and links [geometry priors: data purpose](../../geometry-priors-data-purpose.md) instead of
   restating it.

## Opening paragraph rule

Every doc must have an opening paragraph after the `# Title` heading.
Source order:

1. Existing opening summary paragraph in the same file.
2. `Overview` / `Goal` / `Summary` / `Objective` section lead paragraph.
3. Main-branch equivalent file's opening narrative paragraph.
4. Manual editor-written summary (only when none of the above exists).

Constraints:

- One or two sentences describing document coverage.
- Must be narrative text, not filename echoes, status labels, or changelog
  fragments.

Research notes and plans are checked by `make check-doc-structure`: one title, an opening
narrative before the first section, canonical Status metadata, and no skipped heading levels.
Graduated plan symlinks keep their canonical reference document's structure.

## Research and plan sections

Use the [plan template](../../plans/TEMPLATE.md) as a guide, retaining topic-specific sections
and existing link anchors. Include Design decisions for agreed choices and Open questions for
unresolved choices; recommendations remain proposals until their approval is recorded. A checklist
tracks implementation and does not resolve a design question.

Research assessments separate Evidence (or Research reviewed), interpretation, proposed validation,
and Open questions. Their Status states whether the note is research only. Reference metadata names
the canonical BibTeX keys; adding a bibliography entry verifies source identity, not its results.
`make check-citation-coverage` checks DOI/arXiv mentions in all research notes and plans against
the bibliography and checks their explicit reference keys. Author-only mentions still require the
[reference audit](../../lidar/operations/brief/reference-audit.md).

Each outstanding backlog row puts existing PR and issue references first, followed by priority and
one primary tag in braces. After the description and links, put size if recorded and any extra tags last.
Milestone prose, wrapped items, delivery history and acceptance rationale belong in the linked plan.
The `make check-backlog-format` target checks the row format. Completed history retains its
original claims, links and status, with any recorded priority and size.

## Line-Width standard: 100 columns

100 is the single line-width standard across all code and documentation.
For the canonical constants register, see
[MAGIC_NUMBERS.md](../../../MAGIC_NUMBERS.md).

### Data supporting the choice

| Language | Files | ≤100 compliance |
| -------- | ----: | --------------: |
| Go       |   428 |           98.9% |
| Python   |    72 |           99.6% |
| TS/JS    |    44 |           99.8% |
| Svelte   |    17 |           99.2% |
| Swift    |    35 |           99.7% |

Three of five formatters already default to 100. Every language reaches
≥98.9% compliance at this width.

### Formatter configuration

| File                                                                            | Setting                |
| ------------------------------------------------------------------------------- | ---------------------- |
| [scripts/check-prose-line-width.py](../../../scripts/check-prose-line-width.py) | `DEFAULT_WIDTH = 100`  |
| `pyproject.toml`                                                                | `line-length = 100`    |
| `.golangci.yml`                                                                 | `lll: line-length 100` |
| [web/.prettierrc](../../../web/.prettierrc)                                     | Already 100            |
| `.swift-format`                                                                 | Already 100            |
| [.sql-formatter.json](../../../.sql-formatter.json)                             | Stays at 70 (expr)     |

### Exemptions

- Tables, lists, code blocks, and headings in Markdown
- String literals in Go (`lll` configured to skip)
- SQL expression width (separate concern, stays at 70)
- Vendored/minified files

### Excluded files

Two files are excluded from prose-width checking entirely:

- **[CHANGELOG.md](../../../CHANGELOG.md)** — almost entirely list items (already excluded by
  the checker); the few remaining prose lines are release intro paragraphs
  that read better long.
- **[docs/DECISIONS.md](../../DECISIONS.md)** — single-line register entries with dense link
  references; wrapping them hurts scanability more than it helps
  readability.

### Enforcement rollout

1. **Phase 1**: Config changes (no source reformatting)
2. **Phase 2**: Mechanical reformat + `.git-blame-ignore-revs`
3. **Phase 3**: Weekly nag PR via GitHub Actions
4. **Phase 4**: Optional CI gate (`continue-on-error: true`, then `false`)
5. **Phase 5**: Opt-in pre-commit hook

## Validation gates

Run on every docs refactor:

1. Link integrity: `check_docs_links.sh`
2. Opening paragraph presence
3. No placeholder values (no filename echoes or status labels)
4. Drift report: list files using main-derived paragraph vs manual fallback

## CI integration

- Weekly lint-autofix workflow (Monday 06:00 UTC) runs `--fix` mode.
- `make lint-docs` (check) and `make format-docs` (fix) Makefile targets.
- Standard documented in [.github/knowledge/coding-standards.md](../../../.github/knowledge/coding-standards.md)
  § Documentation Metadata.

## Edit governance

1. Do not run blanket rewrite scripts without dry-run output and approval.
2. Batch edits must include a candidate report before writes.
3. Metadata automation must skip files where candidate text is non-narrative.

## Error message voice

Consistent, humane voice across all user-facing error messages: Go server,
web frontend, Python tools, and shell scripts.

### Principles

1. **Sentence case**: error messages start with a capital, do not end with a
   full stop.
2. **Name the problem, not the user**: "Cannot open database" rather than
   "You provided an invalid path".
3. **Include a next step**: where possible, tell the reader what to try.
4. **Diagnostic hints** use `: try X` suffix or `\nTry: X` on a new line.

### Scope

The voice audit covers every user-visible string: HTTP error responses,
CLI `log.Fatalf` messages, web UI toast/error components, PDF generator
warnings, and shell script output.
