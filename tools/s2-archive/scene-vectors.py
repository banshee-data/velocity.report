#!/usr/bin/env python3
"""Put Gerardus's site geometry into a scene, in the scene's own sensor frame.

A scene's points, boxes and background are in the sensor's frame: origin at
the sensor, Z up, X and Y the sensor's own axes. Gerardus serves a site's
geometry in its site frame (x east, y north, z NAVD88 height, origin the
centre of the site's S2 L16 cell) and places a sensor in that frame with an
accepted pose,

    p_site = R * p_sensor + t

so a feature goes into the scene by the inverse, p_sensor = R^T (p_site - t).
The scene keeps its frame, and nothing georeferenced is added to its vectors.

Only a site whose scan has a pose an operator accepted gets vectors. The
eye-read position the site index holds is metres and degrees out (pose0001),
so geometry placed by it would draw a kerb beside the kerb the sensor saw and
present a guess as a measurement. A scene without an accepted pose plays as
it did. Before writing, the pose is checked against the scene's own settled
background: the walls and kerbs must lie closer to its points at the pose
than at the pose moved 2 m or turned 5 degrees. A pose for another sensor
placement fails that check and nothing is written.

Usage, with Gerardus serving on its default port:

    python3 tools/s2-archive/scene-vectors.py --check-lane-sources
    python3 tools/s2-archive/scene-vectors.py columbus-broadway
    python3 tools/s2-archive/scene-vectors.py --status       # which sites can have vectors
    python3 tools/s2-archive/scene-vectors.py --placement    # only assets/placement.json
    python3 tools/s2-archive/scene-vectors.py marina-broderick --crosswalks-only

publish-scenes.py calls the same export for each scene it builds
(SCENE_VECTORS=auto, the default), so a rebuilt scene carries vectors where
the site has an accepted pose.

Beside it, every scene gets assets/placement.json (THE PLACEMENT SIDECAR
below): the accepted pose in full and the scene's transform into the city
frame of Gerardus's city tiles, which is the only georeferenced file a scene
has. The vectors stay in the sensor frame.

What is written: assets/vectors/vectors.geojson.gz, a GeoJSON
FeatureCollection whose coordinates are metres in the scene's sensor frame,
rounded to 0.01 m by default. A footprint can specify a finer storage step
in its own coordinate_rounding_m. The frame is local, as stated by `crs`. Its members
carry the context a copied file needs (docs/geometry-priors-data-purpose.md):
each source and its terms, the pose and how it was checked, and per feature
its layer, kind, evidence status, source and Gerardus state. Features keep
geometry and the heights needed to draw them and nothing else: no names,
addresses, building use, materials or roof types. OpenStreetMap layers are
never asked for.

Settings:

  GERARDUS_URL=http://127.0.0.1:50061
      Gerardus's HTTP and gRPC port. The geometry comes over HTTP; the pose
      and the sources over gRPC, through grpcurl and the vendored
      proto/gerardus/align/v1alpha1/align.proto.
  GRPCURL=grpcurl
      The grpcurl binary, when it is not on PATH.
  SCENE_VECTORS_RADIUS_M=90
      Features with no vertex within this distance of the sensor are left
      out. Ground cells are clipped to the same radius.
"""

import argparse
import gzip
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zlib
from datetime import datetime, timezone
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import city_frame  # noqa: E402  (beside this file; loaded by path elsewhere)
import crosswalk_pattern  # noqa: E402

REPO = os.path.dirname(os.path.dirname(HERE))
SCENES = os.path.join(REPO, "public_html", "src", "scenes")
SCENES_DATA = os.path.join(REPO, "public_html", "src", "_data", "scenes.json")
PROTO_DIR = os.path.join(REPO, "proto", "gerardus", "align", "v1alpha1")
GERARDUS = os.environ.get("GERARDUS_URL", "http://127.0.0.1:50061").rstrip("/")
RADIUS_M = float(os.environ.get("SCENE_VECTORS_RADIUS_M", "90"))
VERSION = 4
BUILDING_LAYERS = {"footprints", "box_walls", "wall_surfaces", "roof_planes"}
ROUNDING_M = 0.01
OUT_DIR = "vectors"
OUT_FILE = "vectors.geojson.gz"

# How each layer is known, and where it comes from when Gerardus's own
# `source` property does not say. Observed: fitted to returns that cover it,
# the scans or 3DEP's. Inferred: carried past the returns, as a wall raised to
# a roofline or a tree's crown sized from a default. Source data: a third
# party's vectors as published. The order is the order the player draws.
LAYERS = {
    "city_streets": ("source_data", ("datasf-streets",)),
    "footprints": ("source_data", ("datasf-footprints",)),
    "observed": ("observed", ("scans",)),
    "wall_planes": ("observed", ("scans",)),
    "box_walls": ("inferred", ("datasf-footprints", "3dep")),
    "wall_surfaces": ("inferred", ("datasf-footprints", "3dep")),
    "roof_planes": ("observed", ("3dep",)),
    "trees": ("inferred", ("scans",)),
    # Travel lanes the operator marked in the street painter, many approved
    # from Gerardus's proposals from the lane field: the lanes velocity.report's
    # lane snapshot copies, with each lane's limit as signed. Only travel lanes
    # are kept; parking spaces, driveways and surfaces stay in Gerardus.
    "street_use": ("inferred", ("operator",)),
    "lane_proposals": ("inferred", ("lane_field",)),
}
# What a travel lane keeps: its type and width, its direction of travel by
# bound and name, and its limit as signed with its source and effective
# dates. The author, edit time and proposal ids are left out.
LANE_PROPERTIES = (
    "lane_type",
    "width_m",
    "bound",
    "bearing_deg",
    "direction_name",
    "street",
    "speed_limit",
    "speed_limit_unit",
    "speed_limit_source",
    "speed_limit_effective_from",
    "speed_limit_effective_to",
)
# The kinds kept from the `observed` layer. Its lane markings repeat the
# lane_markings layer; its sensor and correction marks are about the
# registration, not the street.
OBSERVED_KINDS = ("kerb", "facade")
OPERATOR_SOURCE = {
    "id": "operator",
    "kind": "operator",
    "name": "Travel lanes marked or approved in the Gerardus street painter",
    "terms": "not yet set",
}
# Gerardus's source words, as the ids of the sources member.
SOURCE_WORDS = {
    "registered-scans": "scans",
    "3dep": "3dep",
    "datasf": "datasf-footprints",
}
# Gerardus's reference layers, as the ids of the sources member. OSM is not
# among them: nothing published here derives from it (Gerardus ADR-0008).
REFERENCE_SOURCES = {
    "REFERENCE_LAYER_AERIAL_POINTS": "3dep",
    "REFERENCE_LAYER_FOOTPRINTS": "datasf-footprints",
    "REFERENCE_LAYER_CITY_STREETS": "datasf-streets",
}
# Geometry context only; no building names, use, or materials.
KEPT_PROPERTIES = ("height_m", "diameter_m", "dbh_m", "crown_radius_m", "crown_base_m")
# The placement check: the pose must place walls and kerbs nearer the scene's
# background than each of these perturbations does (metres east, north in the
# sensor frame; degrees about the sensor's vertical).
PERTURBATIONS = ((2, 0, 0), (-2, 0, 0), (0, 2, 0), (0, -2, 0), (0, 0, 5), (0, 0, -5))
CHECK_LAYERS = ("wall_surfaces", "box_walls", "wall_planes", "observed")
CHECK_VOXEL_M = 0.25
CHECK_SAMPLES = 8000
# Fewer samples than this cannot tell a fit from luck; nothing is written.
CHECK_MIN_SAMPLES = 50


class NoPose(Exception):
    """The site has no accepted pose, which is a state and not a failure."""


class Unreachable(Exception):
    """Gerardus did not answer."""


def log(message):
    print(f"[{datetime.now():%H:%M:%S}] {message}", flush=True)


# =============================================================================
# GERARDUS
# =============================================================================


def grpcurl_binary():
    named = os.environ.get("GRPCURL")
    if named:
        return named
    found = shutil.which("grpcurl")
    if found:
        return found
    home = os.path.expanduser("~/go/bin/grpcurl")
    return home if os.path.exists(home) else "grpcurl"


def grpc(method, payload, base=None, timeout=900):
    """Call a gerardus.align.v1alpha1 method and return its JSON answer."""
    parsed = urllib.parse.urlparse(base or GERARDUS)
    address = parsed.netloc or parsed.path
    command = [grpcurl_binary()]
    if parsed.scheme != "https":
        command.append("-plaintext")
    command += [
        "-import-path",
        PROTO_DIR,
        "-proto",
        "align.proto",
        "-d",
        json.dumps(payload),
        address,
        f"gerardus.align.v1alpha1.{method}",
    ]
    try:
        done = subprocess.run(command, capture_output=True, text=True, timeout=timeout)
    except FileNotFoundError as error:
        raise Unreachable(f"grpcurl not found ({command[0]}); set GRPCURL") from error
    except subprocess.TimeoutExpired as error:
        raise Unreachable(f"{method} gave no answer in {timeout} s") from error
    if done.returncode != 0:
        message = done.stderr.strip().splitlines()[-1:] or ["no message"]
        if "Unavailable" in done.stderr or "connection refused" in done.stderr:
            raise Unreachable(f"{method}: {message[0]}")
        raise RuntimeError(f"{method}: {message[0]}")
    return json.loads(done.stdout or "{}")


