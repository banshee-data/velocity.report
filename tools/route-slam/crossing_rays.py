"""Locate side openings from long near-transverse returns, without street positions."""

import argparse
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

from junctions import read, rotate
from motion_review import packet_clock
from park_check import distance
from replay import digest, require_digest
from road_motion import level
from stream import accepted, points


def project(scan, basis, index, cfg):
    az, ranges, rpm, period = scan
    # Only long shots can clear the lateral distance requirement.
    limit = cfg["min_side_m"][index]
    xyz, dt = points((az, np.where(ranges >= limit / 0.004, ranges, 0), rpm, period))
    p = xyz @ basis
    along, lateral = (p[:, :2] @ rotate(-cfg["heading_deg"])).T
    width = np.abs(lateral)
    lo, hi = cfg["height_m"]
    keep = (
        (width >= limit)
        & (width <= cfg["max_side_m"])
        & (np.abs(along) <= width * np.tan(np.deg2rad(cfg["max_angle_deg"])))
        & (p[:, 2] >= lo)
        & (p[:, 2] <= hi)
    )
    # Intersect the ray with a plane parallel to the direction of travel.
    offset = along[keep] * cfg["side_plane_m"][index] / width[keep]
    return dt[keep], offset, np.sign(lateral[keep])


def openings(votes, cfg):
    if not len(votes):
        return []
    x, sweep, side = votes.T
    bins = np.rint(x).astype(int)
    bins -= bins.min()
    # Let a sweep vote once per metre per side to limit single-object peaks.
    unique = np.unique(np.column_stack((bins, sweep, side)), axis=0)
    counts = np.bincount(unique[:, 0].astype(int)).astype(float)
    profile = gaussian_filter1d(counts, cfg["smooth_m"], mode="constant")
    peaks = find_peaks(np.r_[0, profile, 0], distance=cfg["min_separation_m"])[0] - 1
    found = []
    for k in peaks:
        keep = np.abs(bins - k) <= cfg["support_m"]
        n = len(np.unique(sweep[keep]))
        if n >= cfg["min_sweeps"] and keep.sum() >= cfg["min_rays"]:
            found.append(
                dict(
                    travel_m=float(np.median(x[keep])),
                    sweeps=n,
                    rays=int(keep.sum()),
                    left=int((side[keep] > 0).sum()),
                    score=float(profile[k]),
                )
            )
    return found


def extract(config, directory, review, output):
    cfg = read(config)
    grid = config.with_name("grid-85.json")
    motion = read(review)
    require_digest(grid, motion["config_sha256"])
    rows = np.array(motion["legs"][cfg["leg"] - 1]["samples"])
    t = rows[:, 0] / 1000
    travel = distance(rows[:, 1:3])
    basis = level(np.array(motion["normal"])).T
    hashes, drops, votes = {}, Counter(), []
    settings = read(grid)
    first = directory / next(iter(motion["captures"]))
    if packet_clock(first) != int(motion["start_ns"]):
        raise ValueError("Capture clock changed")
    epoch = datetime.strptime(
        settings["sessions"]["last"][0], "%Y-%m-%dT%H%M%SZ"
    ).replace(tzinfo=timezone.utc)
    offset_s = (int(motion["start_ns"]) - int(epoch.timestamp()) * 10**9) / 1e9
    total = 0
    for i, (s, period, az, rpm, ranges) in enumerate(
        accepted(directory, settings, "last", hashes, drops)
    ):
        total += 1
        if i % 2000 == 0:
            print("Rotation", i, flush=True)
        start = s - offset_s
        for j, (a, b) in enumerate(cfg["intervals_s"]):
            if a <= start <= b and t[0] <= start <= t[-1]:
                idx = np.searchsorted(rows[:, 4], round(1000 * start) - 1)
                if idx >= len(t) or abs(rows[idx, 4] / 1000 - start) > 0.001:
                    raise ValueError("Unpaired sweep")
                dt, offset, side = project((az, ranges, rpm, period), basis, j, cfg)
                if len(dt):
                    x = np.interp(start + dt, t, travel) + offset
                    votes.append(np.column_stack((x, np.full(len(x), i), side)))
    if hashes != motion["captures"] or total != motion["accepted"]:
        raise ValueError("Capture changed")
    hits = openings(np.vstack(votes) if votes else np.empty((0, 3)), cfg)
    result = dict(recipe=digest(config), review=digest(review), openings=hits)
    with output.open("x") as f:
        json.dump(result, f, allow_nan=False)
    print("Opening candidates", len(hits))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "directory", "review", "output"):
        parser.add_argument(key, type=Path)
    extract(**vars(parser.parse_args()))
