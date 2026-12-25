"""Check the station pose transfer on separate, archived drives with two placed ends."""

import argparse
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

from facades import rotation
from junctions import read, xy
from links import raised
from replay import require_digest
from station_review import relative
from station_search import catalogue, inputs


def miss(start, end, poses):
    """Orient the whole displacement with the start only, then compare in EN."""
    a, ma, ta = start
    b, mb, tb = end
    world = Rotation.from_quat(ma["q"]).as_matrix()
    lever = world @ ta[:3, 3]
    delta = np.asarray(poses[b]["p_m"]) - poses[a]["p_m"]
    predicted = world @ ta[:3, :3] @ rotation(poses[a]["q_wxyz"]).T @ delta
    # The withheld orientation is needed only to move its sensor origin
    # from the fixed scan to the observed end of the drive.
    observed = xy([[mb["lon"], mb["lat"]]], [ma["lat"], ma["lon"]])[0]
    offset = Rotation.from_quat(mb["q"]).as_matrix() @ tb[:3, 3]
    return float(np.linalg.norm(predicted[:2] + lever[:2] - observed - offset[:2]))


def controls(config, volume, folder):
    cfg = read(config)
    search = config.with_name("stations.json")
    require_digest(search, cfg["stations"])
    city = read(config.with_name("intersections.json"))
    links = read(config.with_name("links.json"))
    refs = [
        (meta, raised(q, links)) for q, meta in catalogue(volume, read(search), city)
    ]
    report = read(folder / "verification.json")
    require_digest(folder / "search.json", report["search"])
    receipt = read(folder / "search.json")
    receipt.pop("results")
    if receipt != inputs(search, refs):
        raise ValueError("Different controls or registrations")
    root = volume / city["review_root"]
    for name in cfg["routes"]:
        case = read(config.with_name("facade-passes.json"))["passes"][name]
        source = read(root / "gerardus-route-reviews" / (case["review"] + ".json"))[
            "source"
        ]
        file = (
            root.parent
            / "20261130-facades"
            / (name + "-full-bridge-preflight")
            / "odometry.json"
        )
        require_digest(file, source["odometry_sha256"])
        poses = {v["frame"]: v for v in read(file)["samples"]}
        ends = []
        for label in ("fit", "withhold"):
            row = report["controls"][name + "-" + cfg[label]]
            meta, view = refs[row["ref"]]
            if (
                not row["passed"]
                or meta["state"] not in (4, 5)
                or row["source"]["source"] != case["samples_sha256"]
            ):
                raise ValueError("Ineligible endpoint")
            ends.append((row["source"]["frame"], meta, relative(row, view)))
        a, b = ends
        if a[1]["site"] == b[1]["site"]:
            raise ValueError("Cannot check the fitted site")
        path = [poses[i]["p_m"] for i in sorted(poses) if a[0] <= i <= b[0]]
        print(
            name,
            a[0],
            b[0],
            np.linalg.norm(np.diff(path, axis=0), axis=1).sum(),
            miss(a, b, poses),
            source["odometry_sha256"],
            flush=True,
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for k in ("config", "volume", "folder"):
        p.add_argument(k, type=Path)
    a = p.parse_args()
    controls(a.config, a.volume, a.folder)