def http_json(path, base=None, timeout=900):
    url = f"{base or GERARDUS}{path}"
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"GET {path}: HTTP {error.code}") from error
    except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
        raise Unreachable(f"GET {path}: {error}") from error


def served_layers(l16, base=None):
    """The layers Gerardus lists for the site, or None when it does not list it."""
    listing = http_json("/api/v1/sites", base, timeout=60)
    for site in listing.get("sites", []):
        if site.get("l16") == l16:
            return list(site.get("layers", []))
    return None


def wanted_layers(served):
    """The layers to ask for: the known ones the site serves, one set of walls.

    Building walls raised to the roofline replace the boxes' walls.
    Footprints remain as mask data even where their outlines are not drawn.
    The public export uses saved street-use lanes from the painter.
    """
    layers = [
        layer for layer in LAYERS if layer in served and layer != "lane_proposals"
    ]
    if "wall_surfaces" in layers and "box_walls" in layers:
        layers.remove("box_walls")
    # Keep footprints for the player's building-interior mask, even with walls.
    return layers


def accepted_scan(l16, scan_id=None, base=None, record_id=None):
    """The site model's accepted scan and its registration record.

    A site with several accepted scans (several sensor positions) needs the
    scene's own named, by scan or by the record its vectors were placed by;
    nothing here can tell which position a scene was recorded from.
    """
    model = grpc("SiteService/GetSiteModel", {"l16_token": l16}, base)
    scans = model.get("scans", [])
    if scan_id:
        scans = [s for s in scans if s.get("scanId") == scan_id]
    if record_id:
        scans = [s for s in scans if s.get("recordId") == record_id]
    if not scans:
        raise NoPose(f"no accepted pose for {l16}")
    if len(scans) > 1:
        ids = ", ".join(s.get("scanId", "?") for s in scans)
        raise RuntimeError(f"{l16} has {len(scans)} accepted scans; name one: {ids}")
    scan = scans[0]
    records = grpc(
        "RegistrationService/ListRegistrationRecords", {"l16_token": l16}, base
    ).get("records", [])
    record = next((r for r in records if r.get("recordId") == scan.get("recordId")), {})
    return model, scan, record


def site_sources(l16, base=None):
    """Gerardus's sources for the site, as the file's sources member.

    The URI is left out: Gerardus records where it read a file, which is a
    path on its own machine.
    """
    site = grpc("SiteService/GetSite", {"l16_token": l16}, base)
    site = site.get("site", site)
    sources = {}
    for source in site.get("sources", []):
        source_id = REFERENCE_SOURCES.get(source.get("layer"))
        if not source_id or source_id in sources:
            continue
        entry = {
            "id": source_id,
            "kind": "source_data",
            "name": source.get("name"),
            "version": source.get("version"),
            "terms": source.get("licence"),
            "attribution": source.get("attribution"),
            "retrieved_at": source.get("retrievedAt"),
            "sha256": source.get("sha256"),
        }
        # An omitted member means not recorded, never empty.
        sources[source_id] = {k: v for k, v in entry.items() if v}
    sources["operator"] = OPERATOR_SOURCE
    sources["scans"] = {
        "id": "scans",
        "kind": "sensor",
        "name": "The settled background of this site's LiDAR survey, registered"
        " against 3DEP; the features fitted to it by Gerardus",
        # D-34 has not set the licence of the survey data yet.
        "terms": "not yet set",
    }
    return site, sources


def site_geometry(l16, layers, base=None):
    query = urllib.parse.urlencode({"layers": ",".join(layers), "frame": "site"})
    collection = http_json(f"/api/v1/sites/{l16}/geojson?{query}", base)
    if not isinstance(collection, dict):
        raise RuntimeError(f"{l16}: invalid site geometry")
    if collection.get("frame") != "site":
        raise RuntimeError(f"{l16}: Gerardus sent frame {collection.get('frame')!r}")
    return collection


# =============================================================================
# THE POSE
# =============================================================================


def rotation(q):
    """The rotation matrix of a unit quaternion {w, x, y, z}."""
    w, x, y, z = (float(q.get(k, 0.0)) for k in ("w", "x", "y", "z"))
    norm = math.sqrt(w * w + x * x + y * y + z * z)
    if norm == 0:
        raise ValueError("zero quaternion")
    w, x, y, z = w / norm, x / norm, y / norm, z / norm
    return (
        (1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)),
        (2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)),
        (2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)),
    )


def into_sensor(pose):
    """A function taking a site-frame position to the sensor frame: R^T (p - t)."""
    R = rotation(pose["rotation"])
    t = tuple(float(pose["translationM"].get(k, 0.0)) for k in ("x", "y", "z"))

    def apply(p):
        d = (p[0] - t[0], p[1] - t[1], (p[2] if len(p) > 2 else 0.0) - t[2])
        return [R[0][c] * d[0] + R[1][c] * d[1] + R[2][c] * d[2] for c in range(3)]

    return apply


def heading_deg(pose):
    """The azimuth of sensor +Y, clockwise from site north, in [0, 360)."""
    R = rotation(pose["rotation"])
    east, north = R[0][1], R[1][1]
    return math.degrees(math.atan2(east, north)) % 360


def sigma_horizontal_m(pose):
    covariance = pose.get("covariance") or []
    if len(covariance) < 8:
        return None
    return math.sqrt(max(0.0, covariance[0]) + max(0.0, covariance[7]))


# =============================================================================
# THE FEATURES
# =============================================================================


def rounded_point(p, places):
    return [round(v, places) + 0.0 for v in p]


def map_coordinates(coordinates, apply):
    """Every position of a GeoJSON coordinates array, transformed and rounded."""
    if coordinates and isinstance(coordinates[0], (int, float)):
        return rounded_point(apply(coordinates), 2)
    return [map_coordinates(c, apply) for c in coordinates]


