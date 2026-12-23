from __future__ import annotations

import hashlib
import importlib.machinery
import importlib.util
import sys
from argparse import Namespace
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "backlog-domains.py"
loader = importlib.machinery.SourceFileLoader("backlog_domains", str(SCRIPT))
spec = importlib.util.spec_from_loader("backlog_domains", loader)
MOD = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = MOD
loader.exec_module(MOD)

DOMAINS = {"VV": "Native", "TRACK": "Association", "REF": "Reference"}
KINDS = {"IMPL": "Build", "VALID": "Validate", "REV": "Review"}
OLD = "- [#5] Native controls delivered, operator acceptance pending."
DIGEST = hashlib.sha256(OLD.encode("utf-8")).hexdigest()
PENDING = (
    "- **P1** Native editor: [plan](plans/example.md) `M` {frontend} "
    "{d=VV;k=IMPL;s=REF} `S-UI`"
)
SECONDARY = "- **P0** Association: `S` {d=TRACK;k=VALID;s=VV} `S-GEO`"
PARKED = "- **P2** More review: `S` {d=REF;k=REV} `S-REF`"


def fixture() -> str:
    return "\n".join(
        [
            "## Next",
            "### v0.5.0",
            PENDING,
            SECONDARY,
            "## Parked",
            PARKED,
            "## Complete",
            OLD,
        ]
    )


def parse(data: str, history=None):
    return MOD.parse_rows(
        data,
        {DIGEST: MOD.Tags("VV", "IMPL")} if history is None else history,
        DOMAINS,
        KINDS,
    )


def args(**updates):
    defaults = dict(
        state=None,
        domain=None,
        kind=None,
        primary_only=False,
        priority=None,
        workstream=None,
        plan=None,
    )
    return Namespace(**(defaults | updates))


def test_filter_domain_and_kind_then_clear():
    rows, problems = parse(fixture())
    assert not problems
    assert len(MOD.select(rows, args(domain=["VV"]))) == 2
    assert len(MOD.select(rows, args(domain=["VV"], primary_only=True))) == 1
    assert [
        r.tags.domain for r in MOD.select(rows, args(domain=["VV"], kind=["VALID"]))
    ] == ["TRACK"]
    assert len(MOD.select(rows, args())) == 3
    assert len(MOD.select(rows, args(state=["complete"], domain=["VV"]))) == 1
    assert len(MOD.select(rows, args(state=["all"]))) == 4


def test_original_metadata_and_plan_filter():
    rows, problems = parse(fixture())
    assert not problems
    assert rows[0].text == PENDING.replace(" {d=VV;k=IMPL;s=REF}", "")
    assert rows[0].priority == "P1" and rows[0].stream == "S-UI"
    assert rows[0].plans == ("plans/example.md",)
    assert MOD.select(rows, args(plan=["plans/example.md"])) == [rows[0]]
    assert MOD.select(rows, args(state=["parked"])) == [rows[2]]
    assert rows[-1].text == OLD and rows[-1].state == "complete"


def test_missing_unknown_repeated_and_wrong_position():
    for bad in (
        PENDING.replace("{d=VV;k=IMPL;s=REF} ", ""),
        PENDING.replace("d=VV", "d=NO"),
        PENDING.replace("k=IMPL", "k=NO"),
        PENDING.replace("s=REF", "s=VV"),
        PENDING.replace("{d=VV;k=IMPL;s=REF}", "{d=VV;k=IMPL;s=REF} {d=VV;k=IMPL}"),
        PENDING + " trailing",
    ):
        _, problems = parse(fixture().replace(PENDING, bad))
        assert problems, bad


def test_history_binding_fails_closed_on_text_change_but_not_line_shift():
    _, problems = parse(fixture().replace(OLD, OLD + " New wording."))
    assert any("missing historical classification" in p for p in problems)
    assert any("orphan historical digest" in p for p in problems)
    rows, problems = parse("\n\n" + fixture())
    assert not problems
    assert rows[-1].text == OLD
    _, problems = parse(fixture() + "\n" + OLD)
    assert any("duplicate historical task text" in p for p in problems)


def test_real_backlog_and_historical_index():
    plan = MOD.PLAN.read_text(encoding="utf-8")
    domains = MOD.vocab_section(plan, "Domain vocabulary")
    kinds = MOD.vocab_section(plan, "Work kind vocabulary")
    rows, problems = MOD.parse_rows(
        MOD.BACKLOG.read_text(encoding="utf-8"),
        MOD.history_index(MOD.HISTORY.read_text(encoding="utf-8")),
        domains,
        kinds,
    )
    assert not problems
    assert all(r.tags.domain in domains and r.tags.kind in kinds for r in rows)
    assert any(r.tags.domain == "VV" for r in rows)
    assert any(r.state == "complete" for r in rows)
