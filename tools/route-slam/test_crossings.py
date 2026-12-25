"""Controls for crossing detection, assignment and exclusions."""

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

from crossing_rays import openings, project
from junctions import read
from sunset_crossings import associate, label, lookup, nodes, section, match, verify

ROOT = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
RAYS = read(ROOT / "crossing-deep.json")
CFG = read(ROOT / "sunset-crossings.json")


def test_projection_uses_cross_street_plane_and_rejects_short_rays(monkeypatch):
    # With a northbound vehicle, a 20 m forward, 100 m right return
    # intersects the 62 m plane at 12.4 m along the route.
    pts = np.array(
        [
            [100, 20, 0],
            [-100, -10, 0],
            [79, 10, 0],
            [85, 50, 0],
            [110, 0, 6],
            [180, 0, 2],
        ]
    )
    monkeypatch.setattr("crossing_rays.points", lambda _: (pts, np.arange(len(pts))))
    dt, offset, side = project(
        (None, np.array([0]), None, None), np.eye(3), 1, dict(RAYS, heading_deg=90)
    )
    assert list(dt) == [0, 1]
    assert offset == pytest.approx([12.4, -6.2])
    assert list(side) == [-1, 1]


def test_openings_need_distinct_sweeps_and_multiple_rays():
    assert not openings([], RAYS)
    rows = np.array([[100, i, s] for i in range(3) for s in [-1, 1]] * 2)
    assert not openings(rows[:-1], RAYS)
    assert not openings(rows * [1, 0, 1], RAYS)
    (p,) = openings(rows, RAYS)
    assert (p["travel_m"], p["sweeps"], p["rays"], p["left"]) == (100, 3, 12, 6)


def test_assignments_do_not_reuse_or_fabricate_openings():
    targets = [dict(expected=x) for x in [500, 510, 720, 850]]
    hits = [dict(travel_m=x) for x in [507, 685, 900]]
    assert associate(targets, hits, 35) == {1: hits[0], 2: hits[1]}
    assert not associate(targets, [], 35)
    assert not associate([], hits, 35)


def test_street_names_require_a_unique_shared_node():
    records = {
        n: dict(streetname=n, lines=[[[0, 0], end]])
        for n, end in [("A", [0.001, 0]), ("B", [0, 0.001])]
    }
    junctions = nodes(records, [0, 0])
    assert lookup(junctions, "A", "B")["names"] == {"A", "B"}
    with pytest.raises(ValueError, match="Expected one"):
        lookup(junctions * 2, "A", "B")
    assert [
        label(s) for s in ["09TH AVE", "CHAIN OF LAKES DR", "JOHN F KENNEDY DR"]
    ] == ["9th", "Chain of Lakes", "JFK"]


def test_side_road_branch_and_control_at_end_excluded():
    js = [
        dict(p=np.array([x, y]), names={"Road", n})
        for n, x, y in [
            ("First", 0, 0),
            ("Spur", 50, 60),
            ("Mid", 85, 0),
            ("Last", 150, 0),
        ]
    ]
    positions = list(
        section(
            js,
            ["Road", "First", "Last", 10, 25],
            [10, 25],
            [25, 175],
            35,
            {frozenset(["Road", "Last"])},
        )
    )
    assert [(p["other"], p["expected"]) for p in positions] == [("Mid", 110)]


def test_reserve_alternating_streets_and_leave_unseen_junctions_off_graph():
    names = [
        "TRANSVERSE DR",
        "JOHN F KENNEDY DR",
        "CHAIN OF LAKES DR",
        "MARTIN LUTHER KING JR DR",
        "SUNSET BLVD",
    ]
    config = dict(
        CFG, turns=[], sections=[["SUNSET BLVD", names[3], "TARAVAL ST", 30, 101]]
    )
    park = dict(
        jfk=[1], chain=[2], mlk=[3], turn_s=[0, 10, 20, 30], roads=[names[1], names[-1]]
    )
    roads = {
        str(i + 1): (s, [np.array([[100 * i, 0], [100 * (i + 1), 0]])])
        for i, s in enumerate(names[1:4])
    }

    def junction(i, a, b):
        return dict(lat=37, lon=-122, p=np.array([100 * i, 0]), names={a, b})

    js = [junction(i, s, names[i + 1]) for i, s in enumerate(names[:-1])]
    js.extend(
        junction(i, names[-1], s)
        for i, s in enumerate(["IRVING ST", "JUDAH ST", "KIRKHAM ST", "TARAVAL ST"], 4)
    )
    hits = [dict(travel_m=x, sweeps=4, rays=30, left=11) for x in [403, 508]]
    times = np.arange(101)
    rows = np.column_stack([times * 1000, times * 10, times * 0])
    marks, missed = match(config, park, js, roads, rows, hits)
    assert len(marks) == 6 and len(missed) == 2
    assert [(p["ms"], p["checkOnly"]) for p in marks[-2:]] == [
        (40000, False),
        (51000, True),
    ]
    assert marks[-1]["offset_m"] == 8
    assert all(p["group"] == "park" and not p["checkOnly"] for p in marks[:4])

    # One-sided detections are kept off both controls and held-out checks.
    marks, missed = match(dict(config, min_each_side=12), park, js, roads, rows, hits)
    assert len(marks) == 4 and len(missed) == 4


def test_replay_reuse_requires_identical_forward_track_and_both_clocks():
    ref = dict.fromkeys(
        (
            "captures",
            "angles",
            "firetime",
            "size_bytes",
            "config_sha256",
            "vertical_sha256",
            "road_sha256",
            "start_ns",
            "end_ns",
            "accepted",
        ),
        1,
    )
    ref.update(normal=[0, 0, 1], legs=[dict(samples=[[250, 0, 0, 0, 150, 0, 0, 0]])])
    sha = hashlib.sha256(json.dumps(ref, separators=(",", ":")).encode()).hexdigest()
    obs = dict(review=sha)
    station = dict(ref, station_review={})

    def check(i):
        row = list(ref["legs"][0]["samples"][0])
        row[i] += 1e-6
        verify(dict(ref, legs=[dict(samples=[row])]), station, obs, sha, "new")

    for i in range(5):
        with pytest.raises(ValueError, match="Forward poses"):
            check(i)
    check(6)
    with pytest.raises(ValueError, match="motion_clock"):
        verify(dict(ref, motion_clock="pandar"), station, obs, sha, "new")
    with pytest.raises(ValueError, match="another review"):
        verify(ref, station, dict(review="unrelated"), sha, "new")
    with pytest.raises(ValueError, match="normal"):
        verify(dict(ref, normal=[0, 1, 0]), station, obs, sha, "new")
