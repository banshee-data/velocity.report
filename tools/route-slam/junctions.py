"""Offline intersection registration against finite DataSF footprint edges."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy import fft, ndimage
from scipy.spatial import cKDTree

from facades import rotation
from probe import fit_plane
from replay import digest, require_digest
from road_motion import level
from stream import BLOCK, points


def read(p):
    return json.loads(p.read_text())


def xy(lonlat, origin):
    """GRS80 local east and north at zero ellipsoid height."""
    lon, lat = np.radians(np.asarray(lonlat)).T
    lat0, lon0 = np.radians(origin)
    e = 1 - (1 - 1 / 298.257222101) ** 2

    def radius(angle):
        return 6378137 / np.sqrt(1 - e * np.sin(angle) ** 2)

    n, n0 = radius(lat), radius(lat0)
    east = n * np.cos(lat) * np.sin(lon - lon0)
    north = (1 - e) * (n * np.sin(lat) - n0 * np.sin(lat0)) * np.cos(lat0)
    north -= (n * np.cos(lat) * np.cos(lon - lon0) - n0 * np.cos(lat0)) * np.sin(lat0)
    return np.column_stack((east, north))


def rotate(deg):
    angle = np.radians(deg)
    c, s = np.cos(angle), np.sin(angle)
    return np.array([[c, s], [-s, c]])


def lattice(x, pitch):
    if not len(x):
        return x
    return x[np.unique(np.floor(x / pitch).astype(int), axis=0, return_index=True)[1]]


def features(scan, cfg):
    """Keep vertical, locally planar patches. Reserve low returns as a kerb check."""
    radius = np.linalg.norm(scan[:, :2], axis=1)
    cloud = scan[
        (radius >= 4)
        & (radius <= cfg["max_range_m"])
        & (scan[:, 2] > 0.25)
        & (scan[:, 2] < 15)
    ]
    floor = fit_plane(
        scan[(radius > 3) & (radius < 11)], np.random.default_rng(cfg["seed"])
    )
    low = np.empty((0, 2))
    if floor:
        h = scan @ floor[0] + floor[1]
        low = scan[(radius > 3) & (radius < 15) & (h > 0.07) & (h < 0.2), :2]
    if len(cloud) < 16:
        return np.empty((0, 2)), low
    sub = cloud[:: max(1, len(cloud) // 4500)]
    d, i = cKDTree(cloud).query(sub, 14)
    centred = cloud[i] - cloud[i].mean(axis=1, keepdims=True)
    eig, V = np.linalg.eigh(centred.transpose(0, 2, 1) @ centred)
    ok = (
        (d[:, -1] < 1.6)
        & (eig[:, 0] < 0.05 * eig[:, 1])
        & (eig[:, 1] > 0.05 * eig[:, 2])
        & (abs(V[:, 2, 0]) < 0.37)
    )
    return lattice(sub[ok, :2], 0.16), lattice(low, 0.1)


class City:
    def __init__(self, root, cfg):
        self.files = {}
        self.nodes = {}
        edges, curbs = {}, {}
        for token in cfg["tiles"]:
            for layer in ("streets", "footprints", "kerbs"):
                key = layer + "/l13/" + token + ".json"
                path = root / key
                self.files[key] = digest(path)
                tile = read(path)
                if layer == "streets":
                    for n in tile["cross_streets"]:
                        names = sorted([n["street_1"], n["street_2"]])
                        if names[0] and names[0] != names[1]:
                            node = self.nodes.setdefault(
                                n["cnn"], dict(ll=[n["lon"], n["lat"]], names=set())
                            )
                            node["names"].update(names)
                elif layer == "footprints":
                    for b in tile["footprints"]:
                        edges[b["id"]] = [
                            polygon[0] for polygon in b["polygons"] if polygon
                        ]
                else:
                    for c in tile["kerbs"]:
                        curbs[c["id"]] = c["lines"]

        def lines(items):
            pieces = [
                np.stack([ring[:-1], ring[1:]], axis=1)
                for lines in items.values()
                for ring in lines
                if len(ring) > 1
            ]
            return xy(np.concatenate(pieces).reshape(-1, 2), cfg["origin"]).reshape(
                -1, 2, 2
            )

        self.walls = lines(edges)
        self.kerbs = lines(curbs)
        self.keys = list(self.nodes)
        self.locations = xy([self.nodes[k]["ll"] for k in self.keys], cfg["origin"])
        self.tree = cKDTree(self.locations)
        self.by_id = dict(zip(self.keys, self.locations, strict=True))
        self.midpoints = []
        for segments in [self.walls, self.kerbs]:
            self.midpoints.append(cKDTree(segments.mean(axis=1)))

    def local(self, centre, radius):
        result = []
        for i, segments in enumerate((self.walls, self.kerbs)):
            local = (
                segments[self.midpoints[i].query_ball_point(centre, radius + 150)]
                - centre
            )
            low, high = local.min(axis=1), local.max(axis=1)
            keep = (low < radius).all(axis=1) & (high > -radius).all(axis=1)
            length = np.linalg.norm(local[:, 1] - local[:, 0], axis=1)
            result.append(local[keep & (length >= (1.5 if i == 0 else 0.01))])
        return result

    def visits(self, positions, cfg):
        # One visit per street node, including re-entry after leaving its radius.
        candidates = {}
        for i, near in enumerate(
            self.tree.query_ball_point(positions, cfg["approach_m"])
        ):
            for j in near:
                candidates.setdefault(j, []).append(i)
        for j, indices in candidates.items():
            for group in np.split(indices, 1 + np.flatnonzero(np.diff(indices) > 1)):
                d = np.linalg.norm(positions[group] - self.locations[j], axis=1)
                yield self.keys[j], int(group[d.argmin()]), float(d.min())


def densify(lines, spacing=0.1):
    if not len(lines):
        return np.empty((0, 2)), np.empty((0, 2))
    d = lines[:, 1] - lines[:, 0]
    length = np.linalg.norm(d, axis=1)
    counts = np.ceil(length / spacing).astype(int) + 1
    i = np.repeat(np.arange(len(lines)), counts)
    t = (np.arange(len(i)) - (np.cumsum(counts) - counts)[i]) / (counts[i] - 1)
    return lines[i, 0] + d[i] * t[:, None], (d / length[:, None])[i] @ rotate(90)


def proposals(source, target, pitch, sigma, step, radius, angle):
    """Circular correlation. Leave a search-radius guard around the source."""
    extent = np.max(np.linalg.norm(source, axis=1)) + radius + 4 * sigma
    side = fft.next_fast_len(2 * int(np.ceil(extent / pitch)) + 4)

    def raster(cloud):
        ij = np.rint(cloud / pitch).astype(int)
        ij = ij[(abs(ij) < side // 2).all(axis=1)]
        a = np.zeros((side, side), np.float32)
        a[ij[:, 0], ij[:, 1]] = 1
        return a

    ref = raster(target)
    # Smooth the nearest-wall distance, without favouring points near corners.
    dist = ndimage.distance_transform_edt(
        1 - np.roll(ref, (side // 2, side // 2), (0, 1))
    )
    field = np.exp(-0.5 * (dist * pitch / sigma) ** 2).astype(np.float32)
    spectrum = fft.rfft2(np.roll(field, (-side // 2, -side // 2), (0, 1)))
    k = int(radius / pitch)
    window = np.arange(-k, k + 1)
    seeds = []
    for yaw in np.arange(-angle, angle + (0 if angle == 180 else 1e-6), step):
        sample = raster(source @ rotate(yaw))
        corr = fft.irfft2(spectrum * np.conj(fft.rfft2(sample)), s=sample.shape)
        values = corr[np.ix_(window, window)] / max(1, sample.sum())
        peaks = np.argwhere(
            values == ndimage.maximum_filter(values, size=max(3, int(4 / pitch)))
        )
        for j in np.argsort(values[tuple(peaks.T)])[-3:]:
            u, v = peaks[j]
            seeds.append(
                (
                    float(values[u, v]),
                    float((u - k) * pitch),
                    float((v - k) * pitch),
                    float(yaw),
                )
            )
    return sorted(seeds, reverse=True)


def different(a, b):
    return (
        np.linalg.norm(np.subtract(a[:2], b[:2])) > 2
        or abs((a[2] - b[2] + 180) % 360 - 180) > 6
    )


def apply(points, pose):
    return points @ rotate(pose[2]) + pose[:2]


def refine(source, tree, normals, initial):
    pose = np.array(initial, dtype=float)
    for width in (1.25, 0.85, 0.55, 0.35, 0.25):
        new = apply(source, pose)
        dist, idx = tree.query(new)
        normals_at = normals[idx]
        residual = ((new - tree.data[idx]) * normals_at).sum(axis=1)
        jac = np.column_stack(
            (normals_at, ((new - pose[:2]) @ rotate(90) * normals_at).sum(axis=1))
        )
        weight = 1 / (1 + (dist / width) ** 2)
        delta, _, rank, _ = np.linalg.lstsq(
            jac * weight[:, None], -residual * weight, rcond=None
        )
        if rank != 3:
            break
        pose += np.clip([delta[0], delta[1], np.degrees(delta[2])], -1, 1)
    return pose


def register(train, test, low, lines, kerbs, cfg, station=False):
    if min(len(train), len(test)) < cfg["min_points"] or len(lines) == 0:
        return {}
    wall, normal = densify(lines)
    tree = cKDTree(wall)
    curb = cKDTree(densify(kerbs)[0]) if len(kerbs) and len(low) >= 20 else None
    width = cfg["wall_distance_m"]

    def metric(points, pose):
        return tree.query(apply(points, pose))[0] <= width

    before = metric(test, [0, 0, 0]).mean()
    results = {}
    for name, (pitch, sigma, step, radius) in cfg["arm"].items():
        if station:
            if name == "wide":
                continue
            step = cfg["station_step_deg"]
            radius = cfg["station_radius_m"]
        span = cfg["station_yaw_deg" if station else "moving_yaw_deg"]
        seeds = proposals(train, wall, pitch, sigma, step, radius, span)
        modes = []
        for _, x, y, yaw in seeds:
            if any(not different([x, y, yaw], m[1]) for m in modes):
                continue
            pose = refine(train, tree, normal, [x, y, yaw])
            if any(not different(pose, m[1]) for m in modes):
                continue
            d = tree.query(apply(train, pose))[0]
            modes.append((np.mean(np.exp(-0.5 * (d / width) ** 2)), pose))
            if len(modes) >= 5:
                break
        modes.sort(key=lambda m: -m[0])
        score, best = modes[0]
        ratio = score / max(modes[1][0], 1e-8) if len(modes) > 1 else 0.0
        d, idx = tree.query(apply(test, best))
        good = d <= width
        axes = normal[idx[good]]
        cross = np.linalg.eigvalsh(axes.T @ axes)[0] / max(1, len(axes))
        fraction = good.mean()
        kerb = None
        if curb:
            placed = apply(low, best)
            kerb = [
                float((curb.query(placed + v)[0] <= width).mean())
                for v in ([0, 0], [5, 0], [-5, 0], [0, 5], [0, -5])
            ]
        passed = bool(
            ratio >= cfg["min_separation"]
            and fraction >= cfg["min_test_fraction"]
            and cross >= cfg["min_cross_fraction"]
        )
        results[name] = dict(
            pose=best.tolist(),
            before=before,
            held=fraction,
            median_m=np.median(d),
            separation=ratio,
            cross=cross,
            kerb=kerb,
            passed=passed,
            runner=modes[1][1].tolist() if len(modes) > 1 else None,
        )
    return results


def stationary(path, fraction):
    """Find a complete 600 rpm last-return sweep in an Ethernet PCAPNG slice."""
    if not 0 <= fraction < 1:
        raise ValueError("Invalid slice")
    with path.open("rb") as f:
        f.seek(int(path.stat().st_size * fraction))
        chunk = f.read(3 * 1024**2)
    tag = bytes.fromhex("060000003c050000")
    pos = chunk.find(tag)
    while pos >= 0:
        count = (len(chunk) - pos) // 1340
        rows = np.ndarray((count, 1340), "u1", chunk, pos)
        valid = (rows[:, :8] == np.frombuffer(tag, np.uint8)).all(axis=1)
        valid &= (
            rows[:, 20:28] == np.frombuffer(bytes.fromhex("1c0500001c050000"), np.uint8)
        ).all(axis=1)
        valid &= (rows[:, 64:66] == [9, 65]).all(axis=1) & (rows[:, 1324] == 0x38)
        valid &= (rows[:, 1336:] == [60, 5, 0, 0]).all(axis=1)
        end = int(np.flatnonzero(~valid)[0]) if not valid.all() else count
        if end > 365:
            blocks = np.ndarray((end, 10), BLOCK, chunk, pos + 70, (1340, 124)).ravel()
            angles = blocks["az"].astype(int)
            seams = np.flatnonzero(np.diff(angles) < -18000) + 1
            rpm = np.repeat(np.ndarray((end,), "<u2", chunk, pos + 1318, (1340,)), 10)
            for a, b in zip(seams, seams[1:]):
                delta = np.diff(angles[a:b])
                if not (
                    np.all((delta > 0) & (delta < 60))
                    and np.all(blocks["mark"][a:b] == 0xEEFF)
                    and np.all((rpm[a:b] > 570) & (rpm[a:b] < 630))
                    and angles[b - 1] - angles[a] > 35800
                ):
                    continue
                cloud, _ = points(
                    (angles[a:b], blocks["channel"]["d"][a:b], rpm[a:b], 0.1)
                )
                return cloud, hashlib.sha256(chunk[pos : pos + 1340 * end]).hexdigest()
        pos = chunk.find(tag, pos + max(end * 1340, 1))
    raise ValueError("No intact rotation in " + path.name)


def record(city, cfg, node, centre, views, station=False):
    def joined(groups):
        return lattice(np.vstack(groups), 0.18) if groups else np.empty((0, 2))

    train = joined([v[0] for v in views[::2]])
    test = joined([v[0] for v in views[1::2]])
    low = joined([v[1] for v in views[1::2]])
    walls, kerbs = city.local(centre, 100)
    result = register(train, test, low, walls, kerbs, cfg, station)
    return dict(
        node=node,
        streets=sorted(city.nodes[node]["names"]),
        centre=centre.tolist(),
        train_n=len(train),
        test_n=len(test),
        low_n=len(low),
        arms=result,
    )


def station_path(volume, name):
    index = read(
        Path(__file__).resolve().parents[2]
        / "data/experiments/corpora/first-segment-site-index.json"
    )
    names = {r["id"]: r["captures"][0] for r in index}
    if name in names:
        return volume / "lidar/pcaps/s2" / names[name], False
    (path,) = (volume / "lidar/pcaps/clips").glob("202612*_" + name + ".pcapng")
    return path, True


def sites(volume, city, cfg):
    for name, node in cfg["parked"].items():
        path, _ = station_path(volume, name)
        views, digests = [], []
        for fraction in cfg["capture_fractions"]:
            cloud, sha = stationary(path, fraction)
            digests.append(sha)
            near = np.linalg.norm(cloud, axis=1)
            plane = fit_plane(
                cloud[(near > 3) & (near < 12)], np.random.default_rng(cfg["seed"])
            )
            view = features(cloud @ level(plane[0]).T if plane else cloud, cfg)
            views.append(view)
        yield dict(
            record(city, cfg, node, city.by_id[node], views, True),
            name=name,
            source=path.name,
            slice_sha256=digests,
        )


def mapped(volume, city, cfg, manifest, name):
    case = manifest["passes"][name]
    root = volume / cfg["review_root"]
    path = root / "gerardus-route-reviews" / (case["review"] + ".json")
    expected = {
        p: h
        for h, p in (
            line.split()
            for line in (path.parent / "SHA256SUMS").read_text().splitlines()
        )
    }
    require_digest(path, expected[path.name])
    review = read(path)
    base = xy([review["origin_lat_lon"][::-1]], cfg["origin"])[0]
    samples = review["samples"]
    positions = base + np.array([s["p_m"][:2] for s in samples])
    raw = (
        root / "steiner-run"
        if name == "steiner"
        else root.parent / "20261130-facades" / (name + "-full-bridge-preflight")
    )
    require_digest(raw / "odometry.json", review["source"]["odometry_sha256"])
    original = {row["frame"]: row for row in read(raw / "odometry.json")["samples"]}
    cache = root / (name + "-samples.npz")
    require_digest(cache, case["samples_sha256"])
    with np.load(cache) as z:
        pts, offsets = z["points"], z["offsets"]
        if list(z["frames"]) != [s["frame"] for s in samples]:
            raise ValueError("Frame mismatch")
    path_m = np.r_[0, np.cumsum(np.linalg.norm(np.diff(positions, axis=0), axis=1))]
    visits = sorted(city.visits(positions, cfg), key=lambda r: r[1])
    frames = {}
    for node, i, d in visits:
        ids = np.flatnonzero(abs(path_m - path_m[i]) <= cfg["window_m"])
        views = []
        for j in ids:
            if j not in frames:
                sample = samples[j]
                source = original[sample["frame"]]
                scan = pts[offsets[j] : offsets[j + 1]] - source["p_m"]
                cloud = scan @ rotation(source["q_wxyz"]) @ rotation(sample["q_wxyz"]).T
                frames[j] = features(cloud, cfg)
            views.append(tuple(a + positions[j] - positions[i] for a in frames[j]))
        yield dict(
            record(city, cfg, node, positions[i], views),
            t_s=samples[i]["t_s"],
            index=i,
            approach_m=d,
            review_sha256=expected[path.name],
        )


def save(path, results, config, city):
    data = []
    for item in results:
        data.append(item)
        print(
            path.stem,
            item.get("name", item["node"]),
            item["train_n"],
            item["test_n"],
            [
                (k, round(a["held"], 2), round(a["separation"], 2), int(a["passed"]))
                for k, a in item["arms"].items()
            ],
            flush=True,
        )
    with path.open("x") as f:
        json.dump(
            dict(
                review_only=True,
                config_sha256=digest(config),
                files=city.files,
                visits=data,
            ),
            f,
            allow_nan=False,
            indent=2,
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("volume", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("cases", nargs="*")
    args = p.parse_args()
    settings = read(args.config)
    city = City(args.volume / settings["reference"], settings)
    manifest = read(args.config.with_name("facade-passes.json"))
    args.output.mkdir(parents=True, exist_ok=True)
    for case in args.cases or ["sites", *settings["routes"]]:
        rows = (
            sites(args.volume, city, settings)
            if case == "sites"
            else mapped(args.volume, city, settings, manifest, case)
        )
        save(args.output / (case + ".json"), rows, args.config, city)
