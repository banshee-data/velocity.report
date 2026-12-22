"""Small synthetic inputs for the offline route assessment."""

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

from compare import paired, totals
from profiles import differences, profile
from facades import project, rotation, score_cells, surface_hits
from probe import (
    aligned_legs,
    closer_views,
    inspect_window,
    panel,
    phase_support,
    sample_cloud,
)
from replay import command, digest
from stream import BLOCK, PACKET, batches, clock, points, predict_skips, rotations

CONFIG = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
SETTINGS = json.loads((CONFIG / "local-walls.json").read_text())


def test_pinned_export_and_parked_intervals(tmp_path):
    case = json.loads((CONFIG / "facade-passes.json").read_text())["passes"]["lombard"]
    manifest = tmp_path / case["export"] / "run.json"
    manifest.parent.mkdir(parents=True)
    manifest.write_text("{}")
    with pytest.raises(ValueError, match="fingerprint"):
        command("gerardus", tmp_path, "lombard", case, tmp_path / "out")
    case["run_sha256"] = digest(manifest)
    cmd = command("gerardus", tmp_path, "lombard", case, tmp_path / "out")
    assert "--offline" in cmd
    for flag, value in [
        ("--window", "57,833"),
        ("--start-parked", "57,82"),
        ("--end-parked", "820,833"),
    ]:
        assert cmd[cmd.index(flag) + 1] == value
    terrain = json.loads((CONFIG / "terrain.json").read_text())
    anchors = cmd[cmd.index("--anchors") + 1]
    anchors.parent.mkdir(parents=True)
    anchors.write_text("{}")
    with pytest.raises(ValueError, match="fingerprint"):
        command("gerardus", tmp_path, "lombard", case, tmp_path / "out", terrain)
    terrain["anchors_sha256"]["lombard"] = digest(anchors)
    cmd = command("gerardus", tmp_path, "lombard", case, tmp_path / "out", terrain)
    assert cmd.index("--trees-endpoint") < cmd.index("slam")
    assert cmd[cmd.index("--trees-endpoint") + 1] == ""


def test_packet_layout_and_firing_time(tmp_path):
    path = tmp_path / "part.pcap"
    buf = bytearray(1324)
    row = np.frombuffer(buf, PACKET)
    row["eth"] = 0x800
    row["port"] = 2369
    row["cap"] = row["size"] = 1308
    row["rpm"] = 600
    row["mode"] = 0x38
    row["sec"] = 25
    row["seq"] = 8
    blocks = np.ndarray((10,), BLOCK, buf, 58)
    blocks["mark"] = 0xEEFF
    blocks["az"] = np.arange(10) * 20
    blocks["channel"]["d"][1, 0] = 2500
    blocks["channel"]["d"][9, 39] = 5000
    header = bytes.fromhex("d4c3b2a1") + bytes(16) + b"\1\0\0\0"
    path.write_bytes(header + buf)
    hashes = {}
    ((az, ranges, t, order, rpm),) = batches([path], hashes)
    assert hashes[path.name] == hashlib.sha256(path.read_bytes()).hexdigest()
    assert np.all(t == 25) and list(order) == list(range(80, 90))
    xyz, dt = points((az, ranges, rpm, 0.1))
    np.testing.assert_allclose(np.linalg.norm(xyz, axis=1), [10, 20])
    assert xyz[0, 2] == pytest.approx(10 * np.sin(np.radians(15.21)))
    assert dt[0] == pytest.approx(0.1 / 1800 - 42.22e-6)
    world, ids = sample_cloud(
        np.column_stack((az, rpm, ranges)), 0.1, np.eye(4), np.eye(4)
    )
    np.testing.assert_allclose(xyz, world)
    assert list(ids) == [1, 9]
    row["mode"] = 0x39
    path.write_bytes(header + buf)
    with pytest.raises(ValueError, match="layout"):
        list(batches([path], {}))


def test_seam_fit_and_bad_clock():
    parts = [(np.array(x),) for x in ([35800, 0, 20], [40, 35980], [0, 100, 35980, 0])]
    assert [list(a) for a, in rotations(parts)] == [[0, 20, 40, 35980], [0, 100, 35980]]
    az = np.arange(1800) * 20
    times = 12 + az / 360000
    times[50:70] += 0.003
    np.testing.assert_allclose(clock(az, times), [12, 0.1])
    assert clock(az, 12 + az / 720000) is None
    assert clock(az, times + 0.002 * (az % 40 == 0)) is None


