"""Check corridor selection, rival eligibility and the separate wall comparison."""

import json
import sqlite3
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from corridor_walls import consensus, match, project, walls
from junctions import read
from station_corridor import rivals, selection

ROOT = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
CFG = {**read(ROOT / "intersections.json"), **read(ROOT / "corridor-walls.json")}
STATION = read(ROOT / "station-corridor.json")


def test_search_covers_nearby_poses_and_distant_windows_without_crossing_picks():
    poses = [dict(lat=0, lon=i * 0.01, ms=i * 1000) for i in range(6)]
    records = [dict(label="A", site="a", record="1", lat=0.001, lon=0.02)]
    cfg = dict(STATION, windows_s={"area": [4, 5]})
    areas, chosen = selection(poses, [0, 2000, 4000, 5000], records, [0, 0], cfg)
    assert chosen == [1, 2, 3]
    assert areas["route"][0]["ms"] == 2000
    assert areas["route"][0]["distance_m"] == pytest.approx(110.57, abs=0.02)
    assert areas["area"][0]["distance_m"] > 2000
    with pytest.raises(ValueError, match="clock"):
        selection(poses[::-1], [0], records, [0, 0], cfg)
    with pytest.raises(ValueError, match="No fitted"):
        selection(poses[:3], [0], records, [0, 0], cfg)
    with pytest.raises(ValueError, match="No saved"):
        selection(poses, [1000], records, [0, 0], cfg)


def test_other_scans_never_inherit_a_pose_from_their_cell(tmp_path, monkeypatch):
    # Do not require generated bindings for the small synthetic store.
    import sys

    header = SimpleNamespace(FromString=lambda h: SimpleNamespace(sensor_model=h))
    monkeypatch.setitem(
        sys.modules,
        "gerardus.align.v1alpha1",
        SimpleNamespace(align_pb2=SimpleNamespace(ScanHeader=header)),
    )
    cells = tmp_path / "cells"
    cells.mkdir()
    db = sqlite3.connect(cells / "a.sqlite")
    db.execute("CREATE TABLE scans (l16_token,scan_id,header,points_blob,point_count)")
    db.executemany(
        "INSERT INTO scans VALUES ('s',?,?,?,3)",
        [
            ("a", "", "sha256:current"),
            ("b", "", "sha256:other"),
            ("c", "", "sha256:other"),
            ("d", "canopy-synthetic", "sha256:test"),
            ("e", "apple-lidar-arkit", "sha256:apple"),
            ("f", "hesai-pandar40p", "sha256:sparse"),
        ],
    )
    db.commit()
    db.close()
    monkeypatch.setattr(
        "station_corridor.read_block", lambda root, blob, n, key: (key, blob)
    )
    monkeypatch.setattr(
        "station_corridor.raised",
        lambda q, cfg: None if q == "f" else ([1, 2], None, None),
    )
    placed = [
        (dict(site="s", label="S", state=4, points="current", lat=1, lon=2), None)
    ]
    inventory, extra = rivals(tmp_path, placed, dict(min_points=2))
    assert len(inventory) == 6
    assert [m for m, _ in extra] == [dict(label="S", site="s", points="other", state=0)]
    assert inventory[-1]["status"] == "no usable surface"


def test_wall_check_needs_both_grid_sizes_and_both_sweep_splits():
    def fit(x=0, theta=0, ok=True):
        return dict(pose=[x, 0, theta], passed=ok)

    a = dict(fine=fit(), wide=fit(0.2))
    assert consensus([a, a], CFG) == pytest.approx([0.1, 0, 0])
    for b in [
        dict(fine=fit()),
        dict(a, wide=fit(1.2)),
        dict(a, wide=fit(theta=2.1)),
        dict(a, fine=fit(ok=False)),
    ]:
        assert consensus([a, b], CFG) is None
    assert consensus([a], CFG) is None
    assert (
        match([np.empty((0, 2))] * 2, np.empty((0, 2, 2)), np.zeros(2), CFG)[
            "consensus"
        ]
        is None
    )


def test_wall_projection_interpolates_firing_pose(monkeypatch):
    def points(scan):
        assert scan[1].tolist() == [0, 15000]
        return np.array([[2.0, 0.0, 1.0], [2.0, 0.0, 1.0]]), np.array([0, 0.1])

    monkeypatch.setattr("corridor_walls.points", points)
    monkeypatch.setattr("corridor_walls.features", lambda p, cfg: (p[:, :2], None))
    xy = project(
        (None, np.array([1000, 15000]), None, 0.1),
        np.eye(3),
        np.array([[2, 3], [2, 4]]),
        np.array([0, np.pi / 2]),
        42,
        CFG,
    )
    np.testing.assert_allclose(xy, [[4, 3], [2, 6]])


def test_adjacent_tiles_do_not_multiply_shared_walls(tmp_path):
    line = [[0, 0], [0, 0], [0, 0.001]]
    for tile in ["one", "two"]:
        (tmp_path / (tile + ".json")).write_text(
            json.dumps(dict(footprints=[dict(id="A", polygons=[[line]])]))
        )
    segments, receipts = walls(tmp_path, ["one", "two"], [0, 0])
    assert segments.shape == (1, 2, 2)
    assert receipts["one"] == receipts["two"]


def test_wall_trial_preserves_direction_and_support_rules():
    from wall_trial import trial_position

    reference = dict(lat=0, lon=0)
    fit = dict(held=0.5, cross=0.12, separation=1.1, pose=[1, -2, 1])
    window = dict(ms=123, road="A", trials=[dict(fine=fit, wide=fit) for _ in range(2)])
    assert trial_position(window, reference, CFG) is None
    trial = dict(CFG, **read(ROOT / "wall-trial.json"))
    pick = trial_position(window, reference, trial)
    assert pick["ms"] == 123 and not pick["useHeading"]
    assert pick["lat"] == pytest.approx(-2 / 111320)
    assert pick["lon"] == pytest.approx(1 / 111320)
    for failure in [dict(cross=0.01), dict(held=0.25), dict(separation=0)]:
        window["trials"][1]["fine"] = dict(fit, **failure)
        assert trial_position(window, reference, trial) is None


def test_cloud_reader_checks_digest_and_point_count(tmp_path, monkeypatch):
    import sys
    from station_search import read_block
    from replay import digest

    block = SimpleNamespace(FromString=lambda b: SimpleNamespace(x=[1], y=[2], z=[3]))
    monkeypatch.setitem(
        sys.modules,
        "gerardus.align.v1alpha1",
        SimpleNamespace(align_pb2=SimpleNamespace(PointBlock=block)),
    )
    fixture = tmp_path / "cloud"
    fixture.write_bytes(b"test")
    h = digest(fixture)
    path = tmp_path / "blobs" / "sha256" / h[:2] / h
    path.parent.mkdir(parents=True)
    fixture.rename(path)
    points, key = read_block(tmp_path, "sha256:" + h, 1, "sample")
    assert key == h
    np.testing.assert_equal(points, [[1, 2, 3]])
    with pytest.raises(ValueError, match="Invalid blob"):
        read_block(tmp_path, "../invalid", 1, "sample")
    with pytest.raises(ValueError, match="Invalid scan"):
        read_block(tmp_path, h, 2, "sample")
    path.write_bytes(b"bad")
    with pytest.raises(ValueError, match="Changed scan"):
        read_block(tmp_path, h, 1, "sample")
