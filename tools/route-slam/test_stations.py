"""Small controls for the offline station search. No database or blob fixtures."""

import json
import sqlite3
from pathlib import Path

import numpy as np
import pytest
from scipy.spatial.transform import Rotation

from station_checks import accepted, decide
from station_controls import miss
from station_fit import shortlist
from station_review import consistent, nominations, position, rejected, relative, split
from station_search import current, peaks, spectrum

ROOT = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
CFG = json.loads((ROOT / "stations.json").read_text())


def test_superseded_or_rejected_registration_is_not_a_reference():
    db = sqlite3.connect(":memory:")
    db.executescript("""
    CREATE TABLE registration_records(l16_token,record_id,body,state,scan_id,supersedes_record_id);
    CREATE TABLE scans(l16_token,scan_id,points_blob,point_count);
    INSERT INTO scans VALUES ('s','i','hash',123);
    INSERT INTO registration_records VALUES ('s','old',0,4,'i',NULL), ('s','new',1,6,'i','old'),
       ('s','keep',2,5,'i',NULL),('s','candidate',3,2,'i',NULL), ('s','other',4,4,'j',NULL);
    """)
    assert list(current(db)) == [("s", "keep", 2, "hash", 123)]
    db.close()


@pytest.mark.parametrize("recipe", ["stations", "stations-high"])
def test_retrieval_rotates_the_query_into_the_reference(recipe):
    cfg = json.loads((ROOT / (recipe + ".json")).read_text())
    q = np.random.default_rng(7).uniform([-20, -20, 3], [20, 20, 7], (140, 3))
    r = Rotation.from_euler("z", 60, degrees=True).as_matrix()
    target = q @ r.T + [8, -4, 0]
    hit = peaks(q, [spectrum(target, cfg, [0])], cfg)[0, 0]
    assert hit == pytest.approx([1, 8, -4, 60], abs=1e-5)


def test_shortlist_skips_duplicates_and_reserves_station_specific_hits():
    scores = np.array([[1, 0.9, 0.7], [0.8, 0.6, 0.1], [0, 0, 0]])
    assert shortlist(scores, [0, 2, 4], ["a", "a", "b"], dict(CFG, per_station=0)) == {
        0: {0, 2},
        1: {0, 2},
    }
    assert shortlist(scores, [0, 2, 4], ["a", "a", "b"], dict(CFG, per_view=0)) == {
        0: {0, 1, 2}
    }


def fit(**kwargs):
    return dict(
        dict(
            j=0,
            ref=0,
            r=np.eye(3),
            t=np.zeros(3),
            b=np.eye(3),
            h=2,
            support=0.8,
            train=0.8,
            rival=0.1,
            cross=0.3,
            cells=120,
            passed=True,
        ),
        **kwargs
    )


def test_review_requires_nonparallel_support_and_beats_a_different_site():
    refs = [(dict(site=s, label=s), None) for s in ["a", "a", "b"]]
    for opts in [dict(support=0.2), dict(cells=10), dict(cross=0.01), dict(rival=0.7)]:
        assert not accepted(fit(**opts), CFG)
    same = [fit(), fit(ref=1)]
    assert not decide(same, refs, CFG)["passed"]
    assert not decide(same + [fit(ref=2, support=0.7)], refs, CFG)["passed"]
    assert decide(same + [fit(ref=2, support=0.3)], refs, CFG)["passed"]
    assert not decide([], refs, CFG)["passed"]
    lead = rejected([fit(cross=0.01)], [dict(j=0, passed=False)], refs, [50], CFG)
    assert lead == [dict(label="a", ms=50, support=0.8, reason="Weak second direction")]


def test_full_extrinsics_before_horizontal_projection():
    ref = Rotation.from_euler("x", 15, degrees=True).as_matrix()
    view = (None, ref, 1.5)
    pose = relative(fit(t=[2, 3, 0.25]), view)
    assert pose[:3, 3] == pytest.approx(ref.T @ [2, 3, 0.75])
    q = Rotation.from_euler("z", -90, degrees=True).as_matrix() @ ref
    meta = dict(state=5, lat=0, lon=0, q=Rotation.from_matrix(q).as_quat())
    result = position(meta, pose, [0, 0, 1])
    assert result == pytest.approx(dict(lat=-2 / 111320, lon=3 / 111320, headingDeg=90))
    with pytest.raises(ValueError):
        position(dict(state=0), pose, [0, 0, 1])


def test_repeats_must_agree_in_time_space_and_frame():
    a = dict(leg=1, index=0, ref=0, ms=100, local=np.eye(4))
    b = dict(a, index=1, ms=400, local=np.eye(4))
    pair = np.stack([np.eye(4), np.eye(4)])
    assert consistent(a, b, pair, CFG)
    for bad in [a, dict(b, leg=2), dict(b, ref=1), dict(b, ms=7000)]:
        assert not consistent(a, bad, pair, CFG)
    pair[1, 0, 3] = 1.3
    assert not consistent(a, b, pair, CFG)
    pair[1, 0, 3] = 0
    pair[1, :3, :3] = Rotation.from_euler("z", 4, degrees=True).as_matrix()
    assert not consistent(a, b, pair, CFG)


def test_repeat_and_holdout_from_distinct_sites_only():
    motion = dict(
        legs=[dict(samples=[[100], [200], [300], [400], [500], [600]])],
        normal=[0, 0, 1],
    )
    d = dict(saved=np.arange(6), forward=np.repeat(np.eye(4)[None], 6, axis=0))
    refs = [
        (
            dict(site=s, label=s, state=4, record="r", q=[0, 0, 0, 1], lat=0, lon=0),
            (None, np.eye(3), 2),
        )
        for s in "abc"
    ]
    rows = [fit(j=i, ref=i // 2) for i in range(6)]
    picks = nominations(rows, d, motion, refs, CFG)
    marks = split(picks, 2)
    assert [m["ms"] for m in marks] == [100, 300, 500]
    assert [m["checkOnly"] for m in marks] == [False, True, False]
    assert not marks[1]["useHeading"]
    assert split(picks[:4], 2)[1]["checkOnly"]
    refs[0][0]["state"] = 0
    rows[-1]["passed"] = False
    assert [p["site"] for p in split(nominations(rows, d, motion, refs, CFG), 2)] == [
        "b"
    ]
    assert not nominations(rows[:1], d, motion, refs, CFG)
    with pytest.raises(ValueError):
        split(picks, 1)


def test_endpoint_miss_excludes_held_orientation_from_initialisation():
    meta = dict(q=[0, 0, 0, 1], lon=0, lat=0)
    a = (0, meta, np.eye(4))
    b = (1, dict(meta, lon=10 / 111319.49, q=[0, 0, 1, 0]), np.eye(4))
    poses = [dict(p_m=[0, 0, 0], q_wxyz=[1, 0, 0, 0]), dict(p_m=[10, 3, 0])]
    assert miss(a, b, poses) == pytest.approx(3)