def simple_footprint_ring(ring, scale=None):
    """Check a single closed ring in the player's XY plane, ignoring zero steps.

    Use integer grid coordinates after rounding. Test the original projection
    separately so that rounding cannot turn a folded source into an apparent fix.
    """
    points = []
    for x, y, *_ in ring:
        p = (x, y) if scale is None else (round(x * scale), round(y * scale))
        if not points or points[-1] != p:
            points.append(p)
    if len(points) < 4 or points[0] != points[-1]:
        return False

    def side(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    # Each edge runs from its lexicographically smaller end. Only edges
    # whose bounding boxes overlap can touch or cross.
    edges = sorted((*sorted((points[i], q)), i) for i, q in enumerate(points[1:]))
    for index, (a, b, i) in enumerate(edges):
        for j in range(index + 1, len(edges)):
            c, d, k = edges[j]
            if c[0] > b[0]:
                break
            if max(a[1], b[1]) < min(c[1], d[1]) or max(c[1], d[1]) < min(a[1], b[1]):
                continue
            if abs(i - k) in (1, len(edges) - 1):
                # Adjacent edges may meet at one point, never double back.
                if (a == c or b == d) and side(a, b, c) == side(a, b, d) == 0:
                    return False
            elif (
                side(a, b, c) * side(a, b, d) <= 0
                and side(c, d, a) * side(c, d, b) <= 0
            ):
                return False
    return True


def positions(coordinates):
    if coordinates and isinstance(coordinates[0], (int, float)):
        yield coordinates
        return
    for c in coordinates:
        yield from positions(c)


def sources_of(layer, feature_source):
    if feature_source:
        words = feature_source.replace("+", ";").split(";")
        ids = [SOURCE_WORDS[w] for w in words if w in SOURCE_WORDS]
        if ids:
            return sorted(set(ids))
    return list(LAYERS[layer][1])


def number(value):
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def tree_centre(props, coordinates, apply):
    """Place the fitted canopy centroid at its vertical midpoint."""
    x, y, bottom, top = (
        number(props.get(key))
        for key in ("crown_x_m", "crown_y_m", "crown_base_m", "height_m")
    )
    if (
        None in (x, y, bottom, top)
        or not 0 <= bottom < top
        or not coordinates
        or any(len(p) != 3 for p in coordinates)
    ):
        return None
    base = min(coordinates, key=lambda p: p[2])
    return map_coordinates([x, y, base[2] + (bottom + top) / 2], apply)


def crosswalk_projection(replay, apply, scan):
    """A historical overlay can keep its original XY for the exact source replay."""
    rotation_wxyz = crosswalk_pattern.vector(replay["rotation_wxyz"], 4)
    translation_m = crosswalk_pattern.vector(replay["translation_m"])
    if not all(
        isinstance(replay.get(key), str) and replay[key]
        for key in ("capture_ref", "scan_id", "sensor_frame_id", "record_id")
    ):
        raise ValueError("Historical crosswalk needs a recording and placement")
    scan = scan or {}
    if (
        replay["capture_ref"] != scan.get("captureRef")
        or replay["scan_id"] != scan.get("scanId")
        or replay["sensor_frame_id"] != scan.get("pose", {}).get("sensorFrameId")
    ):
        return apply
    return into_sensor(
        {
            "rotation": dict(zip("wxyz", rotation_wxyz)),
            "translationM": dict(zip("xyz", translation_m)),
        }
    )


def scene_crosswalks(collection, apply, scan=None):
    """Validate saved crossing patterns and generate sensor-frame display paint."""
    crossings = []
    for feature in collection["features"]:
        props = feature.get("properties", {})
        if (props.get("layer"), props.get("surface")) != ("street_use", "crossing"):
            continue
        geometry = feature["geometry"]
        if geometry["type"] != "Polygon":
            raise ValueError("Street Painter crossing requires a polygon")
        (ring,) = geometry["coordinates"]
        if len(ring) < 4 or ring[0] != ring[-1]:
            raise ValueError("Street Painter crossing requires a closed ring")
        outline = ring[:-1]
        crossing = {
            "id": feature["id"],
            "source_row": props["row_id"],
            "label": props.get("name") or feature["id"],
        }
        project = apply
        paint = None
        if crosswalk_pattern.PATTERN_TAG in props:
            pattern = json.loads(props[crosswalk_pattern.PATTERN_TAG])
            paint = crosswalk_pattern.pattern_strokes(pattern)
            if pattern.get("stripe_gaps"):
                # Several pieces can belong to the same stripe. Keep old
                # exports byte-compatible when every station is one piece.
                crossing["stripe_count"] = pattern["count"] - len(
                    pattern.get("omitted_indices", [])
                )
            if "historical_replay" in pattern:
                project = crosswalk_projection(
                    pattern["historical_replay"], apply, scan
                )
            historical = crosswalk_pattern.historical_outline(pattern)
            if historical is None:
                crosswalk_pattern.check_footprint(paint, outline, tolerance_m=0.02)
            else:
                outline = historical
        elif crosswalk_pattern.PAINT_TAG in props:
            paint = json.loads(props[crosswalk_pattern.PAINT_TAG])
            if not isinstance(paint, list):
                raise ValueError("Invalid Street Painter paint")
            if paint:
                pattern = crosswalk_pattern.fit_pattern(paint, outline)
                paint = crosswalk_pattern.pattern_strokes(pattern)
        crossing["points"] = [project(point)[:2] for point in outline]
        if paint is not None:
            crossing["paint"] = [
                [
                    *[round(v, 3) for v in project(stroke[:3])[:2]],
                    *[round(v, 3) for v in project(stroke[3:6])[:2]],
                    stroke[6],
                ]
                for stroke in paint
            ]
        crossings.append(crossing)
    return crossings


def scene_features(collection, apply, radius_m=RADIUS_M, include_registration=False):
    """Place whole saved lanes and radius-limited street context in the sensor frame."""
    kept = []
    for feature in collection.get("features", []):
        props = feature.get("properties", {})
        layer = props.get("layer")
        if layer not in LAYERS:
            continue
        # Registered facade patches inform the placement check, not public context.
        if not include_registration and (
            layer == "wall_planes"
            or (layer == "observed" and props.get("kind") == "facade")
        ):
            continue
        if layer == "observed" and props.get("kind") not in OBSERVED_KINDS:
            continue
        if (
            layer in ("street_use", "lane_proposals")
            and props.get("kind") != "travel_lane"
        ):
            continue
        if layer == "lane_proposals" and (
            props.get("adopted_by") or props.get("review") == "rejected"
        ):
            continue
        geometry = feature.get("geometry") or {}
        if geometry.get("type") not in (
            "LineString",
            "Polygon",
            "MultiLineString",
            "MultiPolygon",
        ):
            continue
        coordinates = map_coordinates(geometry.get("coordinates", []), apply)
        clip = (
            2 * radius_m
            if layer in BUILDING_LAYERS and not include_registration
            else radius_m
        )
        if layer == "street_use":
            if geometry["type"] != "LineString" or len(coordinates) < 2:
                continue
        elif not any(math.hypot(p[0], p[1]) <= clip for p in positions(coordinates)):
            continue
        out = {
            "layer": layer,
            "kind": props.get("kind", ""),
            "evidence_status": LAYERS[layer][0],
            "source_ids": sources_of(layer, props.get("source")),
        }
        # Keep the centimetre clip and the entire source vertex sequence.
        # Holes and multipolygons need checks between rings as well.
        if (
            layer == "footprints"
            and geometry["type"] == "Polygon"
            and len(coordinates) == 1
            and not simple_footprint_ring(coordinates[0], 100)
        ):
            ring = [apply(p) for p in geometry["coordinates"][0]]
            finer = [rounded_point(p, 3) for p in ring]
            if simple_footprint_ring(ring) and simple_footprint_ring(finer, 1000):
                coordinates = [finer]
                out["coordinate_rounding_m"] = 0.001
        if props.get("state"):
            out["state"] = props["state"]
        for key in KEPT_PROPERTIES:
            v = number(props.get(key))
            if v is not None:
                out[key] = round(v, 2)
        if layer == "trees" and geometry["type"] == "LineString":
            if props.get("tree_method") == "roadside-background-v1":
                out["tree_method"] = props["tree_method"]
            elif props.get("source") == "registered-scans":
                out["source_ids"] = ["3dep", "scans"]
            centre = tree_centre(props, geometry.get("coordinates", []), apply)
            if centre:
                out["crown_centre_sensor_m"] = centre
            if props.get("crown_base_source") in ("3dep", "scans", "background-grid"):
                out["crown_base_source"] = props["crown_base_source"]
        if layer in ("street_use", "lane_proposals"):
            keys = LANE_PROPERTIES + (
                ("confidence", "spread_m", "windows_agree_m", "field_ids")
                if layer == "lane_proposals"
                else ()
            )
            for key in keys:
                if props.get(key) not in (None, ""):
                    out[key] = str(props[key])
        kept.append(
            {
                "type": "Feature",
                "id": feature.get("id") or props.get("id"),
                "geometry": {"type": geometry["type"], "coordinates": coordinates},
                "properties": out,
            }
        )
    order = list(LAYERS)
    kept.sort(key=lambda f: order.index(f["properties"]["layer"]))
    return kept


# =============================================================================
# THE PLACEMENT CHECK
# =============================================================================


def edge_samples(features, step=0.5, limit=CHECK_SAMPLES):
    """Points along the edges of the walls and kerbs, at most `limit` of them."""
    samples = []
    for f in features:
        layer = f["properties"]["layer"]
        if layer not in CHECK_LAYERS:
            continue
        coordinates = f["geometry"]["coordinates"]
        lines = [coordinates] if f["geometry"]["type"] == "LineString" else coordinates
        for line in lines:
            for a, b in zip(line, line[1:]):
                n = max(1, int(math.dist(a, b) / step))
                for i in range(n):
                    k = i / n
                    samples.append(tuple(a[c] + (b[c] - a[c]) * k for c in range(3)))
    if len(samples) > limit:
        stride = len(samples) / limit
        samples = [samples[int(i * stride)] for i in range(limit)]
    return samples


def occupancy(points, voxel=CHECK_VOXEL_M):
    return {
        (math.floor(p[0] / voxel), math.floor(p[1] / voxel), math.floor(p[2] / voxel))
        for p in points
    }


def agreement(samples, occupied, dx=0.0, dy=0.0, dyaw_deg=0.0, voxel=CHECK_VOXEL_M):
    """The share of samples with a background point in their voxel or the next.

    The neighbourhood is one voxel each way: two voxels each way scores a
    site with few walls as well moved as placed (embarcadero-folsom, 90
    samples, October 2026). The perturbation turns the samples about the
    sensor's vertical and moves them, which is the same as moving the pose
    the other way.
    """
    if not samples:
        return 0.0
    c, s = math.cos(math.radians(dyaw_deg)), math.sin(math.radians(dyaw_deg))
    near = 0
    reach = range(-1, 2)
    for x, y, z in samples:
        px, py = c * x - s * y + dx, s * x + c * y + dy
        i, j, k = math.floor(px / voxel), math.floor(py / voxel), math.floor(z / voxel)
        if any(
            (i + a, j + b, k + d) in occupied
            for a in reach
            for b in reach
            for d in reach
        ):
            near += 1
    return near / len(samples)


def placement_check(features, background_points):
    """Whether the pose fits this scene better than the pose moved does."""
    samples = edge_samples(features)
    occupied = occupancy(background_points)
    at_pose = agreement(samples, occupied)
    moved = {
        f"{dx:+g}m_e{dy:+g}m_n{dyaw:+g}deg": agreement(samples, occupied, dx, dy, dyaw)
        for dx, dy, dyaw in PERTURBATIONS
    }
    best_moved = max(moved.values()) if moved else 0.0
    return {
        "method": "share of wall and kerb edge samples with a settled-background"
        f" point in the same or a neighbouring {CHECK_VOXEL_M:g} m voxel, at the"
        " pose and at the pose moved 2 m or turned 5 degrees; the pose passes"
        f" when it scores highest, on {CHECK_MIN_SAMPLES} samples or more",
        "samples": len(samples),
        "at_pose": round(at_pose, 3),
        "moved": {k: round(v, 3) for k, v in moved.items()},
        "passed": len(samples) >= CHECK_MIN_SAMPLES and at_pose > best_moved,
    }


def read_background(path):
    with open(path, "rb") as fh:
        raw = fh.read()
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    return json.loads(raw)


# =============================================================================
# THE FILE
# =============================================================================


def scene_cell(site):
    """The scene's S2 L16 token and title, from the scene data."""
    with open(SCENES_DATA) as fh:
        data = json.load(fh)
    for entry in data.get("sites", []):
        if entry.get("id") == site:
            token = ((entry.get("cells") or {}).get("site") or {}).get("token")
            return token, entry.get("title", site)
    return None, site


def ground_mesh(grid, apply, radius_m=RADIUS_M):
    """Triangulate measured cells, preserving holes, then place by the accepted pose."""
    nx, ny = grid["nx"], grid["ny"]
    heights = grid["heights"]
    if len(heights) != nx * ny or grid["cell_m"] <= 0:
        raise RuntimeError("invalid Gerardus ground grid")
    vertices = {}
    for j in range(ny):
        for i in range(nx):
            h = heights[j * nx + i]
            if h is None or not math.isfinite(h):
                continue
            p = apply(
                [grid["x0"] + i * grid["cell_m"], grid["y0"] + j * grid["cell_m"], h]
            )
            if math.hypot(p[0], p[1]) <= radius_m:
                vertices[j * nx + i] = [round(v, 2) + 0.0 for v in p]
    positions_out, indices, used = [], [], {}
    for j in range(ny - 1):
        for i in range(nx - 1):
            quad = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i]
            present = [k for k in quad if k in vertices]
            triangles = (
                [present[:3], [present[0], present[2], present[3]]]
                if len(present) == 4
                else [present] if len(present) == 3 else []
            )
            for triangle in triangles:
                for k in triangle:
                    if k not in used:
                        used[k] = len(positions_out)
                        positions_out.append(vertices[k])
                    indices.append(used[k])
    return {
        "positions": positions_out,
        "indices": indices,
        "evidence_status": "observed",
        "source_ids": ["3dep", "scans"],
        "cell_m": grid["cell_m"],
    }


