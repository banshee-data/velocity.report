"""Retry the full Lombard bridge and the exact stored Marina rooftop point block."""

import argparse
import json
import os
import subprocess
from pathlib import Path

from native import parked, read, run
from replay import digest, require_digest


def compare_start(recipe, volume, prior, binary, output):
    """Hold the original handover settings fixed on the corrected Lombard window."""
    config = recipe.with_name("native.json")
    cfg = read(config)
    receipt = read(output / "lombard.json")
    bridge = read(output / "lombard/bridge.json")
    if (
        receipt["config_sha256"] != digest(recipe)
        or receipt["results"][-1]["run"] != bridge["bridge_run_id"]
        or receipt["replay"] != read(recipe)["lombard"]
    ):
        raise ValueError("Unexpected recovery run")
    req = parked("lombard-start", cfg, volume, prior, config)
    if bridge["run_sha256"] != digest(req["export"] / "run.json"):
        raise ValueError("Different Lombard export")
    req["inputs"].pop(str(req["poses"]))
    poses = output / "lombard/odometry.json"
    req["inputs"][str(poses)] = digest(poses)
    req.update(
        poses=poses,
        interval=receipt["replay"]["start"],
        recovery_sha256=digest(recipe),
        bridge_sha256=digest(output / "lombard/bridge.json"),
    )
    run(req, cfg, config, binary, output / "lombard-start.json")


def recover(recipe, volume, prior, binary, output, name):
    params = read(recipe)[name]
    config = recipe.with_name("native.json")
    cfg = read(config)
    output.mkdir(exist_ok=True, parents=True)

    def end(which):
        return parked(name + "-" + which, cfg, volume, prior, config)

    if name == "marina":
        req = end("end")
        sha = params["point_block_sha256"]
        cloud = volume / cfg["september_bundle"] / "store/blobs/sha256" / sha[:2] / sha
        require_digest(cloud, sha)
        if req["token"] != params["token"]:
            raise ValueError("Inconsistent site")
        req.update(
            accumulated=cloud,
            registration=params["registration"],
            point_block_sha256=sha,
        )
        run(req, params, recipe, binary, output / "marina.json")
        return
    a, b = end("start"), end("end")
    request = dict(
        replay=params,
        anchors=a["anchors"],
        export=a["export"],
        output=output / "lombard",
        review_only=True,
        config_sha256=digest(recipe),
        runner_sha256=digest(binary),
    )
    for record in [a, b]:
        request[record["scan_id"]] = record
        bundle = record["bundle"]
        require_digest(
            bundle / "aerial.bin",
            read(bundle / "aerial.json")["sha256"].removeprefix("sha256:"),
        )
        record["ground_sha256"] = digest(bundle / "ground.bin")
    env = {k: v for k, v in os.environ.items() if not k.startswith("GERARDUS_")}
    env["RAYON_NUM_THREADS"] = "3"
    answer = subprocess.run(
        [binary],
        input=json.dumps(request, default=str, allow_nan=False),
        stdout=subprocess.PIPE,
        text=True,
        env=env,
        check=True,
    )
    request["results"] = [json.loads(line) for line in answer.stdout.splitlines()]
    with (output / "lombard.json").open("x") as f:
        json.dump(request, f, default=str, indent=2, allow_nan=False)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "binary", "volume", "prior", "output"):
        p.add_argument(key, type=Path)
    p.add_argument("route", choices=["lombard", "marina", "compare-start"])
    a = p.parse_args()
    if a.route == "compare-start":
        compare_start(a.config, a.volume, a.prior, a.binary, a.output)
    else:
        recover(a.config, a.volume, a.prior, a.binary, a.output, a.route)
