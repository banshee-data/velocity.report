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
from stream import (
    BLOCK,
    PACKET,
    batches,
    clock,
    points,
    predict_skips,
    require_replay_receipt,
    rotations,
)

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


def test_raw_replay_rejects_changed_decoder_calibration(tmp_path, monkeypatch):
    import stream
    from links import raw_scans
    from road_motion import assess

    path = tmp_path / "raw.npz"
    path.write_bytes(b"cached raw samples")
    angles, firetime = tmp_path / "angles.csv", tmp_path / "firetime.csv"
    angles.write_text("original angles")
    firetime.write_text("original firetime")
    monkeypatch.setattr(stream, "ANGLES", angles)
    monkeypatch.setattr(stream, "FIRE", firetime)
    receipt = dict(
        review_only=True,
        poses_sha256=digest(path),
        angles=digest(angles),
        firetime=digest(firetime),
    )
    path.with_suffix(".json").write_text(json.dumps(receipt))
    assert require_replay_receipt(path) == receipt
    angles.write_text("changed angles")
    with pytest.raises(ValueError, match="fingerprint"):
        require_replay_receipt(path)
    # These entry points used to decode the cache under the new table.
    with pytest.raises(ValueError, match="fingerprint"):
        list(raw_scans(tmp_path, ["raw"], {}, 0.35))
    with pytest.raises(ValueError, match="fingerprint"):
        assess(path, {}, tmp_path)
    angles.write_text("original angles")
    firetime.write_text("changed firetime")
    with pytest.raises(ValueError, match="fingerprint"):
        require_replay_receipt(path)
    firetime.write_text("original firetime")
    with pytest.raises(ValueError, match="review-only"):
        require_replay_receipt(path, receipt | {"review_only": False})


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


def recipe(name):
    return json.loads((CONFIG / (name + ".json")).read_text())


def test_tilt_removal_and_three_dimensional_reference():
    from road_motion import direction_check, level, unconstrained

    up = np.array([0.0, 0.6, 0.8])
    np.testing.assert_allclose(level(up) @ up, [0, 0, 1], atol=1e-10)
    with pytest.raises(ValueError):
        level(-up)
    f = np.tile(np.eye(4), (5, 1, 1))
    f[:, :3, 3] = np.arange(5)[:, None] * np.array([0, 0.8, -0.6])
    r = np.roll(f, 1, axis=0)
    t = np.arange(5) * 0.1
    report, track, _ = direction_check(t, f, r, up, False)
    assert report["endpoint_m"] == pytest.approx(0)
    np.testing.assert_allclose(track[:, 1], np.arange(5))
    r[-1, :3, 3] += up * 5
    d = unconstrained(t, f, r, up)
    assert d["endpoint_3d_m"] == pytest.approx(5)
    assert d["endpoint_m"] == pytest.approx(0)
    assert not unconstrained(t[:2], f[:2], r[:2], up)
    assert "endpoint_m" not in direction_check(t[:1], f[:1], r[:1], up, False)[0]


def test_turn_left_and_revisit_after_leaving():
    from junctions import City, xy, rotate, different
    from scipy.spatial import cKDTree

    np.testing.assert_allclose([1, 0] @ rotate(90), [0, 1], atol=1e-10)
    assert not different([0, 0, -179], [0, 0, 179])
    assert different([0, 0, 0], [3, 1, 1])
    coord = xy([[-122.43, 37.795], [-122.429, 37.796]], [37.795, -122.43])
    np.testing.assert_allclose(coord, [[0, 0], [88.08, 111]], atol=0.2)
    city = City.__new__(City)
    city.locations = np.array([[0, 0]])
    city.tree = cKDTree(city.locations)
    city.keys = ["x"]
    positions = np.array([[1, 0], [0, 0], [4, 0], [0, 1]])
    assert list(city.visits(positions, {"approach_m": 2})) == [("x", 1, 0), ("x", 3, 1)]