REVIEWED_LANE_WINDOWS = "reviewed_lane_windows"
WINDOW_KEYS = ("source_vrlog_sha256", "part_start_ns", "start_ns", "end_ns")
REVIEWED_LANE_IDENTITY = ("layer", "kind", "lane_type", "width_m", "street", "bound")


def lane_review_features(receipt):
    """Flatten a frozen reviewed_lane_scope_v1 receipt by saved feature ID."""
    review = receipt["reviewed_travel_lanes"]
    if review["schema"] != "reviewed_lane_scope_v1":
        raise ValueError("unsupported reviewed lane receipt")
    features = {}
    for feature in review["features"]:
        identifier = feature["id"]
        if identifier in features:
            raise ValueError(f"duplicate reviewed lane {identifier}")
        features[identifier] = {
            **feature,
            "properties": {**feature["properties"], REVIEWED_LANE_WINDOWS: []},
        }
    for group in review["scopes"]:
        window = {key: group[key] for key in WINDOW_KEYS}
        for identifier in group["feature_ids"]:
            if identifier not in features:
                raise ValueError(f"review window names unknown lane {identifier}")
            features[identifier]["properties"][REVIEWED_LANE_WINDOWS].append(window)
    return {**receipt, "features": list(features.values())}


def reviewed_window_key(window, identifier):
    """A review applies to one recording part and one half-open interval."""
    if isinstance(window, dict):
        sha, part_start, start, end = (window.get(key) for key in WINDOW_KEYS)
        if (
            isinstance(sha, str)
            and re.fullmatch(r"[0-9a-f]{64}", sha)
            and all(
                isinstance(value, str) and re.fullmatch(r"[1-9][0-9]{0,18}", value)
                for value in (part_start, start, end)
            )
            and int(start) < int(end)
        ):
            return sha, part_start, start, end
    raise ValueError(f"invalid reviewed lane window for {identifier}")


def retain_reviewed_lane_windows(collection, previous, assets, *, extend=False):
    """Carry verified windows across exports with identical placement and lanes."""
    site = collection["site"]
    if previous["site"] != site:
        raise ValueError(f"{site}: lane review belongs to another site")
    record_id = collection["placement"].get("record_id")
    if not record_id or record_id != previous["placement"].get("record_id"):
        return 0

    references = {
        f["id"]: f
        for f in previous["features"]
        if REVIEWED_LANE_WINDOWS in f["properties"]
    }
    if not references:
        return 0
    parts = set()
    for header_path in Path(assets).glob("part-[0-9][0-9][0-9]/header.json"):
        header = json.loads(header_path.read_bytes())
        if header["site"] != site:
            raise ValueError(f"{header_path}: recording belongs to another site")
        parts.add((header.get("source_vrlog_sha256"), header.get("start_ns")))

    preserved = []
    for feature in collection["features"]:
        properties = feature["properties"]
        if (properties.get("layer"), properties.get("kind")) != (
            "street_use",
            "travel_lane",
        ):
            continue
        reference = references.get(feature["id"])
        if not reference or reference["geometry"] != feature["geometry"]:
            continue
        original = reference["properties"]
        if any(
            properties.get(key) != original.get(key) for key in REVIEWED_LANE_IDENTITY
        ):
            continue
        windows = []
        # A receipt can cover just the new passages. Revalidate the live
        # intervals against the same part headers and preserve their order.
        existing = properties.get(REVIEWED_LANE_WINDOWS, []) if extend else []
        for window in existing + original[REVIEWED_LANE_WINDOWS]:
            sha, part_start, _, _ = reviewed_window_key(window, feature["id"])
            if (sha, part_start) in parts:
                public_window = {key: window[key] for key in WINDOW_KEYS}
                if public_window not in windows:
                    windows.append(public_window)
        if extend and not windows:
            # No matching passage must not disable a legacy lane.
            continue
        preserved.append((properties, windows))

    for properties, windows in preserved:
        properties[REVIEWED_LANE_WINDOWS] = windows
    return len(preserved)


