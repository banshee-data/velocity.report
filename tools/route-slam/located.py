"""Search crossings on a single uninterrupted leg tied to a stationary candidate."""

import argparse
from pathlib import Path

import numpy as np
from scipy.spatial.distance import pdist

from junctions import City, features, read, record, rotate, save, xy
from native import run, site
from probe import sample_cloud
from replay import digest, require_digest
from road_motion import level
from stream import require_replay_receipt


def agreement(fits, cfg):
    good = [f["direct"]["best"] for f in fits if f["direct"]["candidate"]]
    if len(good) < cfg["min_direct"]:
        return None
    xyz = np.array([g["xyz"] for g in good])
    yaw = np.unwrap(np.radians([g["yaw"] for g in good]))
    if (
        np.degrees(np.ptp(yaw)) > cfg["max_yaw_deg"]
        or pdist(xyz).max() > cfg["max_offset_m"]
    ):
        return None
    return np.median(xyz, axis=0), np.degrees(np.median(yaw))


def placement(link, native, cfg, axis, origin):
    if not link["passed"]:
        raise ValueError("No verified local tie")
    result = agreement(native["results"], cfg)
    if result is None:
        raise ValueError("No stable direct candidate")
    pos, yaw = result
    fit = link["fits"][link["winner"]]
    base = xy([native["results"][0]["direct"]["origin"][::-1]], origin)[0]
    # The native receipt reports yaw only. Discard the sub-metre vertical
    # lever arm for this 2D seed, then independently search the wall grid.
    ref = np.array(link["references"][link["winner"]]["basis"])
    rel = ref.T @ fit["rotation"] @ link["basis"] @ level(axis).T
    yaw += np.degrees(np.arctan2(rel[1, 0], rel[0, 0]))
    return base + pos[:2], yaw


def trial_path(name, root, variant, road, original):
    """Vary only inter-sweep motion. Hold the cached sweeps and deskew fixed."""
    if variant is None:
        path = root / "road-check" / (name + ".npz")
        with np.load(path) as z:
            if not np.array_equal(z["times"], original["times"]):
                raise ValueError("Different baseline clock")
            return z["track"], digest(path)
    grid, setting = variant
    path = root / "vertical" / grid / (name + ".npz")
    receipt = read(path.with_suffix(".json"))
    if len(road["legs"]) != 1 or len(receipt["legs"]) != 1:
        raise ValueError("Comparison needs a continuous leg")
    if grid == "raw":
        if receipt["source_sha256"] != road["source_sha256"]:
            raise ValueError("Baseline poses changed")
    else:
        source = root / grid / path.name
        require_digest(source, receipt["source_sha256"])
        with np.load(source) as z:
            for key in ["times", "saved", "dense", "periods"]:
                if not np.array_equal(z[key], original[key]):
                    raise ValueError("Different sample set")
    with np.load(path) as z:
        track = z[f"0_{setting}_forward"][:, [0, 1, 3]]
        if len(track) != len(original["times"]) or not np.isfinite(track).all():
            raise ValueError("Invalid path")
        return track, digest(path)


