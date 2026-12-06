#!/usr/bin/env python3
"""Build the small survey map vector from DataSF 3psu-pn9h GeoJSON.

Fetch active segments with classcode in (1,2,3), selecting cnn,classcode,line
and ordering by cnn. Pass the response file and output path as arguments.
"""

import json
import math
import sys
from pathlib import Path

SOURCE = "https://data.sf.gov/d/3psu-pn9h"


def simplify(line):
    """Keep the ends and changes in direction of at least ten metres."""
    ax, ay = line[0]
    bx, by = line[-1]
    dx, dy = (bx - ax) * 87980, (by - ay) * 110574
    length = dx * dx + dy * dy
    distance, split = 0, 0
    for i, (x, y) in enumerate(line[1:-1], 1):
        px, py = (x - ax) * 87980, (y - ay) * 110574
        t = min(1, max(0, (px * dx + py * dy) / length)) if length else 0
        error = math.hypot(px - t * dx, py - t * dy)
        if error > distance:
            distance, split = error, i
    if distance <= 10:
        return [line[0], line[-1]]
    return simplify(line[: split + 1])[:-1] + simplify(line[split:])


def arterials(data):
    lines = []
    for feature in data["features"]:
        if str(feature["properties"]["classcode"]) not in {"1", "2", "3"}:
            continue
        geo = feature["geometry"]
        if not geo:
            continue
        parts = (
            geo["coordinates"]
            if geo["type"] == "MultiLineString"
            else [geo["coordinates"]]
        )
        for line in parts:
            if len(line) < 2:
                continue
            rounded = [tuple(round(v, 5) for v in p[:2]) for p in simplify(line)]
            unique = [p for i, p in enumerate(rounded) if not i or p != rounded[i - 1]]
            if len(unique) >= 2:
                lines.append(unique)
    if not lines:
        raise ValueError("No arterial geometry in the input")
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "source": SOURCE,
                    "licence": "PDDL-1.0",
                    "classes": [1, 2, 3],
                },
                "geometry": {"type": "MultiLineString", "coordinates": lines},
            }
        ],
    }


if __name__ == "__main__":
    source, output = map(Path, sys.argv[1:])
    output.write_text(
        json.dumps(arterials(json.loads(source.read_text())), separators=(",", ":"))
        + "\n"
    )
