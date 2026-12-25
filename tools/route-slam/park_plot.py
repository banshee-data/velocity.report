"""Draw the conditional road comparison and check nearby station coverage."""

import argparse
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from junctions import apply, densify, read, xy
from replay import digest, require_digest


def street_distance(lines, stations):
    keep = np.linalg.norm(lines[:, 0] - lines[:, 1], axis=1) > 0.1
    return cKDTree(densify(lines[keep], 0.5)[0]).query(stations)[0].min()


def figure(config, review, folder, search, output):
    from matplotlib import pyplot as plt
    from matplotlib.collections import LineCollection
    from matplotlib.lines import Line2D
    from matplotlib import patheffects as effects

    check = read(folder / "check.json")
    require_digest(config, check["recipe"])
    cfg = read(config)
    require_digest(review, cfg["review_sha256"])
    a = np.asarray(read(review)["legs"][cfg["leg"] - 1]["samples"])
    sites = [r for r in read(search)["stations"] if r["state"] in (4, 5)]
    coords = xy(
        [[s["lon"], s["lat"]] for s in sites],
        read(config.with_name("intersections.json"))["origin"],
    )
    print("Station catalogue", digest(search))
    with np.load(folder / "context.npz") as z:
        roads = z["segments"]
        sunset = roads[z["names"] == cfg["roads"][1]]
        paths = [z[k] for k in ("jfk", "chain", "mlk")]
    for line in paths:
        print(
            "Nearest placed station (m)",
            street_distance(np.stack((line[:-1], line[1:]), axis=1), coords),
        )
    print("Sunset Blvd (entire street)", street_distance(sunset, coords))
    dark, blue, orange, green = "#122d45", "#1664be", "#cf4d1b", "#00776b"
    fig = plt.figure(figsize=(13.6, 9), facecolor="white")

    def text(x, y, label, size=11, c=dark, weight="normal", ha="left"):
        fig.text(x, y, label, fontsize=size, color=c, weight=weight, ha=ha, va="center")

    def rule(x, x2, y):
        fig.add_artist(
            Line2D([x, x2], [y, y], color="#d6dfe2", lw=1, transform=fig.transFigure)
        )

    text(0.045, 0.944, "JFK Drive to Sunset Boulevard", 23, weight="bold")
    text(
        0.045,
        0.899,
        "Angled LiDAR run   /   Leg 3   /   Conditional road alignment",
        12,
        green,
    )
    ax = fig.add_axes([0.04, 0.087, 0.48, 0.771], facecolor="#f3f6f7")
    ax.set_xlim(-6870, -3920)
    ax.set_ylim(-5910, -2280)
    ax.set_aspect("equal")
    ax.set_xticks([])
    ax.set_yticks([])
    for spine in ax.spines.values():
        spine.set_visible(False)
    ax.add_collection(LineCollection(roads, color="#d0dadf", linewidths=1))
    ax.add_collection(LineCollection(sunset, color=green, linewidths=2.8))
    for line in paths:
        ax.plot(*line.T, color=green, lw=4, solid_capstyle="round")
    for key, side, c, style in [
        ("forward", a[:, :4], orange, "-"),
        ("reverse", a[:, 4:], blue, "--"),
    ]:
        placed = apply(
            side[side[:, 0] >= 1000 * cfg["turn_s"][0], 1:3], check[key]["pose"]
        )
        ax.plot(*placed.T, lw=1.9, color=c, ls=style)

    def label(x, y, s, align="left", size=10):
        ax.text(
            x,
            y,
            s,
            ha=align,
            va="center",
            fontsize=size,
            weight="bold",
            color=dark,
            path_effects=[effects.withStroke(foreground="#f3f6f7", linewidth=4)],
        )

    label(-5040, -2450, "JFK Drive", "center", 12)
    label(-6290, -3130, "Chain of\nLakes Dr", "right")
    label(-5700, -3180, "MLK Jr Drive")
    label(-5550, -4500, "Sunset Blvd", size=12)
    label(-6630, -2520, "N", "center", 11)
    ax.annotate(
        "",
        (-6630, -2300),
        (-6630, -2450),
        arrowprops=dict(arrowstyle="-|>", color=dark),
    )
    ax.plot([-4760, -4260], [-5700, -5700], lw=2.3, color=dark)
    label(-4510, -5580, "500 m", "center", 9)
    for i, (p, offset) in enumerate(
        zip(
            [r[0] for r in paths] + [paths[-1][-1]],
            [(115, 115), (-130, 110), (-120, -140), (155, -130)],
            strict=True,
        )
    ):
        ax.plot(*p, "o", color=dark, ms=5)
        x, y = p + offset
        ax.text(
            x,
            y,
            str(i + 1),
            ha="center",
            va="center",
            fontsize=9,
            color="white",
            weight="bold",
            bbox=dict(boxstyle="circle,pad=0.28", facecolor=dark, edgecolor="white"),
        )
    x = 0.545
    for j, (name, c, style) in enumerate(
        [("Map", green, "-"), ("Forward", orange, "-"), ("Reverse", blue, "--")]
    ):
        left = x + j * 0.136
        fig.add_artist(
            Line2D(
                [left, left + 0.030],
                [0.84, 0.84],
                color=c,
                lw=2.7,
                ls=style,
                transform=fig.transFigure,
            )
        )
        text(left + 0.037, 0.84, name, 11)
    text(x, 0.766, "Distance between turns", 16, weight="bold")
    for col, name in zip(
        [0.547, 0.755, 0.850, 0.949],
        ["Section", "Map", "Forward", "Reverse"],
        strict=True,
    ):
        text(
            col,
            0.716,
            name,
            10,
            green,
            "bold",
            "left" if name == "Section" else "right",
        )
    for i, name in enumerate(
        [
            "1–2   JFK west",
            "2–3   Chain south",
            "3–4   MLK east",
            "4–end   Sunset south",
        ]
    ):
        y = 0.662 - i * 0.062
        rule(x, 0.95, y + 0.032)
        text(x, y, name, 10.5)
        text(
            0.755,
            y,
            f"{check['lengths_m'][i]:,.0f} m" if i < 3 else "—",
            10.5,
            ha="right",
        )
        for col, key in [(0.850, "forward"), (0.949, "reverse")]:
            text(col, y, f"{check[key]['travel_m'][i]:,.0f} m", 10.5, ha="right")
    text(x, 0.401, "Only the two connecting streets set the position and", 11)
    text(x, 0.373, "heading. The two LiDAR paths diverge farther away.", 11)
    text(x, 0.306, "Median distance to the mapped road", 14, weight="bold")
    text(x, 0.266, "Samples 25–250 m from the connecting turns", 10, green)
    for i, name in enumerate(cfg["roads"]):
        y = 0.217 - 0.052 * i
        f, r = [
            check[k]["roads"][name]["near"]["median_m"] for k in ("forward", "reverse")
        ]
        text(x, y, ["JFK Drive", "Sunset Boulevard"][i], 11)
        text(0.832, y, f"{f:.1f} m", 12, orange, "bold", "right")
        text(0.95, y, f"{r:.1f} m", 12, blue, "bold", "right")
    text(
        x,
        0.102,
        "The recording ends on a straight. Its exact endpoint is unknown.",
        9.5,
    )
    rule(0.045, 0.95, 0.065)
    text(
        0.045,
        0.036,
        "Source   /   Pandar40P, 10 December 2026 UTC     •     City and County of San Francisco street and park centrelines via Gerardus     •     Review only",
        9,
        "#516373",
    )
    with output.open("xb") as f:
        fig.savefig(f, format="png", dpi=120)
    plt.close(fig)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("config", "review", "folder", "search", "output"):
        p.add_argument(key, type=Path)
    a = p.parse_args()
    figure(a.config, a.review, a.folder, a.search, a.output)
