"""Offline KITTI PointPillars on paired L2 rotations. No server or GPU required."""

import argparse
import hashlib
import json
import math
from pathlib import Path
from time import perf_counter

import numpy as np

# torch-pointcloud/pointpillars.kitti.openpcdet, revision 749c705d.
# Keep the model grid and the voxeliser bound to the same configuration.
MODEL_CONFIG = "sha256:d8bc6eba2be7daed6aa6366eca7be7a36cb6ac85e98c3ec6dfe1b37bf2fb817e"


def digest(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


def pillars(points, params, cfg):
    """Hard voxelisation in acquisition order. Return z,y,x indices for scatter."""
    limits = np.asarray(params["point_cloud_range"], np.float32)
    step = np.asarray(params["voxel_size"], np.float32)
    shape = np.rint((limits[3:] - limits[:3]) / step).astype(int)
    xyz = points[:, :3]
    inside = ((xyz >= limits[:3]) & (xyz < limits[3:])).all(axis=1)
    points = points[inside]
    cells = np.floor((points[:, :3] - limits[:3]) / step).astype(np.int32)
    # Floating-point rounding can take the last representable interior
    # coordinate onto the upper edge.
    cells = np.minimum(cells, shape - 1)
    ids = cells[:, 1] * shape[0] + cells[:, 0]
    unique, first, inverse, counts = np.unique(
        ids, return_index=True, return_inverse=True, return_counts=True
    )
    selected = first.argsort()[: cfg["max_pillars"]]
    n = len(selected)
    capacity = cfg["points_per_pillar"]
    # Map each return to its pillar and its stable rank within that pillar.
    slot = np.full(len(unique), -1, dtype=np.int32)
    slot[selected] = np.arange(n)
    order = ids.argsort(kind="stable")
    row = slot[inverse[order]]
    col = np.arange(len(ids)) - np.repeat(counts.cumsum() - counts, counts)
    keep = (row >= 0) & (col < capacity)
    voxels = np.zeros((n, capacity, 4), dtype=np.float32)
    voxels[row[keep], col[keep]] = points[order[keep]]
    indices = cells[first[selected], ::-1].copy()
    sizes = np.minimum(capacity, counts[selected])
    stats = dict(
        inside=len(points),
        occupied=len(unique),
        kept=int(sizes.sum()),
        capped=int((counts[selected] > capacity).sum()),
    )
    return voxels, indices, sizes, stats


def sector(points, sign):
    # A half turn preserves handedness. Assign the x=0 seam exactly once.
    data = points[(points[:, 0] >= 0) if sign == 1 else (points[:, 0] < 0)]
    data[:, :2] *= sign
    data[:, 3] /= 255
    return data


def support(points, box):
    """Geometric containment count only. This does not assign ownership."""
    x, y, z, length, width, height, yaw = box
    dx = points[:, 0] - x
    dy = points[:, 1] - y
    c, s = math.cos(yaw), math.sin(yaw)
    return int(
        np.count_nonzero(
            (np.abs(c * dx + s * dy) <= length / 2)
            & (np.abs(c * dy - s * dx) <= width / 2)
            & (np.abs(points[:, 2] - z) <= height / 2)
        )
    )


class Detector:
    def __init__(self, root, cfg):
        import torch
        from safetensors.torch import load
        from torch_pointcloud.models.pointpillars import PointPillarsDetection

        torch.set_num_threads(cfg["threads"])
        self.cfg = cfg
        weights = (root / "model.safetensors").read_bytes()
        config = (root / "config.json").read_bytes()
        if digest(weights) != cfg["weights_sha256"] or digest(config) != MODEL_CONFIG:
            raise ValueError("checkpoint or KITTI grid mismatch")
        self.params = json.loads(config)["hparams"]
        self.model = PointPillarsDetection(**self.params)
        self.model.load_state_dict(load(weights), strict=True)
        self.model.eval().to(memory_format=torch.channels_last)

    def predict(self, points):
        import torch
        from torch_pointcloud.ops.box3d import nms3d

        stats, candidates, probs = [], [], []
        for sign in (1, -1):
            vox, indices, counts, used = pillars(
                sector(points, sign), self.params, self.cfg
            )
            stats.append(used)
            if not len(counts):
                continue
            batch = torch.zeros(len(counts), dtype=torch.long)
            out = self.model(
                torch.from_numpy(vox),
                torch.from_numpy(indices),
                torch.from_numpy(counts),
                batch,
            )
            det = self.model.decode(out)
            if not torch.isfinite(det["scores"]).all():
                raise ValueError("non-finite model output")
            mask = det["scores"] >= self.cfg["score_min"]
            boxes = det["boxes"][mask]
            if sign == -1:
                boxes[:, :2] *= -1
                boxes[:, 6] += math.pi
            boxes[:, 6] = (boxes[:, 6] + math.pi) % (2 * math.pi) - math.pi
            candidates.append(boxes)
            probs.append(det["class_probs"][mask])
        if not candidates or not sum(map(len, candidates)):
            return [], stats
        boxes = torch.cat(candidates)
        scores = torch.cat(probs)
        keep = nms3d(
            boxes,
            scores.amax(dim=1),
            self.cfg["nms_iou"],
            rotated=True,
            max_keep=self.cfg["max_boxes"],
        )
        return [
            dict(box=b, scores=s, support=support(points, b))
            for b, s in zip(boxes[keep].tolist(), scores[keep].tolist())
        ], stats


def rotations(run, recipe, settings):
    with (run / "frames.jsonl").open() as frames, (run / "rotations.bin").open(
        "rb"
    ) as raw:
        if json.loads(next(frames))["recipe"] != recipe:
            raise ValueError("export uses a different recipe")
        last = 0
        for i in range(settings["rotations"]):
            frame = json.loads(frames.readline())
            if (
                frame["index"] != i
                or frame["ns"] <= last
                or frame["scored"] != (i >= settings["first_scored"])
                or frame["count"] <= 0
            ):
                raise ValueError(f"invalid rotation {i}")
            last = frame["ns"]
            buf = raw.read(frame["count"] * 16)
            if len(buf) != frame["count"] * 16 or digest(buf) != frame["xyzi_sha256"]:
                raise ValueError(f"invalid XYZI payload at rotation {i}")
            points = np.frombuffer(buf, "<f4").reshape(-1, 4)
            if not np.isfinite(points).all():
                raise ValueError(f"invalid return in rotation {i}")
            yield {k: frame[k] for k in ("index", "ns", "xyzi_sha256")}, points
        if frames.readline() or raw.read(1):
            raise ValueError("extra rotation data")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", required=True, type=Path)
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument(
        "--recipe",
        type=Path,
        default=Path("config/experiments/pointpillars/kirk0.json"),
    )
    args = parser.parse_args()
    from importlib.metadata import version
    import torch

    recipe = args.recipe.read_bytes()
    cfg = json.loads(recipe)
    detector = Detector(args.model, cfg["detector"])
    metadata = dict(
        recipe=digest(recipe),
        weights=cfg["detector"]["weights_sha256"],
        torch=torch.__version__,
        pointcloud=version("torch-pointcloud"),
        numpy=np.__version__,
        worker=digest(Path(__file__).read_bytes()),
    )
    # A failed inference leaves no complete cache for the scorer to consume.
    target = args.run / "detections.jsonl"
    with torch.inference_mode(), target.with_suffix(".partial").open("x") as out:
        if target.exists():
            raise FileExistsError(target)
        print(json.dumps(metadata), file=out)
        for key, points in rotations(args.run, digest(recipe), cfg):
            start = perf_counter()
            boxes, sectors = detector.predict(points)
            elapsed = perf_counter() - start
            print(
                json.dumps(
                    dict(**key, boxes=boxes, sectors=sectors, seconds=elapsed),
                    allow_nan=False,
                ),
                file=out,
            )
            if key["index"] % 50 == 0:
                print(key["index"], len(boxes), round(elapsed, 3), flush=True)
    out_path = Path(out.name)
    target.hardlink_to(out_path)
    out_path.unlink()


if __name__ == "__main__":
    main()
