"""Repeat the four local route solves without publishing any poses."""

import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def require_digest(path, expected):
    if digest(path) != expected:
        raise ValueError(f"Unexpected fingerprint for {path}")


def command(binary, volume, name, case, destination, terrain=None):
    export = volume / case["export"]
    require_digest(export / "run.json", case["run_sha256"])
    store = volume / "gerardus-local/slam-dev/evidence/20261130-facades"
    args = [
        binary,
        "--offline",
        "--data-dir",
        store / "store",
        "slam",
        "run",
        "--export",
        export,
        "--out",
        destination,
    ]
    if "end_parked" in case:
        anchors = store / f"{name}-anchors.json"
        if terrain:
            require_digest(anchors, terrain["anchors_sha256"][name])
            for layer in terrain["disabled_endpoints"]:
                args[4:4] = [f"--{layer}-endpoint", ""]
        args.extend(["--anchors", anchors])
    for key in ("window", "start_parked", "end_parked"):
        if key in case:
            args.extend(["--" + key.replace("_", "-"), case[key]])
    return args


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("binary", type=Path)
    parser.add_argument("volume", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--terrain", type=Path)
    parser.add_argument("routes", nargs="*")
    args = parser.parse_args()
    config = json.loads(args.config.read_text())
    terrain = json.loads(args.terrain.read_text()) if args.terrain else None
    require_digest(args.binary, config["gerardus_sha256"])
    for name in args.routes or config["passes"]:
        case = config["passes"][name]
        if shutil.disk_usage(args.volume).free < 1024**3:
            raise OSError("Less than 1 GiB remains on the evidence volume")
        destination = args.output / name
        cmd = command(
            args.binary.resolve(), args.volume, name, case, destination, terrain
        )
        args.output.mkdir(exist_ok=True)
        print(name, digest(args.config), flush=True)
        with (args.output / f"{name}.log").open("x") as log:
            subprocess.run(cmd, stdout=log, stderr=subprocess.STDOUT, check=True)
        print(name, "complete", flush=True)


if __name__ == "__main__":
    main()