def test_projection_and_disjoint_sweeps():
    original = dict(frame=1, t_s=0.1, q_wxyz=[1, 0, 0, 0], p_m=[3, 0, 0])
    review = dict(
        original, q_wxyz=[0.5, 0.5, 0.5, 0.5], p_m=[4, 5, -20], grounded_z_m=10
    )
    np.testing.assert_allclose(
        project(np.array([[4, 0, 0]]), original, review), [[4, 6, 10]]
    )
    with pytest.raises(ValueError):
        project(np.ones((1, 3)), original, dict(review, frame=3))
    with pytest.raises(ValueError):
        rotation([0, 0, 0, 0])


def test_boundary_nearest_edge_and_no_double_count():
    ends = np.array([[[0, 0], [4, 0]], [[0, 0.3], [4, 0.3]]])
    pts = np.array(
        [[1, 0.25, 3], [1, 0.25, 6], [4, 0.2, 5], [2, 1, 4], [-0.1, 0, 5], [3, 0, 2.9]]
    )
    h = surface_hits(pts, ends, np.zeros(2), 9, SETTINGS)
    np.testing.assert_allclose(h, [[1, 1, 0, -0.05, 9]])


def test_repeatability_and_partial_cells():
    hits = np.array(
        [
            [0, u, v, d, i]
            for u in (0.2, 1.2, 2.2)
            for v in (0.3, 1.3)
            for i, d in enumerate((0, 0.05, 0.10))
        ]
    )
    pos = np.array([[0, 0], [0, 1], [0, 2]])

    def score(rows, xy):
        return score_cells(rows, xy, np.array([2.4]), 1, SETTINGS)[0]

    stats = score(hits, pos)
    patches = []
    score_cells(hits, pos, np.array([2.4]), 1, SETTINGS, patches=patches)
    assert len(patches) == 4
    assert patches[0] == ((0, 0, 0), 0.05, 0.1, 2, [0, 1, 2])
    phase = phase_support(hits, pos, 1, SETTINGS)
    assert phase["areas_m2"] == [6, 4, 0, 0]
    assert phase["intersection_m2"] == 0
    assert stats["repeated_m2"] == pytest.approx(4.8)
    assert stats["patch_m2"] == 4
    assert score(hits, pos * 0.9)["separated_m2"] == 0
    assert score(np.repeat(hits[hits[:, 4] == 0], 5, axis=0), pos)["repeated_m2"] == 0
    hits[0, 3] = -0.49
    assert score(hits, pos)["patch_m2"] == 0
    assert score(hits[1:], pos)["patch_m2"] == 0
    assert score([], pos) == {}


def test_reverse_pose_times_and_gaps():
    step = np.eye(4)
    step[0, 3] = 2
    assert predict_skips(step, step, 0.1)[0, 3] == 2
    assert predict_skips(step, step, 0.199)[0, 3] == 4
    assert predict_skips(step, step, 0.301)[0, 3] == 6
    with pytest.raises(ValueError):
        predict_skips(step, step, 0.4)
    times = np.array([0, 0.1, 0.2, 0.3, 0.8, 0.9])
    f = np.tile(np.eye(4), (6, 1, 1))
    r = f.copy()
    f[:, 0, 3] = [0, 1, 3, 7, 0, 2]
    r[:, 0, 3] = [-7, -3, -2, 0, -2, 0]
    first, second = aligned_legs(times, f, r)
    assert first["reverse_m"] == 0 and first["path_m"] == 7
    assert second["path_m"] == 2 and second["reverse_m"] is None


def test_resample_same_centres_and_reject_different_inputs(monkeypatch):
    def scans(directory, source, name, hashes, drops):
        hashes["one"] = "pinned"
        for i in range(201):
            yield i, 0.1, np.array([i]), np.array([600]), np.ones((1, 40))

    monkeypatch.setattr("probe.accepted", scans)
    data = dict(
        times=np.arange(201), periods=np.full(201, 0.1), saved=np.arange(0, 201, 20)
    )
    receipt = dict(captures={"one": "pinned"}, dropped={}, accepted=201)
    source = {"save_every": 20}
    with pytest.raises(ValueError, match="changed"):
        closer_views(data, None, source, "last", dict(receipt, accepted=202), 4)
    closer_views(data, None, source, "last", receipt, 4)
    assert data["saved"].tolist() == [32, 36, 40, 44, 48, 132, 136, 140, 144, 148]
    np.testing.assert_array_equal(data["dense"][:, 0], data["saved"])


