#!/usr/bin/env python3
"""Audit roadside trees in survey assets and stage a Gerardus refresh."""

import argparse
import gzip
import importlib.util
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

spec = importlib.util.spec_from_file_location(
    "scene_vectors", Path(__file__).with_name("scene-vectors.py")
)
vectors = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vectors)
METHOD = "roadside-background-v1"


def tree_features(collection):
    return [
        f
        for f in collection.get("features", [])
        if f["properties"].get("layer") == "trees"
        and f["properties"].get("kind") == "tree"
    ]


def roadside_features(collection):
    return [
        f
        for f in tree_features(collection)
        if f["properties"].get("tree_method") == METHOD
    ]


def run(binary, *args):
    result = subprocess.run(
        [binary, *args], capture_output=True, text=True, timeout=1800, check=False
    )
    if result.returncode:
        message = result.stderr.strip().splitlines()
        raise RuntimeError(
            message[-1] if message else f"{args[0]} exited {result.returncode}"
        )
    return result.stdout


def level_matrix(placement):
    if placement.get("state") != "placed":
        raise ValueError("no accepted placement for levelling the background")
    matrix = placement["sensor_to_site"]["matrix"]
    if (
        len(matrix) != 4
        or any(len(row) != 4 for row in matrix)
        or not all(math.isfinite(x) for row in matrix for x in row)
        or matrix[3] != [0, 0, 0, 1]
    ):
        raise ValueError("invalid accepted placement matrix")
    return matrix[:3]


def place_point(matrix, point):
    xyzw = (*point[:3], 1.0)
    return [sum(a * b for a, b in zip(row, xyzw)) for row in matrix]


def audit_grid(binary, placement, points, scratch):
    matrix = level_matrix(placement)
    # Use the same site axes and grid origin as the store's accepted scan.
    asc = scratch / "background.asc"
    with asc.open("w") as out:
        for point in points:
            x, y, z = point[:3]
            if not all(math.isfinite(v) for v in (x, y, z)):
                raise ValueError("non-finite background return")
            level = place_point(matrix, (x, y, z))
            out.write(" ".join(f"{v:.6f}" for v in level) + "\n")
    return json.loads(run(binary, "background-trees", "--asc", str(asc)))


def nearby_published_trunks(detections, published, placement):
    """One-to-one nearest horizontal pairs within the model's 1 m carry radius."""
    matrix = level_matrix(placement)
    bases = []
    for feature in tree_features(published):
        geometry = feature["geometry"]
        if geometry.get("type") == "LineString" and geometry["coordinates"]:
            placed = [place_point(matrix, p) for p in geometry["coordinates"]]
            bases.append(min(placed, key=lambda p: p[2]))
    pairs = sorted(
        (math.dist(det["base_m"][:2], base[:2]), i, j)
        for i, det in enumerate(detections)
        for j, base in enumerate(bases)
    )
    claimed_detections, claimed_bases = set(), set()
    for distance, i, j in pairs:
        if distance > 1:
            break
        if i not in claimed_detections and j not in claimed_bases:
            claimed_detections.add(i)
            claimed_bases.add(j)
    return len(claimed_detections)


def registration(binary, data_dir, scan, l16, hint, tree_trunks=False):
    result = run(
        binary,
        "--offline",
        "--data-dir",
        str(data_dir),
        "register",
        "--scan-id",
        scan,
        "--l16",
        l16,
        f"--at={hint}",
        *(["--tree-trunks"] if tree_trunks else []),
    )
    lines = result.splitlines()
    _, registration_id, _, cell, state = lines[0].split()
    if cell != l16 + ":":
        raise RuntimeError("registration ran at a different site")
    rows = next(
        (
            line.removeprefix("tree trunk rows: ").split()
            for line in lines
            if line.startswith("tree trunk rows: ")
        ),
        [],
    )
    if tree_trunks and not rows:
        raise RuntimeError("missing trunk target inventory")
    return {"registration_id": registration_id, "state": state, "target_rows": rows}


