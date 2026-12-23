"""Retrieve candidate Gerardus scans for each saved sweep of the angled drive."""

import argparse
import hashlib
import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path

import numpy as np
from scipy import fft, ndimage

from junctions import read, stationary, station_path
from links import raised
from probe import sample_cloud
from replay import digest, require_digest
from stream import points


def current(db):
    """Keep current decisions only. A rejection also retires its predecessor."""
    return db.execute(
        """SELECT r.l16_token, r.record_id, r.body, s.points_blob, s.point_count
        FROM registration_records r JOIN scans s USING (scan_id, l16_token)
        WHERE r.state IN (4,5) AND NOT EXISTS
        (SELECT 1 FROM registration_records u WHERE u.supersedes_record_id=r.record_id)
        ORDER BY r.l16_token, r.record_id"""
    )


def read_block(root, blob, count, key):
    from gerardus.align.v1alpha1 import align_pb2 as pb

    h = blob.removeprefix("sha256:")
    if len(h) != 64 or any(x not in "0123456789abcdef" for x in h):
        raise ValueError("Invalid blob ID")
    data = (root / "blobs/sha256" / h[:2] / h).read_bytes()
    if hashlib.sha256(data).hexdigest() != h:
        raise ValueError("Changed scan " + key)
    block = pb.PointBlock.FromString(data)
    cloud = np.column_stack((block.x, block.y, block.z))
    if len(cloud) != count or not np.isfinite(cloud).all():
        raise ValueError("Invalid scan " + key)
    return cloud, h


def catalogue(volume, cfg, city):
    # Generate the Python module from the vendored schema (see the runbook).
    from gerardus.align.v1alpha1 import align_pb2 as pb

    root = volume / city["reference"]
    labels = {r["cell"]: r["site"] for r in read(volume / cfg["inventory"])}
    for path in sorted((root / "cells").glob("*.sqlite")):
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
            for token, key, body, blob, count in current(db):
                record = pb.RegistrationRecord.FromString(body)
                pose = record.geopose_wgs84
                pos, q = pose.position, pose.orientation
                if (
                    record.record_id != key
                    or record.l16_token != token
                    or not pose.HasField("orientation")
                ):
                    raise ValueError(f"Inconsistent registration {key}")
                cloud, h = read_block(root, blob, count, key)
                yield cloud, dict(
                    site=token,
                    label=labels.get(token, token),
                    record=key,
                    sha256=hashlib.sha256(body).hexdigest(),
                    points=h,
                    state=record.state,
                    lat=pos.latitude_deg,
                    lon=pos.longitude_deg,
                    q=[q.x, q.y, q.z, q.w],
                )
    for name in cfg["unplaced"]:
        path, _ = station_path(volume, name)
        cloud, h = stationary(path, city["capture_fractions"][0])
        yield cloud, dict(site=name, label=name, state=0, points=h)


def sweep(d, j):
    i = d["saved"][j]
    a, b = d["offsets"][j : j + 2]
    scan = d["dense"][a:b]
    if i and d["times"][i] - d["times"][i - 1] < 0.15:
        pose = d["forward"][i]
        q, _ = sample_cloud(scan, d["periods"][i], d["forward"][i - 1], pose)
        return (q - pose[:3, 3]) @ pose[:3, :3]
    return points((scan[:, 0], scan[:, 2:], scan[:, 1], d["periods"][i]))[0]


def load(config, volume, cache, review):
    cfg = read(config)
    city = read(config.with_name("intersections.json"))
    links = read(config.with_name("links.json"))
    require_digest(review, cfg["review_sha256"])
    require_digest(cache, cfg["sweeps_sha256"])
    d = dict(np.load(cache))
    motion = read(review)
    rows = np.vstack([leg["samples"] for leg in motion["legs"]])
    if (
        len(rows) != len(d["times"])
        or np.ptp(rows[:, 0] - 1000 * (d["times"] + d["periods"])) > 1.01
    ):
        raise ValueError("Sweep clock differs from odometry")
    refs = []
    for cloud, meta in catalogue(volume, cfg, city):
        view = raised(cloud, links)
        if view is None or len(view[0]) < links["min_points"]:
            raise ValueError("Insufficient reference geometry " + meta["label"])
        refs.append((meta, view))
    if not any(meta["state"] for meta, _ in refs):
        raise ValueError("No placed scans")
    return cfg, links, d, motion, refs