def test_registration_keeps_multiple_wall_directions_and_distinct_controls():
    from junctions import register, densify

    cfg = recipe("intersections")
    lines = np.array(
        [
            [[-15, 0], [3, 0]],
            [[3, 0], [3, 13]],
            [[-11, -10], [-4, -10]],
            [[-11, -10], [-11, -5]],
        ],
        float,
    )
    points, _ = densify(lines, 0.06)
    sample = points - [2, -1]
    r = register(sample[::2], sample[1::2], sample, lines, lines, cfg)
    for a in r.values():
        np.testing.assert_allclose(a["pose"], [2, -1, 0], atol=0.05)
        assert a["held"] == 1 and a["cross"] > 0.1
        assert a["kerb"][0] > max(a["kerb"][1:])
    assert not register(sample[:10], sample, sample, lines, lines, cfg)
    one, _ = densify(lines[:1])
    fit = register(one, one, one, lines[:1], [], cfg)
    assert not any(m["passed"] for m in fit.values())


def test_joint_gate_fails_closed_and_counts_visits_once_per_node():
    from audit import screened, summary

    cfg = recipe("intersections")
    assert screened({}, cfg) == (False, False)
    arm = dict(passed=True, pose=[0, 1, 179.5], kerb=[0.2, 0.1, 0.1, 0.1, 0.1])
    arms = dict(medium=arm, fine=dict(arm, pose=[0, 1, -179.5]))
    assert screened(arms, cfg) == (True, True)
    row = dict(arms=arms, node="one", streets=["A", "B"], t_s=9)
    counts, nodes, matches = summary([row, row], cfg)
    assert counts[-2:] == [2, 2] and nodes == 1 and len(matches) == 2
    arms["fine"]["kerb"] = [0.2, 0, 0, 0.2, 0]
    assert screened(arms, cfg) == (True, False)
    arms["fine"]["kerb"] = None
    assert screened(arms, cfg) == (True, False)
    arms["fine"]["pose"][0] = 1.1
    assert screened(arms, cfg) == (False, False)


def test_visit_table_indexes_chart_and_keeps_empty_search(tmp_path, monkeypatch):
    import csv
    from matplotlib import pyplot as plt
    from audit import chart, visit_table

    cfg = recipe("intersections")
    arm = dict(passed=True, pose=[1, 2, 3], held=0.5, separation=1.5, kerb=None)
    row = dict(
        arms={},
        node="10",
        streets=["A", "B"],
        t_s=1.0,
        approach_m=3,
        train_n=80,
        test_n=100,
        low_n=0,
    )
    failed = dict(arm, passed=False, held=0)
    groups = {
        "example": [
            row,
            dict(row, arms=dict(medium=arm, fine=arm)),
            dict(row, arms=dict(medium=failed, fine=failed)),
        ]
    }
    figures = []
    subplots = plt.subplots

    def remember(*args, **kwargs):
        fig, axes = subplots(*args, **kwargs)
        figures.append(fig)
        return fig, axes

    monkeypatch.setattr(plt, "subplots", remember)
    image = tmp_path / "visits.png"
    chart(groups, cfg, image)
    assert image.read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
    (ax,) = figures[0].axes
    failed_marks, agreed_marks, _, missing_marks = ax.collections
    np.testing.assert_allclose(failed_marks.get_offsets(), [[3, 0]])
    np.testing.assert_allclose(agreed_marks.get_offsets(), [[2, 50]])
    np.testing.assert_allclose(missing_marks.get_offsets(), [[1, 1.04]])
    assert missing_marks.get_offset_transform() == ax.get_xaxis_transform()
    assert missing_marks.get_offset_transform() != ax.transData
    assert "Unattempted" in missing_marks.get_label()
    path = tmp_path / "visits.csv"
    visit_table(groups, cfg, path)
    with path.open() as stream:
        first, second, third = csv.DictReader(stream)
    assert (
        first["visit"] == "1"
        and first["fine_held"] == ""
        and first["two_grids"] == "False"
    )
    assert second["visit"] == "2" and second["fine_yaw_deg"] == "3"
    assert second["two_grids"] == "True" and second["kerb_control"] == "False"
    assert third["visit"] == "3" and third["fine_held"] == "0"
    with pytest.raises(FileExistsError):
        visit_table(groups, cfg, path)


