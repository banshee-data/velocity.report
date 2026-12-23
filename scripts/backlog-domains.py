#!/usr/bin/env python3
"""Filter the canonical backlog by deliverable domain and work kind.

No task moves or changes its completion state. Historical tags are keyed by
the exact UTF-8 row digest, so reordering the immutable history is harmless.
Run from any directory: python3 scripts/backlog-domains.py --domain VV
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKLOG = ROOT / "docs" / "BACKLOG.md"
PLAN = ROOT / "docs" / "plans" / "domain-tag-vocabulary-plan.md"
HISTORY = ROOT / "docs" / "backlog-complete-domains.md"

CODE = r"(?:VV|[A-Z]{3,5})"
BLOCK = re.compile(
    rf" \{{d=({CODE});k=({CODE})(?:;s=({CODE}))?\}}(?= `S-[A-Z]+(?:-[A-Z]+)*`$)"
)
STREAM = re.compile(r"`(S-[A-Z]+(?:-[A-Z]+)*)`$")
PRIORITY = re.compile(r"^- (?:\[#\d+\] )?\*\*(P[012])\*\* ")
PLAN_LINK = re.compile(r"\]\((plans/[a-zA-Z0-9._/-]+\.md)(?:#[^)]*)?\)")
STATES = ("scheduled", "parked", "external", "deferred", "complete")


@dataclass(frozen=True)
class Tags:
    domain: str
    kind: str
    secondary: str | None = None

    def includes(self, domain: str, primary_only: bool = False) -> bool:
        return self.domain == domain or (not primary_only and self.secondary == domain)


@dataclass(frozen=True)
class Row:
    line: int
    text: str
    section: str
    state: str
    tags: Tags
    priority: str | None
    stream: str | None
    plans: tuple[str, ...]


def vocab_section(data: str, heading: str) -> dict[str, str]:
    section = data.split(f"## {heading}\n", 1)
    if len(section) != 2:
        raise ValueError(f"missing vocabulary heading: {heading}")
    table = section[1].split("\n## ", 1)[0]
    codes: dict[str, str] = {}
    for line in table.splitlines():
        match = re.match(r"^\| `([^`]+)`\s*\|\s*([^|]+)\|", line)
        if match:
            code, label = match.groups()
            if not re.fullmatch(CODE, code):
                raise ValueError(f"invalid vocabulary code: {code}")
            if code in codes:
                raise ValueError(f"duplicate vocabulary code: {code}")
            codes[code] = label.strip()
    if not codes:
        raise ValueError(f"empty vocabulary: {heading}")
    return codes


def validate_tags(tags: Tags, domains: dict[str, str], kinds: dict[str, str]) -> None:
    if tags.domain not in domains:
        raise ValueError(f"unknown primary domain: {tags.domain}")
    if tags.kind not in kinds:
        raise ValueError(f"unknown work kind: {tags.kind}")
    if tags.secondary is not None:
        if tags.secondary not in domains:
            raise ValueError(f"unknown secondary domain: {tags.secondary}")
        if tags.secondary == tags.domain:
            raise ValueError(f"secondary duplicates primary domain: {tags.domain}")


def history_index(data: str) -> dict[str, Tags]:
    parts = data.split("```text\n")
    if len(parts) != 2 or "\n```" not in parts[1]:
        raise ValueError("expected one text block in historical index")
    index: dict[str, Tags] = {}
    for line in parts[1].split("\n```", 1)[0].splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        fields = line.split()
        if len(fields) not in (3, 4) or not re.fullmatch(r"[0-9a-f]{64}", fields[0]):
            raise ValueError(f"malformed historical index row: {line}")
        digest, *codes = fields
        if digest in index:
            raise ValueError(f"duplicate historical digest: {digest}")
        index[digest] = Tags(*codes)
    return index


def parse_rows(
    data: str,
    historical: dict[str, Tags],
    domains: dict[str, str],
    kinds: dict[str, str],
) -> tuple[list[Row], list[str]]:
    section = ""
    state = "scheduled"
    rows: list[Row] = []
    problems: list[str] = []
    seen_history: set[str] = set()
    for n, line in enumerate(data.splitlines(), 1):
        if line.startswith("## "):
            section = line[3:]
            if section == "Complete":
                state = "complete"
            elif section.startswith("Parked"):
                state = "parked"
            elif section.startswith("External"):
                state = "external"
            elif section.startswith("v∞.0"):
                state = "deferred"
            else:
                state = "scheduled"
        if line.startswith("### "):
            section = line[4:]
        if not line.startswith("- "):
            continue
        priority = PRIORITY.match(line)
        stream = STREAM.search(line)
        try:
            if state == "complete":
                digest = hashlib.sha256(line.encode("utf-8")).hexdigest()
                if digest in seen_history:
                    raise ValueError(
                        "duplicate historical task text; disambiguate before classifying"
                    )
                seen_history.add(digest)
                if digest not in historical:
                    raise ValueError(f"missing historical classification: {digest}")
                tags = historical[digest]
                original = line
            else:
                matches = list(BLOCK.finditer(line))
                if len(matches) != 1 or line.count("{d=") != 1:
                    raise ValueError(
                        "expected one domain block immediately before the workstream"
                    )
                tags = Tags(*matches[0].groups())
                original = BLOCK.sub("", line)
            validate_tags(tags, domains, kinds)
            rows.append(
                Row(
                    n,
                    original,
                    section,
                    state,
                    tags,
                    priority.group(1) if priority else None,
                    stream.group(1) if stream else None,
                    tuple(dict.fromkeys(PLAN_LINK.findall(original))),
                )
            )
        except ValueError as exc:
            problems.append(f"line {n}: {exc}")
    for digest in sorted(set(historical) - seen_history):
        problems.append(f"orphan historical digest: {digest}")
    return rows, problems


def select(rows: list[Row], args: argparse.Namespace) -> list[Row]:
    states = set(args.state or ("scheduled", "parked", "external", "deferred"))
    if "all" in states:
        states = set(STATES)
    return [
        row
        for row in rows
        if row.state in states
        and (
            not args.domain
            or any(row.tags.includes(d, args.primary_only) for d in args.domain)
        )
        and (not args.kind or row.tags.kind in args.kind)
        and (not args.priority or row.priority in args.priority)
        and (not args.workstream or row.stream in args.workstream)
        and (not args.plan or any(p in row.plans for p in args.plan))
    ]


def print_counts(
    rows: list[Row], domains: dict[str, str], kinds: dict[str, str]
) -> None:
    primary = Counter(row.tags.domain for row in rows)
    participating = Counter(
        code for row in rows for code in (row.tags.domain, row.tags.secondary) if code
    )
    print(f"{len(rows)} items (participating domains include explicit secondary tags)")
    print("Domain  Primary  Participating  Deliverable")
    for code in sorted(domains):
        print(
            f"{code:<6}  {primary[code]:>7}  {participating[code]:>13}  {domains[code]}"
        )
    print("\nWork kind  Items")
    counts = Counter(row.tags.kind for row in rows)
    for code in sorted(kinds):
        print(f"{code:<9}  {counts[code]:>5}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", type=Path, default=BACKLOG)
    parser.add_argument("--history", type=Path, default=HISTORY)
    parser.add_argument("--vocabulary", type=Path, default=PLAN)
    parser.add_argument("--domain", action="append", help="repeat for an OR filter")
    parser.add_argument("--kind", action="append", help="repeat for an OR filter")
    parser.add_argument(
        "--primary-only", action="store_true", help="ignore secondary domains"
    )
    parser.add_argument("--state", action="append", choices=(*STATES, "all"))
    parser.add_argument("--priority", action="append", choices=("P0", "P1", "P2"))
    parser.add_argument(
        "--workstream", action="append", help="keep existing S-* workstreams"
    )
    parser.add_argument(
        "--plan", action="append", help="relative to docs/, e.g. plans/example.md"
    )
    parser.add_argument(
        "--plans", action="store_true", help="derive domain sets per linked plan"
    )
    parser.add_argument("--counts", action="store_true")
    parser.add_argument(
        "--check", action="store_true", help="check all rows and historical bindings"
    )
    args = parser.parse_args()
    try:
        plan = args.vocabulary.read_text(encoding="utf-8")
        domains = vocab_section(plan, "Domain vocabulary")
        kinds = vocab_section(plan, "Work kind vocabulary")
        history = history_index(args.history.read_text(encoding="utf-8"))
        for code in args.domain or []:
            if code not in domains:
                raise ValueError(f"unknown domain: {code}")
        for code in args.kind or []:
            if code not in kinds:
                raise ValueError(f"unknown work kind: {code}")
        rows, problems = parse_rows(
            args.file.read_text(encoding="utf-8"), history, domains, kinds
        )
        if problems:
            print("\n".join(problems), file=sys.stderr)
            return 1
    except (OSError, ValueError) as exc:
        print(exc, file=sys.stderr)
        return 1
    if args.check:
        print_counts(rows, domains, kinds)
        return 0
    chosen = select(rows, args)
    if args.counts:
        print_counts(chosen, domains, kinds)
    elif args.plans:
        index: dict[str, set[str]] = {}
        for row in chosen:
            for path in row.plans:
                index.setdefault(path, set()).add(row.tags.domain)
                if row.tags.secondary:
                    index[path].add(row.tags.secondary)
        for path, codes in sorted(index.items()):
            print(f"{path}: {','.join(sorted(codes))}")
    else:
        print(f"{len(chosen)} items")
        for row in chosen:
            tags = row.tags
            label = f"{tags.domain}/{tags.kind}" + (
                f"+{tags.secondary}" if tags.secondary else ""
            )
            print(
                f"docs/BACKLOG.md:{row.line} [{row.state}; {row.section}; {label}] {row.text}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