def visits(name, end, city, cfg, settings, raw, root, variant=None):
    link_file = root / "links" / ("raw-" + name + "-" + end + ".json")
    link = read(link_file)
    native_file = root / cfg.get("folder", "native") / (link["winner"] + ".json")
    native = read(native_file)
    if native["slice_sha256"] != link["references"][link["winner"]]["slices"][0]:
        raise ValueError("Reference changed")
    repeats = []
    if "repeats" in cfg:
        if link["winner"] != cfg["site"]:
            raise ValueError("Unexpected endpoint")
        native["results"] = [
            row for row in native["results"] if row["arm"] == cfg["arm"]
        ]
        seen = {native["slice_sha256"]}
        for index in range(cfg["repeats"]):
            filename = f"{cfg['site']}-{cfg['folder']}-{index}.json"
            path = root / "recheck" / filename
            item = read(path)
            (result,) = item["results"]
            if (
                item["initial_sha256"] != digest(native_file)
                or item["slice_sha256"] in seen
                or result["arm"] != cfg["arm"]
                or item["bundle_files"] != native["bundle_files"]
            ):
                raise ValueError("Different conditions or duplicate stationary sweep")
            seen.add(item["slice_sha256"])
            native["results"].append(result)
            repeats.append(digest(path))
    road = read(root / "road-check" / (name + ".json"))
    centre, yaw = placement(link, native, cfg, road["normal"], settings["origin"])
    index = link["source"]["frame"]
    receipt = require_replay_receipt(raw / (name + ".npz"))
    if (
        receipt["poses_sha256"] != road["source_sha256"]
        or link["source"]["source"] != road["source_sha256"]
    ):
        raise ValueError("Endpoint and road poses use different odometry")
    with np.load(raw / (name + ".npz")) as data:
        d = dict(data)
    track, track_digest = trial_path(name, root, variant, road, d)
    (leg,) = [v for v in road["legs"] if v["first"] <= index <= v["last"]]
    ids = np.arange(leg["first"], leg["last"] + 1)
    delta = yaw - np.degrees(track[index, 2])
    positions = centre + (track[:, :2] - track[index, :2]) @ rotate(delta)
    path_m = np.r_[0, np.cumsum(np.linalg.norm(np.diff(positions, axis=0), axis=1))]
    saved = d["saved"]
    eligible = (saved > leg["first"]) & (saved <= leg["last"])
    cache = {}
    for node, j, distance in sorted(
        city.visits(positions[ids], settings), key=lambda row: row[1]
    ):
        i = ids[j]
        views = []
        for k in np.flatnonzero(
            eligible & (abs(path_m[saved] - path_m[i]) <= cfg["window_m"])
        ):
            f = saved[k]
            if d["times"][f] - d["times"][f - 1] >= 0.15:
                continue
            if f not in cache:
                a, b = d["offsets"][k : k + 2]
                pose = d["forward"][f]
                q, _ = sample_cloud(
                    d["dense"][a:b], d["periods"][f], d["forward"][f - 1], pose
                )
                scan = (q - pose[:3, 3]) @ pose[:3, :3] @ level(road["normal"]).T
                turn = rotate(delta + np.degrees(track[f, 2]))
                cache[f] = [p @ turn for p in features(scan, settings)]
            views.append([p + positions[f] - positions[i] for p in cache[f]])
        yield dict(
            record(city, settings, node, positions[i], views),
            index=int(i),
            t_s=d["times"][i],
            approach_m=distance,
            site=link["winner"],
            endpoint=end,
            path_sha256=track_digest,
            native_sha256=digest(native_file),
            link_sha256=digest(link_file),
            repeat_sha256=repeats,
            reference_config=native["config_sha256"],
        )


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "volume", "raw", "root"):
        p.add_argument(key, type=Path)
    p.add_argument("--alternate", type=Path)
    a = p.parse_args()
    cfg = read(a.config)
    settings = read(a.config.with_name("intersections.json"))
    city = City(a.volume / settings["reference"], settings)
    output = a.root / "located"
    output.mkdir(exist_ok=True)
    if a.alternate:
        recipe = a.config.with_name("native.json")
        params = read(recipe)
        for name, pair in cfg["alternate"].items():
            (node,) = [k for k, v in city.nodes.items() if set(pair) <= v["names"]]
            request = site(name, params, a.volume, settings, city)
            request.update(
                ll=city.nodes[node]["ll"], node=node, alternate_sha256=digest(a.config)
            )
            run(request, params, recipe, a.alternate, output / (name + ".json"))
    elif "paths" in cfg:
        base = a.config.with_name(cfg["base"])
        output = a.root / "ties"
        output.mkdir(exist_ok=True)
        (case,) = cfg["endpoints"].items()
        for label, variant in cfg["paths"].items():
            rows = visits(*case, city, read(base), settings, a.raw, a.root, variant)
            save(
                output / (label + ".json"),
                (dict(row, base_sha256=digest(base)) for row in rows),
                a.config,
                city,
            )
    else:
        for name, end in cfg["endpoints"].items():
            rows = visits(name, end, city, cfg, settings, a.raw, a.root)
            save(output / (name + ".json"), rows, a.config, city)


if __name__ == "__main__":
    main()