def test_stationary_reader_validates_packet_rotation_and_footer(tmp_path):
    from junctions import stationary

    rows = np.zeros((550, 1340), np.uint8)
    rows[:, :8] = [6, 0, 0, 0, 60, 5, 0, 0]
    rows[:, 20:28] = [28, 5, 0, 0] * 2
    rows[:, 64:66] = [9, 65]
    rows[:, 1318:1320] = [88, 2]
    rows[:, 1324] = 0x38
    rows[:, 1336:] = [60, 5, 0, 0]
    blocks = np.ndarray((550, 10), BLOCK, rows, 70, (1340, 124))
    blocks["mark"] = 0xEEFF
    blocks["az"] = np.arange(5500).reshape(550, 10) * 20 % 36000
    blocks["channel"]["d"][:, :, 0] = 1250
    capture = tmp_path / "station.pcapng"
    capture.write_bytes(rows.tobytes())
    cloud, sha = stationary(capture, 0)
    assert len(cloud) == 1800 and sha == digest(capture)
    np.testing.assert_allclose(np.linalg.norm(cloud, axis=1), 5)
    rows[:, 1336] = 0
    capture.write_bytes(rows.tobytes())
    with pytest.raises(ValueError, match="intact rotation"):
        stationary(capture, 0)
    with pytest.raises(ValueError, match="Invalid slice"):
        stationary(capture, 1)


def test_three_dimensional_fit_requires_six_observable_axes():
    from links import align, surfaces

    cfg = recipe("links")
    rng = np.random.default_rng(9)
    pts = rng.uniform(-5, 5, (1500, 3))
    for i in range(3):
        pts[i::3, i] = 6
    target = surfaces(pts)
    q = pts - [0.12, 0.23, -0.15]
    score, r, t = align(q, target, [0, 0, 0], cfg)
    assert score > 0.98
    np.testing.assert_allclose(t, [0.12, 0.23, -0.15], atol=0.01)
    np.testing.assert_allclose(r, np.eye(3), atol=0.001)
    assert align(pts[::3], surfaces(pts[::3]), [0, 0, 0], cfg) is None
    with pytest.raises(ValueError):
        surfaces(pts[:2])


def test_symmetric_street_layout_must_not_win_by_itself():
    from corridors import Network, windows

    cfg = recipe("corridors")
    lines = np.array(
        [[[0, 0], [60, 0]], [[60, 0], [60, 60]], [[60, 60], [120, 60]]], float
    )
    net = Network(np.vstack((lines, lines + [0, 200])), cfg)
    route = np.repeat(lines[:, 1] - lines[:, 0], 60, axis=0) / 60
    x, y = np.cumsum(route, axis=0).T
    test = np.column_stack((x, y, np.arctan2(route[:, 1], route[:, 0])))
    assert net.search(test[:50])["reason"] == "short"
    assert net.search(test * [1, 1, 0])["reason"] == "no turn"
    result = net.search(test)
    assert result["best"]["fraction"] > 0.95 and not result["passed"]
    spans = list(windows(4111, cfg))
    assert spans[0] == (0, 4111) and spans[-1][1] == 4111


