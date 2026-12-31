# Survey crosswalk display check

The web replay shows each reviewed crossing as one regular array of white stripes across its
footprint. Gerardus stores the array parameters with the crossing's Street Use revision.

## Check before export

- Use the supported stripe count, one stripe width, one shared endpoint vector and one constant
  centre-to-centre step. Every stripe is the first one translated by an integer multiple of that
  step. A crossing can have a skewed footprint. Every stripe still spans the same distance.
- Check the **perpendicular** spacing against the stripe width. The spacing must exceed the width
  so the stripes have a clear gap. Check all four corners of each expanded stripe against the
  reviewed footprint. The export allows 2 cm of readback tolerance.
- Preserve a confirmed blank station within a single painted span. It must match the fixed grid
  and be visible in the dated sources. Record it explicitly and check that native and exported
  paint both leave the gap. Use separate outlines for physically separated crossing spans.
- Fit the pattern to the crossing as a whole. The fitter uses the observed stripe direction to
  identify the ends of the reviewed footprint. Group fragments within half a stripe width of
  their group's first centre before calculating stripe pitch or the common span. Check that
  the fitted bars stay inside the footprint. The old stroke observations remain available
  on the saved rows.
- Save and reopen the same feature and record its new revision. Rebuild from fresh Arrow
  GeoJSON, check the stripe and crossing counts, and view the result on the pinned replay. Keep
  separated crossing spans separate, including the two spans at Embarcadero–Folsom.

The `crosswalk_pattern_enu_v1` tag holds the first leading endpoint, span vector, step vector,
grid station count and stripe width in the site's east, north and up frame.
Optional `omitted_indices` are the ordered, zero-based positions of reviewed interior blanks.
The grid count includes those positions. The web exporter validates the shared array before
expanding the painted stations. The saved pattern takes precedence over earlier stroke observations. If a legacy row holds paint observations alone, the exporter fits them to the
same style. A saved outline with no paint evidence can still appear without stripes.

A verified break **within** a stripe uses an optional `stripe_gaps` list. Each entry
gives the zero-based stripe index and the start and end fractions of the shared span.
For example, `[[2, 0.25, 0.5]]` leaves the second quarter of the third stripe bare.
The stripe still counts once. Both readers interpolate all three coordinates, including
height. Keep the gaps in station order, then in increasing order along each stripe.
They must stay inside painted stations. Allow at least 2 mm for each gap and painted
piece so the ends remain distinct at millimetre precision in site coordinates.
The expanded list can contain at most 150 pieces. Save the same pieces in the native
paint tag and check them in both views. Old readers ignore this field and fill the gap.
Only record a break supported by observed pavement between the two paint edges.

When a Marina review edit changes or clears the paint, the saved revision retires the
previous pattern and uses the edited paint as the evidence for its next export.
An outline-only edit retires the old display outline while retaining the capture transform
and stripe array. The revised footprint must still contain the stripes.

## Checking the pattern in Street Painter

Open the recording, select its accepted placement in Align and choose **Paint streets**.
Select the crossing in the list. Check the number and width of the stripes, any blank
positions and the fit against the editable outline. Hide proposals and traffic to inspect
the paint, then restore the recorded traffic to check the approach. An outline by itself
can mean missing evidence or an invalid pattern. Read the selected mark's warning before
drawing a conclusion about the street.

Street Painter expands the saved grid once in site metres. Earlier observations can
include fragments. They remain on the row for review and supply the native preview
only when the pattern tag is absent. A malformed pattern, overlapping bars or a failed
footprint check leaves the outline visible. For a historical grid with a recorded
original outline, the preview can show a stripe corner outside the current surface if
both ends of every centreline still fit within the 2 cm tolerance. It reports the
largest perpendicular overhang. On Broderick this is 0.075 m (8 cm on screen).
The separate 0.381 m corner movement described below concerns the surface polygon.

On 30 December 2026 the Swift expansion and the Python exporter's `pattern_strokes`
agreed exactly on both three-dimensional endpoints and the width of **192 stripes**.
The comparison used the 22 [saved revisions](survey-crosswalk-inventory.md) across
eight sites, in row and station order, before projection into a recording. It included
the following differences from the older evidence.

| Approach                       |  Earlier observations |                 Displayed stripes |
| ------------------------------ | --------------------: | --------------------------------: |
| North Lombard–Laguna           |                     7 |                                 6 |
| North Hyde–O’Farrell           |                     9 |                                 8 |
| South Hyde–O’Farrell           |                    10 |                                 9 |
| Broderick and Marina Boulevard | No individual strokes |                          7 and 12 |
| East North Point               |                     8 | 8 across 9 positions, third blank |

