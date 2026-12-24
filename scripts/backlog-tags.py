#!/usr/bin/env python3
"""Validate and filter the canonical backlog's primary and extra tags (D-32/D-37).

Run from any directory: python3 scripts/backlog-tags.py --tag VV
"""

from __future__ import annotations

import argparse
import re
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKLOG = ROOT / "docs" / "BACKLOG.md"
PLAN = ROOT / "docs" / "plans" / "domain-tag-vocabulary-plan.md"

CODE = r"(?:VV|[A-Z]{3,5})"
ITEM = re.compile(
    rf"^- (?:\[#\d+\] )*(?:\(#\d+\) )?(?:\*\*(P[012])\*\* )?" rf"\{{({CODE})\}} (.+)$"
)
EXTRA_TAGS = re.compile(rf" \{{({CODE}(?:, {CODE})*)\}}$")
MISPLACED_TAGS = re.compile(
    rf"(?<!\S)(?:\{{{CODE}(?:, *{CODE})*\}}|\[{CODE}(?:, *{CODE})*\])(?!\S)"
)
SIZE = re.compile(r" `(S|M|L|XL)`$")
LEGACY = re.compile(r"(?:\{(?:math|frontend)\}|\{d=|`S-[A-Z]+(?:-[A-Z]+)*`)")
MISPLACED_PREFIX = re.compile(r"^(?:\[#\d+\]|\(#\d+\))(?: |$)")
RELEASE = re.compile(r"^### (v\d+\.\d+\.\d+)\b")
PLAN_LINK = re.compile(r"\]\((plans/[a-zA-Z0-9._/-]+\.md)(?:#[^)]*)?\)")
STATES = ("scheduled", "parked", "external", "deferred", "complete")
CAP = 12
WORK_QUALIFIERS = frozenset(
    {"BUG", "FIELD", "OPER", "PLAN", "REV", "RUN", "VALID", "WRITE"}
)


@dataclass(frozen=True)
class Row:
    line: int
    text: str
    section: str
    state: str
    tags: tuple[str, ...]
    priority: str | None
    size: str | None
    plans: tuple[str, ...]


def vocabulary(data: str) -> dict[str, str]:
    section = data.split("## Tag vocabulary\n", 1)
    if len(section) != 2:
        raise ValueError("missing tag vocabulary heading")
    table = section[1].split("\n## ", 1)[0]
    codes: dict[str, str] = {}
    for line in table.splitlines():
        match = re.match(r"^\| `([^`]+)`\s*\|\s*([^|]+)\|", line)
        if not match:
            continue
        code, label = match.groups()
        if not re.fullmatch(CODE, code):
            raise ValueError(f"invalid vocabulary code: {code}")
        if code in codes:
            raise ValueError(f"duplicate vocabulary code: {code}")
        codes[code] = label.strip()
    if not codes:
        raise ValueError("empty tag vocabulary")
    return codes


def parse_rows(data: str, codes: dict[str, str]) -> tuple[list[Row], list[str]]:
    section = ""
    state = "scheduled"
    release: str | None = None
    counts: dict[str, int] = {}
    rows: list[Row] = []
    problems: list[str] = []
    for n, line in enumerate(data.splitlines(), 1):
        if line.startswith("## "):
            section = line[3:]
            release = None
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
        elif line.startswith("### "):
            section = line[4:]
            found_release = RELEASE.match(line)
            if found_release:
                release = found_release.group(1)
        if not line.startswith("- "):
            if (
                release is not None
                and line.strip()
                and not (
                    line.startswith("#")
                    or re.fullmatch(r'<a\s+id="[^"]+"></a>', line)
                    or (line.startswith("<!--") and line.endswith("-->"))
                )
            ):
                problems.append(
                    f"line {n}: milestone content must be a one-line backlog item; "
                    "move rationale and delivery history to the linked plan"
                )
            continue
        if release is not None and state == "scheduled":
            counts[release] = counts.get(release, 0) + 1
        try:
            item = ITEM.match(line)
            if not item:
                raise ValueError(
                    "expected optional references and priority, then one primary tag {VV}"
                )
            priority, primary, body = item.groups()
            if primary in WORK_QUALIFIERS:
                raise ValueError("the primary tag must describe the main subject")
            extra = EXTRA_TAGS.search(body)
            tags = (primary,)
            if extra:
                tags += tuple(extra[1].split(", "))
            untagged = body[: extra.start()] if extra else body
            size_match = SIZE.search(untagged)
            size = size_match[1] if size_match else None
            if state != "complete" and (priority is None or size is None):
                raise ValueError(
                    "expected priority before the primary tag and size before any extra tags"
                )
            deliverable = untagged[: size_match.start()] if size_match else untagged
            if (
                not deliverable.strip()
                or MISPLACED_TAGS.search(deliverable)
                or MISPLACED_PREFIX.match(deliverable)
                or LEGACY.search(body)
            ):
                raise ValueError(
                    "expected a deliverable followed by at most one extra tag list"
                )
            if len(tags) != len(set(tags)):
                raise ValueError("duplicate tags")
            unknown = sorted(set(tags) - codes.keys())
            if unknown:
                raise ValueError(f"unknown tags: {', '.join(unknown)}")
            if re.search(r"\*\*P[012]\*\*", deliverable):
                raise ValueError("priority must appear before the primary tag")
            rows.append(
                Row(
                    n,
                    line,
                    section,
                    state,
                    tags,
                    priority,
                    size,
                    tuple(dict.fromkeys(PLAN_LINK.findall(body))),
                )
            )
        except ValueError as exc:
            problems.append(f"line {n}: {exc}")
    for name, count in sorted(counts.items()):
        if count > CAP:
            problems.append(f"{name}: {count} outstanding items, maximum {CAP}")
    return rows, problems