def test_paired_scores_require_same_targets_and_keep_zeros():
    a = dict(
        status="scored",
        pose_indices=[0, 20, 40, 60, 80],
        centre_m=[1, 2, 3],
        axes=np.eye(3).tolist(),
        scores={"0/1": {"1": {"patch_m2": 4}, "0.5": {}}},
    )
    b = dict(a, pose_indices=[32, 36, 40, 44, 48])
    wide = dict(source_sha256="abc", config_sha256="def", windows=[a, a])
    close = dict(wide, windows=[b, dict(status="gap")])
    assert paired(wide, close) == [(a, b)]
    assert totals([a, b], "0/1", ["1", "0.5"]).tolist() == [8, 0]
    with pytest.raises(ValueError, match="archives"):
        paired(wide, dict(close, source_sha256="other"))
    b["centre_m"] = [1, 2, 4]
    with pytest.raises(ValueError, match="targets"):
        paired(wide, close)


def test_plane_detection_separate_scoring_and_reverse_rejection():
    x, y = np.mgrid[-8:8:0.3, -8:8:0.3]
    road = np.column_stack((x.ravel(), y.ravel(), np.full(x.size, -2.0)))
    u, v = np.mgrid[-3:3:0.09, 1:4:0.09]
    wall = np.column_stack((u.ravel(), np.full(u.size, 10.0), v.ravel()))
    xyz = np.vstack((road, wall))

    def rng():
        return np.random.default_rng(SETTINGS["seed"])

    assert panel(road, rng(), SETTINGS)[1] is None
    tilt, target = panel(xyz, rng(), SETTINGS)
    assert tilt < 0.001 and target is not None
    f = np.tile(np.eye(4), (8, 1, 1))
    f[:, 0, 3] = np.arange(8) - 3
    r = np.roll(f, 1, axis=0)
    data = dict(times=np.arange(8) * 0.1, forward=f, reverse=r)

    def check(scans):
        return inspect_window(
            data,
            np.arange(1, 6),
            [(p, np.arange(len(p))) for p in scans],
            rng(),
            SETTINGS,
        )

    full = check([xyz] * 5)
    json.dumps(full, allow_nan=False)
    assert full["scores"]["0/1"]["0.5"]["patch_m2"] > 5
    assert not full["scores"]["1/1"]["0.5"]
    assert not check([road, road, xyz, road, road])["scores"]["0/1"]["0.5"]
    r[2, 0, 3] += 1
    assert check([xyz] * 5)["status"] == "pose_disagreement"


def test_shared_edges_have_no_unique_association():
    ends = np.array([[[0.0, 0.0], [4.0, 0.0]], [[4.0, 1e-12], [0.0, 1e-12]]])
    p = np.array([[1, 0.1, 4]])
    for edges in [ends, ends[::-1]]:
        assert len(surface_hits(p, edges, np.zeros(2), 9, SETTINGS)) == 0
    third = np.array([[[0.0, 0.09], [4.0, 0.09]]])
    hits = surface_hits(p, np.vstack((ends, third)), np.zeros(3), 9, SETTINGS)
    assert hits[0, 0] == 2


def test_height_profile_requires_shared_frames_same_column_and_review():
    cfg = json.loads((CONFIG / "profiles.json").read_text())
    low = [1, 0, -0.1, 0.02, 3, [1, 2, 3]]
    high = [1, 6, 0.2, 0.03, 4, [1, 2, 3, 4]]
    rows = [low, high]
    assert differences(rows, 0.25, cfg) == pytest.approx([0.3])
    assert not differences([low, [2, *high[1:]]], 0.25, cfg)
    assert not differences([low, [*high[:-1], [2, 3, 4]]], 0.25, cfg)
    with pytest.raises(ValueError):
        differences(rows, 0.4, cfg)
    layer = dict(
        review_only=True, review_sha256="one", faces={"A": {"cells": {"0.25": rows}}}
    )
    summary = dict(
        review_sha256="one", grids={"0.25": {"patches_by_face_m2": {"B": 1, "A": 2}}}
    )
    assert profile(summary, layer, cfg)["grids"]["0.25"]["pairs"] == 1
    with pytest.raises(ValueError):
        profile(summary, dict(layer, review_only=False), cfg)