def test_location_needs_stable_native_support_and_matching_points():
    from located import agreement, placement

    cfg = recipe("located")

    def result(yaw, x):
        return dict(
            direct=dict(
                origin=[0, 0], candidate=True, best=dict(xyz=[x, 0, 2], yaw=yaw)
            )
        )

    fits = [result(179.9, 1), result(-179.9, 1.1), result(180, 1)]
    assert agreement(fits[:2], cfg) is None
    _, theta = agreement(fits, cfg)
    assert theta == pytest.approx(180)
    assert agreement([*fits[:2], result(0, 1)], cfg) is None
    assert agreement([*fits[:2], result(180, 2)], cfg) is None
    with pytest.raises(ValueError, match="local tie"):
        placement(dict(passed=False), {}, cfg, [0, 0, 1], [0, 0])
    fits[0]["direct"]["candidate"] = False
    assert agreement(fits, cfg) is None


def test_recovery_interval_uses_original_anchors_and_no_gate_changes():
    original = recipe("facade-passes")["passes"]["lombard"]
    recovery = recipe("recovery")["lombard"]
    assert recovery["window"] == [recovery["start"][0], recovery["end"][1]]
    assert recovery["start"][1] < float(original["start_parked"].split(",")[0])
    assert recovery["direct"] == recipe("native")["direct"]["base"]
    for pitch in (40, 85, 115):
        grid = recipe("grid-" + str(pitch))
        reference = recipe("december")
        assert grid["kiss_icp"]["mapping"].pop("voxel_size") == pytest.approx(
            pitch / 100
        )
        reference["kiss_icp"]["mapping"].pop("voxel_size")
        assert grid["kiss_icp"] == reference["kiss_icp"]
        assert all(v == reference["sessions"][k] for k, v in grid["sessions"].items())


def test_vertical_retains_grade_and_rejects_single_direction():
    from vertical import corrected, error, estimate

    cfg = recipe("vertical")
    axis = np.array([0.0, 0.0, 1.0])
    plane = np.array(
        [(12.0, y, z) for y in np.arange(-4, 4, 0.2) for z in np.arange(1, 6, 0.2)]
    )
    assert estimate(plane, axis, cfg) is None
    two = np.vstack([plane, plane[:, [1, 0, 2]]])
    np.testing.assert_allclose(estimate(two, axis, cfg), axis, atol=1e-6)
    t = np.arange(150) * 0.1
    ids = np.arange(0, len(t), 20)
    poses = np.tile(np.eye(4), (len(t), 1, 1))
    poses[:, 0, 3] = t * 5
    poses[:, 2, 3] = t * 0.5
    track = corrected(poses, t, ids, np.tile(axis, (len(ids), 1)), axis, 3)
    np.testing.assert_allclose(track[:, :3], poses[:, :3, 3], atol=1e-8)
    r = np.roll(track, 1, axis=0)
    d = error(t, track, r)
    assert d["endpoint_m"] == pytest.approx(0)
    assert d["height_change_m"] == pytest.approx(7.4)
    assert error(t[:2], track[:2], r[:2]) == {}


def test_timed_las_reader_pins_layout_and_selects_frames(tmp_path):
    import struct
    from approach import rotations as sampled

    header = bytearray(1005)
    header[:4] = b"LASF"
    struct.pack_into("<IIBH", header, 96, 1005, 1, 6, 39)
    struct.pack_into("<6d", header, 131, 0.01, 0.02, 0.03, 1, 2, 3)
    header[815:823] = b"\x05\0frame\0"
    data = bytearray()
    for i in [0, 0, 1, 2]:
        point = bytearray(39)
        struct.pack_into("<3i", point, 0, 1, 2, 3)
        struct.pack_into("<d", point, 22, i * 0.1)
        struct.pack_into("<I", point, 35, i)
        data += point
    path = tmp_path / "synthetic.las"
    path.write_bytes(header + data)
    manifest = tmp_path / "run.json"
    manifest.write_text(
        json.dumps(dict(files=[dict(path=path.name, points=4, sha256=digest(path))]))
    )
    case = dict(run_sha256=digest(manifest))
    cfg = dict(segment=0, first_frame=0, last_frame=2, stride=2)
    first, last = list(sampled(tmp_path, case, cfg))
    assert first[2].shape == (2, 3)
    np.testing.assert_allclose(last[2][0], [1.01, 2.04, 3.09])
    assert last[:2] == (2, 0.2)
    path.write_bytes(data)
    with pytest.raises(ValueError, match="fingerprint"):
        list(sampled(tmp_path, case, cfg))


