"""Local surface probes independent of city placement. Never join across lost poses."""

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np

from facades import score_cells
from replay import digest, require_digest
from stream import ANGLES, FIRE, accepted, points


def fit_plane(xyz, rng, up=None):
    """RANSAC followed by orthogonal regression on the selected support."""
    if len(xyz) < 100:
        return None
    a, b, c = xyz[rng.integers(0, len(xyz), (3, 256))]
    normals = np.cross(b - a, c - a)
    normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1, keepdims=True))
    offsets = -np.sum(normals * a, axis=1)
    if up is None:
        eligible = (normals[:, 2] > 0.60) & (offsets > 0.65) & (offsets < 3.6)
    else:
        eligible = (np.abs(normals @ up) < 0.24) & (np.abs(offsets) > 3)
    if not eligible.any():
        return None
    normals, offsets = normals[eligible], offsets[eligible]
    subset = xyz[:: max(1, len(xyz) // 1500)]
    counts = (np.abs(subset @ normals.T + offsets) < 0.10).sum(axis=0)
    i = counts.argmax()
    normal, offset = normals[i], offsets[i]
    for tol in (0.14, 0.10, 0.08):
        support = xyz[np.abs(xyz @ normal + offset) < tol]
        if len(support) < 100:
            return None
        centre = support.mean(axis=0)
        delta = support - centre
        eig, axis = np.linalg.eigh(delta.T @ delta / len(support))
        if eig[1] < 0.18:
            return None
        normal = axis[:, 0]
        if normal[2] < 0:
            normal = -normal
        offset = -normal @ centre
    if up is None:
        if (
            normal[2] <= 0.60
            or not 0.65 < offset < 3.6
            or len(support) < 0.12 * len(xyz)
        ):
            return None
    elif abs(normal @ up) >= 0.24 or abs(offset) <= 3:
        return None
    return normal, offset, support


def panel(scan, rng, config):
    dist = np.linalg.norm(scan, axis=1)
    floor = fit_plane(scan[(dist > 2.5) & (dist < 12)], rng)
    if floor is None:
        return None, None
    up, z, _ = floor
    tilt = np.degrees(np.arccos(np.clip(up[2], -1, 1)))
    low, high = config["height_m"]
    heights = scan @ up + z
    wall = fit_plane(scan[(heights >= low) & (heights < high) & (dist < 35)], rng, up)
    if wall is None:
        return tilt, None
    normal, _, support = wall
    along = np.cross(normal, up)
    along /= np.linalg.norm(along)
    if np.ptp(support @ along) < 4 or np.ptp(support @ up) < 2:
        return tilt, None
    # Origin is the middle of the sampled strip on the fitted plane.
    base = np.median(support @ along)
    centre = np.linalg.solve(
        np.array([along, up, normal]), [base, (low + high) / 2 - z, -wall[1]]
    )
    return tilt, (centre, np.stack([along, up, normal]))


def aligned_legs(times, forward, reverse):
    """Forward poses refer to sweep ends. Reverse poses refer to starts."""
    legs = []
    for ids in np.split(
        np.arange(len(times)), np.flatnonzero(np.diff(times) > 0.35) + 1
    ):
        a, b = ids[0], ids[-1]
        distance = np.linalg.norm(np.diff(forward[ids, :3, 3], axis=0), axis=1)
        matched = ids[:-1][np.diff(times[ids]) < 0.15]
        error = None
        if len(matched) > 1:
            i, j = matched[0], matched[-1]
            f = np.linalg.inv(forward[i]) @ forward[j]
            r = np.linalg.inv(reverse[i + 1]) @ reverse[j + 1]
            error = np.linalg.norm(f[:3, 3] - r[:3, 3])
        legs.append(
            dict(
                count=len(ids),
                start_s=times[a],
                end_s=times[b],
                path_m=distance.sum(),
                max_step_m=distance.max(initial=0),
                reverse_m=error,
            )
        )
    return legs


def sample_cloud(dense, period, previous, pose):
    """Linear interpolation over the two adjacent poses, with per-channel firing time."""
    az, rpm = dense[:, :2].T
    ranges = dense[:, 2:]
    xyz, dt = points((az, ranges, rpm, period))
    row = np.nonzero(ranges)[0]
    r = np.linalg.norm(xyz, axis=1)
    ok = (r >= 2.5) & (r <= 38)
    xyz = xyz[ok]
    first = xyz @ previous[:3, :3].T + previous[:3, 3]
    last = xyz @ pose[:3, :3].T + pose[:3, 3]
    return first + (last - first) * np.clip(dt[ok, None] / period, 0, 1), row[ok]


def phase_support(hits, xy, grid, config):
    """Intersect the four supported masks on a common lattice at half pitch."""
    width, height = config["width_m"], np.ptp(config["height_m"])
    w, h = int(width / grid), int(height / grid)
    common = np.ones((2 * h, 2 * w), bool)
    areas = []
    for col, row in ((0, 0), (1, 0), (0, 1), (1, 1)):
        views = hits.copy()
        views[:, 1:3] -= np.array([col, row]) * grid / 2
        views = views[(views[:, 1:3] >= 0).all(axis=1)]
        mask = np.zeros((h, w), np.uint8)
        cropped = dict(config, height_m=[0, height - row * grid / 2])
        stats, _ = score_cells(
            views, xy, np.array([width - col * grid / 2]), grid, cropped, display=mask
        )
        areas.append(stats.get("patch_m2", 0))
        active = np.repeat(np.repeat(mask == 4, 2, axis=0), 2, axis=1)
        # Only complete squares are lit. A shifted mask has a blank last row
        # or column, so the discarded half cell cannot hide a supported point.
        common &= np.pad(active, ((row, 0), (col, 0)))[: 2 * h, : 2 * w]
    return dict(areas_m2=areas, intersection_m2=float(common.sum() * grid**2 / 4))


def inspect_window(data, indices, clouds, rng, config):
    times, f, r = data["times"], data["forward"], data["reverse"]
    mid = indices[2]
    frame = f[mid]
    local = (clouds[2][0] - frame[:3, 3]) @ frame[:3, :3]
    tilt, target = panel(local, rng, config)
    result = {"tilt_deg": tilt, "start_s": times[mid]}
    if target is None:
        result["status"] = "no_ground" if tilt is None else "no_plane"
        return result
    centre, axes = target
    wall = frame @ np.r_[centre, 1]
    width = config["width_m"]
    height = np.ptp(config["height_m"])
    # Compare the predicted centre in each scanner frame with the reverse run.
    errors = []
    bands = range(1 + config["extra_bands"])
    hits = {(b, s): [] for b in bands for s in config["strides"]}
    for j, i in enumerate(indices):
        if j == 2:
            continue
        errors.append(
            np.linalg.norm(
                (
                    np.linalg.inv(f[i]) @ wall
                    - np.linalg.inv(r[i + 1]) @ r[mid + 1] @ np.r_[centre, 1]
                )[:3]
            )
        )
        xyz, blocks = clouds[j]
        u, v, d = ((xyz - wall[:3]) @ frame[:3, :3] @ axes.T).T
        u, v = u + width / 2, v + height / 2
        keep = (
            (u >= 0)
            & (u < width)
            & (v >= 0)
            & (v < len(bands) * height)
            & (abs(d) <= config["wall_tolerance_m"])
        )
        for band, stride in hits:
            select = (
                keep
                & (blocks % stride == 0)
                & (v >= band * height)
                & (v < (band + 1) * height)
            )
            hits[band, stride].append(
                np.column_stack(
                    (
                        np.zeros(select.sum()),
                        u[select],
                        v[select] - band * height,
                        d[select],
                        np.full(select.sum(), j),
                    )
                )
            )
    result.update(reverse_m=max(errors), range_m=np.linalg.norm(centre))
    if max(errors) > config["reverse_limit_m"]:
        result["status"] = "pose_disagreement"
        return result
    # Distances are compared in the road tangent plane of the discovery scan.
    horizontal = np.cross(axes[1], axes[0])
    xy = (
        (f[indices, :3, 3] - frame[:3, 3])
        @ frame[:3, :3]
        @ np.stack([axes[0], horizontal]).T
    )
    result.update(
        status="scored",
        scores={},
        centre_m=wall[:3].tolist(),
        axes=(axes @ frame[:3, :3].T).tolist(),
        pose_indices=indices.tolist(),
    )
    for (band, stride), rows in hits.items():
        cells = {}
        merged = np.concatenate(rows)
        for grid in config["grid_m"]:
            stats, _ = score_cells(merged, xy, np.array([width]), grid, config)
            if config.get("test_half_cell_shifts") and (band, stride) == (0, 1):
                stats["phase"] = phase_support(merged, xy, grid, config)
            cells[str(grid)] = stats or {}
        result["scores"][f"{band}/{stride}"] = cells
    return result


def closer_views(data, directory, source, name, receipt, step):
    """Re-read the same accepted rotations. Keep the discovery sweeps fixed."""
    groups = len(data["saved"]) // 5
    centres = data["saved"][: groups * 5 : 5] + 2 * source["save_every"]
    if not 0 < step < source["save_every"]:
        raise ValueError("Step must be shorter than the saved interval")
    selection = (centres[:, None] + step * np.arange(-2, 3)).ravel()
    wanted = set(selection)
    hashes, drops, dense = {}, Counter(), []
    count = 0
    for i, (t, period, az, rpm, ranges) in enumerate(
        accepted(directory, source, name, hashes, drops)
    ):
        if t != data["times"][i] or period != data["periods"][i]:
            raise ValueError("Sweep timing changed")
        if i in wanted:
            dense.append(np.column_stack([az, rpm, ranges]).astype("<u2"))
        count += 1
    if (
        hashes != receipt["captures"]
        or drops != receipt["dropped"]
        or count != receipt["accepted"]
        or len(dense) != len(selection)
    ):
        raise ValueError("Capture or rotation selection changed")
    data.update(
        saved=selection,
        dense=np.concatenate(dense),
        offsets=np.cumsum([0] + list(map(len, dense))),
    )


def probe(path, config, source_sha, close=None):
    receipt = json.loads(path.with_suffix(".json").read_text())
    require_digest(path, receipt["poses_sha256"])
    require_digest(ANGLES, receipt["angles"])
    require_digest(FIRE, receipt["firetime"])
    if receipt["config_sha256"] != source_sha:
        raise ValueError("Wrong input recipe")
    with np.load(path, allow_pickle=False) as z:
        data = dict(z)
    if close:
        directory, source, step = close
        closer_views(data, directory, source, path.stem, receipt, step)
    times, f, r = data["times"], data["forward"], data["reverse"]
    windows = []
    for start in range(0, len(data["saved"]) - 4, 5):
        indices = data["saved"][start : start + 5]
        a, b = indices[0], indices[-1]
        if (
            a == 0
            or b + 1 >= len(times)
            or np.any(np.diff(times[a - 1 : b + 2]) > 0.35)
            or np.any(
                (times[indices] - times[indices - 1] > 0.15)
                | (times[indices + 1] - times[indices] > 0.15)
            )
        ):
            windows.append(dict(status="gap"))
            continue
        clouds = []
        for k, i in enumerate(indices, start):
            left, right = data["offsets"][k : k + 2]
            clouds.append(
                sample_cloud(
                    data["dense"][left:right], data["periods"][i], f[i - 1], f[i]
                )
            )
        # Independent seeds keep common targets identical across cadence arms.
        rng = np.random.default_rng([config["seed"], int(indices[2])])
        windows.append(inspect_window(data, indices, clouds, rng, config))
    return dict(
        source_sha256=receipt["poses_sha256"],
        legs=aligned_legs(times, f, r),
        windows=windows,
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("source_config", type=Path)
    p.add_argument("raw", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("sessions", nargs="*")
    p.add_argument("--close", nargs=2, type=Path, metavar=("CONFIG", "PCAPS"))
    args = p.parse_args()
    params = json.loads(args.config.read_text())
    args.output.mkdir(exist_ok=True)
    source = json.loads(args.source_config.read_text())
    arm = json.loads(args.close[0].read_text()) if args.close else source
    params["test_half_cell_shifts"] = arm.get("test_half_cell_shifts", False)
    close = (args.close[1], source, arm["step_sweeps"]) if args.close else None
    for name in args.sessions or arm["sessions"]:
        report = probe(
            args.raw / (name + ".npz"), params, digest(args.source_config), close
        )
        if close:
            report.update(cadence_sha256=digest(args.close[0]))
        report.update(config_sha256=digest(args.config), review_only=True)
        print(name, Counter(w["status"] for w in report["windows"]), flush=True)
        encoded = json.dumps(report, indent=2, allow_nan=False)
        with (args.output / (name + ".json")).open("x") as stream:
            stream.write(encoded)
