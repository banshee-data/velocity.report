# Crosswalk review for the street surveys

This review records where dated imagery shows crossing paint, which survey placements
support a saved crossing, and what evidence each remaining approach needs. Arrow-worker
is the canonical Gerardus store.

## Checkpoint

The Dec 13, 2026 Pacific checkpoint covered **29 street survey sites and 31 named street
nodes**. Twenty-seven sites had a prepared Arrow bundle. Twenty-six had an accepted Arrow
scan and 22 public placements named one of those scans. Six public placements also had
recorded, passing registration gates. Broadway–Steiner and Union–Webster have local Dec 9
captures and need Arrow bundles and survey registrations. Scott–Clay has a prepared Arrow
bundle and no accepted Arrow scan. SoMa 1 is an unlocated playback demo outside the street-site count.

The SFMTA continental-crosswalk inventory confirmed at least one continental crossing at
**26 of 31 nodes**. The other five nodes have an undetermined record. The inventory identifies
intersections. It supplies neither approach directions nor crossing extents. The survey called
California between Leon and Baker covers the city's **Lyon** and **Baker** nodes. Marina
between Webster and Beach also covers two separate nodes.

The canonical preflight returned zero authored crossing rows. Arrow now has **four verified
crossing rows at three sites**. Lombard–Laguna and Columbus–North Point each have one
complete historical approach. Embarcadero–Folsom has two verified bay-side carriageway spans.
Their local previews show 36 measured paint strokes combined. The rows describe historical
paint for display.

## Sources and review method

