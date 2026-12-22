"""Look for the Lombard station before the parked interval, on the verified LAS export."""

import argparse
import json
import struct
from pathlib import Path

import numpy as np

from junctions import read
from links import compare, references
from replay import digest, require_digest


def rotations(path, case, cfg):
    """Read only the pinned format-6 export, with frame ID in the last four bytes."""
    require_digest(path / "run.json", case["run_sha256"])
    entry = read(path / "run.json")["files"][cfg["segment"]]
    source = path / entry["path"]
    require_digest(source, entry["sha256"])
    with source.open("rb") as stream:
        header = stream.read(1005)
    if (
        header[:4] != b"LASF"
        or struct.unpack_from("<IIBH", header, 96) != (1005, 1, 6, 39)
        or header[815:823] != b"\x05\0frame\0"
    ):
        raise ValueError("Unsupported frame layout")
    scale = np.array(struct.unpack_from("<3d", header, 131))
    offset = np.array(struct.unpack_from("<3d", header, 155))
    fmt = np.dtype(
        dict(
            names=["xyz", "time", "frame"],
            formats=[("<i4", 3), "<f8", "<u4"],
            offsets=[0, 22, 35],
            itemsize=39,
        )
    )
    records = np.memmap(
        source, dtype=fmt, offset=1005, mode="r", shape=(entry["points"],)
    )
    ids = records["frame"].copy()
    if np.any(ids[:-1] > ids[1:]):
        raise ValueError("Unordered export")
    for i in range(cfg["first_frame"], cfg["last_frame"] + 1, cfg["stride"]):
        a, b = np.searchsorted(ids, [i, i + 1])
        if a < b:
            yield i, records[a]["time"], records["xyz"][a:b] * scale + offset


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "volume", "output"):
        p.add_argument(key, type=Path)
    a = p.parse_args()
    cfg = read(a.config)
    case = read(a.config.with_name("facade-passes.json"))["passes"][cfg["route"]]
    settings = read(a.config.with_name("links.json"))
    refs, receipt = references(
        a.volume, read(a.config.with_name("intersections.json")), settings
    )
    results = []
    for i, t, cloud in rotations(a.volume / case["export"], case, cfg):
        result = compare(cloud, refs, settings)
        results.append(dict(result, frame=i, time=t))
        print(
            i,
            result.get("winner"),
            result.get("fits", {}).get(cfg["reference"], {}).get("held"),
            result["passed"],
            flush=True,
        )
    with a.output.open("x") as f:
        json.dump(
            dict(
                review_only=True,
                results=results,
                source=case["run_sha256"],
                references=receipt,
                config_sha256=digest(a.config),
                links_sha256=digest(a.config.with_name("links.json")),
            ),
            f,
            indent=2,
            allow_nan=False,
        )