def build_collection(
    site,
    title,
    assets,
    base=None,
    scan_id=None,
    radius_m=RADIUS_M,
    *,
    snapshot=None,
    record_id=None,
):
    """The scene's vectors, or NoPose when the site has no accepted pose."""
    l16, _ = scene_cell(site)
    if not l16:
        raise NoPose(f"{site} is not located; it has no S2 cell")
    served = served_layers(l16, base)
    if served is None:
        raise NoPose(f"Gerardus does not serve {l16}")
    model, scan, record = accepted_scan(l16, scan_id, base, record_id=record_id)
    pose = scan["pose"]
    gerardus_site, sources = site_sources(l16, base)
    layers = wanted_layers(served)
    collection = snapshot if snapshot is not None else site_geometry(l16, layers, base)
    features = scene_features(collection, into_sensor(pose), radius_m)

    background_path = os.path.join(assets, "background", "background.json.gz")
    background = read_background(background_path)
    check_features = scene_features(
        collection, into_sensor(pose), radius_m, include_registration=True
    )
    check = placement_check(check_features, background.get("points", []))
    if not check["passed"]:
        raise RuntimeError(
            f"{site}: the pose does not fit this scene's background"
            f" ({check['at_pose']} at the pose, {max(check['moved'].values())} moved)"
        )

    try:
        ground = ground_mesh(
            http_json(f"/api/v1/sites/{l16}/ground", base),
            into_sensor(pose),
            2 * radius_m,
        )
    except RuntimeError as error:
        # An unprepared site can legitimately have no ground surface.
        if "HTTP 404" not in str(error):
            raise
        ground = None
    used = sorted(
        {s for f in features for s in f["properties"]["source_ids"]}
        | (set(ground["source_ids"]) if ground else set())
    )
    if "lane_field" in used:
        sources.setdefault(
            "lane_field",
            {
                "id": "lane_field",
                "name": "Privacy-thresholded lane fields from velocity.report",
                "terms": "Local review evidence; redistribution permission not asserted",
                "url": "https://github.com/banshee-data/velocity.report",
            },
        )
    summary = record.get("summary", {})
    placement = {
        "method": "the inverse of Gerardus's accepted pose for the site's scan:"
        " p_sensor = R^T (p_site - t)",
        "record_id": scan.get("recordId", ""),
        "registration_state": scan.get("state", "")
        .replace("REGISTRATION_STATE_", "")
        .lower(),
        "pose_source": pose.get("source", "").replace("POSE_SOURCE_", "").lower(),
        "site_frame_id": pose.get("siteFrameId", ""),
        "sensor_frame_id": pose.get("sensorFrameId", ""),
        "model_id": model.get("modelId", ""),
        "bundle_id": model.get("bundleId", ""),
        "reviewed_at": record.get("reviewedAt", ""),
        "heading_deg": round(heading_deg(pose), 2),
        # Site +Z is true vertical; express it in the scene's sensor axes.
        "up_sensor": [round(v, 10) for v in rotation(pose["rotation"])[2]],
        "check": check,
    }
    placement = {k: v for k, v in placement.items() if v != ""}
    sigma = summary.get("sigmaHorizontalM", sigma_horizontal_m(pose))
    if sigma is not None:
        placement["sigma_horizontal_m"] = round(float(sigma), 3)
    if summary.get("sigmaHeadingDeg") is not None:
        placement["sigma_heading_deg"] = round(float(summary["sigmaHeadingDeg"]), 3)

    counts = {}
    for f in features:
        layer = f["properties"]["layer"]
        counts[layer] = counts.get(layer, 0) + 1
    result = {
        "type": "FeatureCollection",
        "version": VERSION,
        "export": "vectors",
        "site": site,
        "title": title,
        "purpose": "Positions and extents of stationary street features (kerbs,"
        " walls, trees and ground) as measured or inferred at the"
        " stated times, placed in this survey's sensor frame for context. Not a"
        " survey, plan or specification; a feature not shown is not asserted"
        " absent.",
        "crs": "the scene's sensor frame (coordinate_frame); not WGS 84",
        "coordinate_frame": background.get(
            "coordinate_frame",
            {"frame_id": pose.get("sensorFrameId", ""), "reference_frame": "ENU"},
        ),
        "units": {"length": "m"},
        "vertical_reference": "sensor_origin",
        "coordinate_rounding_m": ROUNDING_M,
        "clip_radius_m": radius_m,
        "building_clip_radius_m": 2 * radius_m,
        "ground_clip_radius_m": 2 * radius_m,
        "placement": placement,
        "sources": [sources[s] for s in used if s in sources],
        "layers": counts,
        "coverage_notes": [
            f"Building context and ground extend to {2 * radius_m:g} m where Gerardus has them; other features extend to {radius_m:g} m.",
            "Most features are Gerardus's proposals (state proposed), derived and not"
            " yet accepted by an operator.",
            "Walls raised to a roofline and tree crowns are inferred past the returns.",
            "Experimental markings, street furniture, and registered facade patches are omitted.",
            "Ground triangles stop at missing cells; no flat surface is substituted.",
            "Heights are measured from the sensor's origin, as the scene's are.",
        ],
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "ground": ground,
        "features": features,
    }
    result["crosswalks"] = scene_crosswalks(collection, into_sensor(pose), scan)
    previous_path = os.path.join(assets, OUT_DIR, OUT_FILE)
    if os.path.isfile(previous_path):
        retain_reviewed_lane_windows(result, read_background(previous_path), assets)
    return result


def write_collection(collection, assets, *, lane_review=False):
    """Write vectors/vectors.geojson.gz under assets, whole or not at all."""
    check_lane_replacement(assets, collection, lane_review=lane_review)
    check_reference_replacement(assets, collection)
    out = os.path.join(assets, OUT_DIR)
    os.makedirs(out, exist_ok=True)
    data = json.dumps(collection, separators=(",", ":")).encode()
    fd, tmp = tempfile.mkstemp(dir=out, prefix=".vectors-")
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(gzip.compress(data, mtime=0))
        # mkstemp makes the file private; it is published beside the others.
        os.chmod(tmp, 0o644)
        os.replace(tmp, os.path.join(out, OUT_FILE))
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise
    return os.path.join(out, OUT_FILE)


def export_scene_vectors(
    site, title, assets, mode="auto", base=None, say=log, *, live_assets=None
):
    """Write a scene's vectors into its assets, as publish-scenes.py asks.

    mode is SCENE_VECTORS: "off" writes nothing; "auto" writes them where it
    can and says why where it cannot; "required" fails the scene when
    Gerardus cannot be read or the pose fails its check. A site with no
    accepted pose has no vectors in any mode. Returns the record id the
    vectors were placed by, or None.
    """
    if mode == "off":
        return None
    try:
        collection = build_collection(site, title, assets, base)
    except NoPose as why:
        say(f"  vectors: none ({why})")
        return None
    except (Unreachable, RuntimeError) as why:
        if mode == "required":
            raise
        say(f"  vectors: none ({why})")
        return None
    # A staged rebuild starts with an empty vectors directory. Read the
    # previous windows from the live survey, but match the NEW part headers.
    if live_assets is not None:
        previous = Path(live_assets, OUT_DIR, OUT_FILE)
        if previous.is_file():
            retain_reviewed_lane_windows(collection, read_background(previous), assets)
    path = write_collection(collection, assets)
    layers = ", ".join(f"{k} {v}" for k, v in collection["layers"].items())
    check = collection["placement"]["check"]
    say(
        f"  vectors: {len(collection['features'])} features ({layers}),"
        f" {os.path.getsize(path) / 1024:.0f} KiB; placement check"
        f" {check['at_pose']} at the pose vs {max(check['moved'].values())} moved"
    )
    return collection["placement"]["record_id"]


# =============================================================================
# THE PLACEMENT SIDECAR
# =============================================================================
#
# assets/placement.json: where the scene's sensor frame sits in its Gerardus
# site frame and in the city frame of Gerardus's city tiles. It is the only
# georeferenced file a scene has; points, boxes, background and vectors stay
# in the sensor frame. It is written from the record and check the scene's
# vectors were placed by, so the two can never disagree, and it holds
# placement and provenance only. docs/ui/city-view.md describes the format.

PLACEMENT_FILE = "placement.json"
PLACEMENT_VERSION = 1
MATRIX_LAYOUT = (
    "4x4, row-major, metres: p_out = M[0:3][0:3] * p_in + M[0:3][3];"
    " the last row is [0, 0, 0, 1]"
)
PLACEMENT_PURPOSE = (
    "Where this scene's sensor frame sits in its site frame and in the city"
    " frame of Gerardus's city tiles, from the pose an operator accepted for"
    " the site's scan. Placement and provenance only; the scene's own files"
    " stay in the sensor frame."
)
# What a record block may carry, from the vectors file's placement block.
RECORD_KEYS = (
    "record_id",
    "registration_state",
    "pose_source",
    "model_id",
    "bundle_id",
    "reviewed_at",
    "sigma_horizontal_m",
    "sigma_heading_deg",
    "check",
)


def site_entry(site):
    """The scene's entry in the page data, or None."""
    with open(SCENES_DATA) as fh:
        data = json.load(fh)
    return next((e for e in data.get("sites", []) if e.get("id") == site), None)


def vectors_placement(assets):
    """The placement block of the scene's vectors file, or None without one."""
    path = os.path.join(assets, OUT_DIR, OUT_FILE)
    if not os.path.exists(path):
        return None
    return read_background(path).get("placement")


def _num(value, places):
    # + 0.0 turns -0.0 into 0.0, so a rebuild does not flip signs in the diff.
    return round(float(value), places) + 0.0


def _matrix(m):
    """A row-major 4x4: rotation to 1e-12, translation to 0.1 mm."""
    rows = [[_num(v, 12) for v in row[:3]] + [_num(row[3], 4)] for row in m[:3]]
    return rows + [[0.0, 0.0, 0.0, 1.0]]


def city_frame_info():
    return {
        "format": city_frame.CITY_FORMAT,
        "origin": {
            "lat_deg": city_frame.CITY_ORIGIN_LAT,
            "lon_deg": city_frame.CITY_ORIGIN_LON,
            "navd88_m": 0.0,
        },
        "horizontal_datum": "NAD83(2011)",
        "vertical_datum": "NAVD88",
        "navd88_zero_ellipsoidal_m": city_frame.NAVD88_ZERO_ELLIPSOIDAL_M,
        "axes": "east-north-up at the origin, metres, Z up; NAVD88 heights taken"
        " as ellipsoidal, so z falls away by the earth's curvature from the origin",
    }


def site_frame_info(l16):
    lat, lon = city_frame.site_origin(l16)
    return {
        "frame_id": f"site/{l16}",
        "l16": l16,
        "origin": {"lat_deg": _num(lat, 10), "lon_deg": _num(lon, 10), "navd88_m": 0.0},
        "horizontal_datum": "NAD83(2011)",
        "vertical_datum": "NAVD88",
        "axes": "east-north-up at the centre of the S2 L16 cell, metres, Z up",
    }


