"""Synthetic street and odometry checks for the park comparison."""

import json
from pathlib import Path

import numpy as np
import pytest
from scipy.spatial import cKDTree

from corridors import street_lines
from junctions import apply
from park_check import assess, chain, connector, distance, metrics, rigid
from park_plot import street_distance

ROOT = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
CFG = json.loads((ROOT / "park-check.json").read_text())


def test_park_layer_is_opt_in_and_counts_each_active_record_once(tmp_path):
    old = json.loads((ROOT / "corridors.json").read_text())
    new = json.loads((ROOT / "park-corridors.json").read_text())
    assert new == dict(old, layers=["STREETS", "PARKS"])
    road = dict(cnn="1", layer="STREETS", active=True, lines=[[[0, 0], [0.01, 0]]])
    park = dict(road, cnn="2", layer="PARKS", lines=[[[0, 0], [0, 0], [0, 0.01]]])
    records = [road, park, dict(park, cnn="3", active=False)]
    (tmp_path / "one.json").write_text(json.dumps(dict(segments=records)))
    (tmp_path / "two.json").write_text(json.dumps(dict(segments=[park])))
    first, hashes = street_lines(tmp_path, (0, 0))
    both, other = street_lines(tmp_path, (0, 0), new["layers"])
    assert hashes == other and len(hashes) == 2
    assert len(first) == 1 and len(both) == 2
    np.testing.assert_array_equal(first[0], both[0])
    assert both[1, 1, 1] > 1000


def test_chain_needs_ordered_connected_lines():
    a = np.array([[0, 0], [100, 0]])
    b = np.array([[100, 100], [100, 0]])
    roads = {"1": ("A", [a]), "2": ("B", [b])}
    np.testing.assert_equal(chain(roads, [1, -2]), np.vstack([a, b[::-1]]))
    with pytest.raises(ValueError, match="Disconnected"):
        chain(roads, [1, 2])


def test_fit_keeps_metric_scale_and_rejects_no_baseline():
    points = np.array([[0, 0], [20, 0], [20, 50]])
    truth = [17, -19, 35]
    target = apply(points, truth)
    assert rigid(points, target) == pytest.approx(truth)
    doubled = apply(points, rigid(points, target * 2))
    assert distance(doubled) == pytest.approx(distance(points))
    with pytest.raises(ValueError, match="baseline"):
        rigid(points, points * 0)


def test_only_connectors_place_the_two_test_streets():
    track = np.array([[0, 0], [400, 0], [400, 150], [500, 150], [500, 550]])
    truth = [-40, 8, -90]
    city = apply(track, truth)
    roads = [city[i : i + 2].copy() for i in range(3)]
    turns = distance(track)[:4]
    roads[0] += 300  # Moving the first test street must leave the pose unchanged.
    assert connector(track, turns, roads, CFG) == pytest.approx(truth)
    with pytest.raises(ValueError, match="Short connector"):
        connector(track, [0, 400, 401, 650], roads, CFG)

    class City:
        def search(self, samples):
            np.testing.assert_equal(samples[:, :2], track[1:4])
            return {"best": {"pose": truth}}

    cfg = dict(CFG, turn_s=[0, 1, 2, 3], blind_s=[1, 3])
    rows = np.column_stack((1000 * np.arange(5), track, np.zeros(5)))
    jfk, sunset = cfg["roads"]
    trees = {
        jfk: (cKDTree(roads[0]), cKDTree(city)),
        sunset: (cKDTree([city[3] + [i, 0] for i in range(401)]), cKDTree(city)),
    }
    result = assess(rows, roads, trees, City(), cfg)
    assert result["pose"] == pytest.approx(truth)
    assert result["travel_m"] == pytest.approx([400, 150, 100, 400])
    assert result["blind"]["turn_error_m"] == pytest.approx([0, 0, 0])
    assert result["roads"][jfk]["near"]["within"] == 0
    assert result["roads"][sunset]["near"]["median_m"] == pytest.approx(0)
    assert result["roads"][sunset]["near"]["n"] == 29
    with pytest.raises(ValueError, match="outside"):
        assess(rows, roads, trees, City(), dict(cfg, turn_s=[0, 1, 3, 5]))
    with pytest.raises(ValueError, match="No near samples"):
        assess(rows, roads, trees, City(), dict(cfg, near_m=1))


def test_nearest_street_and_station_distances():
    q = np.array([[0, 0], [0, 10], [0, 17]])
    score = metrics(q, cKDTree(q[:1]), cKDTree([[0, 20]]), CFG)
    assert score["closer"] == pytest.approx(1 / 3)
    assert score["within"] == pytest.approx(2 / 3)
    assert score["median_m"] == 10
    assert street_distance(q[None, :2], [[3, 5], [4, 0]]) == pytest.approx(3)
