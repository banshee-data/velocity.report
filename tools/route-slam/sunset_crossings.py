"""Match observed side openings to crossings on the proposed park route."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from corridors import local_roads, street_records
from junctions import read, xy
from park_check import chain, distance
from replay import digest, require_digest


def nodes(data, origin):
    """Keep the original geographic point for the browser and local metres for association."""
    result = {}
    for segment in data.values():
        for ring in segment["lines"]:
            if len(ring) < 2:
                continue
            for lon, lat in (ring[0], ring[-1]):
                key = (round(lon, 6), round(lat, 6))
                point = result.setdefault(key, dict(lon=lon, lat=lat, names=set()))
                point["names"].add(segment["streetname"])
    junctions = [v for v in result.values() if len(v["names"]) >= 2]
    if not junctions:
        raise ValueError("No street intersections")
    coords = xy([[v["lon"], v["lat"]] for v in junctions], origin)
    return [dict(v, p=p) for v, p in zip(junctions, coords, strict=True)]


def lookup(junctions, a, b):
    matches = [v for v in junctions if {a, b} <= v["names"]]
    if len(matches) != 1:
        raise ValueError(f"Expected one {a} / {b} crossing, found {len(matches)}")
    return matches[0]


def label(name):
    if name in ("JOHN F KENNEDY DR", "MARTIN LUTHER KING JR DR"):
        return "JFK" if name.startswith("JOHN") else "MLK"
    short = name.rsplit(" ", 1)[0].lstrip("0")
    return (
        short.lower() if short[0].isdigit() else short.title().replace(" Of ", " of ")
    )


def section(junctions, definition, times, travel, gate, turn_names):
    road, first, last, lo, hi = definition
    start = lookup(junctions, road, first)["p"]
    end = lookup(junctions, road, last)["p"]
    delta = end - start
    length = np.linalg.norm(delta)
    u = delta / length
    base, limit = np.interp([lo, hi], times, travel)
    for node in junctions:
        if road not in node["names"]:
            continue
        q = node["p"] - start
        along = q @ u
        # Off-axis branches of a divided street are not main-line crossings.
        if along <= 0.1 or along > length + 0.1 or np.linalg.norm(q - along * u) > gate:
            continue
        predict = base + along
        if predict > limit + gate:
            continue
        if last in node["names"] and frozenset([road, last]) in turn_names:
            continue  # A turn is already a control.
        other = last if last in node["names"] else sorted(node["names"] - {road})[0]
        yield dict(node=node, road=road, other=other, expected=predict)


def associate(targets, hits, gate):
    """Require mutual nearest neighbours. A missed opening supplies no observation."""
    if not targets or not hits:
        return {}
    delta = np.abs(
        np.subtract.outer(
            [r["expected"] for r in targets], [h["travel_m"] for h in hits]
        )
    )
    return {
        i: hits[j]
        for i, j in enumerate(delta.argmin(axis=1))
        if delta[i, j] <= gate and delta[:, j].argmin() == i
    }


def crossing(node, a, b, ms, group, source, check, **details):
    return dict(
        lat=node["lat"],
        lon=node["lon"],
        ms=int(ms),
        label=f"{label(a)} × {label(b)}",
        group=group,
        source=source,
        checkOnly=check,
        **details,
    )


def match(cfg, park, junctions, roads, samples, hits):
    times = samples[:, 0] / 1000
    travel = distance(samples[:, 1:3])

    def time_at(sec):
        if not times[0] <= sec <= times[-1]:
            raise ValueError("Turn outside leg")
        return samples[np.argmin(abs(times - sec)), 0]

    anchors = []
    for sec, a, b in cfg["turns"]:
        anchors.append(
            crossing(
                lookup(junctions, a, b), a, b, time_at(sec), "approach", "turn", False
            )
        )
    path = chain(roads, park["jfk"] + park["chain"] + park["mlk"])
    links = [chain(roads, park[k]) for k in ("jfk", "chain", "mlk")]
    names = [
        "TRANSVERSE DR",
        park["roads"][0],
        "CHAIN OF LAKES DR",
        "MARTIN LUTHER KING JR DR",
        park["roads"][1],
    ]
    for i, (sec, p) in enumerate(
        zip(park["turn_s"], [v[0] for v in links] + [path[-1]], strict=True)
    ):
        a, b = names[i : i + 2]
        node = lookup(junctions, a, b)
        if np.linalg.norm(node["p"] - p) > 1:
            raise ValueError("Park crossing changed")
        anchors.append(crossing(node, a, b, time_at(sec), "park", "turn", False))
    turn_names = {frozenset([a, b]) for _, a, b in cfg["turns"]}
    targets = [
        v
        for line in cfg["sections"]
        for v in section(junctions, line, times, travel, cfg["max_gap_m"], turn_names)
    ]
    qualified = [
        h
        for h in hits
        if min(h["left"], h["rays"] - h["left"]) >= cfg.get("min_each_side", 0)
    ]
    joined = associate(targets, qualified, cfg["max_gap_m"])
    missed = []
    for i, target in enumerate(targets):
        road, other = target["road"], target["other"]
        sunset = road == park["roads"][1]
        node = target["node"]
        if i not in joined:
            missed.append(
                dict(
                    label=f"{label(road)} × {label(other)}",
                    lat=node["lat"],
                    lon=node["lon"],
                )
            )
            continue
        hit = joined[i]
        ms = samples[np.argmin(abs(travel - hit["travel_m"])), 0]
        check = not sunset or other not in cfg["sunset_anchors"]
        anchors.append(
            crossing(
                node,
                road,
                other,
                ms,
                "sunset" if sunset else "approach",
                "opening",
                check,
                sweeps=hit["sweeps"],
                rays=hit["rays"],
                left=hit["left"],
                offset_m=round(hit["travel_m"] - target["expected"], 2),
            )
        )
    anchors.sort(key=lambda v: v["ms"])
    if len({v["ms"] for v in anchors}) != len(anchors):
        raise ValueError("Duplicate sweep")
    return anchors, missed


def context(data, roads, anchors, origin, buffer, park):
    # Include actual local street linework, also at the unmatched crossings.
    pts = xy([[v["lon"], v["lat"]] for v in anchors], origin)
    tree = cKDTree(
        np.vstack([pts, chain(roads, park["jfk"] + park["chain"] + park["mlk"])])
    )
    lines = []
    for key, (_, rings) in roads.items():
        geo = [r for r in data[key]["lines"] if len(r) >= 2]
        for ring, line in zip(rings, geo, strict=True):
            if tree.query(ring)[0].min() <= buffer:
                lines.append([[round(lat, 7), round(lon, 7)] for lon, lat in line])
    return lines


def verify(m, ref, obs, expected, current):
    # Bind the original station packet to its stripped, frozen trajectory.
    original = {k: v for k, v in ref.items() if k != "station_review"}
    source = hashlib.sha256(
        json.dumps(original, separators=(",", ":"), allow_nan=False).encode()
    ).hexdigest()
    if source != expected or obs["review"] not in (source, current):
        raise ValueError("Opening evidence from another review")
    for key in (
        "captures",
        "normal",
        "size_bytes",
        "angles",
        "firetime",
        "config_sha256",
        "vertical_sha256",
        "road_sha256",
        "start_ns",
        "end_ns",
        "accepted",
    ):
        if m[key] != ref[key]:
            raise ValueError(f"Replay input changed: {key}")
    for key in ("format", "motion_clock", "elapsed_ns", "parts", "pandar_timing"):
        if m.get(key) != ref.get(key):
            raise ValueError(f"Replay input changed: {key}")
    # Openings and station deskew depend only on forward poses, the two
    # sweep clocks and the road normal. Keep the fresh reverse path for drift.
    for old, new in zip(ref["legs"], m["legs"], strict=True):
        if not np.array_equal(
            np.asarray(old["samples"])[:, :5], np.asarray(new["samples"])[:, :5]
        ):
            raise ValueError("Forward poses or sweep times changed")


def build(config, volume, network, review, reference, openings, output):
    cfg = read(config)
    park = config.with_name("park-check.json")
    params = read(park)
    city = read(config.with_name("intersections.json"))
    require_digest(network, cfg["park_review_sha256"])
    data, hashes = street_records(
        volume / city["reference"] / "streets/l13", cfg["layers"]
    )
    if hashes != read(network)["files"]:
        raise ValueError("Street data changed")
    m = read(review)
    ref = read(reference)
    obs = read(openings)
    recipes = [
        config.with_name("crossing-" + suffix + ".json") for suffix in ("rays", "deep")
    ]
    if not any(
        digest(r) == obs["recipe"] and read(r)["leg"] == params["leg"] for r in recipes
    ):
        raise ValueError("Unrecognised opening recipe")
    verify(m, ref, obs, params["review_sha256"], digest(review))
    origin = city["origin"]
    roads = local_roads(data, origin)
    anchors, missed = match(
        cfg,
        params,
        nodes(data, origin),
        roads,
        np.asarray(m["legs"][params["leg"] - 1]["samples"]),
        obs["openings"],
    )
    m["station_review"] = ref["station_review"]
    m["crossing_review"] = dict(
        leg=params["leg"],
        recipe=digest(config),
        park=digest(park),
        openings=digest(openings),
        anchors=anchors,
        missed=missed,
        lines=context(
            data, roads, anchors + missed, origin, cfg["road_buffer_m"], params
        ),
    )
    with output.open("x") as f:
        json.dump(m, f, separators=(",", ":"), allow_nan=False)
    for v in anchors:
        print(
            v["ms"],
            v["label"],
            "check" if v["checkOnly"] else "anchor",
            v.get("sweeps", "turn"),
            v.get("offset_m", ""),
        )
    print("Unmatched:", [v["label"] for v in missed])
    print(digest(output))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in (
        "config",
        "volume",
        "network",
        "review",
        "reference",
        "openings",
        "output",
    ):
        parser.add_argument(key, type=Path)
    build(**vars(parser.parse_args()))
