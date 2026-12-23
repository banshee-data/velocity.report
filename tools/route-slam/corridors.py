"""Blind road-shape search for unplaced legs. No road constraints enter odometry."""

import argparse
import json
from pathlib import Path
import numpy as np
from scipy import ndimage, signal
from scipy.spatial import cKDTree

from junctions import apply, read, xy, rotate, densify
from replay import digest
from road_motion import integrate


def street_records(directory, layers):
    lines, hashes = {}, {}
    for path in sorted(directory.glob("*.json")):
        hashes[path.name] = digest(path)
        for segment in read(path)["segments"]:
            if segment["active"] and segment["layer"] in layers:
                lines[segment["cnn"]] = segment
    return lines, hashes


def local_roads(lines, origin):
    return {
        key: (
            segment.get("streetname", ""),
            [xy(ring, origin) for ring in segment["lines"] if len(ring) >= 2],
        )
        for key, segment in lines.items()
    }


def road_segments(records):
    roads, labels = [], []
    for name, rings in records.values():
        for ring in rings:
            roads.extend(zip(ring[:-1], ring[1:]))
            labels.extend([name] * (len(ring) - 1))
    segments = np.asarray(roads).reshape(-1, 2, 2)
    keep = np.linalg.norm(segments[:, 0] - segments[:, 1], axis=1) > 0.1
    return segments[keep], np.asarray(labels)[keep]


def street_lines(directory, origin, layers=("STREETS",)):
    lines, hashes = street_records(directory, layers)
    roads, _ = road_segments(local_roads(lines, origin))
    return roads, hashes


class Network:
    def __init__(self, segments, cfg):
        self.cfg = cfg
        self.grid = cfg["grid_m"]
        pts, directions = densify(segments, 2)
        self.roads = cKDTree(pts)
        self.normals = directions
        self.start = np.vstack((segments[:, 0], segments[:, 1]))
        d = segments[:, 1] - segments[:, 0]
        self.yaw = np.arctan2(d[:, 1], d[:, 0])
        self.yaw = np.r_[self.yaw, self.yaw + np.pi]
        # A compact distance field for fast rejection before metric refinement.
        ij = np.rint(pts / self.grid).astype(int)
        self.origin = ij.min(axis=0) - 5
        shape = ij.max(axis=0) - self.origin + 6
        if np.prod(shape) > 80_000_000:
            raise ValueError("Check city bounds")
        field = np.zeros(shape, np.uint8)
        field[tuple((ij - self.origin).T)] = 255
        self.field = ndimage.gaussian_filter(field, cfg["sigma_m"] / self.grid)
        self.field = np.minimum(
            self.field, round(255 * self.grid / (2.5 * cfg["sigma_m"]))
        )

    def proposals(self, path, pivot):
        # A turn can occur anywhere in the city. Rotate the outgoing (or
        # reversed incoming) straight section onto each directed street.
        step = 1 if len(path) - 1 - pivot >= pivot else -1
        v = path[pivot + step * 38] - path[pivot + step * 14]
        samples = (
            path[np.linspace(0, len(path) - 1, self.cfg["coarse_samples"], dtype=int)]
            - path[pivot]
        )
        offset = self.start / self.grid - self.origin
        for error in self.cfg["yaw_errors_deg"]:
            a = self.yaw - np.arctan2(v[1], v[0]) + np.radians(error)
            u, w = np.cos(a) / self.grid, np.sin(a) / self.grid
            score = np.zeros(len(a))
            for x, y in samples:
                i = np.rint(offset[:, 0] + u * x - w * y).astype(int)
                j = np.rint(offset[:, 1] + w * x + u * y).astype(int)
                ok = (
                    (i >= 0)
                    & (j >= 0)
                    & (i < self.field.shape[0])
                    & (j < self.field.shape[1])
                )
                score[ok] += self.field[i[ok], j[ok]]
            for k in np.argsort(score)[-self.cfg["keep"] :]:
                yaw = np.degrees(a[k])
                t = self.start[k] - path[pivot] @ rotate(yaw)
                yield score[k], np.r_[t, yaw]

    def refine(self, points, pose):
        pose = pose.copy()
        for sigma in (15, 12, 10, 8, 6, 5):
            p = apply(points, pose)
            dist, idx = self.roads.query(p)
            n = self.normals[idx]
            residual = ((p - self.roads.data[idx]) * n).sum(axis=1)
            jac = np.column_stack((n, ((p - pose[:2]) @ rotate(90) * n).sum(axis=1)))
            weight = 1 / (1 + (dist / sigma) ** 2)
            delta = np.linalg.lstsq(
                jac * weight[:, None], -residual * weight, rcond=None
            )[0]
            pose[:2] += np.clip(delta[:2], -5, 5)
            pose[2] += np.clip(np.degrees(delta[2]), -1, 1)
        return pose

    def search(self, track):
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(track[:, :2], axis=0), axis=1))]
        if s[-1] < self.cfg["min_path_m"]:
            return dict(reason="short")
        path = np.array([np.interp(np.arange(s[-1]), s, col) for col in track.T]).T
        angles = ndimage.gaussian_filter1d(np.unwrap(path[:, 2]), 5)
        turn = abs(np.degrees(angles[24:] - angles[:-24]))
        peaks = signal.find_peaks(turn, height=self.cfg["turn_deg"], distance=35)[0]
        if not len(peaks):
            return dict(reason="no turn")
        path = path[:, :2]
        peaks = peaks[np.argsort(-turn[peaks])] + 12
        candidates = []
        for pivot in peaks[: self.cfg["max_pivots"]]:
            candidates.extend(self.proposals(path, pivot))
        sample = path[:: self.cfg["sample_m"]]
        best = []
        for _, pose in sorted(candidates, key=lambda x: -x[0])[: self.cfg["keep"]]:
            p = self.refine(sample[::2], pose)
            anchors = apply(path[[0, -1]], p)
            d = self.roads.query(apply(sample[1::2], p))[0]
            fraction = np.mean(d < self.cfg["max_distance_m"])
            best.append(
                dict(
                    fraction=fraction,
                    median_m=np.median(d),
                    pose=p.tolist(),
                    ends=anchors.tolist(),
                )
            )
        best.sort(key=lambda v: (-v["fraction"], v["median_m"]))
        first = best[0]
        second = next(
            (
                b
                for b in best[1:]
                if discrepancy(first, b) > self.cfg["max_difference_m"]
            ),
            None,
        )
        margin = first["fraction"] - second["fraction"] if second else 0
        ok = bool(
            len(peaks) >= 2
            and first["fraction"] >= self.cfg["min_fraction"]
            and margin >= self.cfg["min_margin"]
        )
        return dict(
            turns=peaks.tolist(), best=first, runner=second, margin=margin, passed=ok
        )


