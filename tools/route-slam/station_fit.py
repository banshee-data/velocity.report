"""Refine shortlisted sweep-to-station registrations in six degrees of freedom."""

import argparse
import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

from junctions import read
from links import align, raised, surfaces
from replay import require_digest
from station_search import inputs, load, sweep


def shortlist(scores, times, sites, cfg):
    """Search both ways so a less common station is not hidden by a busy site."""
    choices = defaultdict(set)
    for j, row in enumerate(scores):
        seen = set()
        for r in np.argsort(-row):
            if row[r] <= 0 or len(seen) >= cfg["per_view"]:
                break
            if sites[r] not in seen:
                seen.add(sites[r])
                choices[j].add(int(r))
    for r, row in enumerate(scores.T):
        keep = []
        for j in np.argsort(-row):
            if row[j] <= 0 or len(keep) >= cfg["per_station"]:
                break
            if all(abs(times[j] - t) >= cfg["min_separation_s"] for t in keep):
                keep.append(times[j])
                choices[int(j)].add(r)
    return choices


def refine(train, test, target, seeds, links, cfg):
    fits = []
    for seed in seeds:
        v = align(train, target, seed[1:], links)
        if v is not None:
            fits.append(v)
    if not fits:
        return None
    fits.sort(key=lambda v: -v[0])
    score, r, t = fits[0]
    rivals = [
        s
        for s, m, v in fits[1:]
        if np.linalg.norm(t - v) > 1
        or Rotation.from_matrix(m @ r.T).magnitude() > np.radians(4)
    ]
    tree, normals, ok = target
    x = test @ r.T + t
    dist, index = tree.query(x)
    close = dist < cfg["support_m"]
    cells = np.unique(np.floor(x[close, :2]), axis=0)
    good = normals[index[close & ok[index]], :2]
    energy = np.linalg.eigvalsh(good.T @ good)
    return dict(
        train=float(score),
        support=float(close.mean()),
        cells=len(cells),
        cross=float(energy[0] / max(energy.sum(), 1e-9)),
        rival=float(max(rivals, default=0)),
        r=r.tolist(),
        t=t.tolist(),
    )


def refine_all(cfg, links, d, refs, hits):
    choices = shortlist(
        hits[:, :, 0, 0], d["times"][d["saved"]], [m["site"] for m, _ in refs], cfg
    )
    targets = [surfaces(view[0]) for _, view in refs]
    print("Refining", sum(map(len, choices.values())), "pairs", flush=True)

    def visit(j):
        view = raised(sweep(d, j), links)
        if view is None or len(view[0]) < links["min_points"] * 2:
            return []
        q, b, h = view
        p = np.random.default_rng(links["seed"]).permutation(q)
        results = []
        for r in sorted(choices[j]):
            fit = refine(
                p[::2][: links["train_max"]],
                p[1::2],
                targets[r],
                hits[j, r],
                links,
                cfg,
            )
            if fit:
                results.append(dict(fit, j=j, ref=r, b=b.tolist(), h=h))
        return results

    with ThreadPoolExecutor(max_workers=4) as pool:
        for rows in pool.map(visit, sorted(choices)):
            yield rows


def retrieve(folder, config, refs):
    receipt = read(folder / "search.json")
    results = receipt.pop("results")
    if receipt != inputs(config, refs):
        raise ValueError("Station set or recipe changed since retrieval")
    path = folder / "candidates.npz"
    require_digest(path, results)
    with np.load(path) as z:
        return z["hits"]


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for k in ("config", "volume", "cache", "review", "output"):
        p.add_argument(k, type=Path)
    a = p.parse_args()
    params, link, data, _, stations = load(a.config, a.volume, a.cache, a.review)
    candidates = retrieve(a.output, a.config, stations)
    groups = []
    for count, group in enumerate(refine_all(params, link, data, stations, candidates)):
        groups.extend(group)
        if count % 100 == 0:
            print(count, flush=True)
        for row in group:
            if row["support"] >= params["min_support"]:
                print(
                    row["j"],
                    stations[row["ref"]][0]["label"],
                    round(row["support"], 3),
                    row["cells"],
                    round(row["cross"], 2),
                    flush=True,
                )
    with (a.output / "refined.json").open("x") as f:
        json.dump(groups, f, allow_nan=False)
