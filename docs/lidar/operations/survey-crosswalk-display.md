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
expanding the painted stations. The native paint tag contains the same expanded bars for such
a crossing. If a legacy row holds paint observations alone, the exporter fits them to the
same style. A saved outline with no paint evidence can still appear without stripes.
When a Marina review edit changes or clears the paint, the saved revision retires the
previous pattern and uses the edited paint as the evidence for its next export.
An outline-only edit retires the old display outline while retaining the capture transform
and stripe array. The revised footprint must still contain the stripes.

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
