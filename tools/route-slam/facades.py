"""Compare occupied and repeatable cells on frozen Gerardus review faces."""

import argparse
import json
from collections import Counter
from itertools import combinations
from pathlib import Path

import numpy as np

from replay import digest, require_digest


def score_cells(hits, positions, lengths, grid, config, *, display=None, patches=None):
    """Rows are face number, along-edge m, height in band, signed depth, sweep."""
    if len(hits) == 0:
        return {}, []
    face, along, height, depth, sweep = hits.T
    i, j = np.floor(along / grid), np.floor(height / grid)
    # Give one vote per sweep, irrespective of pulse density. Pick median depth.
    order = np.lexsort((depth, sweep, j, i, face))
    keys = np.column_stack((face, i, j, sweep))[order].astype(int)
    starts = np.r_[0, 1 + np.flatnonzero(np.any(np.diff(keys, axis=0), axis=1))]
    ends = np.r_[starts[1:], len(keys)]
    d = depth[order]
    medians = (d[(starts + ends - 1) // 2] + d[(starts + ends) // 2]) / 2
    cells = keys[starts]
    ids = np.r_[0, 1 + np.flatnonzero(np.any(np.diff(cells[:, :3], axis=0), axis=1))]
    counts = np.diff(np.r_[ids, len(cells)])
    span = np.maximum.reduceat(medians, ids) - np.minimum.reduceat(medians, ids)
    xy = positions[cells[:, 3], :2]
    # This lower bound on the baseline is conservative on a diagonal.
    baseline = (
        np.maximum.reduceat(xy, ids, axis=0) - np.minimum.reduceat(xy, ids, axis=0)
    ).max(axis=1)
    repeated = counts >= config["minimum_sweeps"]
    distinct = repeated & (baseline >= config["view_baseline_m"])
    stable = distinct & (span <= grid / 2)
    band = np.ptp(config["height_m"])
    f, i, j = cells[ids, :3].T
    area = np.minimum(grid, lengths[f] - i * grid).astype(float) * np.minimum(
        grid, band - j * grid
    )
    good = set(map(tuple, cells[ids[stable], :3]))
    # Require four complete neighbouring cells. Count their union only once.
    connected = set()
    for k, u, v in good:
        square = {(k, u, v), (k, u + 1, v), (k, u, v + 1), (k, u + 1, v + 1)}
        if square <= good and (u + 2) * grid <= lengths[k] and (v + 2) * grid <= band:
            connected.update(square)
    if display is not None:
        display[j, i] = 1
        display[j[distinct], i[distinct]] = 2
        display[j[stable], i[stable]] = 3
        for _, u, v in connected:
            display[v, u] = 4
    if patches is not None:
        for n in np.flatnonzero(stable):
            key = tuple(cells[ids[n], :3])
            if key in connected:
                group = slice(ids[n], ids[n] + counts[n])
                patches.append(
                    (
                        key,
                        float(np.median(medians[group])),
                        float(span[n]),
                        float(baseline[n]),
                        cells[group, 3].tolist(),
                    )
                )
    by_face = Counter(int(key[0]) for key in connected)
    stats = dict(
        occupied_m2=area.sum(),
        repeated_m2=area[repeated].sum(),
        separated_m2=area[distinct].sum(),
        stable_m2=area[stable].sum(),
        patch_m2=len(connected) * grid * grid,
        faces=len(by_face),
        spread_median_p95_m=(
            np.percentile(span[distinct], [50, 95]).tolist() if distinct.any() else None
        ),
    )
    return stats, [
        (k, n * grid * grid)
        for k, n in sorted(by_face.items(), key=lambda pair: (-pair[1], pair[0]))
    ]


def surface_hits(xyz, ends, ground, sweep, config):
    """Assign each return to at most one finite face within the band and tolerance."""
    low, high = config["height_m"]
    a = ends[:, 0]
    delta = ends[:, 1] - a
    lengths = np.linalg.norm(delta, axis=1)
    axes = delta / lengths[:, None]
    tol = config["wall_tolerance_m"]
    # Only the bounding boxes of nearby faces can contain a projection.
    best = np.full(len(xyz), np.inf)
    second = best.copy()
    result = np.zeros((len(xyz), 5))
    for face in range(len(a)):
        h = xyz[:, 2] - ground[face]
        take = (h >= low) & (h < high)
        for axis in range(2):
            p, q = sorted(ends[face, :, axis])
            take &= (xyz[:, axis] >= p - tol) & (xyz[:, axis] <= q + tol)
        idx = np.flatnonzero(take)
        if not len(idx):
            continue
        u = axes[face]
        diff = xyz[idx, :2] - a[face]
        along = diff @ u
        depth = diff @ [-u[1], u[0]]
        valid = (along >= 0) & (along < lengths[face]) & (abs(depth) <= tol)
        select = valid & (abs(depth) < best[idx])
        second[idx[valid]] = np.minimum(
            second[idx[valid]], np.maximum(best[idx[valid]], abs(depth[valid]))
        )
        ids = idx[select]
        best[ids] = abs(depth[select])
        result[ids] = np.column_stack(
            (
                np.full(len(ids), face),
                along[select],
                h[ids] - low,
                depth[select],
                np.full(len(ids), sweep),
            )
        )
    # Opposite directions along a shared footprint edge can differ by round-off.
    return result[best + 1e-7 < second]


def rotation(q):
    """Convert a scalar-first unit quaternion to an active rotation."""
    if not np.isclose(np.linalg.norm(q), 1.0):
        raise ValueError("Invalid pose quaternion")
    w, x, y, z = np.asarray(q) / np.linalg.norm(q)
    cross = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + 2 * (w * cross + cross @ cross)


def project(scan, original, review):
    if original["frame"] != review["frame"] or original["t_s"] != review["t_s"]:
        raise ValueError("Inconsistent source sweep")
    q, r = rotation(original["q_wxyz"]), rotation(review["q_wxyz"])
    return (scan - original["p_m"]) @ q @ r.T + [
        *review["p_m"][:2],
        review["grounded_z_m"],
    ]


def catalogue(volume, review, height):
    buildings = {}
    for key, fingerprint in review["source"]["vectors"].items():
        if not key.startswith("footprints/"):
            continue
        token = key.split("/")[1]
        path = (
            volume
            / "evidence/gerardus/focus-offline-20261114/data/footprints/l13"
            / (token + ".json")
        )
        require_digest(path, fingerprint)
        for b in json.loads(path.read_text())["footprints"]:
            buildings[b["id"]] = b
    faces = {}
    for block in review["blocks"]:
        for face in block["faces"]:
            key = face["id"]
            building = buildings[key.split("/")[0]]
            if (
                building.get("ground_m") is None
                or (building.get("height_m") or 0) < height
            ):
                continue
            entry = face["ends"], building["ground_m"]
            if key in faces and faces[key] != entry:
                raise ValueError("Changed face endpoints")
            faces[key] = entry
    return faces


def measure(volume, config, name, case, chart=None, overlay=None):
    root = volume / "gerardus-local/slam-dev/evidence"
    data = root / "20261217-motion"
    review_path = data / "gerardus-route-reviews" / (case["review"] + ".json")
    receipts = {
        p: h
        for h, p in (
            line.split()
            for line in (review_path.parent / "SHA256SUMS").read_text().splitlines()
        )
    }
    require_digest(review_path, receipts[review_path.name])
    review = json.loads(review_path.read_text())
    if review["schema"] != "gerardus/route-objects/v1" or not review["review_only"]:
        raise ValueError("Expected a Gerardus review")
    source = review["source"]
    export = volume / case["export"]
    require_digest(export / "run.json", case["run_sha256"])
    require_digest(export / "frames.csv", source["frames_sha256"])
    run = (
        data / "steiner-run"
        if name == "steiner"
        else root / "20261130-facades" / (name + "-full-bridge-preflight")
    )
    require_digest(run / "odometry.json", source["odometry_sha256"])
    odo = json.loads((run / "odometry.json").read_text())
    if (
        source["run_sha256"] != case["run_sha256"]
        or source["epoch_utc"] != odo["epoch_utc"]
    ):
        raise ValueError("Inconsistent review source")
    poses = {p["frame"]: p for p in odo["samples"]}
    cache = data / (name + "-samples.npz")
    require_digest(cache, case["samples_sha256"])
    with np.load(cache, allow_pickle=False) as z:
        if any(source.get(k) != v for k, v in json.loads(str(z["source"])).items()):
            raise ValueError("Unexpected sampled cloud provenance")
        frames, points, offsets = z["frames"], z["points"], z["offsets"]
    samples = review["samples"]
    if (
        list(frames) != [s["frame"] for s in samples]
        or np.any(np.diff(frames) <= 0)
        or len(offsets) != len(frames) + 1
        or offsets[0] != 0
        or offsets[-1] != len(points)
        or np.any(np.diff(offsets) <= 0)
    ):
        raise ValueError("Invalid sweep offsets or ordering")
    faces = catalogue(volume, review, config["height_m"][1])
    keys = sorted(faces)
    ends = np.array([faces[k][0] for k in keys])
    ground = np.array([faces[k][1] for k in keys])
    lengths = np.linalg.norm(ends[:, 1] - ends[:, 0], axis=1)
    positions = np.array([s["p_m"] for s in samples])
    rows = []
    for i, s in enumerate(samples):
        if "grounded_z_m" not in s:
            continue
        xyz = project(points[offsets[i] : offsets[i + 1]], poses[s["frame"]], s)
        nearby = (
            np.linalg.norm(ends.mean(axis=1) - positions[i, :2], axis=1)
            <= 38 + lengths / 2 + config["wall_tolerance_m"]
        )
        local = np.flatnonzero(nearby)
        hits = surface_hits(xyz, ends[local], ground[local], i, config)
        hits[:, 0] = local[hits[:, 0].astype(int)]
        rows.append(hits)
    hits = np.concatenate(rows) if rows else np.empty((0, 5))
    result = dict(
        review_sha256=digest(review_path),
        grounded=len(rows),
        samples=len(frames),
        points=len(points),
        faces=len(keys),
        area_m2=lengths.sum() * np.ptp(config["height_m"]),
        hits=len(hits),
        grids={},
    )
    supported = {}
    for grid in config["grid_m"]:
        patches = [] if overlay else None
        stats, ranking = score_cells(
            hits, positions, lengths, grid, config, patches=patches
        )
        for (k, u, v), median, spread, baseline, views in patches or []:
            edge = supported.setdefault(
                keys[k], {"ends": ends[k].tolist(), "ground_m": ground[k], "cells": {}}
            )
            edge["cells"].setdefault(str(grid), []).append(
                [int(u), int(v), median, spread, baseline, frames[views].tolist()]
            )
        if stats:
            stats["patches_by_face_m2"] = {keys[k]: v for k, v in ranking}
        result["grids"][str(grid)] = stats
    if overlay:
        overlay.mkdir(exist_ok=True)
        layer = dict(
            schema="velocity.report/route-facade-review/v1",
            review_only=True,
            review_sha256=result["review_sha256"],
            epoch_utc=source["epoch_utc"],
            origin_lat_lon=review["origin_lat_lon"],
            height_m=config["height_m"],
            columns=[
                "along_index",
                "height_index",
                "left_offset_m",
                "spread_m",
                "baseline_lower_bound_m",
                "frames",
            ],
            faces=supported,
        )
        with (overlay / (name + ".json")).open("x") as dest:
            json.dump(layer, dest, allow_nan=False)
    if chart and result["grids"]["0.25"].get("faces"):
        key = next(iter(result["grids"]["0.25"]["patches_by_face_m2"]))
        n = keys.index(key)
        part = hits[hits[:, 0] == n].copy()
        part[:, 0] = 0
        plot(chart, name, key, lengths[n], part, positions, config)
    return result, set(keys)


def plot(directory, name, key, length, hits, positions, config):
    """Show the same 3 m strip on the most supported quarter-metre face."""
    import matplotlib.pyplot as plt
    from matplotlib.colors import ListedColormap
    from matplotlib.patches import Patch

    colours = ["#e7e7e2", "#bdcdd9", "#e1a55b", "#71c9b0", "#075751"]
    labels = [
        "Unobserved",
        "Sparse or close views",
        "Depth varies",
        "Isolated support",
        "Supported patch",
    ]
    grids = config["grid_m"]
    lo, hi = config["height_m"]
    fig, rows = plt.subplots(len(grids), 1, figsize=(11, 9), sharex=True)
    for ax, g in zip(rows, grids, strict=True):
        cells = np.zeros((int(np.ceil((hi - lo) / g)), int(np.ceil(length / g))))
        result, _ = score_cells(
            hits, positions, np.array([length]), g, config, display=cells
        )
        ax.imshow(
            cells,
            cmap=ListedColormap(colours),
            vmin=0,
            vmax=4,
            origin="lower",
            interpolation="nearest",
            extent=(0, cells.shape[1] * g, lo, lo + cells.shape[0] * g),
            aspect="auto",
        )
        ax.set(xlim=(0, length), ylim=(lo, hi), yticks=range(lo, hi + 1))
        ax.spines[:].set_visible(False)
        ax.tick_params(length=0, pad=6)
        ax.set_title(f"{g*100:g} cm cells", loc="left", fontsize=11, fontweight="bold")
        ax.set_title(
            f'{result["patch_m2"]:.2f} m² in supported patches',
            loc="right",
            fontsize=10,
        )
    rows[-1].set_xlabel("Distance along the mapped edge (m)")
    fig.supylabel("Height above mapped ground (m)", x=0.035, fontsize=11)
    fig.text(
        0.085,
        0.952,
        f"{name.title()}   /   Façade sampling",
        fontsize=20,
        weight="bold",
        color="#123643",
    )
    fig.text(
        0.085,
        0.916,
        f"Review only    •    Edge {key}    •    Highest supported area at 25 cm    •    Same drive at all scales",
        fontsize=10,
    )
    fig.legend(
        handles=[
            Patch(color=c, label=label)
            for c, label in zip(colours, labels, strict=True)
        ],
        ncol=5,
        frameon=False,
        loc="lower center",
        bbox_to_anchor=(0.5, 0.028),
        fontsize=9,
    )
    fig.subplots_adjust(left=0.085, right=0.96, bottom=0.14, top=0.855, hspace=0.44)
    directory.mkdir(exist_ok=True)
    with (directory / (name + ".png")).open("xb") as dest:
        fig.savefig(dest, format="png", dpi=145)
    plt.close(fig)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("volume", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--chart", type=Path)
    p.add_argument("--overlay", type=Path)
    args = p.parse_args()
    config = json.loads(args.config.read_text())
    reports, faces = {}, {}
    for name, case in config["passes"].items():
        reports[name], faces[name] = measure(
            args.volume, config, name, case, args.chart, args.overlay
        )
        print(name, reports[name]["hits"], flush=True)
    shared = {a + "_" + b: len(faces[a] & faces[b]) for a, b in combinations(faces, 2)}
    with args.output.open("x") as stream:
        json.dump(
            dict(
                review_only=True,
                config_sha256=digest(args.config),
                shared=shared,
                passes=reports,
            ),
            stream,
            indent=2,
            allow_nan=False,
        )


if __name__ == "__main__":
    main()