def discrepancy(a, b):
    return np.linalg.norm(np.subtract(a["ends"], b["ends"]), axis=1).max()


def windows(length, cfg):
    yield 0, length
    if length > 2 * cfg["split_m"]:
        for start in range(0, int(length - cfg["split_m"] + 1), cfg["split_m"] // 2):
            yield start, start + cfg["split_m"]
        if (length - cfg["split_m"]) % (cfg["split_m"] // 2):
            yield length - cfg["split_m"], length


def search(name, raw, directory, net, vertical=None):
    info = read(directory / (name + ".json"))
    source = raw / (name + ".npz")
    if digest(source) != info["source_sha256"]:
        raise ValueError("Odometry changed")
    with np.load(source) as data:
        t = data["times"]
        reverse = data["reverse"]
    with np.load(directory / source.name) as data:
        if vertical:
            corrected = dict(data)
        else:
            if not np.array_equal(t, data["times"]):
                raise ValueError("Clock changed")
            track = data["track"]
    for leg in info["legs"]:
        ids = np.arange(leg["first"], leg["last"] + 1)
        if vertical:
            prefix = f"{ids[0]}_{vertical}_"
            fwd = corrected[prefix + "forward"][:, [0, 1, 3]]
            rev = corrected[prefix + "reverse"][:, [0, 1, 3]]
        else:
            xy_rev, yaw = integrate(reverse[ids[::-1]], info["normal"])
            rev = np.column_stack((xy_rev, yaw))[::-1]
            fwd = track[ids]
        ids_match = np.flatnonzero(np.diff(t[ids]) < 0.15)
        if len(ids_match) < 2:
            continue
        # Both searches use the same revolution boundaries. Reverse remains
        # in its own local frame, with all poses ordered by acquisition time.
        forward = fwd[ids_match]
        backward = rev[ids_match + 1]
        dist = np.r_[
            0, np.cumsum(np.linalg.norm(np.diff(forward[:, :2], axis=0), axis=1))
        ]
        for a, b in windows(dist[-1], net.cfg):
            keep = (dist >= a) & (dist <= b)
            pair = [net.search(p[keep]) for p in (forward, backward)]
            diff = (
                discrepancy(*[p["best"] for p in pair])
                if all("best" in p for p in pair)
                else None
            )
            ok = (
                all(p.get("passed") for p in pair)
                and diff <= net.cfg["max_difference_m"]
            )
            yield dict(
                first=int(ids[ids_match[keep][0]]),
                last=int(ids[ids_match[keep][-1]]),
                path_m=b - a,
                forward=pair[0],
                reverse=pair[1],
                difference_m=diff,
                passed=bool(ok),
            )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "volume", "raw", "directory", "output"):
        p.add_argument(key, type=Path)
    p.add_argument("--vertical", help="Setting in the accompanying vertical.json")
    a = p.parse_args()
    if (
        a.vertical is not None
        and a.vertical not in read(a.config.with_name("vertical.json"))["settings"]
    ):
        p.error("Unknown vertical setting")
    settings = read(a.config.with_name("intersections.json"))
    cfg = read(a.config)
    roads, hashes = street_lines(
        a.volume / settings["reference"] / "streets/l13",
        settings["origin"],
        cfg.get("layers", ["STREETS"]),
    )
    print(len(roads), len(hashes), flush=True)
    net = Network(roads, cfg)
    a.output.mkdir(exist_ok=True, parents=True)
    series = "vertical.json" if a.vertical else "road-motion.json"
    for name in read(a.config.with_name(series))["sessions"]:
        rows = []
        for row in search(name, a.raw, a.directory, net, a.vertical):
            rows.append(row)
            print(
                name,
                row["first"],
                round(row["path_m"]),
                row["forward"].get("reason", row["forward"].get("margin")),
                row["difference_m"],
                row["passed"],
                flush=True,
            )
        with (a.output / (name + ".json")).open("x") as f:
            json.dump(
                dict(
                    review_only=True,
                    vertical=a.vertical,
                    config_sha256=digest(a.config),
                    files=hashes,
                    track_sha256=digest(a.directory / (name + ".npz")),
                    windows=rows,
                ),
                f,
                indent=2,
                allow_nan=False,
            )
