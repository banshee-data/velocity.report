"""Compare route endpoints to every stationary scan without using its label as a pose."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

from facades import rotation
from junctions import different, lattice, proposals, read, stationary, station_path
from probe import fit_plane, sample_cloud
from replay import digest, require_digest
from road_motion import level
from stream import points


def raised(cloud, cfg, plane=None):
    r = np.linalg.norm(cloud, axis=1)
    if plane is None:
        lower = cloud[(r > 3) & (r < cfg["floor_radius_m"])]
        lower = lower[np.argsort(lower[:, 2])]
        cells = np.floor(lower[:, :2] / cfg["floor_cell_m"])
        plane = fit_plane(
            lower[np.unique(cells, axis=0, return_index=True)[1]],
            np.random.default_rng(cfg["seed"]),
        )
    if not plane:
        plane = fit_plane(cloud[(r > 3) & (r < 12)], np.random.default_rng(cfg["seed"]))
    if not plane:
        return None
    basis = level(plane[0])
    p = cloud @ basis.T
    p[:, 2] += plane[1]
    lo, hi = cfg["above_road_m"]
    a, b = cfg["range_m"]
    keep = (r > a) & (r < b) & (p[:, 2] > lo) & (p[:, 2] < hi)
    return lattice(p[keep], cfg["voxel_m"]), basis, plane[1]


def surfaces(p):
    tree = cKDTree(p)
    if len(p) < 12:
        raise ValueError("Too few surface points")
    _, index = tree.query(p, 12)
    q = p[index] - p[index].mean(axis=1, keepdims=True)
    values, vectors = np.linalg.eigh(q.transpose(0, 2, 1) @ q)
    ok = (values[:, 0] < 0.12 * values[:, 1]) & (values[:, 1] > 0.015 * values[:, 2])
    return tree, vectors[:, :, 0], ok


def align(q, target, seed, cfg):
    tree, normals, ok = target
    r = Rotation.from_euler("z", seed[2], degrees=True).as_matrix()
    t = np.r_[seed[:2], 0.0]
    rank = 0
    for width in cfg["widths_m"]:
        for _ in range(cfg["iterations"]):
            x = q @ r.T
            d, i = tree.query(x + t, distance_upper_bound=width)
            mask = np.isfinite(d)
            mask[mask] = ok[i[mask]]
            if mask.sum() < 30:
                return None
            n = normals[i[mask]]
            a = np.column_stack((n, np.cross(x[mask], n)))
            b = ((tree.data[i[mask]] - t - x[mask]) * n).sum(axis=1)
            weights = 1 / np.sqrt(1 + (b / (width / 3)) ** 2)
            step, _, rank, _ = np.linalg.lstsq(
                a * weights[:, None], b * weights, rcond=None
            )
            if rank < 6:
                return None
            t += np.clip(step[:3], -0.6, 0.6)
            r = Rotation.from_rotvec(np.clip(step[3:], -0.05, 0.05)).as_matrix() @ r
    score = np.mean(tree.query(q @ r.T + t)[0] < cfg["match_m"])
    return score, r, t


def match(train, test, ref, cfg):
    target, other = ref
    seeds = proposals(
        train[:, :2],
        target[0].data[:, :2],
        cfg["coarse_m"],
        cfg["smooth_m"],
        cfg["yaw_step_deg"],
        cfg["radius_m"],
        180,
    )
    trials = []
    for _, x, y, yaw in seeds:
        if all(different([x, y, yaw], p) for p in trials):
            trials.append([x, y, yaw])
        if len(trials) >= cfg["peaks"]:
            break
    fits = [f for p in trials if (f := align(train, target, p, cfg)) is not None]
    if not fits:
        return dict(train=0, held=0, ratio=0)
    fits.sort(key=lambda f: -f[0])
    best, r, t = fits[0]
    others = [
        s
        for s, m, b in fits[1:]
        if np.linalg.norm(t - b) > 1
        or Rotation.from_matrix(r @ m.T).magnitude() > np.radians(4)
    ]
    d = other.query(test @ r.T + t)[0]
    return dict(
        train=best,
        held=np.mean(d < cfg["match_m"]),
        median_m=np.median(d),
        ratio=best / max(max(others), 1e-6) if others else 0,
        translation=t.tolist(),
        rotation=r.tolist(),
    )


def compare(scan, refs, cfg):
    view = raised(scan, cfg)
    if not view or len(view[0]) < cfg["min_points"] * 2:
        return dict(passed=False, reason="sparse or no road")
    q, basis, height = view
    p = np.random.default_rng(cfg["seed"]).permutation(q)
    train, test = p[::2][: cfg["train_max"]], p[1::2]
    fits = {name: match(train, test, ref, cfg) for name, ref in refs.items()}
    name, runner = sorted(fits, key=lambda k: -fits[k]["train"])[:2]
    best = fits[name]
    rival = max(v["held"] for k, v in fits.items() if k != name)
    ratio = best["held"] / max(rival, 1e-6)
    ok = (
        best["held"] >= cfg["min_fraction"]
        and ratio >= cfg["min_ratio"]
        and best["ratio"] >= cfg["min_mode_ratio"]
    )
    return dict(
        winner=name,
        runner=runner,
        ratio=ratio,
        held=best["held"],
        mode_ratio=best["ratio"],
        passed=bool(ok),
        basis=basis.tolist(),
        height=height,
        fits=fits,
    )


def references(volume, settings, cfg):
    refs, receipt = {}, {}
    for name in settings["parked"]:
        path, _ = station_path(volume, name)
        (a, h1), (b, h2) = [
            stationary(path, f) for f in settings["capture_fractions"][:2]
        ]
        view = raised(a, cfg)
        if view is None:
            raise ValueError("No ground for " + name)
        q, basis, height = view
        v = raised(b, cfg, (basis[2], height))[0]
        refs[name] = (surfaces(q), cKDTree(v))
        receipt[name] = dict(
            source=path.name, slices=[h1, h2], basis=basis.tolist(), height=height
        )
    return refs, receipt


def archived(volume, settings, manifest):
    root = volume / settings["review_root"]
    for name, case in manifest["passes"].items():
        cache = root / (name + "-samples.npz")
        require_digest(cache, case["samples_sha256"])
        with np.load(cache) as z:
            frames, xyz, offsets = z["frames"], z["points"], z["offsets"]
        directory = (
            root / "steiner-run"
            if name == "steiner"
            else root.parent / "20261130-facades" / (name + "-full-bridge-preflight")
        )
        ref = root / "gerardus-route-reviews" / (case["review"] + ".json")
        poses = directory / "odometry.json"
        require_digest(poses, read(ref)["source"]["odometry_sha256"])
        original = {row["frame"]: row for row in read(poses)["samples"]}
        for key, i in [("start", 0), ("end", len(frames) - 1)]:
            row = original[frames[i]]
            cloud = (xyz[offsets[i] : offsets[i + 1]] - row["p_m"]) @ rotation(
                row["q_wxyz"]
            )
            yield name + "-" + key, cloud, dict(
                frame=int(frames[i]), t_s=row["t_s"], source=case["samples_sha256"]
            )


def raw_scans(raw, sessions, cfg, gap):
    for name in sessions:
        sha = read(raw / (name + ".json"))["poses_sha256"]
        file = raw / (name + ".npz")
        require_digest(file, sha)
        with np.load(file) as z:
            d = dict(z)
        saved = d["saved"]
        labels = {"start": 0, "end": len(saved) - 1}
        if name in cfg["extra_legs"]:
            for index, b in enumerate(np.flatnonzero(np.diff(d["times"]) > gap)):
                j = int(np.searchsorted(saved, b + 1))
                if 0 < j < len(saved):
                    labels[f"before-{index}"] = j - 1
                    labels[f"after-{index}"] = j
        for key, j in labels.items():
            i = saved[j]
            a, b = d["offsets"][j : j + 2]
            scan = d["dense"][a:b]
            period = d["periods"][i]
            if i and d["times"][i] - d["times"][i - 1] < 0.15:
                pose = d["forward"][i]
                q, _ = sample_cloud(scan, period, d["forward"][i - 1], pose)
                cloud = (q - pose[:3, 3]) @ pose[:3, :3]
            else:
                cloud, _ = points((scan[:, 0], scan[:, 2:], scan[:, 1], period))
            yield "raw-" + name + "-" + key, cloud, dict(
                frame=int(i), t_s=d["times"][i], source=sha
            )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "volume", "raw", "output"):
        p.add_argument(key, type=Path)
    a = p.parse_args()
    cfg = read(a.config)
    settings = read(a.config.with_name("intersections.json"))
    motion = read(a.config.with_name("road-motion.json"))
    refs, receipt = references(a.volume, settings, cfg)
    a.output.mkdir(exist_ok=True, parents=True)
    for group in (
        archived(a.volume, settings, read(a.config.with_name("facade-passes.json"))),
        raw_scans(a.raw, motion["sessions"], cfg, motion["gap_s"]),
    ):
        for name, scan, metadata in group:
            result = compare(scan, refs, cfg)
            print(
                name,
                result.get("winner"),
                result.get("held"),
                result.get("ratio"),
                result["passed"],
                flush=True,
            )
            with (a.output / (name + ".json")).open("x") as f:
                json.dump(
                    dict(
                        result,
                        review_only=True,
                        config_sha256=digest(a.config),
                        source=metadata,
                        references=receipt,
                    ),
                    f,
                    allow_nan=False,
                    indent=2,
                )