def current_scan(l16, published_record, base):
    """Follow an accepted pose revision on the survey's immutable source scan."""
    records = vectors.grpc(
        "RegistrationService/ListRegistrationRecords", {"l16_token": l16}, base
    ).get("records", [])
    origin = next((r for r in records if r.get("recordId") == published_record), None)
    if not origin or not origin.get("scanId"):
        raise ValueError("Gerardus has no scan for the scene's published record")
    return vectors.accepted_scan(l16, scan_id=origin["scanId"], base=base)


def live_site(args, site, assets, placement, report):
    l16, title = vectors.scene_cell(site)
    published_record = placement.get("record", {}).get("record_id")
    if not l16 or not published_record:
        raise ValueError("site has no pinned accepted registration")
    model, scan, _ = current_scan(l16, published_record, args.gerardus)
    record_id = scan["recordId"]
    if scan.get("kind") != "SCAN_KIND_BACKGROUND":
        raise ValueError("pinned registration uses a scan other than a background grid")
    layers = vectors.served_layers(l16, args.gerardus) or []
    if "trees" not in layers:
        raise RuntimeError("Gerardus did not serve the tree layer")
    snapshot = vectors.site_geometry(l16, vectors.wanted_layers(layers), args.gerardus)
    trees = roadside_features(snapshot)
    if any(not f["properties"].get("row_id") for f in trees):
        raise RuntimeError("Gerardus omitted a roadside tree row ID")
    report.update(
        published_record=published_record,
        accepted_record=record_id,
        accepted_scan=scan["scanId"],
        gerardus_site_model=model["modelId"],
        gerardus_roadside_trees=len(trees),
        gerardus_trees_from_scene_scan=sum(
            scan["scanId"] in f["properties"].get("scan_ids", "").split(",")
            for f in trees
        ),
    )
    if args.stage:
        collection = vectors.build_collection(
            site, title, assets, args.gerardus, snapshot=snapshot, record_id=record_id
        )
        if collection["placement"]["model_id"] != model["modelId"]:
            raise RuntimeError("Gerardus changed during the export")
        staged_assets = args.stage / site / "assets"
        sidecar = vectors.build_placement(
            site, staged_assets, args.gerardus, vector_placement=collection["placement"]
        )
        if sidecar.get("record", {}).get("record_id") != record_id:
            raise RuntimeError("staged placement does not match the vector pose")
        path = vectors.write_collection(collection, staged_assets)
        vectors.write_placement(sidecar, staged_assets)
        with gzip.open(path, "rt") as fh:
            exported = roadside_features(json.load(fh))
        expected = {f["id"] for f in roadside_features(collection)}
        exported_ids = {f["id"] for f in exported}
        if expected != exported_ids or not exported_ids <= {f["id"] for f in trees}:
            raise RuntimeError("staged file does not match the derived tree inventory")
        report.update(staged_roadside_trees=len(exported), staged_vectors=path)
    if args.fit:
        lat, lon = (vectors.site_entry(site)["position"][key] for key in ("lat", "lon"))
        hint = f"{lat},{lon},{vectors.heading_deg(scan['pose'])}"
        report["baseline_fit"] = registration(
            args.gerardus_bin, args.fit, scan["scanId"], l16, hint
        )
        try:
            report["tree_fit"] = registration(
                args.gerardus_bin, args.fit, scan["scanId"], l16, hint, tree_trunks=True
            )
        except RuntimeError as why:
            if "no independently supported tree trunks in range" not in str(why):
                raise
            report["tree_fit"] = {"state": "no_independent_trunks", "target_rows": []}
        row_to_feature = {f["properties"]["row_id"]: f["id"] for f in trees}
        targets = report["tree_fit"]["target_rows"]
        if not set(targets) <= row_to_feature.keys():
            raise RuntimeError(
                "fit used different tree revisions from the inspected store"
            )
        report["target_trees_in_export"] = len(
            {row_to_feature[row] for row in targets}
            & (
                exported_ids
                if args.stage
                else set(report["published_roadside_tree_ids"])
            )
        )


