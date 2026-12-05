#!/usr/bin/env python3
"""Capture one Gerardus crossing revision in Marina's survey review geometry."""

import argparse
import json
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2] / "public_html" / "src"
SITE = ROOT / "scenes" / "marina-broderick" / "assets"
GEOMETRY = ROOT / "js" / "marina-review-geometry.json"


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
    if len(matches) != 1:
        raise ValueError(f"{feature_id} is not a current crossing polygon")
    feature = matches[0]
    (ring,) = feature["geometry"]["coordinates"]
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise ValueError("The crossing needs a closed ring with at least three corners")
    matrix = placement["sensor_to_site"]["matrix"]
    points = [
        [
            sum(
                matrix[row][axis] * (position[row] - matrix[row][3]) for row in range(3)
            )
            for axis in range(2)
        ]
        for position in ring[:-1]
    ]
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
    return {
        **geometry,
        "crosswalks": [
            item for item in geometry["crosswalks"] if item["id"] != feature_id
        ]
        + [crossing],
    }


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("feature_id")
    cli.add_argument("label")
    cli.add_argument("--gerardus", default="http://127.0.0.1:50061")
    args = cli.parse_args()
    placement = json.loads((SITE / "placement.json").read_text())
    geometry = json.loads(GEOMETRY.read_text())
    token = placement["frames"]["site"]["l16"]
    url = f"{args.gerardus.rstrip('/')}/api/v1/sites/{token}/geojson?frame=site&layers=street_use"
    with urlopen(url, timeout=10) as response:
        collection = json.load(response)
    print(
        json.dumps(
            capture_crosswalk(
                geometry, placement, collection, args.feature_id, args.label
            ),
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
