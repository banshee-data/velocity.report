"""Drive native Gerardus experiments against immutable bundles, with no store writes."""

import argparse
import json
import hashlib
import sqlite3
import os
import subprocess
from pathlib import Path

from junctions import City, read, stationary, station_path
from replay import digest, require_digest


def parked(name, cfg, volume, prior, config):
    route, end = name.split("-")
    root = volume / cfg["september_bundle"]
    starts = config.with_name("starts.json")
    extra = read(starts).get(name)
    ref = volume / read(config.with_name("intersections.json"))["reference"]
    anchors = root / (route + "-anchors.json")
    require_digest(
        anchors, read(config.with_name("terrain.json"))["anchors_sha256"][route]
    )
    if extra:
        if end != "start":
            raise ValueError("Only a start can use the manual record")
        cell = ref / "cells" / (extra["cell"] + ".sqlite")
        db = sqlite3.connect(cell.as_uri() + "?mode=ro", uri=True)
        try:
            scan_id, token, record = db.execute(
                "SELECT scan_id,l16_token,body FROM registration_records WHERE record_id=? AND state=5",
                (extra["record"],),
            ).fetchone()
        finally:
            db.close()
        if hashlib.sha256(record).hexdigest() != extra["sha256"]:
            raise ValueError("Manual placement has changed")
        anchor = dict(scan_id=scan_id, l16_token=token)
        source = dict(
            manual=list(record),
            record=extra["record"],
            starts_sha256=digest(starts),
            bundle=ref / "sites" / token / "current",
            interval=extra["interval"],
        )
    else:
        (anchor,) = [r for r in read(anchors)["anchors"] if r["end"] == end]
        source = dict(
            anchors=anchors,
            bundle=root / "store/sites" / anchor["l16_token"] / "current",
        )
    case = read(config.with_name("facade-passes.json"))["passes"][route]
    if not extra:
        source["interval"] = list(map(float, case[end + "_parked"].split(",")))
    export = volume / case["export"]
    require_digest(export / "run.json", case["run_sha256"])
    poses = prior / route / "odometry.json"
    require_digest(poses, cfg["odometry"][route])
    scans = read(volume / "gerardus-local/all-scan-recovery.json")["scans"]
    (scan,) = [r for r in scans if r["scan_id"] == anchor["scan_id"]]
    blob_hash = scan["points_blob"].removeprefix("sha256:")
    blob = (
        volume
        / read(config.with_name("intersections.json"))["reference"]
        / "blobs/sha256"
        / blob_hash[:2]
        / blob_hash
    )
    require_digest(blob, blob_hash)
    token = anchor["l16_token"]
    return dict(
        **source,
        end=end,
        token=token,
        blob=blob,
        scan_id=anchor["scan_id"],
        poses=poses,
        export=export,
        rotations=cfg["rotations"],
        arms=cfg["arms"],
        inputs={str(p): digest(p) for p in [anchors, poses, blob, export / "run.json"]}
    )


def site(name, cfg, volume, settings, city):
    capture, december = station_path(volume, name)
    store = volume / (cfg["december_bundle"] if december else settings["reference"])
    token = cfg["sites"][name]
    cloud, sha = stationary(capture, settings["capture_fractions"][0])
    node = settings["parked"][name]
    return dict(
        token=token,
        bundle=store / "sites" / token / "current",
        epoch=cfg["epoch"],
        ll=city.nodes[node]["ll"],
        xyz=cloud.tolist(),
        source=capture,
        slice_sha256=sha,
    )


def run(req, cfg, config, binary, path):
    if path.exists():
        raise FileExistsError(path)
    bundle = req["bundle"]
    req.update(
        direct=cfg["direct"],
        review_only=True,
        config_sha256=digest(config),
        runner_sha256=digest(binary),
        bundle_files={
            n: digest(bundle / n)
            for n in ["aerial.bin", "ground.bin", "aerial.json", "ground.json"]
        },
    )
    if req["bundle_files"]["aerial.bin"] != read(bundle / "aerial.json")[
        "sha256"
    ].removeprefix("sha256:"):
        raise ValueError("Aerial reference changed")
    env = {k: v for k, v in os.environ.items() if not k.startswith("GERARDUS_")}
    env["RAYON_NUM_THREADS"] = "3"
    answer = subprocess.run(
        [binary],
        input=json.dumps(req, default=str, allow_nan=False),
        stdout=subprocess.PIPE,
        text=True,
        env=env,
        check=True,
    )
    req.pop("xyz", None)
    req.pop("manual", None)
    req["results"] = [json.loads(line) for line in answer.stdout.splitlines()]
    if not req["results"]:
        raise ValueError("Native registration gave no results")
    with path.open("x") as output:
        json.dump(req, output, indent=2, default=str, allow_nan=False)
    for row in req["results"]:
        print(
            path.stem,
            row["arm"],
            row.get("site_fit", {}).get("reason"),
            row.get("direct", {}).get("reason"),
            [
                (k, v["handover"]["reason"])
                for k, v in row.get("direct_checks", {}).items()
            ],
            flush=True,
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "binary", "volume", "prior", "output"):
        p.add_argument(key, type=Path)
    p.add_argument("cases", nargs="*")
    a = p.parse_args()
    cfg = read(a.config)
    settings = read(a.config.with_name("intersections.json"))
    city = None
    a.output.mkdir(exist_ok=True, parents=True)
    for case in a.cases or [*cfg["routes"], *cfg["sites"]]:
        print(case, flush=True)
        if case in cfg["routes"] or case in read(a.config.with_name("starts.json")):
            request = parked(case, cfg, a.volume, a.prior, a.config)
        else:
            city = city or City(a.volume / settings["reference"], settings)
            request = site(case, cfg, a.volume, settings, city)
        run(request, cfg, a.config, a.binary, a.output / (case + ".json"))