def select(rows: list[Row], args: argparse.Namespace) -> list[Row]:
    states = set(args.state or STATES[:-1])
    if "all" in states:
        states = set(STATES)
    return [
        row
        for row in rows
        if row.state in states
        and set(args.tag or ()).issubset(row.tags)
        and (not args.any_tag or bool(set(args.any_tag).intersection(row.tags)))
        and (not args.priority or row.priority in args.priority)
        and (not args.plan or any(p in row.plans for p in args.plan))
    ]


def print_counts(rows: list[Row], codes: dict[str, str]) -> None:
    counts = Counter(code for row in rows for code in row.tags)
    print(f"{len(rows)} items (tag counts overlap; do not sum them)")
    print("Tag    Items  Meaning")
    for code in sorted(codes):
        print(f"{code:<5}  {counts[code]:>5}  {codes[code]}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", type=Path, default=BACKLOG)
    parser.add_argument("--vocabulary", type=Path, default=PLAN)
    parser.add_argument(
        "--tag", action="append", help="repeat to require all of these tags"
    )
    parser.add_argument(
        "--any-tag", action="append", help="match at least one of these tags"
    )
    parser.add_argument("--state", action="append", choices=(*STATES, "all"))
    parser.add_argument("--priority", action="append", choices=("P0", "P1", "P2"))
    parser.add_argument(
        "--plan", action="append", help="relative to docs/, e.g. plans/example.md"
    )
    parser.add_argument(
        "--plans", action="store_true", help="derive tag sets per linked plan"
    )
    parser.add_argument("--counts", action="store_true")
    parser.add_argument(
        "--check", action="store_true", help="validate all rows and release caps"
    )
    args = parser.parse_args()
    try:
        codes = vocabulary(args.vocabulary.read_text(encoding="utf-8"))
        unknown = sorted(set((args.tag or []) + (args.any_tag or [])) - codes.keys())
        if unknown:
            raise ValueError(f"unknown tags: {', '.join(unknown)}")
        rows, problems = parse_rows(args.file.read_text(encoding="utf-8"), codes)
        if problems:
            print("\n".join(problems), file=sys.stderr)
            return 1
    except (OSError, ValueError) as exc:
        print(exc, file=sys.stderr)
        return 1
    if args.check:
        print(
            f"Backlog tags, priority, size and release caps passed ({len(rows)} items)."
        )
        return 0
    chosen = select(rows, args)
    if args.counts:
        print_counts(chosen, codes)
    elif args.plans:
        index: dict[str, set[str]] = {}
        for row in chosen:
            for path in row.plans:
                index.setdefault(path, set()).update(row.tags)
        for path, tags in sorted(index.items()):
            print(f"{path}: {', '.join(sorted(tags))}")
    else:
        print(f"{len(chosen)} items")
        for row in chosen:
            print(f"docs/BACKLOG.md:{row.line} [{row.state}; {row.section}] {row.text}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