def not_placed(site, entry, reason):
    """A sidecar for a scene with no accepted, checked pose: a marker at most."""
    placement = {
        "version": PLACEMENT_VERSION,
        "export": "placement",
        "site": site,
        "state": "not_placed",
        "purpose": PLACEMENT_PURPOSE,
        "reason": reason,
        "frames": {"city": city_frame_info()},
        "marker": None,
        "generated_by": "tools/s2-archive/scene-vectors.py",
    }
    token = (((entry or {}).get("cells") or {}).get("site") or {}).get("token")
    if token:
        placement["frames"]["site"] = site_frame_info(token)
    position = (entry or {}).get("position")
    if position and position.get("lat") is not None and position.get("lon") is not None:
        enu = city_frame.city_frame().from_geodetic(
            position["lat"], position["lon"], 0.0
        )
        placement["marker"] = {
            "source": "eye_read",
            "note": "Read by eye from the field map; neighbourhood-level, for a"
            " marker only. The scene is not drawn in the city until a pose is accepted.",
            "lat_deg": position["lat"],
            "lon_deg": position["lon"],
            "city_enu_m": [_num(enu[0], 3), _num(enu[1], 3), 0.0],
        }
    return placement


def build_placement(site, assets, base=None, *, vector_placement=None):
    """The scene's placement sidecar, from the record its vectors were placed by.

    A scene is placed only when its vectors carry a pose that passed the
    check against its own background: the same rule that gives it vectors.
    Without one it gets not_placed and, where it has one, its eye-read
    position for a marker. Gerardus is asked for the pose's translation and
    rotation, which the vectors file leaves out, by the vectors' record id;
    a record it no longer accepts, or a heading that disagrees with the
    vectors, is refused rather than written.
    """
    entry = site_entry(site)
    token = (((entry or {}).get("cells") or {}).get("site") or {}).get("token")
    if not token:
        return not_placed(site, entry, "the scene is not located; it has no S2 cell")
    vectors = (
        vector_placement if vector_placement is not None else vectors_placement(assets)
    )
    if not vectors or not vectors.get("record_id"):
        return not_placed(
            site, entry, "the scene has no vectors placed by an accepted pose"
        )
    if not (vectors.get("check") or {}).get("passed"):
        return not_placed(
            site, entry, "the pose did not pass the check against this scene"
        )
    record_id = vectors["record_id"]
    try:
        _, scan, _ = accepted_scan(token, base=base, record_id=record_id)
    except NoPose as error:
        raise RuntimeError(
            f"{site}: Gerardus no longer accepts {record_id}, which the vectors were"
            " placed by; rebuild the vectors first"
        ) from error
    pose = scan["pose"]
    q = pose.get("rotation") or {}
    if not any(float(q.get(k, 0.0)) for k in "wxyz") or "translationM" not in pose:
        raise RuntimeError(
            f"{site}: {record_id} has no usable pose (rotation or translation missing)"
        )
    heading = round(heading_deg(pose), 2)
    if (
        vectors.get("heading_deg") is not None
        and abs(heading - vectors["heading_deg"]) > 0.011
    ):
        raise RuntimeError(
            f"{site}: {record_id} heads {heading} deg, the vectors {vectors['heading_deg']} deg;"
            " rebuild the vectors first"
        )
    q = pose["rotation"]
    norm = math.sqrt(sum(float(q.get(k, 0.0)) ** 2 for k in "wxyz"))
    R = rotation(q)
    t = tuple(float(pose["translationM"].get(k, 0.0)) for k in ("x", "y", "z"))
    sensor_to_site = city_frame.pose_matrix(R, t)
    site_to_city = city_frame.site_to_city(token)
    sensor_to_city = city_frame.compose(site_to_city, sensor_to_site)
    record = {k: vectors[k] for k in RECORD_KEYS if k in vectors}
    return {
        "version": PLACEMENT_VERSION,
        "export": "placement",
        "site": site,
        "state": "placed",
        "purpose": PLACEMENT_PURPOSE,
        "record": record,
        "frames": {
            "sensor": {
                "frame_id": pose.get("sensorFrameId")
                or vectors.get("sensor_frame_id", ""),
                "axes": "the scene's own frame: origin at the sensor, Z up",
            },
            "site": site_frame_info(token),
            "city": city_frame_info(),
        },
        "matrix_layout": MATRIX_LAYOUT,
        "sensor_to_site": {
            "rotation_wxyz": [_num(float(q.get(k, 0.0)) / norm, 12) for k in "wxyz"],
            "translation_m": [_num(v, 4) for v in t],
            "matrix": _matrix(sensor_to_site),
        },
        "site_to_city": {"matrix": _matrix(site_to_city)},
        "sensor_to_city": {"matrix": _matrix(sensor_to_city)},
        "heading_deg": heading,
        "up_sensor": [_num(v, 10) for v in R[2]],
        "marker": {
            "source": "accepted_pose",
            "city_enu_m": [_num(sensor_to_city[i][3], 3) for i in range(3)],
        },
        "generated_by": "tools/s2-archive/scene-vectors.py",
    }


def write_placement(placement, assets):
    """Write assets/placement.json, whole or not at all."""
    check_placement_replacement(assets, placement)
    os.makedirs(assets, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=assets, prefix=".placement-")
    try:
        with os.fdopen(fd, "w") as fh:
            json.dump(placement, fh, indent=2)
            fh.write("\n")
        os.chmod(tmp, 0o644)
        os.replace(tmp, os.path.join(assets, PLACEMENT_FILE))
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise
    return os.path.join(assets, PLACEMENT_FILE)


def export_scene_placement(site, assets, mode="auto", base=None, say=log):
    """Write the scene's placement sidecar, as publish-scenes.py asks.

    Every scene gets one. mode is SCENE_VECTORS: "required" fails the scene
    when Gerardus cannot give the pose its vectors were placed by; "auto" and
    "off" write not_placed instead and say why. Returns the state written.
    """
    try:
        placement = build_placement(site, assets, base)
    except (Unreachable, RuntimeError) as why:
        if mode == "required":
            raise
        say(f"  placement: pose not read ({why})")
        placement = not_placed(
            site,
            site_entry(site),
            "the accepted pose could not be read when this was written",
        )
    write_placement(placement, assets)
    detail = placement.get("record", {}).get("record_id") or placement.get("reason", "")
    say(f"  placement: {placement['state']} ({detail})")
    return placement["state"]


# =============================================================================
# COMMAND LINE
# =============================================================================


def published_sites():
    with open(SCENES_DATA) as fh:
        data = json.load(fh)
    return [
        (s["id"], s.get("title", s["id"]))
        for s in data.get("sites", [])
        if os.path.isdir(os.path.join(SCENES, s["id"], "assets"))
    ]


def saved_lanes_by_id(collection):
    """The native travel lanes only. A proposal is not a saved lane."""
    if not isinstance(collection, dict) or not isinstance(
        collection.get("features"), list
    ):
        raise ValueError("missing feature list")
    lanes = {}
    for feature in collection["features"]:
        if not isinstance(feature, dict) or not isinstance(
            feature.get("properties"), dict
        ):
            raise ValueError("invalid feature properties")
        props = feature["properties"]
        if props.get("layer") != "street_use" or props.get("kind") != "travel_lane":
            continue
        key = feature.get("id")
        if not isinstance(key, str) or not key.strip() or key in lanes:
            raise ValueError("missing or duplicate travel lane ID")
        lanes[key] = feature
    return lanes


def lane_scope(feature):
    props = feature["properties"]
    if REVIEWED_LANE_WINDOWS not in props:
        return None
    windows = props[REVIEWED_LANE_WINDOWS]
    if not isinstance(windows, list):
        raise ValueError(f"invalid review scope for {feature['id']}")
    return {reviewed_window_key(window, feature["id"]) for window in windows}


def lane_content(feature):
    return feature.get("geometry"), {
        key: value
        for key, value in feature["properties"].items()
        if key != REVIEWED_LANE_WINDOWS
    }


def lane_placement(collection):
    placement = collection.get("placement", {})
    if not isinstance(placement, dict):
        raise ValueError("invalid lane placement")
    # Recomputed alignment diagnostics do not identify a different pose.
    return tuple(
        placement.get(key)
        for key in (
            "record_id",
            "site_frame_id",
            "sensor_frame_id",
            "heading_deg",
            "up_sensor",
        )
    )


