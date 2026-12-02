#!/usr/bin/env python3
"""Write public lane overlays from a verified survey overlay batch."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

SCENES = Path(__file__).resolve().parents[2] / "public_html/src/scenes"
PROPERTY_KEYS = (
    "layer",
    "kind",
    "evidence_status",
    "source_ids",
    "lane_type",
    "width_m",
    "bound",
    "bearing_deg",
    "street",
)


def digest(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


def public_overlay(staged, assets, receipt):
    """Keep only the approved geometry and its playback and source metadata."""
    base_file = assets / "vectors/vectors.geojson.gz"
    base = base_file.read_bytes()
    if digest(base) != receipt["source_vectors_sha256"]:
        raise ValueError(f"{assets}: public vector fingerprint changed")
    if digest(staged) != receipt["staged_vectors_sha256"]:
        raise ValueError(f"{assets}: staged vector fingerprint changed")
    vectors = json.loads(gzip.decompress(base))
    approved = json.loads(gzip.decompress(staged))
    review = approved["reviewed_travel_lanes"]
    site = approved["site"]
    if vectors["site"] != site or receipt["site"] != site:
        raise ValueError(f"{assets}: overlay belongs to another site")
    if vectors["placement"] != approved["placement"]:
        raise ValueError(f"{site}: reviewed and public placements disagree")

    part_keys = set()
    for part in sorted(assets.glob("part-[0-9][0-9][0-9]")):
        header = json.loads((part / "header.json").read_bytes())
        if header["site"] != site:
            raise ValueError(f"{part}: recording belongs to another site")
        part_keys.add((header["source_vrlog_sha256"], header["start_ns"]))
    features = []
    for feature in review["features"]:
        properties = feature["properties"]
        if (properties["layer"], properties["kind"], properties["source_ids"]) != (
            "street_use",
            "travel_lane",
            ["operator"],
        ):
            raise ValueError(
                f"{site}: overlay contains a feature outside operator-reviewed travel lanes"
            )
        features.append(
            {
                "type": "Feature",
                "id": feature["id"],
                "properties": {
                    key: properties[key] for key in PROPERTY_KEYS if key in properties
                },
                "geometry": feature["geometry"],
            }
        )
    feature_ids = {feature["id"] for feature in features}
    scoped_ids = set()
    for scope in review["scopes"]:
        if (
            scope["source_vrlog_sha256"],
            scope["part_start_ns"],
        ) not in part_keys or int(scope["start_ns"]) >= int(scope["end_ns"]):
            raise ValueError(f"{site}: reviewed scope does not fit the recording")
        scoped_ids.update(scope["feature_ids"])
    if (
        scoped_ids != feature_ids
        or len(features) != len(feature_ids)
        or len(features) != receipt["approved_lanes"]
        or len(review["scopes"]) != receipt["rendered_groups"]
    ):
        raise ValueError(f"{site}: overlay coverage differs from the verified receipt")
    return {
        "type": "FeatureCollection",
        "site": site,
        "coordinate_frame": approved["coordinate_frame"],
        "units": approved["units"],
        "coordinate_rounding_m": approved["coordinate_rounding_m"],
        "placement": approved["placement"],
        "sources": [
            {
                "id": "operator",
                "kind": "operator",
                "name": "Travel lanes inferred from project surveys and approved by the operator in Gerardus",
                "terms": "Approved for use in the public velocity.report surveys. A separate dataset licence has yet to be declared.",
            }
        ],
        "reviewed_travel_lanes": {**review, "features": features},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "batch",
        type=Path,
        help="verified overlay batch with scoped-scenes and scoped-renderer-receipt.json",
    )
    parser.add_argument("--scenes", type=Path, default=SCENES)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    receipt = json.loads((args.batch / "scoped-renderer-receipt.json").read_bytes())
    details = receipt["details"]
    sites = {entry["site"] for entry in details}
    if len(sites) != len(details) or len(sites) != receipt["sites"]:
        raise ValueError("Receipt contains missing or repeated sites")
    outputs = {}
    for entry in details:
        site = entry["site"]
        if not site or Path(site).name != site or site == "..":
            raise ValueError(f"Invalid site {site!r}")
        assets = args.scenes / site / "assets"
        staged = (
            args.batch / "scoped-scenes" / site / "assets/vectors/vectors.geojson.gz"
        )
        overlay = public_overlay(staged.read_bytes(), assets, entry)
        outputs[assets / "vectors/reviewed-lanes.json"] = (
            json.dumps(overlay, ensure_ascii=False, separators=(",", ":")) + "\n"
        ).encode()
    for path, data in outputs.items():
        if args.check:
            if not path.is_file() or path.read_bytes() != data:
                raise ValueError(f"{path}: review overlay needs to be regenerated")
        else:
            path.write_bytes(data)
    print(
        f"{len(outputs)} survey overlays, {receipt['approved_lanes']} corridors, {receipt['rendered_groups']} windows"
    )


if __name__ == "__main__":
    main()