- [NOAA NGS 10318](https://www.fisheries.noaa.gov/inport/item/75476) provides public-domain
  imagery acquired 5–8 February 2025. The 0.25 m mosaic has a stated horizontal circular
  error of 1.5 m at 95% confidence. Coastal flight lines leave inland gaps even within a
  tile's bounds. All 31 nodes received a crop. Ashbury–Downey, Fulton–Divisadero,
  Haight–Divisadero and Pierce–Haight returned no image pixels.
- [USDA NAIP](https://catalog.data.gov/dataset/national-agriculture-imagery-program-naip-imagery)
  supplied public-domain replacement images for those four sites. The San Francisco
  quadrants were acquired 20 and 29 May 2024 at 0.60 m ground sample distance. Use these
  images to screen presence and flag occlusions.
- [SFGIS Street Intersections](https://data.sf.gov/Geographic-Locations-and-Boundaries/Street-Intersections/gmfx-8h6i)
  supplied city node identities and [SFMTA Continental Crosswalks](https://data.sf.gov/Transportation/Continental-Crosswalks/g9zy-srvv)
  supplied the PDDL-1.0 intersection-level checks. The crosswalk data was current through the
  7 February 2025 portal update. The [SFGIS kerb and island layer](https://catalog.data.gov/dataset/curbs-and-islands)
  is PDDL-1.0 and can reflect proposed conditions. Treat its lines as context.
  Independently measured kerbs and surfaces carry the spatial check.
- [USGS 3DEP B23](https://www.fisheries.noaa.gov/inport/item/73386/full-list) supplies
  April 2023 public-domain LiDAR returns. Gerardus's observed-crosswalk proposals identify
  repeated reflective patches. A proposal remains a candidate until another source
  confirms the extent. Transform NOAA and 3DEP measurements directly through the
  NAD83(2011) site frame to avoid a WGS 84 epoch round trip.

For a save, pin the accepted Arrow pose, its registration receipt and the currently
served bundle. Separate the image alignment controls from the crossing used for validation.
Check stripes and both ends against the other source. Record gaps at approach edges. Use the
supported Street Painter editor or the guarded StreetUse API. For an existing feature,
carry its expected revision. For a new feature, check for an existing crossing in the same
location and use an idempotent request ID. Save the verified extent, then read it
independently through the native API and GeoJSON. Load the readback under the named survey
pose in a local browser.

The old Marina preview demonstrates the visual treatment. The current standard export
change that reads the saved crossing rows and their paint exists on a separate local
branch. The published scenes and scoring use their pinned assets.

## Approach screen

Directions indicate approach sides on the photo, with north up. **Visible** means paint
can be seen. **Partial** means an end, a divided span or its paint style remains uncertain.
**Unmarked in image** describes pavement at the date of the image. **Uncertain** includes
shadow, occlusion, ambiguous signals and imagery too coarse for a determination. Only the
explicitly saved approach and spans passed the two-source geometry review and readback.

| Survey and SFGIS node           | Approach screen                                                                                                                          | Clearance needed                                                                                                                                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1st–Mission · 24563000          | NE, NW, SE and SW uncertain. The tower obscures the NOAA view of the junction.                                                           | Use another view or field returns. Review the manual pose.                                                                                                                                                |
| 3rd–Folsom · 24583000           | Visible paint on SE and SW. NE and NW are partial in deep shadow.                                                                        | The capture-level check did not corroborate the accepted manual pose. Recheck placement and shadowed edges.                                                                                               |
| Ashbury–Downey · 26215000       | NAIP shows paint near the junction. NE and the Downey mouth are partial. SW is uncertain in shadow.                                      | Confirm its relationship to the 3DEP proposal and obtain a finer or field view.                                                                                                                           |
| Broadway–Franklin · 26555000    | N, E and W visible. S is partial under shadow.                                                                                           | Independently check the manual placement.                                                                                                                                                                 |
| Broadway–Steiner · 26671000     | Summer imagery shows faint transverse lines on both Broadway approaches. The Steiner approaches and complete terminals remain uncertain. | Prepare an Arrow bundle and bind the Dec 9 scan.                                                                                                                                                          |
| Bush–Powell · 24976000          | N, E, S and W show stripe groups. Some ends fall in shadow.                                                                              | Check the shadowed limits and the accepted manual placement.                                                                                                                                              |
| California at Lyon · 26843000   | N, E, S and W visible. The W approach is partial under shadow.                                                                           | Cross-source stripe comparisons are available. Independently check the manual pose at this node.                                                                                                          |
| California at Baker · 26827000  | N, E, S and W visible.                                                                                                                   | N and S each match seven stripe centres within 0.25 m before photo correction. The accepted pose had façade and hypothesis-separation failures on its automatic receipt.                                  |
| California–Steiner · 26633000   | N, E, S and W visible, with shadow at some ends.                                                                                         | Reconcile the current Arrow and public pose revisions.                                                                                                                                                    |
| Columbus–Broadway · 25321000    | E, W, NW and SE show paint. The northwest comparison resolves twelve shared stripes and leaves the terminal unresolved.                  | Match each component independently. Separate nearby junctions and partial 3DEP proposals.                                                                                                                 |
| Columbus–North Point · 25573000 | **NW Columbus verified and saved.** SE Columbus and E and W North Point show partial groups.                                             | Verify the named crossings. The complete seven-stripe comparison belongs to the adjacent Leavenworth node.                                                                                                |
| Embarcadero–Bay · 24881000      | NW Embarcadero group visible. The other Embarcadero side and Bay have partial groups near the rail and shoreline.                        | Distinguish street, rail and path spans. Review the manual pose.                                                                                                                                          |
| Embarcadero–Broadway · 24570000 | NW and SE Embarcadero paint visible. Street and waterfront-side continuations show partial groups.                                       | Verify rail and road boundaries and the manual pose.                                                                                                                                                      |
| Embarcadero–Bryant · 23601000   | N and S Embarcadero show divided paint. W Bryant visible. East waterfront access uncertain.                                              | Check measured ends and capture-window placement.                                                                                                                                                         |
| Embarcadero–Folsom · 24545000   | **NW and SE bay-side Embarcadero spans verified and saved.** Inland and SW Folsom spans remain partial in shadow.                        | The NW inland span has four corroborated stripes but failed the colocated scan-to-ground check. Verify the other inland and rail spans independently.                                                     |
| Franklin–McAllister · 24467000  | N and E visible. W and S partial or shadowed.                                                                                            | Verify endpoints and the manual placement.                                                                                                                                                                |
| Fulton–Divisadero · 26057000    | NAIP shows N, E and W. S is partial in shadow.                                                                                           | Obtain ground evidence and verify manual placement.                                                                                                                                                       |
| Haight–Divisadero · 26026000    | NAIP shows N, E, S and W.                                                                                                                | Obtain finer evidence and verify the manual pose.                                                                                                                                                         |
| Howard–6th · 23946000           | NE, NW, SE and SW show paint, with several ends in shadow.                                                                               | Verify corners and manual placement.                                                                                                                                                                      |
| Hyde–O’Farrell · 25145000       | N, E and S visible. W partial in shadow.                                                                                                 | Verify widths and the manual placement.                                                                                                                                                                   |
| Laguna–Eddy · 25964000          | N, W and S visible. E has incomplete visibility beneath the trees.                                                                       | Resolve the paint-style disagreement. NOAA shows continental stripes on the west approach, while 3DEP proposes a transverse pair. Check N and S independently.                                            |
| Lombard–Broderick · 26976000    | N, E, S and W visible. Vehicles obscure portions of E and W.                                                                             | N and S match complete seven- and eight-stripe groups within 0.125 m before photo correction. The manual pose still needs an independent fit after ground, façade and hypothesis-separation gates failed. |
| Lombard–Laguna · 26722000       | **N verified and saved.** S partly obstructed. E and W contain shadowed or obstructed groups.                                            | Verify S, E and W ends independently.                                                                                                                                                                     |
| Marina–Broderick · 27014000     | The S Broderick and E Marina groups show paint with unresolved edges. W Marina uncertain. North side is marina access.                   | Recover original ENU evidence or validate the disputed edges against independent fixed anchors.                                                                                                           |
| Marina at Webster · 26795000    | SE and NW Marina spans and Webster mouth show paint. Tree and vehicle cover leave some ends partial.                                     | Check each road and access crossing against the in-view recording and manual placement.                                                                                                                   |
| Marina at Beach · 26758000      | Paint visible at the Marina arms and across the Beach/Buchanan area. Lower Fort Mason and some divided ends uncertain.                   | Confirm which individual paths lie in the survey and bind their placement.                                                                                                                                |
| Pierce–Haight · 25999000        | NAIP shows N, E, S and W paint.                                                                                                          | Obtain finer evidence and verify the manual pose.                                                                                                                                                         |
| Polk–Jackson · 25304000         | N, E, S and W show paint.                                                                                                                | Reconcile public and Arrow pose revisions.                                                                                                                                                                |
| Scott–Clay · 26819000           | N, E, S and W show paint.                                                                                                                | Accept a verified Arrow scan for the stable pre-bump interval.                                                                                                                                            |
| Union–Webster · 26666000        | Summer imagery shows faint transverse paint across Union on E and W. Webster's N and S arms and the Union terminals remain uncertain.    | Prepare Arrow and register the Dec 9 capture. Verify conventional markings from a closer field view.                                                                                                      |
| Van Ness–Sacramento · 26536000  | N, E, S and W show markings. The divided Van Ness groups include separated spans.                                                        | Reconcile public and Arrow pose revisions and check each span independently.                                                                                                                              |

## Lombard–Laguna verified crossing

- **Authority and scope** — Arrow-worker site **808580dbb**, north approach at city node
  **26722000**. Accepted scan pose **gms:01M65JQPJ01KGD7PQ8P8FHDPNM**. Its receipt bundle
  is **sha256:3fb7a2f5a33f07e9a9e3b2b5aca76b8f88d927e606fca2edbc2a779c9319f888**. The current
  served bundle is **sha256:ed5600d8d357d835db72187851e9daaa78dd2776e068aab74eb69d695945c649**.
  The registration has ground p95 0.121 m and façade p75 0.074 m, both within the
  existing 0.20 m thresholds.
- **Independent evidence** — north proposal **gms:01M65JV97AWEBEXEZ6A9RQ6H3R** from
  April 2023 3DEP and February 2025 NOAA tile **549000e4185000n.tif**. The crop fingerprint is **sha256:c026d6d8088175e33486b99769588ffa0a85bf9d29f1d278f2a0412ff9a8215e**. A 0.476 m east
  and 0.622 m south photo correction comes from three visible stripes on the separate
  southern crossing. All six northern stripe centres and twelve outer endpoints were
  held out. Maximum absolute discrepancy along the stripe sequence was 0.129 m.
  Maximum discrepancy across the stripe extents was 0.065 m from the sampled data.
  These are image-to-3DEP residuals at this crossing.
- **Paint extent** — the bounded crossing is 8.39 m by 3.26 m. Each displayed stroke is
  limited to the part supported by both sources. The February image visibly separates
  the second stripe into two pieces. Store seven segments for the six markings.
- **Readback** — canonical feature **gms:01M9SGNB67NK022A26WZMDB8X4**, row
  **gms:01M9SGNB6DXPKXSS0JRDFCMMZA**, request **24b5ead2-1873-5d43-9cf3-ff29ee1d7d31**.
  A fresh list and independent GeoJSON query reproduced the row, geometry and source tags.
  Maximum XY and Z changes on drape were 0.000 m and less than 0.001 m. A local browser
  using the canonical readback displayed seven strokes once. The baseline displayed zero.

## Embarcadero–Folsom verified spans

The two saved polygons cover the bay-side portions of the northwest and southeast Embarcadero
approaches at city node **24545000**. The inland carriageways and the rail median remain in review. August 2022 imagery confirms
four northwest inland stripes also seen by 3DEP. In that candidate's footprint, 70 returns
from the current Arrow scan had a 1.135 m p95 ground discrepancy. Leave that span open until
those returns and its endpoints can be reviewed. The southwest Folsom group provided nine
matched stripes and has unresolved endpoints.
Gerardus's high-level proposals missed these bars. The April 2023 3DEP reflectivity raster and
the February 2025 NOAA colour image both resolve their ends. An image shift of two 0.25 m
pixels in each axis comes from the surrounding refuge and bay-side buffer marks. Eight control
patches agreed within one pixel per axis. The crossing bars were held out. The seven northwest
and nine southeast centres agreed within 0.125 m on the sampled axes. For the named Arrow pose,
776 and 1,112 placed scan returns projected into the two spans. Ground p95 discrepancies
against the current grid were 0.096 m and 0.093 m respectively.

Arrow site **8085806ff** used pose **gms:01M629Z9NM9P4VS28V7FCWWY6S**, served bundle
**sha256:7693303e1fdb8ce9c61163f8c7fd2c4973a0b751d222b2edd3367def54c46128** and NOAA crop
fingerprint **sha256:e35df6ec8634c7240ab553b386edbf96c1fd77923d4cad3de6ba7c74bccca**.
The first canonical attempt was compensated when the current Arrow kerb snapped the northwest
corner 0.291 m beyond the disposable copy's expected position. A read-only comparison with
the current kerbs identified the same supported edge and pinned the expected canonical snap.
The second transaction and independent readback agreed within 0.001 m in XY. The final
request was **10aef467-a47d-5015-95f8-d2b6192757d8**. The local browser displayed the 16
strokes once and showed zero with the baseline assets.

| Span        | Canonical feature              | Canonical row                  |
| ----------- | ------------------------------ | ------------------------------ |
| NW bay-side | gms:01M9SHGZ0KNRCA5C3GA1VSFCGM | gms:01M9SHGZ0RKVVYECBETAFBBYX4 |
| SE bay-side | gms:01M9SHGZ0R9W4VRA558F22GXVE | gms:01M9SHGZ0VTV6A5023R91KC8TE |

## Columbus–North Point verified crossing

The northwest crossing of Columbus at city node **25573000** matched 13 stripe centres within
0.25 m across the April 2023 3DEP raster and the August 2022 and February 2025 NOAA images.
Use the summer photo to confirm ends that fall into shadow in the winter image. The photo
registrations were checked against independent stripes and transitions at the east and
southeast arms and the adjacent Leavenworth intersection. The painted crossing at Leavenworth
belongs to a different node. It is absent from this write.

Arrow site **808580e3f** used pose **gms:01M678THXY2V5KK866E61J4353** and served bundle
**sha256:d6cfe73ffbf13ae4a58511ac209e1fbf3c43f2f070ec3a3fbc8cfdad77f262ba**. The northwest patch
contained 122 placed scan returns. Its ground p95 discrepancy was 0.095 m. The guarded write
produced feature **gms:01M9SJ00YMS49ZFAET7KMTNTV2**, row **gms:01M9SJ00YT0344ZH8VDAQA6SM5**,
request **b66ca245-f0da-566c-b835-e38ea7c2d5bf**. Native and GeoJSON readback matched the saved
shape with no XY change. The local browser showed 13 strokes once. The baseline showed zero.

## Marina reference check

The saved public preview uses **gms:01M8W5Y49HY92RYPMT2V2EE57R**. Arrow currently uses
**gms:01M65DBDRR9KA9B2RNHDF5KTJB**. Their placements differ by 0.863 m north plus a rotation.
The historical edit receipt retains sensor-frame XY. The original draped ENU coordinates
remain unavailable. NOAA and 3DEP support ground height within 3–4 cm in the checked area.
The photo leaves the Broderick western edge under shadow and the Marina-side terminals
conflict with the reference kerb. The SFMTA 2013 plan corroborates a Marina Boulevard
crossing at Broderick at that time without measured edges. [SFMTA People Plan](https://www.sfmta.com/media/9388/download?inline=#page=62)

The April 2023 3DEP intensity raster reveals the two stripe groups directly. The independent
[August 2022 NOAA mosaic](https://www.fisheries.noaa.gov/inport/item/69582) provides an older
view under different lighting. The 2024 NAIP crop shows presence but its 0.60 m pixels blur
the disputed terminals. Capture-era paint offers an independent test of the two sensor poses.
The existing packet tool extracted five seconds of reflected-intensity returns at offsets
60 s and 160 s of the original 2 September 2026 Marina PCAP. With each placement, the same
two map patches and the same ground proximity filter were compared with 3DEP reflectivity:

| Patch                    | Source interval | Arrow reflectivity correlation | Published pose reflectivity correlation |
| ------------------------ | --------------- | -----------------------------: | --------------------------------------: |
| Broderick south          | 60 s            |                          0.446 |                                   0.619 |
| Broderick south          | 160 s           |                          0.438 |                                   0.596 |
| Marina south carriageway | 60 s            |                         −0.380 |                                   0.695 |
| Marina south carriageway | 160 s           |                         −0.370 |                                   0.621 |

The correlations measure alignment within the two paint patches. They do not establish a
replacement pose or an accuracy figure for the rest of the survey. The contrast reversal in
the Marina patch repeats across both intervals. Keep the canonical edit pending until the
pose difference and the supported geometry have been resolved in the same recording frame.

The disposable Gerardus copy used a synthetic crossing to test ground drape, create,
duplicate-request idempotence, stale-revision rejection, fresh native and GeoJSON readback,
revision undo and removal. The local browser showed three strokes once, then zero after
undo and removal. The fixture store ended with zero live crossing rows. The canonical
Marina site has zero crossing rows.

## 3rd–Folsom capture check

The 3DEP proposal and NOAA imagery both show the southeast crossing. Arrow's accepted
manual pose **gms:01M69HBF9Y6CS46MT2C3Y1YDZX** has no recorded numerical fit gates. Applying
it to the original 3 September 2026 PCAP gave reflectivity correlations of −0.052 and 0.033
against the 3DEP paint at offsets 60 s and 160 s. The strongest tested local offsets differed
between intervals and neither exceeded 0.20 correlation. The crossing footprint included
vehicle-height returns in both samples. The paint check used the same ground proximity filter
across offsets. This test leaves the capture placement unresolved and the approach unsaved.

## Evidence and next checks

The pinned source indices, native inspection records, 31 NOAA crops, the alternate Marina imagery, the NAIP crops, capture-era paint checks, and
readback and browser receipts live under **work/crosswalk-inventory-20261214** on the
directly attached LiDAR volume. Keep those with the exact bundle and capture receipts. The
published site, sensor placements, scoring and annotation journals remain unchanged.

Prioritise Marina's two disputed edges, the other three Lombard–Laguna approaches, the six
sites with a passing accepted pose that matches public playback, and the two Dec 9 sites
awaiting Arrow registration. Seek first-party observations or an official dated measured
record for shadows and uncertain endpoints. Read the saved geometry back through the native
painter and carry verified rows into a local web export before proposing a public scene refresh.
