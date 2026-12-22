"""Compare local sampling choices without changing the discovery planes."""

import argparse
import json
from pathlib import Path

import numpy as np


def paired(wide, close):
    """Subset by pose index, requiring identical centres and axes in the same solve."""
    if (wide["source_sha256"], wide["config_sha256"]) != (
        close["source_sha256"],
        close["config_sha256"],
    ):
        raise ValueError("Different pose archives or wall criteria")
    pairs = []
    for a, b in zip(wide["windows"], close["windows"], strict=True):
        if a["status"] != "scored" or b["status"] != "scored":
            continue
        if (
            a["pose_indices"][2] != b["pose_indices"][2]
            or a["centre_m"] != b["centre_m"]
            or a["axes"] != b["axes"]
        ):
            raise ValueError("Different discovery targets")
        pairs.append((a, b))
    return pairs


def totals(windows, key, pitches, phase=False):
    values = np.zeros(len(pitches))
    for window in windows:
        scores = window["scores"][key]
        for i, pitch in enumerate(pitches):
            cell = scores[pitch]
            values[i] += (
                cell["phase"]["intersection_m2"] if phase else cell.get("patch_m2", 0)
            )
    return values


def chart(wide, close, path):
    import matplotlib.pyplot as plt

    pairs = paired(wide, close)
    if not pairs:
        raise ValueError("No matched windows")
    left, right = zip(*pairs, strict=True)
    windows = [w for w in close["windows"] if w["status"] == "scored"]
    pitches = sorted(windows[0]["scores"]["0/1"], key=float, reverse=True)
    panels = [
        (
            "Sweep spacing",
            f"{len(pairs)} matched strips   /   full density",
            "Every 4 spins",
            totals(right, "0/1", pitches),
            "Every 20 spins",
            totals(left, "0/1", pitches),
        ),
        (
            "Block density",
            f"{len(windows)} strips   /   4-spin interval",
            "All blocks",
            totals(windows, "0/1", pitches),
            "Every fourth",
            totals(windows, "0/4", pitches),
        ),
        (
            "Grid placement",
            f"{len(windows)} strips   /   full density",
            "Original grid",
            totals(windows, "0/1", pitches),
            "All four origins",
            totals(windows, "0/1", pitches, phase=True),
        ),
    ]
    ink, muted, teal, blue = "#123643", "#50626b", "#006e63", "#566fb1"
    fig, axes = plt.subplots(1, 3, figsize=(12.8, 6.7))
    fig.subplots_adjust(left=0.102, right=0.98, bottom=0.137, top=0.693, wspace=0.19)
    fig.text(
        0.035,
        0.918,
        "Angled drive   /   Repeat support by grid size",
        color=ink,
        weight="bold",
        fontsize=20,
    )
    fig.text(
        0.035,
        0.864,
        "Last December recording     •     3–6 m above fitted road     •     Patch area in m²     •     Local observations only",
        color=muted,
        fontsize=11,
    )
    for column, (ax, panel) in enumerate(zip(axes, panels, strict=True)):
        title, caption, label, a, other, b = panel
        ax.set_axis_off()
        ax.set_ylim(len(pitches) - 0.5, -0.5)
        ax.set_xlim(0, max(a.max(), b.max(), 1) * 1.38)
        ax.text(
            0,
            1.165,
            title,
            transform=ax.transAxes,
            fontsize=13,
            weight="bold",
            color=ink,
        )
        ax.text(0, 1.10, caption, transform=ax.transAxes, fontsize=10, color=muted)
        ax.text(
            0, 1.025, "■  " + label, transform=ax.transAxes, color=teal, fontsize=10
        )
        ax.text(
            0.49, 1.025, "■  " + other, transform=ax.transAxes, color=blue, fontsize=10
        )
        for i, g in enumerate(pitches):
            ax.axhline(i - 0.49, color="#e2e8eb", lw=1)
            if column == 0:
                ax.annotate(
                    f"{float(g)*100:g} cm",
                    (0, i),
                    xytext=(-12, 0),
                    textcoords="offset points",
                    va="center",
                    ha="right",
                    color=ink,
                    weight="bold",
                    fontsize=10,
                )
            for v, y, colour in [(a[i], i - 0.165, teal), (b[i], i + 0.165, blue)]:
                ax.barh(y, v, height=0.21, color=colour)
                ax.annotate(
                    f"{v:,.3f}".rstrip("0").rstrip("."),
                    (v, y),
                    xytext=(5, 0),
                    textcoords="offset points",
                    va="center",
                    color=colour,
                    fontsize=9.5,
                )
        print(title, a, b)
    fig.text(
        0.035,
        0.067,
        "Each bar sums supported cells across strips. Strips may overlap. The left panel uses only targets that passed at both intervals.",
        fontsize=10,
        color=muted,
    )
    fig.text(
        0.035,
        0.031,
        "Grid placement compares one origin with the area shared after half-cell shifts along and up the wall. Each panel has its own scale.",
        fontsize=10,
        color=muted,
    )
    with path.open("xb") as dest:
        fig.savefig(dest, format="png", dpi=140)
    plt.close(fig)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wide", type=Path)
    parser.add_argument("phase", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    chart(
        json.loads(args.wide.read_text()),
        json.loads(args.phase.read_text()),
        args.output,
    )
