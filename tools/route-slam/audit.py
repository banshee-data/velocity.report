"""Count intersection evidence without treating a repeat visit as another site."""

import argparse
from collections import Counter
import csv
from pathlib import Path

import numpy as np

from junctions import read
from replay import digest, require_digest


def screened(arms, cfg):
    """Require two passing wall grids, then both sets of shifted kerb controls."""
    if not all(arms.get(k, {}).get("passed") for k in ("medium", "fine")):
        return False, False
    m, f = arms["medium"], arms["fine"]
    delta = np.subtract(m["pose"], f["pose"])
    if (
        np.linalg.norm(delta[:2]) > cfg["pose_agreement_m"]
        or abs((delta[2] + 180) % 360 - 180) > cfg["yaw_agreement_deg"]
    ):
        return False, False
    return True, all(
        x and len(x) == 5 and x[0] > max(x[1:]) for x in (m["kerb"], f["kerb"])
    )


def summary(rows, cfg):
    arms = list(cfg["arm"])
    support = Counter()
    nodes = set()
    matches = []
    for row in rows:
        nodes.add(row["node"])
        support.update(k for k, a in row["arms"].items() if a["passed"])
        wall, kerb = screened(row["arms"], cfg)
        support.update(
            dict(
                visits=1,
                attempted=int(bool(row["arms"])),
                wall=int(wall),
                kerb=int(kerb),
            )
        )
        if kerb:
            matches.append((row["node"], round(row["t_s"]), "/".join(row["streets"])))
    return (
        [support[k] for k in ("visits", "attempted", *arms, "wall", "kerb")],
        len(nodes),
        matches,
    )


def ecef(origin, xyz):
    """Convert a Gerardus site at ellipsoid height zero to Earth-centred metres."""
    lat, lon = np.radians(origin)
    c, s = np.cos(lat), np.sin(lat)
    u, v = np.cos(lon), np.sin(lon)
    e = 1 - (1 - 1 / 298.257222101) ** 2
    n = 6378137 / np.sqrt(1 - e * s * s)
    axes = np.array([[-v, u, 0], [-s * u, -s * v, c], [c * u, c * v, s]])
    return n * np.array([c * u, c * v, (1 - e) * s]) + np.array(xyz) @ axes


def broadway(config, root, prior):
    route = "broadway"
    native = read(config.with_name("native.json"))
    observer = prior / route / "odometry.json"
    require_digest(observer, native["odometry"][route])
    poses = read(observer)["samples"]
    sites = read(config)["routes"][route]
    positions = []
    shifts = []
    for end, name in zip(("start", "end"), sites, strict=True):
        link = read(root / "links" / f"{route}-{end}.json")
        if not link["passed"] or link["winner"] != name:
            raise ValueError("No matching stationary endpoint")
        fit = link["fits"][name]
        ref = link["references"][name]
        shift = (
            np.array(fit["rotation"])[:, 2] * link["height"]
            + fit["translation"]
            - [0, 0, ref["height"]]
        )
        shifts.append(np.linalg.norm(shift))
        item = read(root / "native" / (name + ".json"))
        if item["slice_sha256"] != ref["slices"][0]:
            raise ValueError("Station sweep changed")
        (candidate,) = [r["direct"] for r in item["results"] if r["arm"] == "base"]
        if not candidate["candidate"]:
            raise ValueError("Direct aerial check did not pass")
        positions.append(ecef(candidate["origin"], candidate["best"]["xyz"]))
    print(
        "Broadway site chord",
        np.linalg.norm(positions[1] - positions[0]),
        "local chord",
        np.linalg.norm(np.subtract(poses[0]["p_m"], poses[-1]["p_m"])),
        "scanner offsets",
        shifts,
    )


