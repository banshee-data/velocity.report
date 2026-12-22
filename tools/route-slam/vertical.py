"""Retain vertical steps while bounding long-term drift of roll and pitch."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

from junctions import read
from replay import digest, require_digest
from road_motion import level
from stream import points


def estimate(cloud, axis, cfg):
    """Find up from two or more directions of approximately vertical patches."""
    r = np.linalg.norm(cloud, axis=1)
    a, b = cfg["range_m"]
    basis = level(axis)
    q = cloud[(r >= a) & (r <= b)] @ basis.T
    q = q[(q[:, 2] > 0.25) & (q[:, 2] < 12)]
    if len(q) < max(cfg["minimum_normals"], cfg["neighbours"]):
        return None
    sample = q[np.linspace(0, len(q) - 1, min(cfg["points"], len(q)), dtype=int)]
    d, i = cKDTree(q).query(sample, cfg["neighbours"])
    p = q[i] - q[i].mean(axis=1, keepdims=True)
    w, v = np.linalg.eigh(p.transpose(0, 2, 1) @ p)
    cone = np.sin(np.radians(cfg["max_tilt_deg"]))
    keep = (
        (d[:, -1] < 1.6)
        & (w[:, 0] < 0.04 * w[:, 1])
        & (w[:, 1] > 0.05 * w[:, 2])
        & (abs(v[:, 2, 0]) < cone)
    )
    normals = v[keep, :, 0]
    if len(normals) < cfg["minimum_normals"]:
        return None
    u = np.array([0.0, 0.0, 1.0])
    scale = np.sin(np.radians(cfg["max_normal_error_deg"]))
    for _ in range(6):
        weights = 1 / (1 + (normals @ u / scale) ** 2)
        _, vectors = np.linalg.eigh((normals.T * weights) @ normals)
        u = vectors[:, 0] * np.sign(vectors[2, 0])
    support = normals[abs(normals @ u) < scale]
    if u[2] < np.sqrt(1 - cone**2) or len(support) < cfg["minimum_normals"]:
        return None
    cross = np.linalg.eigvalsh(support.T @ support)[1] / len(support)
    if cross < cfg["minimum_cross"]:
        return None
    return u @ basis


def samples(d, axis, cfg):
    axes = []
    for j, i in enumerate(d["saved"]):
        a, b = d["offsets"][j : j + 2]
        scan = d["dense"][a:b]
        q, _ = points((scan[:, 0], scan[:, 2:], scan[:, 1], d["periods"][i]))
        u = estimate(q, axis, cfg)
        axes.append([np.nan] * 3 if u is None else u)
    return np.asarray(axes)


def corrected(poses, t, ids, up, axis, width):
    """Smooth observations of up in odometry coordinates, retaining all translations."""
    rotation = poses[:, :3, :3]
    # A weak mounting prior also covers gaps in vertical structure. Every
    # direction transforms its observations through its own odometry.
    obs = rotation[ids] @ np.where(np.isfinite(up), up, axis)[:, :, None]
    weights = np.where(np.isfinite(up[:, 0]), 1.0, 0.12)
    normals = np.empty((len(t), 3))
    for start in range(0, len(t), 512):
        dt = (t[start : start + 512, None] - t[ids]) / width
        k = np.exp(-0.5 * dt * dt) * weights
        normals[start : start + len(k)] = k @ obs[:, :, 0]
    scale = np.linalg.norm(normals, axis=1)
    if np.any(scale < 1e-8):
        raise ValueError("Unconstrained attitude interval")
    u = np.einsum("nji,nj->ni", rotation, normals / scale[:, None])
    if (u[:, 2] < 0.5).any():
        raise ValueError("Unreliable local vertical")
    # Express each increment in a levelled body frame. A changing world
    # normal must not introduce an arbitrary rotation about that vertical.
    vec = np.cross(u, [0, 0, 1])
    norm = np.linalg.norm(vec, axis=1)
    B = Rotation.from_rotvec(
        vec * (np.arctan2(norm, u[:, 2]) / np.maximum(norm, 1e-12))[:, None]
    ).as_matrix()
    local = B @ rotation.transpose(0, 2, 1)
    delta = local[:-1] @ local[1:].transpose(0, 2, 1)
    heading = np.r_[
        0,
        np.cumsum(
            np.arctan2(delta[:, 1, 0] - delta[:, 0, 1], delta[:, 0, 0] + delta[:, 1, 1])
        ),
    ]
    rot = Rotation.from_euler("z", heading[:, None]).as_matrix() @ local
    steps = np.einsum("nij,nj->ni", rot[:-1], np.diff(poses[:, :3, 3], axis=0))
    return np.column_stack(
        (np.vstack([np.zeros(3), np.cumsum(steps, axis=0)]), heading)
    )


def error(t, f, r):
    ids = np.flatnonzero(np.diff(t) < 0.15)
    if len(ids) < 2:
        return {}
    i, j = ids[0], ids[-1]
    align = Rotation.from_euler("z", f[i, 3] - r[i + 1, 3]).as_matrix()
    diff = f[ids, :3] - f[i, :3] - (r[ids + 1, :3] - r[i + 1, :3]) @ align.T
    return dict(
        endpoint_m=np.linalg.norm(diff[-1]),
        p95_m=np.percentile(np.linalg.norm(diff, axis=1), 95),
        xy_m=np.linalg.norm(diff[-1, :2]),
        z_m=diff[-1, 2],
        height_change_m=f[j, 2] - f[i, 2],
        path_m=np.linalg.norm(np.diff(f[:, :3], axis=0), axis=1).sum(),
    )


def evaluate(data, axis, up, cfg):
    t = data["times"]
    rows = []
    trajectories = {}
    for ids in np.split(
        np.arange(len(t)), np.flatnonzero(np.diff(t) > cfg["gap_s"]) + 1
    ):
        which = (data["saved"] >= ids[0]) & (data["saved"] <= ids[-1])
        local = data["saved"][which] - ids[0]
        row = dict(
            first=int(ids[0]),
            last=int(ids[-1]),
            samples=len(local),
            walls=int(np.isfinite(up[which, 0]).sum()),
            settings={},
        )
        rows.append(row)
        if len(local) < 2:
            continue
        for name, (width, walls) in cfg["settings"].items():
            normals = up[which] if walls else np.full((len(local), 3), np.nan)
            paths = []
            for key in ["forward", "reverse"]:
                poses = data[key][ids]
                path = corrected(poses, t[ids], local, normals, axis, width)
                trajectories[f"{ids[0]}_{name}_{key}"] = path
                paths.append(path)
            row["settings"][name] = error(t[ids], *paths)
    return rows, trajectories


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "raw", "root"):
        parser.add_argument(key, type=Path)
    parser.add_argument("grid")
    args = parser.parse_args()
    cfg = read(args.config)
    if args.grid not in cfg["grid"]:
        raise ValueError("Unknown mapping grid")
    output = args.root / "vertical" / args.grid
    output.mkdir(exist_ok=True, parents=True)
    source = args.raw if args.grid == "raw" else args.root / args.grid
    for name in cfg["sessions"]:
        path = source / (name + ".npz")
        receipt = read(path.with_suffix(".json"))
        require_digest(path, receipt["poses_sha256"])
        baseline = read(args.raw / (name + ".json"))
        if any(
            receipt[k] != baseline[k]
            for k in ["captures", "accepted", "angles", "firetime"]
        ):
            raise ValueError("Different capture or calibration")
        axis = np.array(read(args.root / "road-check" / (name + ".json"))["normal"])
        with np.load(path) as z:
            data = dict(z)
        up = samples(data, axis, cfg)
        rows, traces = evaluate(data, axis, up, cfg)
        with (output / path.name).open("xb") as stream:
            np.savez_compressed(stream, up=up, **traces)
        with (output / (name + ".json")).open("x") as f:
            json.dump(
                dict(
                    review_only=True,
                    config_sha256=digest(args.config),
                    source_sha256=receipt["poses_sha256"],
                    legs=rows,
                    normal=axis.tolist(),
                ),
                f,
                indent=2,
                allow_nan=False,
            )
        print(
            name,
            [
                (
                    leg["walls"],
                    [
                        (k, round(v["endpoint_m"], 2))
                        for k, v in leg["settings"].items()
                    ],
                )
                for leg in rows
            ],
            flush=True,
        )