def test_native_refuses_changed_terrain_and_overwrite(tmp_path):
    from native import run

    for name in ["ground.bin", "aerial.bin", "ground.json"]:
        (tmp_path / name).write_bytes(b"fixture")
    (tmp_path / "aerial.json").write_text('{"sha256":"wrong"}')
    output = tmp_path / "receipt.json"
    cfg = recipe("native")
    with pytest.raises(ValueError, match="Aerial reference"):
        run(
            dict(bundle=tmp_path),
            cfg,
            CONFIG / "native.json",
            CONFIG / "starts.json",
            output,
        )
    assert not output.exists()
    output.write_text("original")
    with pytest.raises(FileExistsError):
        run({}, cfg, CONFIG / "native.json", CONFIG / "starts.json", output)
    assert output.read_text() == "original"


def test_local_site_to_earth_centred_axes():
    from audit import ecef

    # At the equator on the prime meridian, east is +Y, north +Z and up +X.
    np.testing.assert_allclose(ecef([0, 0], [3, 4, 5]), [6378142, 3, 4])
    a, b = [4, 9, 20], [-5, -1, -3]
    origin = [37.8, -122.4]
    assert np.linalg.norm(ecef(origin, a) - ecef(origin, b)) == pytest.approx(
        np.linalg.norm(np.subtract(a, b))
    )


def test_interpolated_correction_omits_repeats_and_neighbours():
    from interpolate import trial

    def visit(node, x, shift):
        arm = dict(passed=True, pose=[shift, 0, 0], kerb=None)
        return dict(node=node, centre=[x, 0], arms=dict(medium=arm, fine=arm), t_s=x)

    settings, cfg = recipe("intersections"), recipe("interpolation")
    visits = [
        visit("a", 0, 1),
        visit("b", 85, 10),
        visit("close", 150, 6),
        visit("b", 175, 3),
        visit("c", 350, 5),
    ]
    cases = trial(visits, settings, cfg)
    (target,) = [r for r in cases if r["t_s"] == 175]
    assert target["bracket"] == ["a", "c"] and target["after_m"] == 0
    assert target["before_m"] == 3 and target["span_m"] == 350
    assert trial(visits[:3], settings, cfg) == []
    assert trial([visits[0], visits[3], visit("a", 350, 5)], settings, cfg) == []
    assert trial([visits[0], visits[3], visit("c", 501, 5)], settings, cfg) == []


def test_shared_site_is_scored_after_blind_match(monkeypatch):
    import shared
    from scipy.spatial import cKDTree

    # The correct node has high support. A different training winner still fails.
    def blind(cloud, refs, cfg):
        assert set(refs) == {"A", "B"} and cloud is scan
        return dict(
            winner="B",
            passed=True,
            fits={"A": dict(rotation=np.eye(3), translation=[1, 0, 0])},
        )

    monkeypatch.setattr(shared, "compare", blind)
    scan = np.zeros((10, 3))
    scan_data = (
        scan,
        np.array([[0, 0, 0], [0, 0, 0.3]]),
        (None, cKDTree([[1, 0, 0]])),
        5,
    )
    (row,) = shared.retrieve(
        {"A": scan_data}, {"B": scan_data, "A": scan_data}, {}, recipe("shared")
    )
    assert not row["consistent"] and row["fractions"] == [0.5, 0.5, 1, 1]


