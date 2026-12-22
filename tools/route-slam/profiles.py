"""Compare depth at two heights on the same edge. No feature classification."""

import argparse
import json
from pathlib import Path

import numpy as np

from replay import digest


def differences(rows, pitch, config):
    offset = config["height_separation_m"] / pitch
    if not offset.is_integer() or offset <= 0:
        raise ValueError("Height separation must span whole cells")
    lookup = {(x, y): (depth, set(frames)) for x, y, depth, _, _, frames in rows}
    diffs = []
    for (x, y), (depth, frames) in lookup.items():
        other = lookup.get((x, y + int(offset)))
        if other and len(frames & other[1]) >= config["minimum_shared_sweeps"]:
            diffs.append(other[0] - depth)
    return diffs


def profile(summary, layer, config):
    if not layer["review_only"] or layer["review_sha256"] != summary["review_sha256"]:
        raise ValueError("Overlay and review differ")
    areas = summary["grids"][str(config["selection_grid_m"])]["patches_by_face_m2"]
    face = max(areas, key=areas.get)
    result = dict(face=face, grids={})
    for pitch in config["grid_m"]:
        g = str(pitch)
        rows = layer["faces"][face]["cells"].get(g, [])
        diff = differences(rows, pitch, config)
        result["grids"][g] = dict(
            count=len(rows),
            depth_p05_p50_p95_m=(
                np.percentile([r[2] for r in rows], [5, 50, 95]).tolist()
                if rows
                else None
            ),
            pairs=len(diff),
            upper_minus_lower_p10_p50_p90_m=(
                np.percentile(diff, [10, 50, 90]).tolist() if diff else None
            ),
        )
    return result


def plot(name, layer, key, config, destination, limit):
    import matplotlib.pyplot as plt
    from matplotlib.colors import LinearSegmentedColormap

    edge = layer["faces"][key]
    length = np.linalg.norm(np.diff(edge["ends"], axis=0))
    low, high = layer["height_m"]
    colours = LinearSegmentedColormap.from_list(
        "depth", ["#084a75", "#51b2bf", "#fbf5cc", "#ed9744", "#ab3a21"]
    )
    colours.set_bad("#e1e6eb")
    fig, axes = plt.subplots(len(config["grid_m"]), 1, sharex=True, figsize=(12, 6.8))
    fig.subplots_adjust(left=0.083, right=0.97, bottom=0.235, top=0.81, hspace=0.55)
    for ax, pitch in zip(axes, config["grid_m"], strict=True):
        cells = np.full(
            (int((high - low) / pitch), int(np.ceil(length / pitch))), np.nan
        )
        for u, v, depth, *_ in edge["cells"].get(str(pitch), []):
            cells[v, u] = depth
        im = ax.imshow(
            cells,
            origin="lower",
            interpolation="nearest",
            extent=(0, cells.shape[1] * pitch, low, high),
            vmin=-limit,
            vmax=limit,
            aspect="auto",
            cmap=colours,
        )
        ax.set(xlim=(0, length), yticks=range(low, high + 1))
        ax.set_title(f"{pitch*100:g} cm grid", loc="left", weight="bold", fontsize=10)
        ax.spines[:].set_visible(False)
        ax.tick_params(length=0, pad=5)
    axes[-1].set_xlabel("Distance along edge (m)")
    fig.supylabel("Height above mapped ground (m)", x=0.022, fontsize=11)
    fig.text(
        0.083,
        0.92,
        f"{name.title()}   /   Wall depth by height",
        fontsize=19,
        weight="bold",
        color="#123643",
    )
    fig.text(
        0.083,
        0.873,
        f"Review only    •    Edge {key}    •    Highest supported area at 25 cm    •    Grey means insufficient support",
        fontsize=10,
    )
    bar = fig.colorbar(
        im,
        cax=fig.add_axes([0.25, 0.104, 0.55, 0.02]),
        orientation="horizontal",
        ticks=np.linspace(-limit, limit, 5),
    )
    bar.set_label("Median offset from mapped edge (m)    /    positive to the left")
    bar.outline.set_visible(False)
    with destination.open("xb") as handle:
        fig.savefig(handle, format="png", dpi=145)
    plt.close(fig)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("recipe", type=Path)
    p.add_argument("criteria", type=Path)
    p.add_argument("study", type=Path)
    args = p.parse_args()
    config = json.loads(args.recipe.read_text())
    summary = json.loads((args.study / "mapped.json").read_text())
    if digest(args.criteria) != summary["config_sha256"] or not summary["review_only"]:
        raise ValueError("Wrong study settings")
    limit = json.loads(args.criteria.read_text())["wall_tolerance_m"]
    reports = {}
    out = args.study / "profiles"
    out.mkdir()
    for name, data in summary["passes"].items():
        layer = json.loads((args.study / "overlay" / (name + ".json")).read_text())
        reports[name] = profile(data, layer, config)
        plot(name, layer, reports[name]["face"], config, out / (name + ".png"), limit)
    with (out / "profiles.json").open("x") as f:
        json.dump(
            dict(review_only=True, config_sha256=digest(args.recipe), passes=reports),
            f,
            indent=2,
            allow_nan=False,
        )


if __name__ == "__main__":
    main()
