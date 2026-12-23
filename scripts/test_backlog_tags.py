from __future__ import annotations

import importlib.machinery
import importlib.util
import sys
from argparse import Namespace
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "backlog-tags.py"
loader = importlib.machinery.SourceFileLoader("backlog_tags", str(SCRIPT))
spec = importlib.util.spec_from_loader("backlog_tags", loader)
MOD = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = MOD
loader.exec_module(MOD)

CODES = {"VV": "Native", "TRACK": "Association", "REF": "Reference",
         "IMPL": "Build", "VALID": "Validate", "REV": "Review", "MATHS": "Mathematics"}
PENDING = "- [VV, REF, IMPL] [#6] (#9) Native editor: [plan](plans/example.md) `M` **P1**"
RELATED = "- [TRACK, VV, VALID] Association: `S` **P0**"
PARKED = "- [REF, REV, MATHS] More review: `S` **P2**"
HISTORICAL = "- [VV, IMPL] [#5] Native controls delivered, operator acceptance pending."


def fixture():
    return "\n".join(["## Next", "### v0.5.0", PENDING, RELATED,
                      "## Parked", PARKED, "## Complete", HISTORICAL])


def args(**updates):
    defaults = dict(state=None, tag=None, any_tag=None, priority=None, plan=None)
    return Namespace(**(defaults | updates))


def test_filter_single_tags_and_intersection_union():
    rows, problems = MOD.parse_rows(fixture(), CODES)
    assert not problems
    assert len(MOD.select(rows, args(tag=["VV"]))) == 2
    assert MOD.select(rows, args(tag=["VV", "VALID"])) == [rows[1]]
    assert MOD.select(rows, args(tag=["VV"], any_tag=["VALID", "IMPL"])) == rows[:2]
    assert MOD.select(rows, args(any_tag=["TRACK", "MATHS"])) == rows[1:3]
    assert MOD.select(rows, args(state=["complete"], tag=["VV"])) == [rows[-1]]
    assert len(MOD.select(rows, args(state=["all"]))) == 4


def test_metadata_and_plan_filters():
    rows, problems = MOD.parse_rows(fixture(), CODES)
    assert not problems
    assert rows[0].text == PENDING
    assert rows[0].priority == "P1" and rows[0].size == "M"
    assert rows[0].plans == ("plans/example.md",)
    assert MOD.select(rows, args(plan=["plans/example.md"])) == [rows[0]]
    assert MOD.select(rows, args(priority=["P0"])) == [rows[1]]
    assert MOD.select(rows, args(state=["parked"])) == [rows[2]]
    assert rows[-1].text == HISTORICAL and rows[-1].priority is None


def test_reject_missing_unknown_duplicate_and_legacy_tags():
    for bad in (
        PENDING.replace("[VV, REF, IMPL] ", ""),
        PENDING.replace("VV,", "BAD,"),
        PENDING.replace("REF,", "VV,"),
        PENDING.replace("IMPL]", "IMPL] [REF]"),
        PENDING.replace(" `M`", " {frontend} `M`"),
        PENDING.replace(" `M`", " {math} `M`"),
        PENDING.replace(" `M`", " {d=VV;k=REV} `M`"),
        PENDING + " `S-UI`",
        PENDING.replace(" **P1**", ""),
        PENDING.replace(" `M`", ""),
        PENDING.replace("Native editor", "**P0** Native editor"),
    ):
        _, problems = MOD.parse_rows(fixture().replace(PENDING, bad), CODES)
        assert problems, bad
    _, problems = MOD.parse_rows(fixture().replace("[VV, IMPL] ", "", 1), CODES)
    assert problems


def test_cap_prose_and_wrapped_items():
    header = "## Next\n### v0.5.0"
    data = "\n".join([header] + [PENDING.replace("Native editor", f"Editor {i}") for i in range(13)])
    _, problems = MOD.parse_rows(data, CODES)
    assert problems == ["v0.5.0: 13 outstanding items, maximum 12"]
    data = header + "\nProse\n" + PENDING + "\n  wrapped prose\n"
    _, problems = MOD.parse_rows(data, CODES)
    assert len(problems) == 2 and all("milestone content" in p for p in problems)


def test_historical_prose_and_anchors():
    data = fixture().replace("### v0.5.0", '### v0.5.0\n<a id="old"></a>\n<!-- Anchor retained. -->')
    rows, problems = MOD.parse_rows(data, CODES)
    assert not problems and rows[-1].text == HISTORICAL
    rows, problems = MOD.parse_rows(data.replace(HISTORICAL, HISTORICAL + " `S`"), CODES)
    assert not problems and rows[-1].size == "S"


def test_real_backlog():
    codes = MOD.vocabulary(MOD.PLAN.read_text(encoding="utf-8"))
    rows, problems = MOD.parse_rows(MOD.BACKLOG.read_text(encoding="utf-8"), codes)
    assert not problems and rows
    assert all(set(r.tags) <= codes.keys() for r in rows)
    assert any("VV" in r.tags for r in rows)
    assert any(r.state == "complete" for r in rows)