def indexed_points(index, site, record_id):
    """Read an explicitly bound original ASC from the archive, in sensor axes."""
    entry = index.get(site)
    if entry is None:
        raise ValueError("no full-resolution background bound in --grid-index")
    if entry.get("record_id") != record_id:
        raise ValueError(
            "archived grid binding does not match the scene's accepted record"
        )
    path = (index["directory"] / entry["asc"]).resolve()
    with path.open() as fh:
        for line in fh:
            line = line.strip()
            if line and not line.startswith("#"):
                yield tuple(float(value) for value in line.split()[:3])


def inspect_site(args, site, scratch, report):
    assets = args.assets_root / site / "assets"
    background = vectors.read_background(assets / "background" / "background.json.gz")
    report["background_points"] = len(background["points"])
    report["background_voxel_m"] = background.get("voxel_metres")
    report["background_vrlog_sha256"] = background.get("source_vrlog_sha256")
    path = assets / "vectors" / "vectors.geojson.gz"
    if path.is_file():
        with gzip.open(path, "rt") as fh:
            published = json.load(fh)
    else:
        published = {}
    report["published_trees"] = len(tree_features(published))
    report["published_roadside_tree_ids"] = [
        f["id"] for f in roadside_features(published)
    ]
    with (assets / "placement.json").open() as fh:
        placement = json.load(fh)
    record_id = placement.get("record", {}).get("record_id")
    if not record_id or record_id != published.get("placement", {}).get("record_id"):
        raise ValueError(
            "no matching vectors and accepted placement to level this background"
        )
    web_grid = audit_grid(args.gerardus_bin, placement, background["points"], scratch)
    report["published_nearby_trunks"] = nearby_published_trunks(
        web_grid.pop("detections"), published, placement
    )
    report.update(web_grid)
    if args.grid_index:
        points = indexed_points(args.grid_index, site, record_id)
        archive_grid = audit_grid(args.gerardus_bin, placement, points, scratch)
        archive_grid["published_nearby_trunks"] = nearby_published_trunks(
            archive_grid.pop("detections"), published, placement
        )
        report["archive_grid"] = archive_grid
    if args.live:
        live_site(args, site, assets, placement, report)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "sites", nargs="*", help="survey IDs, default all backgrounds found"
    )
    parser.add_argument("--assets-root", type=Path, default=Path(vectors.SCENES))
    parser.add_argument("--gerardus-bin", default="gerardus")
    parser.add_argument(
        "--grid-index",
        type=Path,
        help="site-to-ASC bindings for full-resolution archive grids",
    )
    parser.add_argument(
        "--live", action="store_true", help="derive and count rows in Gerardus"
    )
    parser.add_argument("--gerardus", default=vectors.GERARDUS)
    parser.add_argument(
        "--stage", type=Path, help="write refreshed vectors to a separate local root"
    )
    parser.add_argument(
        "--fit",
        type=Path,
        help="run paired registration proposals against this local Gerardus store",
    )
    args = parser.parse_args()
    if args.grid_index:
        index_path = args.grid_index.resolve()
        with index_path.open() as fh:
            args.grid_index = json.load(fh)
        args.grid_index["directory"] = index_path.parent
    if args.stage or args.fit:
        args.live = True
    if args.stage and args.stage.resolve() == args.assets_root.resolve():
        parser.error("--stage must be separate from --assets-root")
    known = {
        p.parts[-4]
        for p in args.assets_root.glob("*/assets/background/background.json.gz")
    }
    sites = args.sites or sorted(known)
    if not sites or not set(sites) <= known:
        parser.error(
            "no survey background for "
            + (", ".join(sorted(set(sites) - known)) or str(args.assets_root))
        )
    failed = False
    with tempfile.TemporaryDirectory(prefix="survey-trees-") as path:
        for site in sites:
            report = {"site": site}
            try:
                inspect_site(args, site, Path(path), report)
                report["status"] = "ok"
            except (
                OSError,
                KeyError,
                ValueError,
                RuntimeError,
                subprocess.SubprocessError,
                vectors.NoPose,
                vectors.Unreachable,
            ) as why:
                report.update(status="incomplete", reason=str(why))
                failed = True
            print(json.dumps(report, sort_keys=True), flush=True)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
