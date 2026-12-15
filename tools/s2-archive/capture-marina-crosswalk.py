#!/usr/bin/env python3
"""Capture one Gerardus crossing revision in Marina's survey review geometry."""

import argparse
import json
import subprocess
import sys
from math import isfinite
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen
from uuid import uuid4

from crosswalk_pattern import (
    PAINT_TAG,
    PATTERN_TAG,
    check_footprint,
    historical_outline,
    pattern_strokes,
)

ROOT = Path(__file__).resolve().parents[2] / "public_html" / "src"
SITE = ROOT / "scenes" / "marina-broderick" / "assets"
GEOMETRY = ROOT / "js" / "marina-review-geometry.js"
MODULE_START = "export default JSON.parse(String.raw`"
MODULE_END = "`);"
SCORING_TAG = "velocity_report_scoring_outline_v1"
SCORING_FRAME = "sensor_xy_m"
SURFACE = "FEATURE_KIND_SURFACE"
DISPLAY_PAINT_PLACES = 3


def to_sensor(matrix, position):
    return [
        sum(matrix[row][axis] * (position[row] - matrix[row][3]) for row in range(3))
        for axis in range(3)
    ]


def valid_stripes(stripes, columns):
    if not isinstance(stripes, list) or any(
        not isinstance(stripe, list)
        or len(stripe) != columns
        or not all(type(value) in (int, float) and isfinite(value) for value in stripe)
        or stripe[-1] <= 0
        or stripe[: columns // 2] == stripe[columns // 2 : -1]
        for stripe in stripes
    ):
        raise ValueError("Invalid crosswalk stripe coordinates or width")
    return stripes


def export_paint(matrix, tags, *, places=6):
    if PATTERN_TAG in tags:
        stripes = pattern_strokes(json.loads(tags[PATTERN_TAG]))
    elif PAINT_TAG in tags:
        stripes = valid_stripes(json.loads(tags[PAINT_TAG]), 7)
    else:
        return None
    return [
        [
            *[round(value, places) for value in to_sensor(matrix, stripe[:3])[:2]],
            *[round(value, places) for value in to_sensor(matrix, stripe[3:6])[:2]],
            stripe[6],
        ]
        for stripe in stripes
    ]


def matching_outline(points, outline):
    return len(points) == len(outline) and all(
        abs(x - px) < 0.001 and abs(y - py) < 0.001
        for (x, y), (px, py, *_) in zip(points, outline)
    )


def export_outline(matrix, ring, tags):
    if PATTERN_TAG in tags:
        ring = historical_outline(json.loads(tags[PATTERN_TAG])) or ring
    return [to_sensor(matrix, position)[:2] for position in ring]


def save_paint(matrix, crossing, feature):
    """Place the edited sensor XY on the plane of the ground-draped crossing."""
    xyz = feature["xyz"]
    corners = [to_sensor(matrix, xyz[i : i + 3]) for i in range(0, len(xyz), 3)]
    x0, y0, z0 = corners[0]
    offsets = [(x - x0, y - y0, z - z0) for x, y, z in corners[1:]]
    a, b = max(
        ((a, b) for i, a in enumerate(offsets) for b in offsets[i + 1 :]),
        key=lambda pair: abs(pair[0][0] * pair[1][1] - pair[0][1] * pair[1][0]),
    )
    det = a[0] * b[1] - a[1] * b[0]
    if abs(det) < 1e-6:
        raise ValueError("Crossing has no usable ground plane")
    dzdx = (a[2] * b[1] - a[1] * b[2]) / det
    dzdy = (a[0] * b[2] - a[2] * b[0]) / det

    def to_site(x, y):
        sensor = (x, y, z0 + dzdx * (x - x0) + dzdy * (y - y0))
        return [
            round(sum(v * p for v, p in zip(row, sensor)) + row[3], 8)
            for row in matrix[:3]
        ]

    tags = {**feature["tags"], "name": crossing["label"]}
    if "paint" in crossing:
        stripes = valid_stripes(crossing["paint"], 5)
        edited = [
            [*[round(v, DISPLAY_PAINT_PLACES) for v in stripe[:4]], stripe[4]]
            for stripe in stripes
        ]
        if edited != export_paint(matrix, tags, places=DISPLAY_PAINT_PLACES):
            tags.pop(PATTERN_TAG, None)
            tags[PAINT_TAG] = json.dumps(
                [
                    [*to_site(*stripe[:2]), *to_site(*stripe[2:4]), stripe[4]]
                    for stripe in stripes
                ],
                separators=(",", ":"),
            )
    points = crossing["points"]
    if len(points) < 3 or any(
        len(point) != 2 or not all(map(isfinite, point)) for point in points
    ):
        raise ValueError("Invalid crosswalk outline")
    pattern = (
        json.loads(feature["tags"][PATTERN_TAG])
        if PATTERN_TAG in feature["tags"]
        else None
    )
    historical = historical_outline(pattern) if pattern is not None else None
    unchanged_ring = matching_outline(points, corners) or (
        historical is not None
        and matching_outline(points, [to_sensor(matrix, point) for point in historical])
    )
    if not unchanged_ring:
        ring = [to_site(*point) for point in points]
        if pattern is not None and PATTERN_TAG in tags:
            check_footprint(pattern_strokes(pattern), ring, tolerance_m=0.02)
            if historical is not None:
                del pattern["historical_replay"]["outline_enu"]
                tags[PATTERN_TAG] = json.dumps(pattern, separators=(",", ":"))
        xyz = [value for point in ring for value in point]
    return {
        "featureId": feature["featureId"],
        "kind": SURFACE,
        "closed": True,
        "xyz": xyz,
        "tags": tags,
    }


def scoring_payload(geometry):
    """The score is bound to sensor XY and the accepted recording placement."""
    points = geometry["scoring"]
    if (
        not isinstance(points, list)
        or len(points) < 3
        or any(
            not isinstance(point, list)
            or len(point) != 2
            or not all(type(n) in (int, float) and isfinite(n) for n in point)
            for point in points
        )
        or len({tuple(point) for point in points}) != len(points)
    ):
        raise ValueError("Invalid scoring outline")
    edges = list(zip(points, points[1:] + points[:1]))
    area = sum(a[0] * b[1] - a[1] * b[0] for a, b in edges)

    def cross(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def intersects(a, b, c, d):
        boxes_overlap = all(
            max(min(a[i], b[i]), min(c[i], d[i]))
            <= min(max(a[i], b[i]), max(c[i], d[i]))
            for i in (0, 1)
        )
        return (
            boxes_overlap
            and cross(a, b, c) * cross(a, b, d) <= 0
            and cross(c, d, a) * cross(c, d, b) <= 0
        )

    if abs(area) < 1e-6 or any(
        intersects(a, b, c, d)
        for i, (a, b) in enumerate(edges)
        for j, (c, d) in enumerate(edges[i + 2 :], start=i + 2)
        if i != 0 or j != len(edges) - 1
    ):
        raise ValueError("Scoring outline must be a simple polygon")
    return {
        "frame": SCORING_FRAME,
        "placement": geometry["placement"],
        "points": points,
        "curves": geometry["scoring_source"]["curves"],
    }


def capture_scoring(geometry, tags, feature_id):
    if SCORING_TAG not in tags:
        return geometry
    saved = json.loads(tags[SCORING_TAG])
    if saved["frame"] != SCORING_FRAME or saved["placement"] != geometry["placement"]:
        raise ValueError("Gerardus scoring outline has a different frame or placement")
    geometry = {
        **geometry,
        "scoring": saved["points"],
        "scoring_source": {"feature_id": feature_id, "curves": saved["curves"]},
    }
    scoring_payload(geometry)
    return geometry


def capture_crosswalk(geometry, placement, collection, feature_id, label):
    """Keep scoring and other crossings. Apply the recording's inverse pose."""
    if (
        collection.get("frame") != "site"
        or collection.get("l16_token") != placement["frames"]["site"]["l16"]
        or geometry["placement"] != placement["record"]["record_id"]
    ):
        raise ValueError(
            "Gerardus, the review geometry and placement must describe Marina"
        )
    matches = [
        feature
        for feature in collection["features"]
        if feature["id"] == feature_id
        and feature["properties"].get("surface") == "crossing"
        and feature["geometry"]["type"] == "Polygon"
    ]
    if not matches and not any(f["id"] == feature_id for f in collection["features"]):
        return {
            **geometry,
            "crosswalks": [
                row for row in geometry["crosswalks"] if row["id"] != feature_id
            ],
        }
    if len(matches) != 1:
        raise ValueError(f"{feature_id} is not a current crossing polygon")
    feature = matches[0]
    (ring,) = feature["geometry"]["coordinates"]
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise ValueError("The crossing needs a closed ring with at least three corners")
    matrix = placement["sensor_to_site"]["matrix"]
    points = export_outline(matrix, ring[:-1], feature["properties"])
    existing = next(
        (item for item in geometry["crosswalks"] if item["id"] == feature_id), {}
    )
    crossing = {
        **existing,
        "id": feature_id,
        "source_row": feature["properties"]["row_id"],
        "label": label,
        "points": points,
    }
    crossing.pop("paint", None)
    paint = export_paint(matrix, feature["properties"])
    if paint is not None:
        crossing["paint"] = paint
    geometry = capture_scoring(geometry, feature["properties"], feature_id)
    return {
        **geometry,
        "crosswalks": [
            item for item in geometry["crosswalks"] if item["id"] != feature_id
        ]
        + [crossing],
    }


def apply_review(geometry, placement, server, author, *, scoring_only=False):
    """Update the downloaded draft's checked revisions through Gerardus."""
    target = urlsplit(server)
    if target.scheme != "http" or target.hostname not in (
        "localhost",
        "127.0.0.1",
        "::1",
    ):
        raise ValueError("--apply expects a local Gerardus endpoint")
    if (
        geometry["site"] != "marina-broderick"
        or geometry["placement"] != placement["record"]["record_id"]
    ):
        raise ValueError("The downloaded geometry does not match Marina's placement")
    token = placement["frames"]["site"]["l16"]
    matrix = placement["sensor_to_site"]["matrix"]

    def rpc(method, body):
        return json.loads(
            subprocess.check_output(
                [
                    "grpcurl",
                    "-max-time",
                    "20",
                    "-plaintext",
                    "-d",
                    "@",
                    target.netloc,
                    f"gerardus.align.v1alpha1.SiteService/{method}",
                ],
                input=json.dumps({"l16Token": token, **body}),
                text=True,
            )
        )

    features = {f["featureId"]: f for f in rpc("ListStreetUse", {}).get("features", [])}
    scoring_source = geometry.get("scoring_source")
    anchor = scoring_source["feature_id"] if scoring_source else None
    if (scoring_only or anchor) and not any(
        crossing["id"] == anchor for crossing in geometry["crosswalks"]
    ):
        raise ValueError("The scoring outline must identify its Gerardus crossing")
    scoring = scoring_payload(geometry) if anchor else None
    edits = []
    seen = set()
    for crossing in geometry["crosswalks"]:
        key = crossing["id"]
        feature = features.get(key)
        if key in seen or not feature or feature["tags"].get("surface") != "crossing":
            raise ValueError(f"{key} must identify one saved crossing")
        seen.add(key)
        revision = crossing["source_row"]
        if feature["rowId"] != revision:
            raise ValueError(
                f"{key} changed in Gerardus. Capture the current revision before editing."
            )
        if scoring_only:
            updated = {k: feature[k] for k in ("featureId", "kind", "closed", "xyz")}
            updated["tags"] = feature["tags"].copy()
        else:
            updated = save_paint(matrix, crossing, feature)
        if key == anchor:
            updated["tags"][SCORING_TAG] = json.dumps(scoring, separators=(",", ":"))
        if updated["xyz"] != feature["xyz"] or updated["tags"] != feature["tags"]:
            edits.append({"expectedRowId": revision, "upsert": updated})
    if edits:
        response = rpc(
            "EditStreetUse",
            {
                "author": author,
                "note": (
                    "Reviewed Marina scoring outline"
                    if scoring_only
                    else "Reviewed Marina crossing outlines and paint"
                ),
                "requestId": str(uuid4()),
                "edits": edits,
            },
        )
        for problem in response.get("problems", []):
            print(problem, file=sys.stderr)
        features = {f["featureId"]: f for f in response["features"]}
    for crossing in geometry["crosswalks"]:
        feature = features[crossing["id"]]
        xyz = feature["xyz"]
        crossing["source_row"] = feature["rowId"]
        if scoring_only:
            continue
        ring = [xyz[i : i + 3] for i in range(0, len(xyz), 3)]
        crossing["points"] = export_outline(matrix, ring, feature["tags"])
        crossing.pop("paint", None)
        paint = export_paint(matrix, feature["tags"])
        if paint is not None:
            crossing["paint"] = paint
    if anchor:
        tags = features[anchor]["tags"]
        if SCORING_TAG not in tags:
            raise ValueError("Gerardus did not return the saved scoring outline")
        geometry = capture_scoring(geometry, tags, anchor)
    return geometry


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("feature_id", nargs="?")
    cli.add_argument("label", nargs="?")
    cli.add_argument("--gerardus", default="http://127.0.0.1:50061")
    cli.add_argument(
        "--apply", type=Path, help="save a downloaded draft to local Gerardus"
    )
    cli.add_argument(
        "--scoring-only", action="store_true", help="write the scoring metadata only"
    )
    cli.add_argument("--author", help="Gerardus author for --apply")
    cli.add_argument(
        "--module", action="store_true", help="emit the browser module instead of JSON"
    )
    args = cli.parse_args()
    placement = json.loads((SITE / "placement.json").read_text())

    def output(geometry):
        data = json.dumps(geometry, indent=2)
        if args.module:
            data = data.replace("`", r"\u0060").replace("$", r"\u0024")
            data = MODULE_START + data + MODULE_END
        print(data)

    if args.apply:
        if not args.author or args.feature_id or args.label:
            cli.error("use --apply DRAFT --author NAME without positional arguments")
        draft = json.loads(args.apply.read_text())
        output(
            apply_review(
                draft,
                placement,
                args.gerardus,
                args.author,
                scoring_only=args.scoring_only,
            )
        )
        return
    if args.scoring_only:
        cli.error("--scoring-only requires --apply")
    if not args.feature_id or not args.label:
        cli.error("supply feature_id and label to capture a crossing")
    module = GEOMETRY.read_text().strip()
    if not module.startswith(MODULE_START) or not module.endswith(MODULE_END):
        raise ValueError("Expected the Marina browser geometry module")
    geometry = json.loads(module[len(MODULE_START) : -len(MODULE_END)])
    token = placement["frames"]["site"]["l16"]
    url = f"{args.gerardus.rstrip('/')}/api/v1/sites/{token}/geojson?frame=site&layers=street_use"
    with urlopen(url, timeout=10) as response:
        collection = json.load(response)
    output(
        capture_crosswalk(geometry, placement, collection, args.feature_id, args.label)
    )


if __name__ == "__main__":
    main()
