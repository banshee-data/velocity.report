"""Controls for the offline Marina bumper diagnostic."""

import pytest

from lidar_bumper_stop_study import EndSelection, FaceContinuity, StopFilter


def test_end_switch_requires_fresh_face_support():
    selection = EndSelection()
    states = [
        selection.update(aspect, has_face)
        for aspect, has_face in [
            (0.8, True),
            (0.8, True),
            (0.8, True),
            (0.2, True),
            (-0.8, True),
            (-0.8, False),
            (-0.8, True),
            (-0.8, True),
            (-0.8, True),
        ]
    ]
    assert states == [None, None, 1, None, None, None, None, None, -1]


def test_stationary_anchor_holds_through_noise_then_releases_on_departure():
    probe = StopFilter()
    rows = [
        probe.update(i / 10, x) for i, x in enumerate([0.0, 0.01, -0.01, 0.01, 0.0])
    ]
    assert rows[-1] == (0.0, 0.0)
    assert probe.update(0.5, 0.06) == (0.0, 0.0)
    assert probe.update(0.6, 0.09)[1] > 0
    assert probe.update(0.9, None) == (None, None)
    assert probe.update(1.0, 10)[1] is None


def test_constant_creep_is_not_zeroed():
    probe = StopFilter()
    velocities = [probe.update(i / 10, i / 100)[1] for i in range(30)]
    assert velocities[:4] == [None] * 4
    assert velocities[4:] == pytest.approx([0.1] * 26)


def test_same_end_rejects_a_position_jump_without_bridging_a_gap():
    gate = FaceContinuity()
    assert gate.update(0.0, 4.0, 1, 0.0) == 4.0
    assert gate.update(0.1, 4.6, 1, 0.0) is None
    assert gate.update(0.2, 4.01, 1, 0.0) == 4.01
    assert gate.update(0.3, None, None, 0.0) is None
    assert gate.update(0.9, 8.0, -1, 0.0) == 8.0
