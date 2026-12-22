"""Test planar integration of existing six-axis increments, without closing loops."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

from probe import fit_plane
from replay import digest, require_digest
from stream import points


def level(up):
    """Smallest rotation taking a measured normal to vertical."""
    if not np.all(np.isfinite(up)) or up[2] <= 0:
        raise ValueError("Expected an upward road normal")
    axis = np.cross(up, [0, 0, 1])
    scale = np.linalg.norm(axis)
    if scale < 1e-10:
        return np.eye(3)
    return Rotation.from_rotvec(axis * np.arctan2(scale, up[2]) / scale).as_matrix()


def floor_axis(data, cfg):
    rng = np.random.default_rng(cfg["seed"])
    normals = []
    for j in range(0, len(data["saved"]), cfg["floor_step"]):
        i = data["saved"][j]
        a, b = data["offsets"][j : j + 2]
        d = data["dense"][a:b]
        xyz, _ = points((d[:, 0], d[:, 2:], d[:, 1], data["periods"][i]))
        distance = np.linalg.norm(xyz, axis=1)
        fit = fit_plane(xyz[(distance > 2.5) & (distance < 12)], rng)
        if fit:
            normals.append(fit[0])
    if not normals:
        return None, 0
    axis = np.median(normals, axis=0)
    return axis / np.linalg.norm(axis), len(normals)


def integrate(poses, axis, remove_side=False):
    """Estimate horizontal displacement with one road-relative frame per sensor mount."""
    basis = level(axis)
    d = np.linalg.inv(poses[:-1]) @ poses[1:]
    r = basis @ d[:, :3, :3] @ basis.T
    angle = np.arctan2(r[:, 1, 0] - r[:, 0, 1], r[:, 0, 0] + r[:, 1, 1])
    theta = np.r_[0, np.cumsum(angle)]
    rot = Rotation.from_euler("z", theta[:, None]).as_matrix()
    delta = d[:, :3, 3] @ basis.T
    if remove_side:
        # Remove lateral translation, with forward inferred from moving increments.
        active = np.linalg.norm(delta[:, :2], axis=1) > 0.25
        if np.count_nonzero(active) > 10:
            unit = delta[active, :2]
            unit = unit / np.linalg.norm(unit, axis=1, keepdims=True)
            forward = np.median(unit, axis=0)
            if np.linalg.norm(forward) > 0.5:
                forward /= np.linalg.norm(forward)
                delta[:, :2] = (delta[:, :2] @ forward)[:, None] * forward
    steps = np.einsum("ijk,ik->ij", rot[:-1], delta)
    xy = np.vstack([np.zeros(2), np.cumsum(steps[:, :2], axis=0)])
    return xy, theta


def unconstrained(t, f, r, axis):
    """Re-express the original six-axis discrepancy in the same start frame."""
    ids = np.flatnonzero(np.diff(t) < 0.15)
    if len(ids) < 2:
        return {}
    a, b = ids[0], ids[-1]
    delta = np.linalg.inv(f[a]) @ f[b] - np.linalg.inv(r[a + 1]) @ r[b + 1]
    d = level(axis) @ delta[:3, 3]
    return dict(
        endpoint_3d_m=np.linalg.norm(d), endpoint_m=np.linalg.norm(d[:2]), z_m=d[2]
    )


def direction_check(t, f, r, axis, side):
    # Estimate each direction in its own body axes before aligning at the first
    # matched forward end / reverse start. Do not join across a clock reset.
    xy, theta = integrate(f, axis, side)
    rev, phi = integrate(r[::-1], axis, side)
    rev, phi = rev[::-1], phi[::-1]
    ids = np.flatnonzero(np.diff(t) < 0.15)
    report = dict(path_m=float(np.linalg.norm(np.diff(xy, axis=0), axis=1).sum()))
    if len(ids) >= 2:
        a, b = ids[0], ids[-1]
        shift = theta[a] - phi[a + 1]
        pred = rev[ids + 1] - rev[a + 1]
        pred = pred @ Rotation.from_euler("z", shift).as_matrix()[:2, :2].T
        err = np.linalg.norm(pred - xy[ids] + xy[a], axis=1)
        turn = theta[b] - phi[b + 1] - shift
        report.update(
            endpoint_m=err[-1],
            p95_m=np.percentile(err, 95),
            yaw_deg=np.degrees(np.arctan2(np.sin(turn), np.cos(turn))),
        )
    return report, xy, theta


def assess(path, cfg, output):
    receipt = json.loads(path.with_suffix(".json").read_text())
    require_digest(path, receipt["poses_sha256"])
    with np.load(path) as z:
        data = dict(z)
    axis, count = floor_axis(data, cfg)
    if axis is None:
        raise ValueError("No road normal")
    t = data["times"]
    summary = dict(
        source_sha256=receipt["poses_sha256"],
        normal=axis.tolist(),
        floor_count=count,
        legs=[],
    )
    track = np.full((len(t), 3), np.nan)
    if "road" not in cfg["models"] or set(cfg["models"]) - {
        "sensor",
        "road",
        "road_side",
    }:
        raise ValueError("Expected a road trajectory and known motion models")
    for ids in np.split(
        np.arange(len(t)), np.flatnonzero(np.diff(t) > cfg["gap_s"]) + 1
    ):
        leg = dict(first=int(ids[0]), last=int(ids[-1]), models={})
        leg["unconstrained"] = unconstrained(
            t[ids], data["forward"][ids], data["reverse"][ids], axis
        )
        for model in cfg["models"]:
            normal = np.array([0.0, 0.0, 1.0]) if model == "sensor" else axis
            score, xy, yaw = direction_check(
                t[ids],
                data["forward"][ids],
                data["reverse"][ids],
                normal,
                model == "road_side",
            )
            leg["models"][model] = score
            if model == "road":
                track[ids, :2] = xy
                track[ids, 2] = yaw
        summary["legs"].append(leg)
    with (output / path.name).open("xb") as stream:
        np.savez_compressed(stream, track=track, times=t)
    return summary


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("raw", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("cases", nargs="*")
    a = p.parse_args()
    params = json.loads(a.config.read_text())
    a.output.mkdir(parents=True, exist_ok=True)
    for name in a.cases or params["sessions"]:
        result = assess(a.raw / (name + ".npz"), params, a.output)
        result.update(review_only=True, config_sha256=digest(a.config))
        with (a.output / (name + ".json")).open("x") as out:
            json.dump(result, out, allow_nan=False, indent=2)
        print(
            name,
            result["normal"],
            max(result["legs"], key=lambda v: v["last"] - v["first"]),
            flush=True,
        )