This compares saved geometry. It does not approve the three unpublished spans at
Columbus–North Point and Lombard–Broderick or change a registration.

### What the two recordings settle

The comparison used the following original packet and published replay SHA-256 values
with the code at `7f05e9ed9f173383dea20cdab765925b845d97ac` as the baseline.
The Scott clip ends before the reported sensor movement. Times are recording offsets.

| Recording        | First and last frame (ns)                      | Packet capture                                                     | VRLOG                                                              |
| ---------------- | ---------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Scott–Clay       | `1796693870120191330` to `1796695064225856330` | `d6ffb00c45fbe33fe65aed1e2f29f9bd39428a27019ddb237d550a3925cac039` | `fe0bcf10c938727ca055a09efcadb910e3c2a91e1150649b0e1fb6b007cd5f02` |
| Marina–Broderick | `1788368604602530330` to `1788369806726035330` | `1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58` | `a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4` |

Scott's published `gms:01M9HBR7PTWF80WHKJEA93T6Y9` and Arrow's
`gms:01M9VMKJEPG659Z4FRDS764AE6` have the same transform. Marina's two transforms
are given below. At each site, compare two 0.25 s windows using the lowest returns
in 0.6 m cells at 5–55 m range. Pair mutual nearest neighbours within 0.20 m. Keep
locally continuous patches with at least seven neighbours within 1.6 m, slope at most
0.25 and plane RMS at most 0.04 m. Both placements use the same current Arrow ground
per site, sampled bilinearly. No placement was fitted.

| Recording and placement | Seconds     | Within 0.20 m | Absolute height error p95 |
| ----------------------- | ----------- | ------------: | ------------------------: |
| Scott, either           | 298 and 895 | 1,357 / 1,360 |                   0.095 m |
| Marina, published       | 300 and 901 |     882 / 883 |                   0.075 m |
| Marina, Arrow           | 300 and 901 |     881 / 883 |                   0.108 m |

All 40 served frame chunks matched the local exports. Across 11,939 Scott and
6,011 Marina frames, neither the reported vehicle boxes nor their trail points
intersected mapped buildings in plan, in either the public or Arrow comparison.
The test included uncertain footprint bounds, 26 at Scott and 13 at Marina, and
used no inward buffer for this result. It covered 26,773 Scott car and bus samples
and 23,478 at Marina, including 4,086 marked as coasted at Marina. Scott's export
lacks that flag. Matching frame ID, time within 1.1 ms, position and dimensions
within 5.1 mm gave a unique source track for every sample. Scott reported zero
misses on all matches. Marina's missed associations agreed with its coast flags. A clear building check alone cannot
distinguish the two Marina placements.

### Can the original returns locate both ends?

Use 60 quarter-second samples per capture, every 20 s from 10 to 1,190 s.
The first complete packet was 54,670 ns after the first frame timestamp at both sites.
Compare the median raw intensities within the stripe width, up to 0.35 m inside and
outside each end. Count an end only if both sides have returns in at least three
distinct windows in each half and the inside median is higher in both halves.
This is a visibility check. Weak contrast, a shared rail and missing beams can all
fail it. Repeating the test with ground tolerances of 0.15 and 0.20 m gave the same
counts.

| Target and placement        | First end | Other end | Same stripe at both ends |
| --------------------------- | --------: | --------: | -----------------------: |
| Broderick, published        |     5 / 7 |     6 / 7 |                    4 / 7 |
| Broderick, Arrow            |     0 / 7 |     0 / 7 |                    0 / 7 |
| Marina Boulevard, published |    3 / 12 |    1 / 12 |                   0 / 12 |
| Marina Boulevard, Arrow     |    0 / 12 |    2 / 12 |                   0 / 12 |
| North Scott, grey level 210 |     0 / 7 |     1 / 7 |                    0 / 7 |
| North Scott, grey level 225 |     0 / 7 |     0 / 7 |                    0 / 7 |