def check_lane_replacement(assets, candidate, *, lane_review=False):
    """Compare the actual output to the live file before either kind of replacement."""
    path = Path(assets, OUT_DIR, OUT_FILE)
    if not path.exists():
        return
    try:
        previous = read_background(path)
        lanes = saved_lanes_by_id(previous)
        if not lanes:
            return
        if candidate is None:
            fresh = {}
        else:
            fresh = saved_lanes_by_id(candidate)
            if not previous.get("site") or previous["site"] != candidate.get("site"):
                raise ValueError("different survey")
    except (OSError, EOFError, ValueError) as why:
        raise RuntimeError(f"cannot check saved lanes against {path}: {why}") from why

    missing = sorted(lanes.keys() - fresh.keys())
    changed = []
    lost_scope = []
    try:
        for key in sorted(lanes.keys() & fresh.keys()):
            if lane_placement(previous) != lane_placement(candidate) or lane_content(
                lanes[key]
            ) != lane_content(fresh[key]):
                changed.append(key)
            old, new = lane_scope(lanes[key]), lane_scope(fresh[key])
            # Absent means legacy display, [] means no verified interval. Only
            # --lane-review can add intervals, and never erase a prior one.
            if old != new and not (lane_review and new and (old or set()) <= new):
                lost_scope.append(key)
    except ValueError as why:
        raise RuntimeError(f"cannot check saved lanes against {path}: {why}") from why
    if missing or changed or lost_scope:
        raise RuntimeError(
            f"{previous.get('site')}: refusing to replace published vectors"
            f" (missing lanes: {', '.join(missing) or 'none'};"
            f" changed lanes or placement: {', '.join(changed) or 'none'};"
            f" lost review scope: {', '.join(lost_scope) or 'none'})."
            " Run --check-lane-sources and compare the proposed changes with the live file."
        )


def check_reference_replacement(assets, candidate):
    """Refuse unreviewed loss or change of published reference context.

    Compare the actual features, ground and crossings; a layer count alone
    cannot establish that the same geometry survived. Intentional changes
    require a separate reviewed release, not a silent full-scene replacement.
    """
    path = Path(assets, OUT_DIR, OUT_FILE)
    if not path.exists():
        return

    def inventory(collection):
        if not isinstance(collection, dict):
            raise ValueError("invalid vector collection")
        features = collection.get("features")
        crossings = collection.get("crosswalks", [])
        if not isinstance(features, list) or not isinstance(crossings, list):
            raise ValueError("invalid features or crossings")
        references = {}
        for feature in features:
            if not isinstance(feature, dict) or not isinstance(
                feature.get("properties"), dict
            ):
                raise ValueError("invalid feature")
            properties = feature["properties"]
            layer = properties.get("layer")
            if not isinstance(layer, str) or not layer:
                raise ValueError("invalid reference layer")
            # The lane guard handles only operator-saved travel lanes. Keep
            # proposals, other street-use kinds and unknown layers protected.
            if layer == "street_use" and properties.get("kind") == "travel_lane":
                continue
            identifier = feature.get("id")
            if not isinstance(identifier, str) or not identifier:
                raise ValueError("invalid reference feature ID")
            key = (layer, identifier)
            if key in references:
                raise ValueError("duplicate reference feature ID")
            references[key] = feature
        crossing_by_id = {}
        for crossing in crossings:
            if (
                not isinstance(crossing, dict)
                or not isinstance(crossing.get("id"), str)
                or not crossing["id"]
            ):
                raise ValueError("invalid crossing ID")
            identifier = crossing["id"]
            if identifier in crossing_by_id:
                raise ValueError("duplicate crossing ID")
            crossing_by_id[identifier] = crossing
        ground = collection.get("ground")
        if ground is not None and (
            not isinstance(ground, dict)
            or not isinstance(ground.get("positions"), list)
            or not ground["positions"]
            or not isinstance(ground.get("indices"), list)
            or not ground["indices"]
        ):
            raise ValueError("invalid ground mesh")
        return references, crossing_by_id, ground

    def describe(values):
        values = sorted(values)
        shown = [
            "/".join(value) if isinstance(value, tuple) else value
            for value in values[:8]
        ]
        suffix = f" (+{len(values) - 8} more)" if len(values) > 8 else ""
        return ", ".join(shown) + suffix if values else "none"

    try:
        previous = read_background(path)
        old_refs, old_crossings, old_ground = inventory(previous)
        protected = bool(
            previous["features"]
            or old_crossings
            or old_ground is not None
            or any(
                key in previous
                for key in (
                    "placement",
                    "coordinate_frame",
                    "crs",
                    "units",
                    "vertical_reference",
                )
            )
        )
        if candidate is None:
            new_refs, new_crossings, new_ground = {}, {}, None
            frame_changed = protected
        else:
            new_refs, new_crossings, new_ground = inventory(candidate)
            if protected and (
                not previous.get("site") or previous["site"] != candidate.get("site")
            ):
                raise ValueError("different survey")
            if protected:
                lane_placement(previous)
                lane_placement(candidate)
            frame_changed = protected and (
                previous.get("placement") != candidate.get("placement")
                or any(
                    previous.get(key) != candidate.get(key)
                    for key in (
                        "coordinate_frame",
                        "crs",
                        "units",
                        "vertical_reference",
                    )
                )
            )
    except (OSError, EOFError, ValueError, TypeError) as why:
        raise RuntimeError(
            f"cannot check reference context against {path}: {why}"
        ) from why

    missing_refs = old_refs.keys() - new_refs.keys()
    changed_refs = {
        key
        for key in old_refs.keys() & new_refs.keys()
        if old_refs[key] != new_refs[key]
    }
    missing_crossings = old_crossings.keys() - new_crossings.keys()
    changed_crossings = {
        key
        for key in old_crossings.keys() & new_crossings.keys()
        if old_crossings[key] != new_crossings[key]
    }
    ground_changed = old_ground is not None and old_ground != new_ground
    if (
        missing_refs
        or changed_refs
        or missing_crossings
        or changed_crossings
        or ground_changed
        or frame_changed
    ):
        raise RuntimeError(
            f"{previous.get('site')}: refusing to replace published vectors"
            f" (missing reference features: {describe(missing_refs)};"
            f" changed reference features: {describe(changed_refs)};"
            f" missing crossings: {describe(missing_crossings)};"
            f" changed crossings: {describe(changed_crossings)};"
            f" changed or missing ground: {'yes' if ground_changed else 'no'};"
            f" changed frame or placement: {'yes' if frame_changed else 'no'})."
            " Check the prepared site bundle and review the reference changes."
        )


def check_placement_replacement(assets, candidate):
    """Keep a published placed scene's sidecar frame and transforms intact."""
    path = Path(assets, PLACEMENT_FILE)
    if not path.exists():
        return

    def identity(placement):
        if not isinstance(placement, dict):
            raise ValueError("invalid placement sidecar")
        record = placement.get("record", {})
        if not isinstance(record, dict):
            raise ValueError("invalid placement record")
        keys = (
            "version",
            "export",
            "site",
            "state",
            "frames",
            "matrix_layout",
            "sensor_to_site",
            "site_to_city",
            "sensor_to_city",
            "heading_deg",
            "up_sensor",
            "marker",
        )
        if placement.get("state") == "placed" and (
            not record.get("record_id") or any(key not in placement for key in keys)
        ):
            raise ValueError("incomplete placed sidecar")
        return (record, *(placement.get(key) for key in keys))

    try:
        previous = json.loads(path.read_bytes())
        if not isinstance(previous, dict):
            raise ValueError("invalid placement sidecar")
        if previous.get("state") == "not_placed":
            return
        if previous.get("state") != "placed":
            raise ValueError("invalid placement state")
        unchanged = candidate is not None and identity(previous) == identity(candidate)
    except (OSError, EOFError, ValueError, TypeError, zlib.error) as why:
        raise RuntimeError(f"cannot check placement against {path}: {why}") from why
    if not unchanged:
        raise RuntimeError(
            f"{previous.get('site')}: refusing to replace published placement"
            " (frame, record or transform changed or missing)."
            " Review the placement and its reference context together."
        )


def check_lane_sources(sites, base=None):
    """Compare IDs before a full export, without writing or transferring scope."""
    checked = missing = scoped = total = failed = affected = 0
    for site in sites:
        cell, _ = scene_cell(site)
        path = Path(SCENES, site, "assets", OUT_DIR, OUT_FILE)
        if not cell and not path.exists():
            print(f"  {site}: unlocated, no vectors to check")
            continue
        try:
            previous = read_background(path)
            lanes = saved_lanes_by_id(previous)
            placement = previous.get("placement")
            if (
                not cell
                or previous.get("site") != site
                or not isinstance(placement, dict)
                or placement.get("site_frame_id") != f"site/{cell}"
            ):
                raise ValueError(
                    "published vectors do not match the survey and site frame"
                )
            current = site_geometry(cell, ["street_use"], base)
            if current.get("l16_token") != cell:
                raise ValueError("Gerardus returned a different site")
            absent = lanes.keys() - saved_lanes_by_id(current).keys()
            with_windows = sum(
                bool(lanes[key]["properties"].get(REVIEWED_LANE_WINDOWS))
                for key in absent
            )
        except (
            OSError,
            EOFError,
            zlib.error,
            ValueError,
            RuntimeError,
            Unreachable,
        ) as why:
            print(f"  {site}: unchecked ({why})")
            failed += 1
            continue
        checked += 1
        affected += int(bool(absent))
        total += len(lanes)
        missing += len(absent)
        scoped += with_windows
        print(
            f"  {site}: {len(absent)}/{len(lanes)} lane IDs missing ({with_windows} with windows)"
        )
        for key in sorted(absent):
            print(f"    {key}")
    print(
        f"Sites checked {checked}, unchecked {failed}, affected {affected}. "
        f"Missing {missing}/{total} lane IDs ({scoped} with windows)."
    )
    return int(not checked or failed > 0 or missing > 0)