def spectrum(q, cfg, angles):
    """Unit-energy plan of capped heights. Taller objects outweigh parked cars."""
    pitch, side = cfg["pitch_m"], cfg["side"]
    a = np.radians(angles)
    c, s = np.cos(a)[:, None], np.sin(a)[:, None]
    x, y, z = q[q[:, 2] >= cfg["query_min_m"]].T
    i = np.rint((x * c - y * s) / pitch).astype(int)
    j = np.rint((x * s + y * c) / pitch).astype(int)
    image = np.zeros((len(a), side, side), np.float32)
    np.maximum.at(
        image, (np.arange(len(a))[:, None], i, j), np.minimum(cfg["height_cap_m"], z)
    )
    image = ndimage.gaussian_filter(
        image, (0, cfg["blur_m"] / pitch, cfg["blur_m"] / pitch), mode="wrap"
    )
    image /= np.maximum(np.linalg.norm(image, axis=(1, 2), keepdims=True), 1e-8)
    return fft.rfft2(image)


def peaks(query, targets, cfg):
    """Retain separated yaw maxima and the best translation for each."""
    angles = np.arange(-180, 180, cfg["yaw_step_deg"])
    source = spectrum(query, cfg, angles).conj()
    k = int(cfg["radius_m"] / cfg["pitch_m"])
    window = np.arange(-k, k + 1)
    out = []
    for target in targets:
        field = fft.irfft2(source * target)
        box = field[:, window[:, None], window].reshape(len(angles), -1)
        cells = box.argmax(axis=1)
        score = box[np.arange(len(angles)), cells]
        candidates = []
        for idx in np.argsort(-score):
            x, y = np.asarray(divmod(int(cells[idx]), len(window))) - k
            yaw = angles[idx]
            if any(
                abs((yaw - p[3] + 180) % 360 - 180) <= cfg["yaw_step_deg"]
                for p in candidates
            ):
                continue
            candidates.append([score[idx], x * cfg["pitch_m"], y * cfg["pitch_m"], yaw])
            if len(candidates) >= cfg["yaw_peaks"]:
                break
        out.append(candidates)
    return np.asarray(out)


def screen(cfg, links, d, refs):
    if cfg["side"] * cfg["pitch_m"] <= 2 * links["range_m"][1] + cfg["radius_m"]:
        raise ValueError("Raster wraps into the search window")
    targets = [spectrum(q, cfg, [0]) for _, (q, _, _) in refs]

    def search(j):
        view = raised(sweep(d, j), links)
        if view is None or len(view[0]) < links["min_points"]:
            return np.zeros((len(refs), cfg["yaw_peaks"], 4))
        return peaks(view[0], targets, cfg)

    results = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for j, hit in enumerate(pool.map(search, range(len(d["saved"])))):
            results.append(hit)
            if j % 50 == 0:
                print(
                    j, len(d["saved"]), round(float(hit[:, :, 0].max()), 3), flush=True
                )
    return np.asarray(results)


def inputs(config, refs):
    return dict(
        recipe=digest(config),
        links=digest(config.with_name("links.json")),
        city=digest(config.with_name("intersections.json")),
        stations=[m for m, _ in refs],
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for k in ("config", "volume", "cache", "review", "output"):
        p.add_argument(k, type=Path)
    a = p.parse_args()
    params, link, data, _, stations = load(a.config, a.volume, a.cache, a.review)
    print(len(stations), "references", flush=True)
    a.output.mkdir(parents=True, exist_ok=False)
    with (a.output / "candidates.npz").open("xb") as f:
        np.savez_compressed(f, hits=screen(params, link, data, stations))
    (a.output / "search.json").write_text(
        json.dumps(
            dict(
                inputs(a.config, stations), results=digest(a.output / "candidates.npz")
            ),
            indent=2,
            allow_nan=False,
        )
    )