For Scott use the [February 2025 NOAA image](survey-crosswalk-inventory.md#scottclay-approach-paint).
Sample along the seven optical centres to the first pixel below each grey level,
using a 0.60 m test width. Both thresholds are screening assumptions. The image
and local controls still leave uncertainty in where those ends fall on the road.
The [two moving passes](survey-crosswalk-inventory.md#which-scott-crossing-can-we-save)
subsequently located both ends of the seven northern stripes. The other
three approaches remain open.

For Marina use the saved site pattern under each frozen placement. The historical
paint was recovered from the published view, so the stronger Broderick contrast there
is not independent registration evidence. Keep the display reproducible. Resolve the
western Broderick edge and the Marina kerb ends against independent fixed controls
before changing the accepted placement or calling the ends measured.
The [two airborne profiles and the recording](marina-four-corner-registration.md#do-the-two-regular-patterns-follow-the-paint)
show a northward shift at Marina stripe ten. The far end remains ambiguous.
Keep the original step when reproducing the historical view.

## Rebuilding the published Marina overlay

The published overlay has seven 0.65 m stripes on Broderick and twelve 0.75 m stripes on
Marina Boulevard. The published sensor XY was rounded to millimetres. A uniform progression
can recover every rounded endpoint from one origin, one span and one step per crossing.
This check uses the [published geometry module](https://velocity.report/modules/4e451764ca/js/marina-review-geometry.js),
SHA-256 `e47cf7088e06e90207a6772898bd7529643c64fefd2f9d934c24511c1c31595c`.

```sh
GERARDUS_URL=http://arrow-worker.dove-harmonic.ts.net:50061 \
  python3 tools/s2-archive/scene-vectors.py marina-broderick --crosswalks-only
```

The command writes the rebuilt overlay to standard output. Supply `--scan` when Arrow has
more than one accepted scan for the site. For Embarcadero–Folsom's published replay use
`sha256:d7c1ad47c13d0a69e4308c56e80026a97db41337819135621c1e44ae0442fb42`.

Marina's two Arrow rows also carry the original display outline and pose
`gms:01M8W5Y49HY92RYPMT2V2EE57R`. The exporter uses that transform only for the exact
capture, scan and sensor frame recorded on the rows. Both poses refer to capture
`02bd9343-7522-4131-8232-dfaba91f93ad` and scan
`sha256:faa926c078c96289ed256070a574d5a453176fafd99c150ea0ce74b080c97fbd`.
Arrow retained its accepted pose `gms:01M65DBDRR9KA9B2RNHDF5KTJB`. Its street-surface
snap moved one Broderick polygon corner by 0.381 m. The saved historical display outline
holds the exact published XY independently of that surface corner. The recreated stripes,
widths and ordering match the published values exactly. Both display outlines agree within
0.000001 m. The published list and the Arrow rebuild produced identical browser mesh
vertices and indices in local playback. This is a reproduction of the published display for
that capture.
Physical verification of the disputed road marking ends and acceptance of the public pose
against Arrow's current bundle remain open.

## Comparing the two California placements

This read-only calculation reproduces the
[California–Steiner display comparison](survey-crosswalk-inventory.md#what-does-the-southern-california-crossing-look-like-in-the-public-frame).
It applies only to the checked capture and revisions. The standard
`--crosswalk-preview` command must still refuse this pair. Keep both
poses in the record. Never use the comparison to write an export,
change a lane window or accept a registration.

Use the repository root at `1a52bd9b2068e0d61ca15754ce375e2c91c767c5`
and set `GERARDUS_URL` to the reviewed Arrow instance. Check the
[recording identity](survey-crosswalk-inventory.md#inputs-for-the-three-comparisons)
first. The public files pin the old record, matrix, replay and unmodified
vectors. Arrow supplies the current decision and the original site-space
points in metres. The two projections use the same site axes. The calculation
takes the transpose of the published rotation after subtracting translation,
before the exporter rounds the horizontal coordinates. It checks the
result as well as the inputs. Stop if either has changed.

Run this block with Python 3. Paste only its standard output into
**Preview local paint…** in the published player. The tab labels the
crossing **Published pose comparison only**. Use **Clear preview** to
remove it. The tab cannot authenticate the input or certify that the two
registrations agree.

```python
import gzip
import hashlib
import json
import math
import os
import runpy
from pathlib import Path
from types import SimpleNamespace

sv = SimpleNamespace(**runpy.run_path("tools/s2-archive/scene-vectors.py"))
site = "california-steiner"
cell = "808580c89"
assets = Path(sv.SCENES) / site / "assets"
base = os.environ["GERARDUS_URL"]
scan = "sha256:8b6af9094fbc398663fab7a7192d1dc83a7358b1ac8e783a9aa61d49a81b2341"
capture = "e7a77071-2280-4f60-b0db-7592def22707"


def check(condition):
    if not condition:
        raise ValueError("The California comparison inputs have changed")


def digest(value):
    if not isinstance(value, bytes):
        value = json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    return hashlib.sha256(value).hexdigest()


sidecar = (assets / "placement.json").read_bytes()
vectors = gzip.decompress((assets / sv.OUT_DIR / sv.OUT_FILE).read_bytes())
check(digest(sidecar) == "dca6f7f39c9328e6a243a006577aace640e16d7cef3164d4e1c193b4a2c42eb1")
check(digest(vectors) == "bfc179e3ed6b4359266e1590bc95dc8e0f774f39c0e439a2e2b11a8f133fe2b1")
parts = sv.preview_parts(site, assets)
check(parts == [{
    "source_vrlog_sha256": "134af2e0d6f2e2c1e16ee55bba72c1477db3a42b24b1a4a3db7fa5c134953337",
    "start_ns": "1796695353425163330",
}])
published = json.loads(sidecar)
model, accepted, record = sv.accepted_scan(cell, scan, base)
check(accepted["recordId"] == record["recordId"] == "gms:01M9E0B4NY2YT39D6DM2T8ZZY3")
check(accepted["captureRef"] == record["captureRef"] == capture)
check(model["bundleId"] == record["bundleId"] == published["record"]["bundle_id"])
check(model["modelId"] == "sha256:17596eae9ce67fe0dadea82dbec7ab8fbf66ca61a55d39348888d59ea326636a")
pose = accepted["pose"]
check(pose == record["pose"])
check(digest(pose) == "1cf6cd2cd812bd2d2cb3a53f824c91e650f60e5e62d09df61cdbbac65b0143cc")
features = sv.site_geometry(cell, ["street_use"], base)
project = sv.into_sensor(pose)
current = sv.scene_crosswalks(features, project, accepted)
check(digest(current) == "6a6cad3716a460237a3d22f3e686f474c481a612704eefafb93784502712f512")
matrix = published["sensor_to_site"]["matrix"]
offsets = []


def compare(point):
    check(len(point) == 3)
    delta = [point[i] - matrix[i][3] for i in range(3)]
    local = [sum(matrix[i][j] * delta[i] for i in range(3)) for j in range(3)]
    offsets.append(math.dist(local[:2], project(point)[:2]))
    return local


crossing, = sv.scene_crosswalks(features, compare, accepted)
check(len(offsets) == 18 and len(crossing["paint"]) == 7)
crossing["label"] = "Published pose comparison only · " + crossing["label"]
check(digest(crossing) == "ceae9b25fadb110721abde7fec67c0dd2547a0c3e28f959d9d1a23b5e28c1c53")
print(json.dumps({
    "format": "crosswalk-preview-v1", "site": site, "scan_id": scan,
    "accepted_record": accepted["recordId"],
    "published_record": published["record"]["record_id"],
    "vectors_sha256": digest(vectors), "parts": parts, "crossings": [crossing],
    "comparison": {"projection": "published", "max_xy_m": max(offsets)},
}, allow_nan=False))
```

## Arrow review

The new revisions read back through both `ListStreetUse` and the site GeoJSON endpoint.
The three newly populated sites retained all five reviewed footprints and their source tags.
The north Lombard–Laguna approach had seven old stroke fragments covering six markings.
Local playback rendered each site's overlay once at the expected stripe count.

| Survey and span                             | Stripes | Width (m) | Perpendicular pitch (m) | Saved revision                   |
| ------------------------------------------- | ------: | --------: | ----------------------: | -------------------------------- |
| Marina–Broderick, Broderick approach        |       7 |      0.65 |                   1.526 | `gms:01M9TKQJAHM7K3J5E1MTMGD56D` |
| Marina–Broderick, Marina Boulevard          |      12 |      0.75 |                   1.472 | `gms:01M9TKQJASJQPDWWGNSZR5S2NF` |
| Lombard–Laguna, north                       |       6 |      0.76 |                   1.515 | `gms:01M9TKR2SVKGSDZY2MR4GKJ47G` |
| Lombard–Laguna, east                        |      14 |      0.75 |                   1.527 | `gms:01M9TKR2T0NK5P7Q1389P1E4T9` |
| Embarcadero–Folsom, northwest bay-side span |       7 |    0.6875 |                   1.634 | `gms:01M9TKR307N3PG1MVCZ1DT0AD5` |
| Embarcadero–Folsom, southeast bay-side span |       9 |    0.6875 |                   1.688 | `gms:01M9TKR308BQ8WDXFRB3CCNFD9` |
| Columbus–North Point, northwest             |      13 |      1.00 |                   1.316 | `gms:01M9TKR1EAN33C7F4M81KDTDXH` |
| Columbus–North Point, east reviewed extent  |       8 |      0.80 |                   1.684 | `gms:01M9VRC3BBBBSGG32YXSZPQBRE` |

The [survey inventory](survey-crosswalk-inventory.md) carries the live catalogue count,
subsequent saved spans and their open approaches.

The native row and GeoJSON readbacks, rebuilt overlays and browser evidence are on the
attached LiDAR volume under `work/crosswalk-inventory-20261214/proof/regular-patterns`.