def chart(groups, cfg, destination):
    from matplotlib import pyplot as plt

    fig, axes = plt.subplots(len(groups), 1, figsize=(12, 9.4), squeeze=False)
    axes = axes[:, 0]
    fig.subplots_adjust(left=0.20, bottom=0.12, top=0.84, right=0.96, hspace=0.34)
    fig.text(
        0.04,
        0.94,
        "Which intersection fits survived a second check?",
        size=18,
        weight="bold",
    )
    fig.text(
        0.04,
        0.895,
        "Each mark is one visit, in capture order. Height shows the share of test points within 50 cm of a wall.\n"
        "Crosses above the plot indicate visits without a fine-grid score.",
        size=11,
    )
    labels = [
        "Wall check failed",
        "Both wall grids agreed",
        "Also beat all kerb shifts",
    ]
    hues = ["#9aafbb", "#2663a0", "#008257"]
    for ax, (key, rows) in zip(axes, groups.items(), strict=True):
        scored = [
            i
            for i, row in enumerate(rows)
            if row["arms"].get("fine", {}).get("held") is not None
        ]
        for j, label in enumerate(labels):
            ids = [i for i in scored if sum(screened(rows[i]["arms"], cfg)) == j]
            ax.scatter(
                np.array(ids) + 1,
                [rows[i]["arms"]["fine"]["held"] * 100 for i in ids],
                s=52,
                c=hues[j],
                label=label,
                marker=["o", "s", "D"][j],
                edgecolors="white",
                linewidths=0.65,
                zorder=3,
            )
        # Missing scores have no position on the percentage scale. Put them
        # just above it in axis-relative coordinates, retaining visit indices.
        unscored = [i for i in range(len(rows)) if i not in scored]
        ax.scatter(
            np.array(unscored) + 1,
            np.full(len(unscored), 1.04),
            transform=ax.get_xaxis_transform(),
            clip_on=False,
            s=44,
            c="#64747c",
            marker="x",
            label="Unattempted / no fine-grid score",
            linewidths=1.3,
            zorder=3,
        )
        ax.set_xlim(0.5, max(map(len, groups.values())) + 0.5)
        ax.set_ylim(0, 100)
        ax.set_yticks([0, 50, 100], ["0", "50", "100%"])
        ax.tick_params(length=0, labelsize=8)
        ax.set_xticks(np.arange(1, max(map(len, groups.values())) + 1))
        ax.grid(axis="y", color="#d9e1e5", lw=0.7)
        ax.spines[:].set_visible(False)
        ax.text(
            -0.085,
            0.5,
            {
                "scott-california": "Scott to California",
                "to-polk": "To Polk",
                "after-california": "After California",
                "preceding": "Tilted departure",
            }.get(key, key.replace("-", " ").capitalize()),
            ha="right",
            va="center",
            weight="bold",
            transform=ax.transAxes,
        )
        if ax != axes[-1]:
            ax.tick_params(labelbottom=False)
    axes[-1].set_xlabel("Visit number within source")
    handles, legend_labels = axes[-1].get_legend_handles_labels()
    fig.legend(handles, legend_labels, loc="lower center", ncol=4, frameon=False)
    with destination.open("xb") as f:
        fig.savefig(f, format="png", dpi=160)
    plt.close(fig)


def visit_table(groups, cfg, destination):
    """Index the chart by source and visit. Keep all failed searches visible."""
    fields = [
        "source",
        "visit",
        "node",
        "streets",
        "t_s",
        "approach_m",
        "train_n",
        "test_n",
        "low_n",
        "two_grids",
        "kerb_control",
    ]
    scores = ["passed", "held", "separation", "east_m", "north_m", "yaw_deg"]
    with destination.open("x", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(fields + [arm + "_" + k for arm in cfg["arm"] for k in scores])
        for name, rows in groups.items():
            for i, row in enumerate(rows, 1):
                values = [
                    name,
                    i,
                    row["node"],
                    " / ".join(row["streets"]),
                    *[row[k] for k in fields[4:9]],
                    *screened(row["arms"], cfg),
                ]
                for arm in cfg["arm"]:
                    score = row["arms"].get(arm, {})
                    values.extend([score.get(k) for k in scores[:3]])
                    values.extend(score.get("pose", [None] * 3))
                writer.writerow(values)


def report(config, root, plot=None, table=None):
    cfg = read(config)
    located = config.with_name("located.json")
    fillmore = config.with_name("fillmore.json")
    all_rows = []
    groups = {}
    for directory, recipe, cases in [
        ("crossings", config, cfg["routes"]),
        ("located", located, read(located)["endpoints"]),
        ("located", fillmore, read(fillmore)["endpoints"]),
    ]:
        for case in cases:
            data = read(root / directory / (case + ".json"))
            if not data.get("review_only") or data["config_sha256"] != digest(recipe):
                raise ValueError("Unexpected campaign " + case)
            rows = data["visits"]
            print(case, *summary(rows, cfg))
            all_rows.extend(rows)
            groups[case] = rows
    if plot:
        chart(groups, cfg, plot)
    if table:
        visit_table(groups, cfg, table)
    print("combined", *summary(all_rows, cfg))
    for k in cfg["arm"]:
        fits = [row["arms"][k] for row in all_rows if k in row["arms"]]
        print(
            k,
            len(fits),
            np.median([v["before"] for v in fits]),
            np.median([v["held"] for v in fits]),
        )
    for name in cfg["routes"]:
        print(
            name,
            [
                (end, read(root / "links" / (name + "-" + end + ".json"))["passed"])
                for end in ("start", "end")
            ],
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("config", type=Path)
    p.add_argument("root", type=Path)
    p.add_argument("--terrain", type=Path)
    p.add_argument("--chart", type=Path)
    p.add_argument("--table", type=Path)
    a = p.parse_args()
    report(a.config, a.root, a.chart, a.table)
    if a.terrain:
        broadway(a.config, a.root, a.terrain)
