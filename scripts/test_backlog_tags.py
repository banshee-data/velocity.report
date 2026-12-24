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

CODES = {
    "VV": "Native",
    "TRACK": "Association",
    "REF": "Reference",
    "BUG": "Defect repair",
    "VALID": "Validate",
    "REV": "Review",
    "MATHS": "Mathematics",
}
PENDING = "- [#6] (#9) **P1** {VV} Repair the native editor: [plan](plans/example.md) `M` {REF, BUG}"
RELATED = "- **P0** {TRACK} Association: `S` {VV, VALID}"
PARKED = "- **P2** {REF} More review: `S` {REV, MATHS}"
HISTORICAL = "- [#5] {VV} Native controls delivered, operator acceptance pending."


def fixture():
    return "\n".join(
        [
            "## Next",
            "### v0.5.0",
            PENDING,
            RELATED,
            "## Parked",
            PARKED,
            "## Complete",
            HISTORICAL,
        ]
    )


def args(**updates):
    defaults = dict(state=None, tag=None, any_tag=None, priority=None, plan=None)
    return Namespace(**(defaults | updates))


def test_filter_single_tags_and_intersection_union():
    rows, problems = MOD.parse_rows(fixture(), CODES)
    assert not problems
    assert len(MOD.select(rows, args(tag=["VV"]))) == 2
    assert MOD.select(rows, args(tag=["VV", "VALID"])) == [rows[1]]
    assert MOD.select(rows, args(tag=["VV"], any_tag=["VALID", "BUG"])) == rows[:2]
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
        PENDING.replace("{VV} ", ""),
        PENDING.replace("{VV}", "{BAD}"),
        PENDING.replace("{VV}", "{BUG}"),
        PENDING.replace("{REF, BUG}", "{REF, FIX}"),
        PENDING.replace("{REF, BUG}", "{REF, IMPL}"),
        PENDING.replace(" `M` {REF, BUG}", " {REF, BUG} `M`"),
        PENDING.replace("{VV}", "{VV, REF}"),
        PENDING.replace("{REF, BUG}", "{BAD, BUG}"),
        PENDING.replace("{REF, BUG}", "{VV, BUG}"),
        PENDING.replace("{REF, BUG}", "{REF, REF}"),
        PENDING.replace("[#6]", "[#6] {REF}"),
        PENDING.replace("{REF, BUG}", "{REF} {BUG}"),
        PENDING.replace(" `M`", " `S-UI` `M`"),
        PENDING.replace(" `M`", " {frontend} `M`"),
        PENDING.replace(" `M`", " {math} `M`"),
        PENDING.replace(" `M`", " {d=VV;k=REV} `M`"),
        PENDING + " `S-UI`",
        PENDING.replace(" **P1**", ""),
        PENDING.replace(" `M`", ""),
        PENDING.replace("{VV}", "[VV]"),
        PENDING.replace("{REF, BUG}", "[REF, BUG]"),
        PENDING.replace("[#6] (#9) **P1** {VV}", "**P1** {VV} [#6] (#9)"),
        PENDING.replace(" **P1**", "") + " **P1**",
        PENDING.replace("Repair the native editor", "**P0** Repair the native editor"),
    ):
        _, problems = MOD.parse_rows(fixture().replace(PENDING, bad), CODES)
        assert problems, bad
    _, problems = MOD.parse_rows(fixture().replace("[#5] {VV}", "[#5]"), CODES)
    assert problems


def test_cap_prose_and_wrapped_items():
    header = "## Next\n### v0.5.0"
    data = "\n".join(
        [header]
        + [
            PENDING.replace("Repair the native editor", f"Editor {i}")
            for i in range(13)
        ]
    )
    _, problems = MOD.parse_rows(data, CODES)
    assert problems == ["v0.5.0: 13 outstanding items, maximum 12"]
    data = header + "\nProse\n" + PENDING + "\n  wrapped prose\n"
    _, problems = MOD.parse_rows(data, CODES)
    assert len(problems) == 2 and all("milestone content" in p for p in problems)


def test_related_subjects_and_qualifier_share_one_list():
    item = "- **P1** {VV} Repair track and reference inspection. `M` {TRACK, REF, BUG}"
    rows, problems = MOD.parse_rows(item, CODES)
    assert not problems
    assert rows[0].tags == ("VV", "TRACK", "REF", "BUG")
    assert MOD.select(rows, args(tag=["VV", "BUG"])) == rows


def test_primary_tag_without_extras():
    item = "- **P1** {VV} Review samples `S`"
    rows, problems = MOD.parse_rows(item, CODES)
    assert not problems
    assert rows[0].tags == ("VV",)


def test_historical_prose_and_anchors():
    data = fixture().replace(
        "### v0.5.0", '### v0.5.0\n<a id="old"></a>\n<!-- Anchor retained. -->'
    )
    rows, problems = MOD.parse_rows(data, CODES)
    assert not problems and rows[-1].text == HISTORICAL
    rows, problems = MOD.parse_rows(
        data.replace(HISTORICAL, HISTORICAL + " `S`"), CODES
    )
    assert not problems and rows[-1].size == "S"


def test_historical_priority_and_multiple_references():
    item = "- [#5] [#8] (#4) **P2** {VV} Repaired the sampling tools. `S` {BUG}"
    rows, problems = MOD.parse_rows("## Complete\n" + item, CODES)
    assert not problems
    assert rows[0].text == item
    assert rows[0].state == "complete"
    assert rows[0].priority == "P2"
    assert rows[0].size == "S"
    assert rows[0].tags == ("VV", "BUG")


def test_real_backlog():
    codes = MOD.vocabulary(MOD.PLAN.read_text(encoding="utf-8"))
    rows, problems = MOD.parse_rows(MOD.BACKLOG.read_text(encoding="utf-8"), codes)
    assert not problems and rows
    assert all(set(r.tags) <= codes.keys() for r in rows)
    assert any("VV" in r.tags for r in rows)
    assert any(r.state == "complete" for r in rows)
