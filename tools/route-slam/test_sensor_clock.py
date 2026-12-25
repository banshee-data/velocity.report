"""Synthetic numbered 600 rpm Pandar captures with independent arrival and firing clocks."""

from collections import Counter
import json
from pathlib import Path

import numpy as np
import pytest

import review_clock
from stream import BLOCK, PACKET, SensorClock, accepted


def test_sensor_time_crosses_midnight_and_sequence_rollover():
    rows = np.zeros(2, PACKET)
    rows["sec"] = [11, 12]
    rows["calendar"] = [[20, 12, 31, 23, 59, 59], [21, 1, 1, 0, 0, 0]]
    rows["tick"] = [999800, 356]
    rows["seq"] = [2**32 - 1, 0]
    sensor = SensorClock()
    first, _ = sensor.read(rows[:1])
    second, order = sensor.read(rows[1:])
    assert first[0] == 11
    assert second[0] == pytest.approx(11.000556, abs=1e-9)
    assert order[0] == 2**32
    assert sensor.summary() == dict(
        packets=2, min_sensor_us=556, max_sensor_us=556, max_arrival_us=1000000
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("calendar", [21, 2, 29, 0, 0, 0]),
        ("calendar", [22, 2, 28, 0, 0, 1]),
        ("tick", 1000000),
        ("tick", 100),
        ("tick", 0),
        ("tick", 1200),
        ("seq", 1),
        ("seq", 3),
    ],
)
def test_bad_sensor_clock_never_falls_back_to_pcap(field, value):
    rows = np.zeros(2, PACKET)
    rows["calendar"] = [22, 2, 28, 0, 0, 0]
    rows["tick"] = [100, 656]
    rows["seq"] = [1, 2]
    rows[field][1] = value
    sensor = SensorClock()
    sensor.read(rows[:1])
    with pytest.raises(ValueError):
        sensor.read(rows[1:])
    with pytest.raises(ValueError):
        SensorClock().read(rows)


def fixture(directory):
    stamp = "2026-12-10T023225Z"
    # Stalled receiver. Wrap the sequence and split during the first full rotation.
    rows = np.zeros(600, PACKET)
    rows["eth"] = 0x800
    rows["port"] = 2369
    rows["cap"] = rows["size"] = 1308
    rows["rpm"] = 600
    rows["mode"] = 0x38
    rows["sec"] = 1796869945
    rows["us"][90:] = 260000
    rows["seq"] = (np.arange(len(rows)) + 2**32 - 115) % 2**32
    rows["calendar"] = [17, 9, 6, 16, 2, 51]
    rows["tick"] = np.rint(np.arange(len(rows)) * 1e6 / 1800)
    blocks = np.ndarray((len(rows), 10), BLOCK, rows, 58, (1324, 124))
    blocks["mark"] = 0xEEFF
    blocks["az"] = (np.arange(len(rows) * 10).reshape(-1, 10) * 20 - 60) % 36000
    blocks["channel"]["d"] = np.arange(len(rows))[:, None, None] + 2000
    header = bytes.fromhex("d4c3b2a1") + bytes(16) + b"\1\0\0\0"
    for i, part in enumerate((rows[:90], rows[90:]), start=1):
        path = directory / f"hesai-{stamp}-test-part-{i:06d}.pcap"
        path.write_bytes(header + part.tobytes())
    config = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
    recipe = json.loads((config / "sensor-85.json").read_text())
    recipe["sessions"]["last"] = [stamp, 1, 2, 0, 1]
    return recipe


def test_clock_choice_and_read_only_review(tmp_path, monkeypatch):
    cfg = fixture(tmp_path)
    hashes = {}
    scans = list(accepted(tmp_path, cfg, "last", hashes, Counter()))
    assert len(scans) == 3
    assert len(hashes) == 2
    np.testing.assert_allclose(np.diff([s[0] for s in scans]), 0.1, atol=1e-6)
    for _, period, *_ in scans:
        assert period == pytest.approx(0.1, abs=1e-5)
    directions = []

    def solve(indexed, times, params, reverse, compensate):
        directions.append(reverse)
        assert len(indexed) == len(times) == len(scans)
        for i in ([2, 1, 0] if reverse else [0, 1, 2]):
            t, period, az, rpm, ranges = scans[i]
            assert t == times[i]
            x, y, z, p = indexed[i]
            assert p == period
            np.testing.assert_array_equal(x, az[::5])
            np.testing.assert_array_equal(y, ranges[::5])
            np.testing.assert_array_equal(z, rpm[::5])
        return np.stack([np.eye(4)] * len(times))

    monkeypatch.setattr(review_clock, "solve", solve)
    report = review_clock.review(tmp_path, cfg, "last")
    assert directions == [False, True]
    assert report["captures"] == hashes
    assert report["pandar_timing"]["max_arrival_us"] == 260000
    assert report["legs"][0]["count"] == 3
    assert len(list(tmp_path.iterdir())) == 2
    cfg["motion_clock"] = "typo"
    with pytest.raises(ValueError, match="motion clock"):
        list(accepted(tmp_path, cfg, "last", {}, Counter()))
    del cfg["motion_clock"]
    drops = Counter()
    assert not list(accepted(tmp_path, cfg, "last", {}, drops))
    assert drops["clock"] > 0