def status(sites, base=None):
    for site, _ in sites:
        l16, _ = scene_cell(site)
        if not l16:
            print(f"  unlocated   {site}")
            continue
        try:
            _, scan, _ = accepted_scan(l16, base=base)
            print(f"  pose        {site:24s} {l16}  {scan.get('recordId', '')}")
        except NoPose:
            print(f"  no pose     {site:24s} {l16}")
        except RuntimeError as why:
            print(f"  ambiguous   {site:24s} {why}")


def preview_parts(site, assets):
    manifest = json.loads((assets / "manifest.json").read_bytes())
    parts = []
    if manifest["site"]["id"] != site or not manifest["parts"]:
        raise ValueError("missing or mismatched recording")
    for index, part in enumerate(manifest["parts"]):
        directory = f"part-{index:03d}"
        if part["url"] != f"./{directory}/":
            raise ValueError("unexpected recording part")
        header = json.loads((assets / directory / "header.json").read_bytes())
        sha = header.get("source_vrlog_sha256")
        start = header.get("start_ns")
        if (
            header.get("site") != site
            or header.get("export") != "tracks"
            or not isinstance(sha, str)
            or not re.fullmatch("[0-9a-f]{64}", sha)
            or not isinstance(start, str)
            or not re.fullmatch("[0-9]+", start)
        ):
            raise ValueError("recording identity missing or mismatched")
        parts.append({"source_vrlog_sha256": sha, "start_ns": start})
    return parts


def crosswalk_preview(site, token, scan, crossings):
    """Bind a local display preview to the reviewed files, without rewriting them."""
    assets = Path(SCENES) / site / "assets"
    placement = json.loads((assets / "placement.json").read_bytes())
    source = gzip.decompress((assets / OUT_DIR / OUT_FILE).read_bytes())
    vectors = json.loads(source)
    placed = vectors["placement"]
    pose = scan["pose"]
    record = placed["record_id"]
    if (
        site == "marina-broderick"
        or vectors.get("crosswalks")
        or not crossings
        or any(not c.get("paint") for c in crossings)
    ):
        raise ValueError("preview needs new paint and no published crossings")
    # A replacement registration can have a new record ID. Compare every
    # component at the precision published in the placement sidecar.
    rotation_q = pose["rotation"]
    translation = tuple(float(pose["translationM"].get(k, 0)) for k in "xyz")
    matrix = _matrix(city_frame.pose_matrix(rotation(rotation_q), translation))
    if (
        not record
        or not scan.get("recordId")
        or not scan.get("scanId")
        or vectors["site"] != site
        or placement["site"] != site
        or placement["state"] != "placed"
        or placed["check"]["passed"] is not True
        or placement["record"]["record_id"] != record
        or placed["site_frame_id"] != f"site/{token}"
        or pose["siteFrameId"] != placed["site_frame_id"]
        or pose["sensorFrameId"] != placed["sensor_frame_id"]
        or not pose["sensorFrameId"]
        or placement["frames"]["site"]["frame_id"] != pose["siteFrameId"]
        or placement["frames"]["sensor"]["frame_id"] != pose["sensorFrameId"]
        or placement["sensor_to_site"]["matrix"] != matrix
    ):
        raise ValueError("accepted scan does not match the published placement")
    return {
        "format": "crosswalk-preview-v1",
        "site": site,
        "scan_id": scan["scanId"],
        "accepted_record": scan["recordId"],
        "published_record": record,
        "vectors_sha256": hashlib.sha256(source).hexdigest(),
        "parts": preview_parts(site, assets),
        "crossings": crossings,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument(
        "sites", nargs="*", help="scene ids; default is every published scene"
    )
    parser.add_argument(
        "--status", action="store_true", help="say which sites have a pose"
    )
    parser.add_argument("--gerardus", default=GERARDUS, help="Gerardus's address")
    parser.add_argument(
        "--scan", help="the accepted scan to place by, where a site has several"
    )
    parser.add_argument(
        "--radius", type=float, default=RADIUS_M, help="clip radius, metres"
    )
    parser.add_argument(
        "--placement",
        action="store_true",
        help="write only assets/placement.json, from the record the scene's"
        " vectors were placed by (no geometry is fetched or rewritten)",
    )
    display = parser.add_mutually_exclusive_group()
    display.add_argument(
        "--crosswalk-preview",
        action="store_true",
        help="print a local camera preview for one published scene and --scan",
    )
    display.add_argument(
        "--crosswalks-only",
        action="store_true",
        help="read one site’s saved crosswalks and print the checked overlay as JSON",
    )
    parser.add_argument(
        "--lane-review",
        type=Path,
        help="attach one verified lane review to the existing site vectors",
    )
    parser.add_argument(
        "--check-lane-sources",
        action="store_true",
        help="list published lane IDs missing from Gerardus and exit without writing",
    )
    args = parser.parse_args()

    if args.check_lane_sources and (
        args.status
        or args.placement
        or args.lane_review
        or args.crosswalks_only
        or args.crosswalk_preview
        or args.scan is not None
    ):
        parser.error(
            "--check-lane-sources cannot be combined with another operation or --scan"
        )
    if args.crosswalks_only or args.crosswalk_preview:
        if len(args.sites) != 1 or args.status or args.placement or args.lane_review:
            parser.error("crosswalk inspection needs one scene and no other operation")
        site = args.sites[0]
        if args.crosswalk_preview and (
            not args.scan or site not in dict(published_sites())
        ):
            parser.error("--crosswalk-preview needs a published scene and --scan")
        l16, _ = scene_cell(site)
        if not l16:
            parser.error(f"no surveyed cell for {site}")
        try:
            _, scan, _ = accepted_scan(l16, args.scan, args.gerardus)
            collection = site_geometry(l16, ["street_use"], args.gerardus)
            crossings = scene_crosswalks(collection, into_sensor(scan["pose"]), scan)
            if args.crosswalk_preview:
                crossings = crosswalk_preview(site, l16, scan, crossings)
            output = json.dumps(
                crossings, indent=None if args.crosswalk_preview else 2, allow_nan=False
            )
        except (
            NoPose,
            Unreachable,
            RuntimeError,
            ValueError,
            OSError,
            KeyError,
            TypeError,
        ) as why:
            parser.exit(1, f"{site}: {why}\n")
        print(output)
        return 0

    if args.lane_review:
        if len(args.sites) != 1 or args.status or args.placement or args.scan:
            parser.error("--lane-review needs one site and an existing vector export")
        site = args.sites[0]
        if site not in dict(published_sites()):
            parser.error(f"no published scene: {site}")
        assets = os.path.join(SCENES, site, "assets")
        path = os.path.join(assets, OUT_DIR, OUT_FILE)
        vectors = read_background(path)
        reference = lane_review_features(json.loads(args.lane_review.read_bytes()))
        count = retain_reviewed_lane_windows(vectors, reference, assets, extend=True)
        if count:
            write_collection(vectors, assets, lane_review=True)
        log(f"  {site}: reviewed windows retained on {count} lane features")
        return 0

    known = dict(published_sites())
    wanted = args.sites or list(known)
    unknown = [s for s in wanted if s not in known]
    if unknown:
        parser.error(f"no published scene: {', '.join(unknown)}")
    sites = [(s, known[s]) for s in wanted]
    if args.check_lane_sources:
        return check_lane_sources(dict.fromkeys(wanted), args.gerardus)
    if args.status:
        status(sites, args.gerardus)
        return 0
    if args.placement:
        failed = 0
        for site, _ in sites:
            log(f"{site}:")
            try:
                export_scene_placement(
                    site,
                    os.path.join(SCENES, site, "assets"),
                    "required",
                    args.gerardus,
                )
            except (Unreachable, RuntimeError) as why:
                log(f"  FAILED: {why}")
                failed += 1
        return 1 if failed else 0

    failed = 0
    for site, title in sites:
        assets = os.path.join(SCENES, site, "assets")
        log(f"{site}:")
        try:
            collection = build_collection(
                site, title, assets, args.gerardus, args.scan, args.radius
            )
            path = write_collection(collection, assets)
        except NoPose as why:
            log(f"  none: {why}")
            continue
        except (Unreachable, RuntimeError) as why:
            log(f"  FAILED: {why}")
            failed += 1
            continue
        check = collection["placement"]["check"]
        log(
            f"  {len(collection['features'])} features, {os.path.getsize(path) / 1024:.0f} KiB;"
            f" check {check['at_pose']} at the pose vs {max(check['moved'].values())} moved"
        )
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
