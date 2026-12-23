"""Re-query every station for candidate repeats and known recording endpoints."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from junctions import read
from links import archived, raised, surfaces
from replay import digest
from station_fit import refine, retrieve
from station_search import load, peaks, spectrum, sweep


def accepted(row, cfg):
    return (
        row["support"] >= cfg["min_support"]
        and row["cells"] >= cfg["min_shared_cells"]
        and row["cross"] >= cfg["min_cross"]
        and row["train"] >= cfg["min_ratio"] * row["rival"]
    )


def decide(fits, refs, cfg):
    if not fits:
        return dict(passed=False)
    best = max(fits, key=lambda r: r["train"])
    ref = refs[best["ref"]][0]
    rival = max(
        (r["support"] for r in fits if refs[r["ref"]][0]["site"] != ref["site"]),
        default=None,
    )
    ok = (
        accepted(best, cfg)
        and rival is not None
        and best["support"] >= cfg["min_ratio"] * rival
    )
    return dict(
        best, site=ref["site"], label=ref["label"], other=rival, passed=bool(ok)
    )


def verifier(refs, links, cfg):
    targets = [surfaces(q) for _, (q, _, _) in refs]
    spectra = [spectrum(q, cfg, [0]) for _, (q, _, _) in refs]

    def test(pool, cloud, seeds=None):
        view = raised(cloud, links)
        if not view or len(view[0]) < 2 * links["min_points"]:
            return dict(passed=False)
        q, b, h = view
        if seeds is None:
            seeds = peaks(q, spectra, cfg)
        p = np.random.default_rng(links["seed"]).permutation(q)

        def fit(r):
            return refine(
                p[::2][: links["train_max"]], p[1::2], targets[r], seeds[r], links, cfg
            )

        all_fits = [
            dict(f, ref=i) for i, f in enumerate(pool.map(fit, range(len(refs)))) if f
        ]
        result = decide(all_fits, refs, cfg)
        print(
            result.get("label"),
            result.get("support"),
            result.get("other"),
            result["passed"],
            flush=True,
        )
        return dict(result, b=b.tolist(), h=h, alternatives=all_fits)

    return test


def verify(config, volume, cache, review, folder):
    cfg, links, d, motion, refs = load(config, volume, cache, review)
    candidates = retrieve(folder, config, refs)
    rows = read(folder / "refined.json")
    indices = set()
    times = d["times"][d["saved"]]
    for row in rows:
        if row["support"] >= cfg["min_support"]:
            indices.update(
                map(
                    int,
                    np.flatnonzero(
                        np.abs(times - times[row["j"]]) <= cfg["confirm_window_s"]
                    ),
                )
            )
    test = verifier(refs, links, cfg)
    report = dict(
        search=digest(folder / "search.json"),
        refined=digest(folder / "refined.json"),
        drive=[],
        controls={},
    )
    with ThreadPoolExecutor(max_workers=4) as pool:
        for j in sorted(indices):
            print("sweep", j, flush=True)
            report["drive"].append(dict(test(pool, sweep(d, j), candidates[j]), j=j))
        for name, cloud, info in archived(
            volume,
            read(config.with_name("intersections.json")),
            read(config.with_name("facade-passes.json")),
        ):
            print(name, flush=True)
            report["controls"][name] = dict(test(pool, cloud), source=info)
    with (folder / "verification.json").open("x") as f:
        json.dump(report, f, allow_nan=False)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for k in ("config", "volume", "cache", "review", "output"):
        p.add_argument(k, type=Path)
    a = p.parse_args()
    verify(a.config, a.volume, a.cache, a.review, a.output)
