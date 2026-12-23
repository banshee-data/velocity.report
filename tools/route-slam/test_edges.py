"""Small geometric controls for kerb and park-edge matching."""

import json
from pathlib import Path

import numpy as np
import pytest

from edge_extract import load_paths, steps
from edge_fit import choose, references, support_by_layer
from junctions import read
from park_edges import parallel, select, side_support

DIR = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
EXTRACT = {
    k: v
    for key in ("intersections", "edge-extraction")
    for k, v in read(DIR / (key + ".json")).items()
}
CFG = {**EXTRACT, **read(DIR / "edge-fit.json")}
MODEL = {**CFG, **read(DIR / "park-edges.json")}


def test_step_requires_two_separate_road_cells_and_a_short_rise():
    sample = np.array([[0, 0], [0, 0.1], [0.1, 0.05], [0.8, 0.8]])
    heights = np.array([0.05, 0.05, 0.19, 0.18])
    found = steps(sample, heights, EXTRACT)
    assert found.shape == (1, 3)
    assert found[0, 2] == 2
    for rise in (0.02, 0.31):
        assert not len(steps(sample, np.array([0, 0, rise, 0.18]), EXTRACT))
    sample[1] = sample[0]
    assert not len(steps(sample, heights, EXTRACT))
    assert not len(steps(sample[:2], heights[:2], EXTRACT))


def test_times_must_match_and_heading_unwraps_across_north():
    data = dict(legs=[dict(samples=[[21], [123]])])
    poses = [
        dict(ms=t, lat=37.79, lon=-122.44, headingDeg=h)
        for t, h in [(21, 359), (123, 1)]
    ]
    fit = dict(legs=[dict(leg=1, poses=poses)])
    ((_, yaw),) = load_paths(data, fit, CFG["origin"])
    assert np.degrees(yaw[1] - yaw[0]) == pytest.approx(-2)
    poses[1]["ms"] += 1
    with pytest.raises(ValueError, match="pose times"):
        load_paths(data, fit, CFG["origin"])
    with pytest.raises(ValueError, match="Incomplete"):
        load_paths(data, dict(legs=[]), CFG["origin"])


def test_references_deduplicate_and_retain_layer(tmp_path):
    lat, lon = CFG["origin"]
    row = dict(
        id="a", layer="ISLANDS", lines=[[[lon, lat], [lon, lat], [lon, lat + 0.0001]]]
    )
    (tmp_path / "aceabcde.json").write_text(json.dumps(dict(kerbs=[row, row])))
    lines, groups, hashes, draw = references(
        tmp_path, ["aceabcde", "deadbeef"], [(np.zeros((1, 2)), None)], CFG
    )
    assert len(hashes) == len(lines) == len(draw["ISLANDS"]) == 1
    assert support_by_layer(
        np.array([[0.0, 0.0], [0, 3], [4, 4]]),
        np.zeros(2),
        [0, 0, 0],
        lines,
        groups,
        CFG,
    ) == {"ISLANDS": 2}
    with pytest.raises(ValueError, match="tile"):
        references(tmp_path, ["../abcde"], [(np.zeros((1, 2)), None)], CFG)
    with pytest.raises(ValueError, match="No local"):
        references(tmp_path, [], [(np.zeros((1, 2)), None)], CFG)


def window(ms, distance, support=0.32, shift=2):
    trial = dict(held=support, separation=1.15, cross=0.1, pose=[shift, 0, 0])
    return dict(
        ms=ms,
        leg=3,
        distance_m=distance,
        centre=[0, 0],
        sweeps=26,
        counts={"CURBS": 10},
        trials=[dict.fromkeys(CFG["arm"], trial)] * 2,
        width=7,
        hits=33,
        side=0.2,
    )


def test_rank_only_agreeing_windows_and_preserve_spacing():
    rows = [
        window(200, 20),
        window(400, 65, 0.43),
        window(600, 300, 0.2),
        window(700, 700, shift=34),
    ]
    assert [p["ms"] for p in choose(rows, CFG)] == [400]
    assert not choose(rows[:1], {**CFG, **CFG["strict"]})
    assert not choose([dict(rows[0], trials=rows[0]["trials"][:1])], CFG)
    assert not select([[dict(rows[0], side=0.05)]], MODEL)
    assert select([rows[:2]], MODEL)[0]["counts"] == dict(MODEL=33)


def test_parallel_edges_need_hits_on_both_sides():
    lines = parallel(np.array([[[0.0, 0], [10, 0]]]), 7)
    points = np.array([[1, 7], [3, -7], [5, 1]])
    assert side_support(points, lines, [0, 0, 0], MODEL) == (0.5, 2)
    assert side_support(points[:1], lines, [0, 0, 0], MODEL) == (0, 1)
    assert side_support(points, lines, [0, 3, 0], MODEL) == (0, 0)
