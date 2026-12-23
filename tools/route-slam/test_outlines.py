"""Small controls for the whole-drive search and ranking."""

from pathlib import Path

import numpy as np
import pytest

from junctions import read, xy
from outline_anchors import candidate, latlon, spaced, strict_pair
from outline_drive import eligible, seed_tracks, windows

DIR = Path(__file__).resolve().parents[2] / "config/experiments/route-slam"
CFG = {
    k: v
    for name in ["intersections", "corridor-walls", "outline-drive", "outline-anchors"]
    for k, v in read(DIR / (name + ".json")).items()
}


def test_only_the_search_seed_can_span_a_short_reset():
    end = np.array([[900, 0, 0, 0], [1000, 1, 0, 0]])
    start = np.array([[1400, 0, 0, 0], [1500, 1, 0, 0]])
    track = [
        dict(ms=t, lat=37.795, lon=x, headingDeg=0)
        for t, x in [(1400, -122.43), (1500, -122.42999)]
    ]
    (early, yaw), (later, _) = seed_tracks([end, start], track, CFG)
    np.testing.assert_allclose(early[-1], later[0] - 4 * (later[1] - later[0]))
    assert early[0, 0] == pytest.approx(early[1, 0] - 1)
    np.testing.assert_allclose(yaw, [0, 0])
    with pytest.raises(ValueError, match="gap"):
        seed_tracks([end, start], track, dict(CFG, max_seed_gap_ms=300))
    with pytest.raises(ValueError, match="pose times"):
        seed_tracks([end, start], track[::-1], CFG)


def test_windows_cover_the_leg_and_preserve_empty_regions():
    path = np.column_stack([np.arange(351), np.zeros(351)])
    bins = list(windows(path, range(351), CFG))
    assert len(bins) == 4
    assert set().union(*(set(b[1]) for b in bins)) == set(range(351))
    assert len(list(windows(path[:30], [], CFG))) == 1
    assert not list(windows(path, [], CFG))[0][1]


def test_sweep_start_and_end_both_observe_the_guard_band():
    samples = np.zeros((8, 8))
    samples[:, 0] = [100, 200, 300, 400, 500, 600, 700, 1000]
    samples[:, 4] = samples[:, 0] - 100
    assert eligible(samples, [400], dict(CFG, exclude_ms=100)).tolist() == [
        False,
        True,
        False,
        False,
        False,
        False,
        True,
        False,
    ]


def test_score_and_pose_agreement_apply_to_every_split():
    cfg = dict(CFG, **CFG["strong"])
    fit = dict(held=0.6, separation=1.1, cross=0.2, pose=[2, 3, 1], passed=False)
    row = dict(
        ms=300,
        leg=1,
        distance_m=30,
        sweeps=20,
        centre=[-5300, -7000],
        trials=[dict(fine=fit, wide=fit) for _ in range(2)],
    )
    q = candidate(row, cfg)
    assert q["support"] == 0.6
    assert candidate(row, CFG) is None
    np.testing.assert_allclose(
        xy([[q["lon"], q["lat"]]], CFG["origin"]), [[-5298, -6997]], atol=0.001
    )
    for change in [
        dict(held=0.39),
        dict(separation=1.02),
        dict(cross=0.05),
        dict(pose=[0, 0, 0]),
    ]:
        row["trials"][1]["wide"] = dict(fit, **change)
        assert candidate(row, cfg) is None
    assert candidate({}, cfg) is None
    with pytest.raises(ValueError, match="Outside"):
        latlon(np.array([1e7, 1e7]), cfg["origin"])


def test_spacing_prefers_strength_and_unplaced_legs_need_compatible_matches():
    cfg = dict(CFG, margin_cap=1.2)

    def row(d, s, x):
        return dict(distance=d, ms=d, support=s, separation=1.2, shift=[x, 0])

    a, b, c, d = (
        row(80, 0.45, 1),
        row(140, 0.61, 2),
        row(310, 0.51, 8),
        row(600, 0.68, 90),
    )
    assert spaced([a, b, c, d], cfg, False) == [b, c, d]
    assert spaced([a, b, c, d], cfg, True) == [b, c]
    assert not spaced([a, b, d], cfg, True)
    assert not spaced([], cfg, True)


def test_short_leg_requires_two_compatible_non_overlapping_strict_matches():
    cfg = read(DIR / "outline-short-leg.json")

    def point(distance, support, shift=0):
        return dict(distance=distance, support=support, shift=[shift, 0])

    start = point(70, 0.37)
    end = point(210.806, 0.35, 4)
    assert not strict_pair([start], cfg)
    assert not strict_pair([start, point(208, 0.6)], cfg)
    assert not strict_pair([start, point(211, 0.6, 20)], cfg)
    assert strict_pair([start, end, point(211, 0.33)], cfg) == [start, end]
