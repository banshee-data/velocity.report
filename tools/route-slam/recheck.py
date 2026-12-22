"""Repeat one frozen aerial setting per location on two other stationary sweeps."""

import argparse
from pathlib import Path
from native import read, run, stationary
from replay import digest


def repeat(recipe, binary, root):
    cfg = read(recipe)
    output = root / "recheck"
    output.mkdir(exist_ok=True)
    for name, folder, arm in cfg["trials"]:
        candidate = root / folder / (name + ".json")
        first = read(candidate)
        if not first["review_only"] or first["config_sha256"] != digest(
            recipe.with_name("native.json")
        ):
            raise ValueError("Unknown reference fit")
        for i, fraction in enumerate(cfg["fractions"]):
            path = Path(first["source"])
            cloud, sha = stationary(path, fraction)
            if sha == first["slice_sha256"]:
                raise ValueError("Repeated reference slice")
            req = dict(
                bundle=Path(first["bundle"]),
                source=path,
                epoch=first["epoch"],
                token=first["token"],
                ll=first["ll"],
                slice_sha256=sha,
                initial_sha256=digest(candidate),
                xyz=cloud.tolist(),
            )
            run(
                req,
                dict(direct={arm: first["direct"][arm]}),
                recipe,
                binary,
                output / f"{name}-{folder}-{i}.json",
            )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "binary", "root"):
        p.add_argument(key, type=Path)
    a = p.parse_args()
    repeat(a.config, a.binary, a.root)
