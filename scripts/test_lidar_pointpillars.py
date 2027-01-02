"""Model-free contract tests for the offline PointPillars reader."""

import json
import math
from pathlib import Path
import sys

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lidar_pointpillars as pp  # noqa: E402

GRID = {"point_cloud_range": [0, -2, -3, 4, 2, 1], "voxel_size": [1, 1, 4]}
CFG = {"max_pillars": 2, "points_per_pillar": 2}


def test_sector_rotation_and_seam():
    points = np.array([[1, 2, 0, 255], [0, -1, 0, 0], [-2, 3, -1, 51]], np.float32)
    np.testing.assert_allclose(pp.sector(points, 1), [[1, 2, 0, 1], [0, -1, 0, 0]])
    np.testing.assert_allclose(pp.sector(points, -1), [[2, -3, -1, 0.2]])
    assert points[2, 3] == 51


def test_caps_keep_acquisition_order_and_zero_padding():
    # The first occupied cell has the largest index. Retain its first two
    # returns even though a third cell is encountered before the second return.
    points = np.array(
        [
            [3, 1, 0, 1],
            [0, -2, -3, 2],
            [1, 1, 0, 3],
            [3.5, 1, -1, 4],
            [3.7, 1, 0, 5],
            [4, 0, 0, 6],
            [3, 2, 0, 7],
            [3, 0, 1, 8],
        ],
        np.float32,
    )
    vox, indices, sizes, stats = pp.pillars(points, GRID, CFG)
    np.testing.assert_array_equal(indices, [[0, 3, 3], [0, 0, 0]])
    np.testing.assert_array_equal(sizes, [2, 1])
    np.testing.assert_array_equal(vox[:, :, 3], [[1, 4], [2, 0]])
    assert stats == {"occupied": 3, "inside": 5, "kept": 3, "capped": 1}
    empty = pp.pillars(points[5:], GRID, CFG)
    assert empty[0].shape == (0, 2, 4)


def test_support_uses_centre_z_and_rotated_extents():
    points = np.array([[0, 1.5, -1], [1.5, 0, -1], [0, 0.2, -2.1], [0.9, 1.9, -0.2]])
    assert pp.support(points, [0, 0, -1, 4, 2, 2, math.pi / 2]) == 2


def test_rotations_are_bound_to_exact_input_and_recipe(tmp_path):
    raw = np.array([[1, 2, 3, 4]], dtype="<f4").tobytes()
    path = tmp_path / "rotations.bin"
    path.write_bytes(raw)
    cfg = {"first_scored": 0, "rotations": 1}
    frame = dict(index=0, ns=100, scored=True, count=1, xyzi_sha256=pp.digest(raw))
    (tmp_path / "frames.jsonl").write_text(
        json.dumps(dict(recipe="recipe")) + "\n" + json.dumps(frame) + "\n"
    )
    [(key, points)] = list(pp.rotations(tmp_path, "recipe", cfg))
    assert key["ns"] == 100
    np.testing.assert_array_equal(points, [[1, 2, 3, 4]])
    with pytest.raises(ValueError, match="recipe"):
        list(pp.rotations(tmp_path, "other", cfg))
    for broken in (raw[:-1], bytes(len(raw)), raw + raw):
        path.write_bytes(broken)
        with pytest.raises(ValueError):
            list(pp.rotations(tmp_path, "recipe", cfg))


def test_decoded_half_turn_and_joint_nms():
    # Run when the offline extras are installed. Model-free CI still checks
    # cropping, pillarisation, geometric support and the byte contract.
    torch = pytest.importorskip("torch")
    pytest.importorskip("torch_pointcloud")

    class Model:
        def __call__(self, vox, indices, counts, batch):
            return vox[0, 0, 1].item()

        def decode(self, y):
            # The lower-scored box is the same seam duplicate from both views.
            boxes = [[1.5, y, -1, 0.8, 0.4, 1.5, 0.25], [0, 0, 0, 1, 1, 1, 0]]
            return dict(
                scores=torch.tensor([0.9, 0.6]),
                boxes=torch.tensor(boxes),
                class_probs=torch.tensor([[0.9, 0, 0], [0, 0.6, 0]]),
            )

    det = object.__new__(pp.Detector)
    det.model = Model()
    det.cfg = dict(CFG, score_min=0.3, max_boxes=10, nms_iou=0.01)
    det.params = GRID
    points = np.array([[1.5, 1, -1, 255], [-1.5, 1, -1, 100]], np.float32)
    boxes, _ = det.predict(points)
    assert len(boxes) == 3
    rear = next(d for d in boxes if d["box"][0] < 0)
    np.testing.assert_allclose(
        rear["box"], [-1.5, 1, -1, 0.8, 0.4, 1.5, 0.25 - math.pi], atol=1e-6
    )
    assert rear["support"] == 1