def test_gap_support_needs_reciprocal_agreement_and_adjacent_sweeps():
    from gaps import sides, spread, basis, bridge
    from scipy.spatial.transform import Rotation

    cfg = recipe("gaps")
    t = np.r_[np.arange(5) / 10, np.arange(5) / 10 + 1]
    assert list(sides(t, 0.35, cfg)) == [(4, [4, 3, 2], [6, 7, 8])]
    with pytest.raises(ValueError, match="Insufficient"):
        list(sides(t[:-2], 0.35, cfg))
    a = basis(np.eye(3), [3, 0, 0])
    b = basis(np.eye(3), [1, 0, 0])
    frame = basis(Rotation.from_euler("z", 90, degrees=True).as_matrix(), [0, 0, 1])
    fit = dict(rotation=np.eye(3), translation=[0, 7, 0])
    poses = {3: b, 4: a, 5: b, 6: a}
    transform = bridge(poses, {3: (None, frame), 6: (None, frame)}, 4, 3, 6, fit)
    np.testing.assert_allclose(transform[:3, 3], [3, 0, 0], atol=1e-12)
    assert not spread([a] * 5, cfg)["passed"]
    assert spread([a] * 5 + [transform], cfg)["passed"]
    assert not spread([a] * 5 + [b], cfg)["passed"]
    assert not spread([a] * 5 + [a @ basis(frame[:3, :3], [0, 0, 0])], cfg)["passed"]


def test_tie_rejects_new_clock_and_uses_corrected_heading(tmp_path):
    from located import trial_path

    root = tmp_path / "vertical" / "raw"
    root.mkdir(parents=True)
    original = dict(times=np.arange(5))
    road = dict(legs=[{}], source_sha256="poses")
    (root / "leg.json").write_text(json.dumps(road))
    matrix = np.arange(20).reshape(5, 4)
    np.savez(root / "leg.npz", **{"0_walls-10_forward": matrix})
    track, _ = trial_path("leg", tmp_path, ["raw", "walls-10"], road, original)
    np.testing.assert_array_equal(track, matrix[:, [0, 1, 3]])
    with pytest.raises(ValueError, match="continuous"):
        trial_path(
            "leg", tmp_path, ["raw", "walls-10"], dict(road, legs=[{}, {}]), original
        )
    (tmp_path / "road-check").mkdir()
    np.savez(tmp_path / "road-check" / "leg.npz", times=original["times"] + 0.2)
    with pytest.raises(ValueError, match="clock"):
        trial_path("leg", tmp_path, None, road, original)


def test_compare_start_requires_same_full_recovery_and_manifest(tmp_path, monkeypatch):
    import recovery

    cfg = CONFIG / "recovery.json"
    out = tmp_path / "lombard"
    out.mkdir()
    prior = tmp_path / "old.json"
    poses = out / "odometry.json"
    poses.write_text("[]")
    export = tmp_path / "run.json"
    export.write_text("{}")
    (out / "bridge.json").write_text(
        json.dumps(dict(bridge_run_id="first", run_sha256=digest(export)))
    )
    receipt = dict(
        results=[dict(run="other")],
        config_sha256=digest(cfg),
        replay=recipe("recovery")["lombard"],
    )
    check = tmp_path / "lombard.json"
    check.write_text(json.dumps(receipt))
    with pytest.raises(ValueError, match="recovery"):
        recovery.compare_start(cfg, tmp_path, tmp_path, None, tmp_path)
    receipt["results"][0]["run"] = "first"
    check.write_text(json.dumps(receipt))
    monkeypatch.setattr(
        recovery,
        "parked",
        lambda *args: dict(poses=prior, export=tmp_path, inputs={str(prior): "old"}),
    )
    results = []
    monkeypatch.setattr(recovery, "run", lambda req, *args: results.append(req))
    recovery.compare_start(cfg, tmp_path, tmp_path, None, tmp_path)
    (result,) = results
    assert result["inputs"] == {str(poses): digest(poses)}
    assert result["interval"] == [0, 27] and result["poses"] == poses
    export.write_text("changed")
    with pytest.raises(ValueError, match="Different Lombard"):
        recovery.compare_start(cfg, tmp_path, tmp_path, None, tmp_path)