def test_first_wrap_exactly_at_seam():
    from stream import rotations

    chunks = [(np.array(x),) for x in ([35960, 35980], [0, 10], [35980, 0])]
    assert [a.tolist() for a, in rotations(chunks)] == [[0, 10, 35980]]


def test_index_crosses_chunk_boundary_and_rejects_change(tmp_path):
    from io import BytesIO

    path = tmp_path / "part.pcap"
    rows = np.zeros(2, PACKET)
    rows["rpm"] = [600, 601]
    blocks = np.ndarray((2, 10), BLOCK, rows, 58, (1324, 124))
    blocks["az"] = np.arange(20).reshape(2, 10)
    with path.open("wb") as f:
        f.seek(24 + 4095 * PACKET.itemsize)
        f.write(rows.tobytes())
    expected = review_clock.fingerprint([9, 10], np.zeros((2, 40)), [600, 601])
    idx = [(40959, 2, 0.1, expected)]
    with path.open("rb") as f:
        scans = review_clock.IndexedScans([f], idx, 1)
        assert scans[0][0].tolist() == [9, 10]
    with pytest.raises(ValueError, match="changed"):
        wrong = [(9, 2, 0.1, b"bad")]
        review_clock.IndexedScans([BytesIO(bytes(24) + rows.tobytes())], wrong, 1)[0]


def test_archive_uses_identical_timing_and_leaves_inputs_alone(tmp_path, monkeypatch):
    import stream

    cfg = fixture(tmp_path)

    def solve(scans, times, params, reverse, compensate):
        return np.stack([np.eye(4)] * len(times))

    monkeypatch.setattr(stream, "solve", solve)
    stream.process(tmp_path, cfg, "last", tmp_path, "fixture")
    report = json.loads((tmp_path / "last.json").read_text())
    assert report["pandar_timing"]["packets"] == 600
    assert report["pandar_timing"]["max_arrival_us"] == 260000
    with np.load(tmp_path / "last.npz") as data:
        np.testing.assert_allclose(np.diff(data["times"]), 0.1, atol=1e-6)
        np.testing.assert_allclose(data["periods"], 0.1, atol=1e-6)
    for filename, sha in report["captures"].items():
        assert stream.digest(tmp_path / filename) == sha


def test_compact_export_binds_ordered_parts_and_exact_axis(tmp_path, monkeypatch):
    import motion_review as m
    from replay import digest
    from stream import batches

    cfg = fixture(tmp_path)
    config = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
    paths = sorted(tmp_path.glob("*.pcap"))

    def track(directory, params, name, recipe):
        timing, hashes = {}, {}
        report = dict(captures=hashes, config_sha256=recipe)
        if params.get("motion_clock") == "pandar":
            list(accepted(directory, cfg, name, hashes, Counter(), timing=timing))
            report["pandar_timing"] = timing
        else:
            list(batches(paths, hashes))
        return report, {}

    monkeypatch.setattr(m, "track", track)
    monkeypatch.setattr(m, "floor_axis", lambda *_: (np.array([0.0, 0.0, 1.0]), 1))
    monkeypatch.setattr(m, "samples", lambda *_: [])
    monkeypatch.setattr(m, "evaluate", lambda *_: ([], {}))

    def run(clock):
        out = tmp_path / f"{clock}.json"
        m.replay(config, tmp_path, out, clock)
        return json.loads(out.read_text())

    sensor, receipt, original = run("pandar"), run("pcap"), run(None)
    assert sensor["format"] == receipt["format"] == "motion-odometry-v2"
    assert original["format"] == "motion-odometry-v1"
    assert "motion_clock" not in original
    assert sensor["parts"] == receipt["parts"] == [p.name for p in paths]
    assert sensor["captures"] == receipt["captures"] == original["captures"]
    assert sensor["motion_clock"] == "pandar" and receipt["motion_clock"] == "pcap"
    assert sensor["config_sha256"] == digest(config / "sensor-85.json")
    assert receipt["config_sha256"] == digest(config / "grid-85.json")
    assert sensor["elapsed_ns"] == "332778000"
    assert receipt["elapsed_ns"] == "260000000"
    assert sensor["start_ns"] == receipt["start_ns"]
    assert sensor["end_ns"] == receipt["end_ns"]
    with pytest.raises(ValueError, match="Wrong motion clock"):
        run("bad")
